"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.announceCards = exports.checkFoul = exports.isPenalty = exports.clearFoulTrackingForPlayer = exports.resetFoulTracking = exports.getPreferredPlayerAvatar = exports.getActiveFoulAvatar = void 0;
const index_1 = require("../index");
const settings_1 = require("./settings");
const message_1 = require("./message");
const matchClock_1 = require("./matchClock");
const previousFoulSamples = new Map();
const foulAvatarStates = new Map();
let wasPlayActive = false;
// Configuración de contactos.
const FOUL_CONTACT_MARGIN = 1.25;
const MIN_FOUL_IMPACT_SPEED = 0.8;
const MAX_PRECONTACT_DISTANCE = 24;
const MAX_MEASURED_IMPACT_SPEED = 12;
const CLEAN_BALL_ADVANTAGE = 6;
// Umbral de falta grave: aumentado de 2.7 a 2.9.
const SERIOUS_FOUL_POWER_THRESHOLD = 2.9;
// ========================================
// AVATARES DE LAS FALTAS
// ========================================
const getActiveFoulAvatar = (playerId) => {
    const state = foulAvatarStates.get(playerId);
    if (!state) {
        return null;
    }
    if (Date.now() >= state.expiresAt) {
        foulAvatarStates.delete(playerId);
        return null;
    }
    return state.avatar;
};
exports.getActiveFoulAvatar = getActiveFoulAvatar;
const getPreferredPlayerAvatar = (playerId) => {
    const foulAvatar = (0, exports.getActiveFoulAvatar)(playerId);
    if (foulAvatar) {
        return foulAvatar;
    }
    const player = index_1.players.find((p) => p.id === playerId);
    if (!player) {
        return null;
    }
    if (player.cardsAnnounced >= 2) {
        return "🟥";
    }
    if (player.cardsAnnounced > 1 &&
        player.cardsAnnounced < 2) {
        return "🟨";
    }
    return null;
};
exports.getPreferredPlayerAvatar = getPreferredPlayerAvatar;
const resetFoulTracking = () => {
    previousFoulSamples.clear();
    foulAvatarStates.clear();
    wasPlayActive = false;
};
exports.resetFoulTracking = resetFoulTracking;
const clearFoulTrackingForPlayer = (playerId) => {
    previousFoulSamples.delete(playerId);
    foulAvatarStates.delete(playerId);
};
exports.clearFoulTrackingForPlayer = clearFoulTrackingForPlayer;
const setFoulAvatar = (playerId, avatar, expiresAt) => {
    foulAvatarStates.set(playerId, {
        avatar,
        expiresAt,
    });
    index_1.room.setPlayerAvatar(playerId, avatar);
};
// ========================================
// DETECTAR SI LA FALTA ES PENAL
// ========================================
const isPenalty = (victim) => {
    const positiveX = Math.abs(victim.fouledAt.x);
    const isYInRange = Math.abs(victim.fouledAt.y) <= settings_1.box.y;
    const boxSide = victim.team == 1 ? 1 : -1;
    const isInBox = positiveX >= settings_1.box.x &&
        positiveX <= settings_1.mapBounds.x &&
        Math.sign(victim.fouledAt.x) === boxSide;
    return isYInRange && isInBox;
};
exports.isPenalty = isPenalty;
// ========================================
// ESTIMAR LA VELOCIDAD DE IMPACTO
// ========================================
const getImpactSpeed = (sliderId, victimId, currentSlider, currentVictim, contactDistance) => {
    const previousSlider = previousFoulSamples.get(sliderId);
    const previousVictim = previousFoulSamples.get(victimId);
    if (!previousSlider || !previousVictim) {
        return 0;
    }
    const previousDx = previousVictim.x - previousSlider.x;
    const previousDy = previousVictim.y - previousSlider.y;
    const previousDistance = Math.hypot(previousDx, previousDy);
    const sliderStep = Math.hypot(currentSlider.x - previousSlider.x, currentSlider.y - previousSlider.y);
    const victimStep = Math.hypot(currentVictim.x - previousVictim.x, currentVictim.y - previousVictim.y);
    // Evitar interpretar un reposicionamiento como un impacto.
    if (previousDistance >
        contactDistance + MAX_PRECONTACT_DISTANCE ||
        sliderStep > MAX_PRECONTACT_DISTANCE ||
        victimStep > MAX_PRECONTACT_DISTANCE) {
        return 0;
    }
    if (previousDistance < 0.001) {
        return 0;
    }
    const relativeVx = previousSlider.xspeed - previousVictim.xspeed;
    const relativeVy = previousSlider.yspeed - previousVictim.yspeed;
    // Componente de velocidad dirigida hacia el rival.
    const directionalClosingSpeed = (relativeVx * previousDx +
        relativeVy * previousDy) /
        previousDistance;
    return Math.max(0, Math.min(directionalClosingSpeed, MAX_MEASURED_IMPACT_SPEED));
};
// ========================================
// COMPROBAR FALTAS
// ========================================
const checkFoul = (currentGame) => {
    var _a, _b;
    const playerList = index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0);
    const activePlayers = [];
    const currentSamples = new Map();
    for (const player of playerList) {
        const augmented = index_1.players.find((p) => p.id == player.id);
        const props = index_1.room.getPlayerDiscProperties(player.id);
        if (!augmented || !props) {
            continue;
        }
        const sample = {
            x: props.x,
            y: props.y,
            xspeed: (_a = props.xspeed) !== null && _a !== void 0 ? _a : 0,
            yspeed: (_b = props.yspeed) !== null && _b !== void 0 ? _b : 0,
        };
        activePlayers.push({
            player,
            augmented,
            sample,
        });
        currentSamples.set(player.id, sample);
    }
    // Eliminar datos de jugadores que ya no están.
    for (const id of previousFoulSamples.keys()) {
        if (!currentSamples.has(id)) {
            previousFoulSamples.delete(id);
        }
    }
    // No detectar faltas durante saques o animaciones.
    if (!currentGame.inPlay ||
        currentGame.animation) {
        previousFoulSamples.clear();
        wasPlayActive = false;
        return;
    }
    // Primer tick activo: tomar muestras sin sancionar.
    if (!wasPlayActive) {
        previousFoulSamples.clear();
        for (const [id, sample] of currentSamples) {
            previousFoulSamples.set(id, sample);
        }
        wasPlayActive = true;
        return;
    }
    const ballPos = index_1.room.getBallPosition();
    const contactDistance = settings_1.defaults.playerRadius * 2 +
        FOUL_CONTACT_MARGIN;
    const ballTouchDistance = settings_1.defaults.playerRadius +
        settings_1.defaults.ballRadius +
        0.1;
    for (const sliderRecord of activePlayers) {
        const slider = sliderRecord.augmented;
        if (!slider.sliding) {
            continue;
        }
        let slideEndedByContact = false;
        for (const victimRecord of activePlayers) {
            const victim = victimRecord.augmented;
            if (victim.id === slider.id ||
                victimRecord.player.team ===
                    sliderRecord.player.team) {
                continue;
            }
            const distance = Math.hypot(sliderRecord.sample.x -
                victimRecord.sample.x, sliderRecord.sample.y -
                victimRecord.sample.y);
            if (distance > contactDistance) {
                continue;
            }
            const impactSpeed = getImpactSpeed(slider.id, victim.id, sliderRecord.sample, victimRecord.sample, contactDistance);
            // No sancionar un roce sin aproximación suficiente.
            if (impactSpeed < MIN_FOUL_IMPACT_SPEED) {
                continue;
            }
            const sliderBallDistance = Math.hypot(sliderRecord.sample.x - ballPos.x, sliderRecord.sample.y - ballPos.y);
            const victimBallDistance = Math.hypot(victimRecord.sample.x - ballPos.x, victimRecord.sample.y - ballPos.y);
            const impactPower = Math.max(impactSpeed * 0.6, 0.7);
            const playedBallCleanlyFirst = sliderBallDistance <= ballTouchDistance &&
                sliderBallDistance + CLEAN_BALL_ADVANTAGE <
                    victimBallDistance;
            const isSeriousFoul = impactPower > SERIOUS_FOUL_POWER_THRESHOLD;
            // Evitar sancionar el contacto leve posterior a una
            // jugada limpia del balón. Una entrada peligrosa
            // todavía puede sancionarse aunque toque el balón.
            if (playedBallCleanlyFirst &&
                !isSeriousFoul) {
                continue;
            }
            handleSlide(slider, victim, impactSpeed);
            slideEndedByContact = true;
            break;
        }
        // Una sola sanción por barrida.
        if (slideEndedByContact) {
            slider.sliding = false;
        }
    }
    // Guardar las muestras del tick actual.
    previousFoulSamples.clear();
    for (const [id, sample] of currentSamples) {
        previousFoulSamples.set(id, sample);
    }
};
exports.checkFoul = checkFoul;
// ========================================
// PROCESAR UNA BARRIDA Y UNA POSIBLE FALTA
// ========================================
const handleSlide = (slider, victim, impactSpeed) => {
    // No encadenar sanciones sobre un jugador
    // que todavía está en recuperación.
    if (victim.slowdown &&
        Date.now() < victim.slowdownUntil) {
        slider.sliding = false;
        return;
    }
    slider.sliding = false;
    victim.sliding = false;
    const sliderProps = index_1.room.getPlayerDiscProperties(slider.id);
    const victimProps = index_1.room.getPlayerDiscProperties(victim.id);
    if (!sliderProps || !victimProps) {
        return;
    }
    const ballPos = index_1.room.getBallPosition();
    const ballDist = Math.hypot(sliderProps.x - ballPos.x, sliderProps.y - ballPos.y);
    const power = Math.max(impactSpeed * 0.6, 0.7);
    // Umbral actualizado a 2.9.
    const isSeriousFoul = power > SERIOUS_FOUL_POWER_THRESHOLD;
    const avatar = isSeriousFoul ? "❌" : "🩹";
    let cardsFactor = 0.7;
    // Las entradas lejos del balón pesan más.
    if (ballDist > 300) {
        cardsFactor += 1;
    }
    if (isSeriousFoul) {
        (0, message_1.sendMessage)(`🚨 ¡FALTA GRAVE de ${slider.name}!`);
    }
    else if (ballDist > 300) {
        (0, message_1.sendMessage)(`⚠️ ¡Falta lejos del balón de ${slider.name}!`);
    }
    victim.fouledAt = {
        x: victimProps.x,
        y: victimProps.y,
    };
    if ((0, exports.isPenalty)(victim)) {
        cardsFactor += 0.3;
    }
    const slowdown = Math.min(0.16, Math.max(0.035, power > 2.9
        ? 0.045 * power
        : 0.032 * power));
    // Recuperación y emoji durante un tiempo limitado.
    const recoveryMs = isSeriousFoul
        ? 5000
        : 3500;
    victim.slowdown = slowdown;
    victim.slowdownUntil =
        Date.now() + recoveryMs;
    victim.canCallFoulUntil =
        Date.now() + 4000;
    setFoulAvatar(victim.id, avatar, victim.slowdownUntil);
    if (isSeriousFoul) {
        (0, message_1.sendMessage)("🚨 ¡FALTA GRAVE! ❌ Te hicieron una entrada fuerte. Mantené X durante los próximos 4 segundos para reclamarla.", victim);
    }
    else {
        (0, message_1.sendMessage)("🩹 ¡FALTA LEVE! Te hicieron falta. Mantené X durante los próximos 4 segundos para reclamarla.", victim);
    }
    slider.foulsMeter +=
        0.7 *
            power *
            cardsFactor *
            (Math.random() * 0.2 + 0.9);
};
// ========================================
// ANUNCIAR TARJETAS
// ========================================
const announceCards = (game) => {
    index_1.players
        .filter((p) => p.team != 0)
        .forEach((p) => {
        if (p.foulsMeter <= p.cardsAnnounced) {
            return;
        }
        const previousCardsAnnounced = p.cardsAnnounced;
        const teamName = p.team == 1 ? "RED" : "BLUE";
        const scores = index_1.room.getScores();
        const matchTime = (0, matchClock_1.getMatchTime)(scores === null || scores === void 0 ? void 0 : scores.time, game.inPlay, game.animation);
        // TARJETA AMARILLA
        if (p.foulsMeter > 1 &&
            p.foulsMeter < 2) {
            index_1.room.setPlayerAvatar(p.id, "🟨");
            (0, message_1.sendMessage)(`🟨 TARJETA AMARILLA | Dura falta de ${p.name} (${teamName}) ⏱️ ${matchTime}`);
        }
        // TARJETA ROJA
        else if (p.foulsMeter >= 2) {
            index_1.room.setPlayerAvatar(p.id, "🟥");
            const secondYellow = previousCardsAnnounced > 1 &&
                previousCardsAnnounced < 2;
            if (secondYellow) {
                (0, message_1.sendMessage)(`🟥 TARJETA ROJA | Segunda amonestación para ${p.name} (${teamName}) — Expulsión ⏱️ ${matchTime}`);
            }
            else {
                (0, message_1.sendMessage)(`🟥 TARJETA ROJA | Plancha asesina de ${p.name} (${teamName}) sin intención de jugar el balón — Expulsión ⏱️ ${matchTime}`);
            }
            index_1.room.setPlayerTeam(p.id, 0);
        }
        p.cardsAnnounced = p.foulsMeter;
    });
};
exports.announceCards = announceCards;
