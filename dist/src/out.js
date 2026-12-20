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
exports.penalty = exports.clearGoalKickBlocks = exports.clearCornerBlocks = exports.clearThrowInBlocks = exports.handleBallInPlay = exports.freeKick = exports.handleBallOutOfBounds = exports.cancelRestartKickBoost = exports.consumeRestartKickBoost = void 0;
const index_1 = require("../index");
const settings_1 = require("./settings");
const utils_1 = require("./utils");
const foul_1 = require("./foul");
const teamplayBoost_1 = require("./teamplayBoost");
// ========================================
// CONFIGURACIÓN DE LA PELOTA
// ========================================
const BALL_COLOR = 0xA855F7;
// Potencia normal de los saques.
const RESTART_KICK_MASS_BONUS = 1.00;
// El lateral conserva su potencia anterior.
const THROW_IN_KICK_MASS_BONUS = 0.68;
// Tiempo de preparación de la pelota.
const RESTART_BALL_LOCK_MS = 300;
// Control de potencia temporal.
const restartKickStates = new WeakMap();
// ========================================
// RESTAURAR LA FÍSICA NORMAL
// ========================================
const restoreRestartKickBoost = (game) => {
    const state = restartKickStates.get(game);
    if (!state) {
        return;
    }
    restartKickStates.delete(game);
    index_1.room.setDiscProperties(0, {
        invMass: settings_1.defaults.ballInvMass,
        color: BALL_COLOR,
        cMask: index_1.room.CollisionFlags.all,
    });
};
// Se ejecuta al producirse el primer remate.
const consumeRestartKickBoost = (game) => {
    const state = restartKickStates.get(game);
    if (!state || !state.ready) {
        return;
    }
    restoreRestartKickBoost(game);
};
exports.consumeRestartKickBoost = consumeRestartKickBoost;
// Se ejecuta si el partido termina antes del primer remate.
const cancelRestartKickBoost = (game) => {
    restoreRestartKickBoost(game);
};
exports.cancelRestartKickBoost = cancelRestartKickBoost;
// ========================================
// SEPARAR JUGADORES DEL PUNTO DEL TIRO LIBRE
// ========================================
const clearPlayersAroundFreeKickBall = (pos, forTeam, claimantId) => {
    const safeDistance = settings_1.defaults.playerRadius +
        settings_1.defaults.ballRadius +
        12;
    const minX = -settings_1.mapBounds.x + settings_1.defaults.playerRadius;
    const maxX = settings_1.mapBounds.x - settings_1.defaults.playerRadius;
    const minY = -settings_1.mapBounds.y + settings_1.defaults.playerRadius;
    const maxY = settings_1.mapBounds.y - settings_1.defaults.playerRadius;
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        const props = index_1.room.getPlayerDiscProperties(p.id);
        if (!props) {
            return;
        }
        let dx = props.x - pos.x;
        let dy = props.y - pos.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= safeDistance) {
            return;
        }
        if (distance < 0.001) {
            dx =
                p.id === claimantId || p.team === forTeam
                    ? -1
                    : 1;
            dy = 0;
            distance = 1;
        }
        const nx = dx / distance;
        const ny = dy / distance;
        let targetX = Math.max(minX, Math.min(maxX, pos.x + nx * safeDistance));
        let targetY = Math.max(minY, Math.min(maxY, pos.y + ny * safeDistance));
        let finalDistance = Math.hypot(targetX - pos.x, targetY - pos.y);
        if (finalDistance < safeDistance * 0.85) {
            const verticalDirection = p.team === forTeam ? -1 : 1;
            targetX = Math.max(minX, Math.min(maxX, pos.x));
            targetY = Math.max(minY, Math.min(maxY, pos.y + verticalDirection * safeDistance));
            finalDistance = Math.hypot(targetX - pos.x, targetY - pos.y);
        }
        if (finalDistance < safeDistance * 0.75) {
            return;
        }
        index_1.room.setPlayerDiscProperties(p.id, {
            x: targetX,
            y: targetY,
            xspeed: 0,
            yspeed: 0,
            xgravity: 0,
            ygravity: 0,
        });
    });
};
// ========================================
// ESPERA DE LOS SAQUES
// ========================================
const blink = (game_1, savedEventCounter_1, forTeam_1, ...args_1) => __awaiter(void 0, [game_1, savedEventCounter_1, forTeam_1, ...args_1], void 0, function* (game, savedEventCounter, forTeam, durationTicks = 140) {
    void forTeam;
    for (let i = 0; i < durationTicks; i++) {
        if (!index_1.room.getScores()) {
            return;
        }
        if (game.inPlay ||
            savedEventCounter != game.eventCounter) {
            return true;
        }
        yield (0, utils_1.sleep)(100);
    }
});
// ========================================
// DETECTAR LA PELOTA FUERA DEL CAMPO
// ========================================
const handleBallOutOfBounds = (game) => {
    var _a;
    if (!game.inPlay || game.animation) {
        return;
    }
    const ball = index_1.room.getDiscProperties(0);
    if (!ball) {
        return;
    }
    const lastTouchTeamId = (_a = game.lastTouch) === null || _a === void 0 ? void 0 : _a.byPlayer.team;
    if (Math.abs(ball.x) > settings_1.mapBounds.x &&
        Math.abs(ball.y) > settings_1.goals.y) {
        if (ball.x < 0) {
            if (lastTouchTeamId == 1) {
                cornerKick(game, 2, ball);
            }
            else if (lastTouchTeamId == 2) {
                goalKick(game, 1, ball);
            }
        }
        else {
            if (lastTouchTeamId == 1) {
                goalKick(game, 2, ball);
            }
            else if (lastTouchTeamId == 2) {
                cornerKick(game, 1, ball);
            }
        }
    }
    else if (Math.abs(ball.y) > settings_1.mapBounds.y &&
        Math.abs(ball.x) < settings_1.mapBounds.x) {
        // Lateral: utiliza potencia reducida.
        throwIn(game, lastTouchTeamId == 1 ? 2 : 1, ball);
    }
};
exports.handleBallOutOfBounds = handleBallOutOfBounds;
// ========================================
// CÓRNER
// ========================================
const cornerKick = (game, forTeam, pos) => __awaiter(void 0, void 0, void 0, function* () {
    (0, foul_1.announceCards)(game);
    game.eventCounter += 1;
    const savedEventCounter = game.eventCounter;
    void throwRealBall(game, forTeam, {
        x: Math.sign(pos.x) * (settings_1.mapBounds.x - 10),
        y: (settings_1.mapBounds.y - 20) * Math.sign(pos.y),
    }, savedEventCounter);
    const blockerId = forTeam == 1 ? 2 : 1;
    const notBlockerId = forTeam == 1 ? 1 : 2;
    index_1.room.setDiscProperties(blockerId, {
        x: (settings_1.mapBounds.x + 60) * Math.sign(pos.x),
        y: (settings_1.mapBounds.y + 60) * Math.sign(pos.y),
        radius: 420,
    });
    index_1.room.setDiscProperties(notBlockerId, {
        x: 500,
        y: 1200,
    });
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            invMass: 1000000,
        });
    });
    game.rotateNextKick = true;
    const r = yield blink(game, savedEventCounter, forTeam, 90);
    if (r) {
        return;
    }
    (0, exports.clearCornerBlocks)();
});
// ========================================
// SAQUE DE ARCO
// ========================================
const goalKick = (game, forTeam, pos) => __awaiter(void 0, void 0, void 0, function* () {
    (0, foul_1.announceCards)(game);
    game.eventCounter += 1;
    const savedEventCounter = game.eventCounter;
    void throwRealBall(game, forTeam, {
        x: Math.sign(pos.x) * (settings_1.mapBounds.x - 80),
        y: 0,
    }, savedEventCounter);
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            invMass: 1000000,
        });
        if (p.team != forTeam) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.red |
                    index_1.room.CollisionFlags.blue |
                    index_1.room.CollisionFlags.c0,
            });
            if (Math.sign(pos.x) * p.position.x > 830 &&
                p.position.y > -330 &&
                p.position.y < 330) {
                index_1.room.setPlayerDiscProperties(p.id, {
                    x: Math.sign(pos.x) * 825,
                });
            }
        }
    });
    game.rotateNextKick = true;
    const r = yield blink(game, savedEventCounter, forTeam, 90);
    if (r) {
        return;
    }
    (0, exports.clearGoalKickBlocks)();
});
// ========================================
// LATERAL
// ========================================
const throwIn = (game, forTeam, pos) => __awaiter(void 0, void 0, void 0, function* () {
    (0, foul_1.announceCards)(game);
    const currentGameId = game.id;
    game.eventCounter += 1;
    game.skipOffsideCheck = true;
    const savedEventCounter = game.eventCounter;
    // IMPORTANTE:
    // El lateral utiliza +0.68 en lugar de +1.00.
    void throwRealBall(game, forTeam, {
        x: pos.x,
        y: Math.sign(pos.y) * settings_1.mapBounds.y,
    }, savedEventCounter, THROW_IN_KICK_MASS_BONUS);
    if (forTeam == 1) {
        if (pos.y < 0) {
            index_1.room.setDiscProperties(17, { x: 1149 });
            index_1.room.setDiscProperties(19, { x: -1149 });
        }
        else {
            index_1.room.setDiscProperties(21, { x: 1149 });
            index_1.room.setDiscProperties(23, { x: -1149 });
        }
    }
    else {
        if (pos.y < 0) {
            index_1.room.setDiscProperties(19, { x: 1149 });
            index_1.room.setDiscProperties(17, { x: -1149 });
        }
        else {
            index_1.room.setDiscProperties(23, { x: 1149 });
            index_1.room.setDiscProperties(21, { x: -1149 });
        }
    }
    const throwInBarrierGroup = pos.y < 0
        ? index_1.room.CollisionFlags.c1
        : index_1.room.CollisionFlags.c3;
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        if (!index_1.room.getScores()) {
            return;
        }
        index_1.room.setPlayerDiscProperties(p.id, {
            invMass: 1000000,
        });
        const defCf = p.team == 1
            ? index_1.room.CollisionFlags.red
            : index_1.room.CollisionFlags.blue;
        if (p.team == forTeam) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: defCf,
            });
        }
        else {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.red |
                    index_1.room.CollisionFlags.blue |
                    throwInBarrierGroup,
            });
            if (p.position.y < -450 && pos.y < 0) {
                index_1.room.setPlayerDiscProperties(p.id, {
                    y: -440,
                });
            }
            else if (p.position.y > 450 && pos.y > 0) {
                index_1.room.setPlayerDiscProperties(p.id, {
                    y: 440,
                });
            }
        }
    });
    const r = yield blink(game, savedEventCounter, forTeam, 90);
    if (r) {
        return;
    }
    if (!index_1.room.getScores()) {
        return;
    }
    if (game.id != currentGameId ||
        game.eventCounter != savedEventCounter) {
        return;
    }
    const newForTeam = forTeam == 1 ? 2 : 1;
    game.animation = true;
    throwIn(game, newForTeam, pos);
});
// ========================================
// TIRO LIBRE
// ========================================
const freeKick = (game, forTeam, pos, claimantId) => __awaiter(void 0, void 0, void 0, function* () {
    (0, foul_1.announceCards)(game);
    index_1.room.pauseGame(true);
    index_1.room.pauseGame(false);
    game.eventCounter += 1;
    const savedEventCounter = game.eventCounter;
    void throwRealBall(game, forTeam, pos, savedEventCounter);
    const blockerId = forTeam == 1 ? 2 : 1;
    const notBlockerId = forTeam == 1 ? 1 : 2;
    const defMoveDirection = forTeam == 1 ? 1 : -1;
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != forTeam && p.team != 0)
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            x: pos.x +
                defMoveDirection * (Math.random() * 200 + 50),
        });
    });
    index_1.room.setDiscProperties(blockerId, Object.assign(Object.assign({}, pos), { radius: 220 }));
    index_1.room.setDiscProperties(notBlockerId, {
        x: 500,
        y: 1200,
    });
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            invMass: 1000000,
        });
    });
    clearPlayersAroundFreeKickBall(pos, forTeam, claimantId);
    yield (0, utils_1.sleep)(100);
    game.rotateNextKick = true;
    const r = yield blink(game, savedEventCounter, forTeam);
    if (r) {
        return;
    }
    (0, exports.clearCornerBlocks)();
});
exports.freeKick = freeKick;
// ========================================
// DETECTAR CUANDO LA PELOTA VUELVE AL JUEGO
// ========================================
const handleBallInPlay = (game) => __awaiter(void 0, void 0, void 0, function* () {
    if (game.animation) {
        return;
    }
    const props = index_1.room.getDiscProperties(0);
    if (!props) {
        return;
    }
    if (Math.abs(props.xspeed) > 0.1 ||
        Math.abs(props.yspeed) > 0.1) {
        game.inPlay = true;
        index_1.room
            .getPlayerList()
            .forEach((p) => index_1.room.setPlayerDiscProperties(p.id, {
            invMass: settings_1.defaults.invMass,
        }));
        (0, exports.clearThrowInBlocks)();
        (0, exports.clearCornerBlocks)();
        (0, exports.clearGoalKickBlocks)();
    }
});
exports.handleBallInPlay = handleBallInPlay;
// ========================================
// LIMPIAR BARRERAS DE LATERAL
// ========================================
const clearThrowInBlocks = () => {
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        if (p.team == 1) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.red,
            });
        }
        else if (p.team == 2) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.blue,
            });
        }
    });
    index_1.room.setDiscProperties(17, { x: -1149 });
    index_1.room.setDiscProperties(19, { x: -1149 });
    index_1.room.setDiscProperties(21, { x: -1149 });
    index_1.room.setDiscProperties(23, { x: -1149 });
};
exports.clearThrowInBlocks = clearThrowInBlocks;
// ========================================
// LIMPIAR BLOQUEOS DE CÓRNER
// ========================================
const clearCornerBlocks = () => {
    index_1.room.setDiscProperties(1, {
        x: -400,
        y: 1600,
    });
    index_1.room.setDiscProperties(2, {
        x: 400,
        y: 1600,
    });
};
exports.clearCornerBlocks = clearCornerBlocks;
// ========================================
// LIMPIAR BLOQUEOS DE SAQUE DE ARCO
// ========================================
const clearGoalKickBlocks = () => {
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        if (p.team == 1) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.red,
            });
        }
        else if (p.team == 2) {
            index_1.room.setPlayerDiscProperties(p.id, {
                cGroup: index_1.room.CollisionFlags.blue,
            });
        }
    });
};
exports.clearGoalKickBlocks = clearGoalKickBlocks;
// ========================================
// REUBICAR LA PELOTA
// ========================================
const throwRealBall = (game_1, forTeam_1, toPos_1, evCounter_1, ...args_1) => __awaiter(void 0, [game_1, forTeam_1, toPos_1, evCounter_1, ...args_1], void 0, function* (game, forTeam, toPos, evCounter, massBonus = RESTART_KICK_MASS_BONUS) {
    if (game.eventCounter != evCounter) {
        return;
    }
    void forTeam;
    // Cancelar cualquier potencia anterior pendiente.
    (0, exports.cancelRestartKickBoost)(game);
    game.animation = true;
    game.inPlay = false;
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        (0, index_1.toAug)(p).activation = 0;
    });
    (0, teamplayBoost_1.resetTeamplayBoost)(game);
    game.ballRotation.power = 0;
    // Ocultar la pelota auxiliar.
    index_1.room.setDiscProperties(settings_1.thirdBallId, {
        x: 1000,
        y: 860,
        xspeed: 0,
        yspeed: 0,
        xgravity: 0,
        ygravity: 0,
        radius: 0,
        cMask: 0,
        cGroup: index_1.room.CollisionFlags.c0,
    });
    const restartState = {
        eventCounter: evCounter,
        ready: false,
    };
    restartKickStates.set(game, restartState);
    // Colocar la pelota en su posición de saque.
    index_1.room.setDiscProperties(0, {
        x: toPos.x,
        y: toPos.y,
        xspeed: 0,
        yspeed: 0,
        xgravity: 0,
        ygravity: 0,
        radius: settings_1.defaults.ballRadius,
        cMask: 0,
        cGroup: index_1.room.CollisionFlags.ball |
            index_1.room.CollisionFlags.kick |
            index_1.room.CollisionFlags.score,
        invMass: settings_1.defaults.ballInvMass + massBonus,
        color: BALL_COLOR,
    });
    game.animation = false;
    // Esperar antes de habilitar nuevamente los contactos.
    yield (0, utils_1.sleep)(RESTART_BALL_LOCK_MS);
    const currentState = restartKickStates.get(game);
    if (currentState !== restartState ||
        evCounter != game.eventCounter ||
        game.inPlay ||
        !index_1.room.getScores()) {
        if (currentState === restartState) {
            (0, exports.cancelRestartKickBoost)(game);
        }
        return;
    }
    restartState.ready = true;
    // Habilitar el primer remate con la potencia correspondiente.
    index_1.room.setDiscProperties(0, {
        invMass: settings_1.defaults.ballInvMass + massBonus,
        cMask: index_1.room.CollisionFlags.all,
        color: BALL_COLOR,
    });
});
// ========================================
// PENAL
// ========================================
const penalty = (game, forTeam, fouledAt) => __awaiter(void 0, void 0, void 0, function* () {
    const pos = {
        x: Math.sign(fouledAt.x) * settings_1.penaltyPoint.x,
        y: settings_1.penaltyPoint.y,
    };
    (0, foul_1.announceCards)(game);
    const oppTeam = forTeam == 1 ? 2 : 1;
    const shooter = index_1.room
        .getPlayerList()
        .filter((p) => p.team == forTeam)[0];
    const gk = index_1.room
        .getPlayerList()
        .filter((p) => p.team == oppTeam &&
        (0, index_1.toAug)(p).foulsMeter < 2)[0];
    game.eventCounter += 1;
    const savedEventCounter = game.eventCounter;
    void throwRealBall(game, forTeam, pos, savedEventCounter);
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            invMass: 1000000,
            xspeed: 0,
            yspeed: 0,
        });
    });
    index_1.room.pauseGame(true);
    index_1.room.pauseGame(false);
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0 &&
        p.id != (gk === null || gk === void 0 ? void 0 : gk.id) &&
        p.id != (shooter === null || shooter === void 0 ? void 0 : shooter.id))
        .forEach((p) => {
        index_1.room.setPlayerDiscProperties(p.id, {
            cGroup: index_1.room.CollisionFlags.red |
                index_1.room.CollisionFlags.blue |
                index_1.room.CollisionFlags.c0,
        });
        if (Math.sign(pos.x) * p.position.x > 830 &&
            p.position.y > -330 &&
            p.position.y < 330) {
            index_1.room.setPlayerDiscProperties(p.id, {
                x: Math.sign(pos.x) * 825,
            });
        }
    });
    if (shooter) {
        const shooterOffset = 35;
        index_1.room.setPlayerDiscProperties(shooter.id, {
            x: pos.x - Math.sign(pos.x) * shooterOffset,
            y: pos.y,
            xspeed: 0,
            yspeed: 0,
            xgravity: 0,
            ygravity: 0,
        });
    }
    if (gk) {
        const defCf = gk.team == 1
            ? index_1.room.CollisionFlags.red
            : index_1.room.CollisionFlags.blue;
        const toSet = {
            x: (settings_1.mapBounds.x + 15) * Math.sign(pos.x),
            y: pos.y,
            cGroup: defCf | index_1.room.CollisionFlags.c2,
        };
        index_1.room.setPlayerDiscProperties(gk.id, toSet);
    }
    yield (0, utils_1.sleep)(100);
    game.rotateNextKick = true;
    const r = yield blink(game, savedEventCounter, forTeam);
    if (r) {
        return;
    }
    (0, exports.clearGoalKickBlocks)();
});
exports.penalty = penalty;
