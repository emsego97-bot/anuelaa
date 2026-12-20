"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotateBall = exports.checkAllX = void 0;
const index_1 = require("../index");
const message_1 = require("./message");
const out_1 = require("./out");
const settings_1 = require("./settings");
const utils_1 = require("./utils");
const foul_1 = require("./foul");
// Tiempo de activación de la barrida.
const SLIDE_HOLD_TICKS = 45;
const slideHoldTicks = new Map();
const slideTriggeredDuringHold = new Set();
// Restaurar el avatar normal sin pisar la curita o la X de una falta activa.
const restorePlayerAvatar = (playerId) => {
    const foulAvatar = (0, foul_1.getPreferredPlayerAvatar)(playerId);
    if (foulAvatar) {
        index_1.room.setPlayerAvatar(playerId, foulAvatar);
        return;
    }
    index_1.room.setPlayerAvatar(playerId, null);
};
/**
 * Detectar si Kick está presionado.
 * Usar input cuando la API lo soporte.
 * Mantener damping como alternativa para versiones anteriores.
 */
const isKickPressed = (playerId, damping) => {
    var _a;
    const roomApi = index_1.room;
    const playerApi = typeof roomApi.getPlayer === "function"
        ? roomApi.getPlayer(playerId)
        : null;
    const kickFlag = (_a = roomApi.InputFlags) === null || _a === void 0 ? void 0 : _a.kick;
    if (typeof (playerApi === null || playerApi === void 0 ? void 0 : playerApi.input) === "number" &&
        typeof kickFlag === "number") {
        return (playerApi.input & kickFlag) !== 0;
    }
    return damping === settings_1.defaults.kickingDamping;
};
const checkAllX = (game) => {
    index_1.players
        .filter((p) => p.team != 0)
        .forEach((pp) => {
        var _a;
        const props = index_1.room.getPlayerDiscProperties(pp.id);
        if (!props) {
            slideHoldTicks.delete(pp.id);
            slideTriggeredDuringHold.delete(pp.id);
            pp.activation = 0;
            restorePlayerAvatar(pp.id);
            return;
        }
        const kickPressed = isKickPressed(pp.id, props.damping);
        if (kickPressed) {
            // Mantener el contador usado por la detección de faltas.
            pp.activation += 1;
            if (Date.now() < pp.canCallFoulUntil &&
                pp.activation > 27 &&
                Math.abs(pp.fouledAt.x) < settings_1.mapBounds.x) {
                if (!game.inPlay) {
                    return;
                }
                (0, message_1.sendMessage)(`⚽ ${pp.name} reclamó la falta.`);
                // No convertir la misma pulsación en barrida.
                slideHoldTicks.delete(pp.id);
                slideTriggeredDuringHold.add(pp.id);
                if ((0, foul_1.isPenalty)(pp)) {
                    (0, out_1.penalty)(game, pp.team, Object.assign({}, pp.fouledAt));
                    pp.activation = 0;
                    pp.canCallFoulUntil = 0;
                    return;
                }
                // Pasar también el ID de quien reclama la falta.
                // Así podemos evitar que golpee accidentalmente
                // la pelota cuando aparece en el punto del tiro libre.
                (0, out_1.freeKick)(game, pp.team, Object.assign({}, pp.fouledAt), pp.id);
                pp.activation = 0;
                pp.canCallFoulUntil = 0;
                return;
            }
            // Durante la recuperación, exigir soltar Kick.
            if (pp.slowdown &&
                Date.now() > pp.canCallFoulUntil) {
                pp.activation = 0;
                slideHoldTicks.delete(pp.id);
                slideTriggeredDuringHold.add(pp.id);
                return;
            }
            // Una barrida como máximo por pulsación.
            if (slideTriggeredDuringHold.has(pp.id)) {
                return;
            }
            const heldTicks = ((_a = slideHoldTicks.get(pp.id)) !== null && _a !== void 0 ? _a : 0) + 1;
            slideHoldTicks.set(pp.id, heldTicks);
            if (heldTicks < SLIDE_HOLD_TICKS) {
                return;
            }
            // Marcar antes de activar la barrida.
            slideHoldTicks.delete(pp.id);
            slideTriggeredDuringHold.add(pp.id);
            if (!game.inPlay) {
                index_1.room.setPlayerAvatar(pp.id, "🚫");
                setTimeout(() => {
                    restorePlayerAvatar(pp.id);
                }, 200);
                return;
            }
            // Activar inmediatamente sin esperar a soltar Kick.
            void slide(game, pp);
        }
        else {
            // La pulsación terminó.
            slideHoldTicks.delete(pp.id);
            slideTriggeredDuringHold.delete(pp.id);
            pp.activation = 0;
            // Restaurar solo si no hay una barrida activa.
            if (!pp.sliding) {
                restorePlayerAvatar(pp.id);
            }
        }
    });
};
exports.checkAllX = checkAllX;
const slide = (game, p) => __awaiter(void 0, void 0, void 0, function* () {
    if (p.slowdown) {
        return;
    }
    if (game.animation) {
        restorePlayerAvatar(p.id);
        return;
    }
    const props = index_1.room.getPlayerDiscProperties(p.id);
    if (!props) {
        restorePlayerAvatar(p.id);
        return;
    }
    if (p.cooldownUntil > Date.now()) {
        (0, message_1.sendMessage)(`Cooldown: ${Math.ceil((p.cooldownUntil - Date.now()) / 1000)}s`, p);
        p.activation = 0;
        index_1.room.setPlayerAvatar(p.id, "🚫");
        setTimeout(() => {
            restorePlayerAvatar(p.id);
        }, 200);
        return;
    }
    // Aceleración propia de la barrida. Se conserva.
    index_1.room.setPlayerDiscProperties(p.id, {
        xspeed: props.xspeed * 3.4,
        yspeed: props.yspeed * 3.4,
        xgravity: -props.xspeed * 0.026,
        ygravity: -props.yspeed * 0.026,
    });
    // Mostrar el emoji solo durante la barrida.
    index_1.room.setPlayerAvatar(p.id, "👟");
    p.cooldownUntil = Date.now() + 23000;
    if (process.env.DEBUG) {
        p.cooldownUntil = Date.now() + 3000;
    }
    p.sliding = true;
    yield (0, utils_1.sleep)(900);
    p.sliding = false;
    p.slowdown = 0.13;
    p.slowdownUntil = Date.now() + 1000 * 3;
    // La restauración respeta el emoji de falta si este jugador la recibió.
    restorePlayerAvatar(p.id);
});
const rotateBall = (game) => {
    if (game.ballRotation.power < 0.02) {
        game.ballRotation.power = 0;
        index_1.room.setDiscProperties(0, {
            xgravity: 0,
            ygravity: 0,
        });
        return;
    }
    index_1.room.setDiscProperties(0, {
        xgravity: 0.01 * game.ballRotation.x * game.ballRotation.power,
        ygravity: 0.01 * game.ballRotation.y * game.ballRotation.power,
    });
    // Reducir progresivamente la rotación de la pelota.
    game.ballRotation.power *= 0.735;
};
exports.rotateBall = rotateBall;
