"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearPowerShotForPlayer = exports.resetPowerShot = exports.handlePowerShotKick = exports.updatePowerShot = void 0;
const index_1 = require("../index");
// ========================================
// CONFIGURACIÓN DEL POWERSHOT
// ========================================
const CHARGE_TIME_MS = 1000;
const CONTACT_TOLERANCE = 0.5;
const POWER_MULTIPLIER = 1.80;
const MAX_BALL_SPEED = 10.7;
// ========================================
// ESTADO
// ========================================
let trackedPlayerId = null;
let contactStartedAt = 0;
let powerShotActive = false;
let pendingBoost = null;
// ========================================
// DETECTAR AL JUGADOR QUE LLEVA LA PELOTA
// ========================================
const findBallCarrier = () => {
    const ball = index_1.room.getDiscProperties(0);
    if (!ball || (typeof ball.radius === "number" && ball.radius <= 0)) {
        return null;
    }
    const ballRadius = typeof ball.radius === "number" ? ball.radius : 7.6;
    let closestPlayer = null;
    let closestDistance = Number.POSITIVE_INFINITY;
    for (const player of index_1.room.getPlayerList()) {
        if (player.team === 0)
            continue;
        const disc = index_1.room.getPlayerDiscProperties(player.id);
        if (!disc)
            continue;
        const dx = ball.x - disc.x;
        const dy = ball.y - disc.y;
        const distance = Math.hypot(dx, dy);
        const playerRadius = typeof disc.radius === "number" ? disc.radius : 14;
        const contactDistance = playerRadius + ballRadius + CONTACT_TOLERANCE;
        if (distance <= contactDistance &&
            distance < closestDistance) {
            closestDistance = distance;
            closestPlayer = player;
        }
    }
    return closestPlayer;
};
// ========================================
// APLICAR EL IMPULSO DESPUÉS DEL KICK
// ========================================
const applyPendingBoost = () => {
    if (!pendingBoost)
        return;
    if (pendingBoost.waitTicks > 0) {
        pendingBoost.waitTicks--;
        return;
    }
    const ball = index_1.room.getDiscProperties(0);
    if (!ball) {
        pendingBoost = null;
        return;
    }
    const speed = Math.hypot(ball.xspeed, ball.yspeed);
    // Esperar si HaxBall todavía no registró la velocidad.
    if (!Number.isFinite(speed) || speed <= 0.05) {
        pendingBoost.attempts--;
        if (pendingBoost.attempts <= 0) {
            pendingBoost = null;
        }
        return;
    }
    const boostedSpeed = Math.min(speed * POWER_MULTIPLIER, MAX_BALL_SPEED);
    const factor = boostedSpeed / speed;
    index_1.room.setDiscProperties(0, {
        xspeed: ball.xspeed * factor,
        yspeed: ball.yspeed * factor
    });
    pendingBoost = null;
};
// ========================================
// ACTUALIZAR EL POWERSHOT
// Llamar en cada onGameTick.
// ========================================
const cancelPowerShotState = () => {
    // Avisar solamente si el PowerShot llegó a activarse.
    if (powerShotActive && trackedPlayerId !== null) {
        index_1.room.sendAnnouncement("POWERSHOT cancelado.", trackedPlayerId, 0xD9D9D9, "normal", 1);
    }
    trackedPlayerId = null;
    contactStartedAt = 0;
    powerShotActive = false;
};
const updatePowerShot = (game) => {
    // No permitir PowerShot durante saques o interrupciones.
    if (!game.inPlay || game.animation) {
        cancelPowerShotState();
        pendingBoost = null;
        return;
    }
    // Procesar primero un golpe pendiente.
    applyPendingBoost();
    const carrier = findBallCarrier();
    // Si la pelota se aleja, cancelar.
    if (!carrier) {
        cancelPowerShotState();
        return;
    }
    // Si cambia el jugador que lleva la pelota,
    // cancelar el estado anterior y comenzar una carga nueva.
    if (carrier.id !== trackedPlayerId) {
        cancelPowerShotState();
        trackedPlayerId = carrier.id;
        contactStartedAt = Date.now();
        return;
    }
    // No repetir el aviso mientras siga activado.
    if (powerShotActive) {
        return;
    }
    // Activar después de un segundo de contacto continuo.
    if (Date.now() - contactStartedAt >= CHARGE_TIME_MS) {
        powerShotActive = true;
        index_1.room.sendAnnouncement("POWERSHOT listo...", carrier.id, 0xD9D9D9, "normal", 1);
    }
};
exports.updatePowerShot = updatePowerShot;
// ========================================
// CONSUMIR EL POWERSHOT AL EJECUTAR KICK
// ========================================
const handlePowerShotKick = (player, game) => {
    // Impedir que el PowerShot se use durante una reanudación.
    if (!game.inPlay || game.animation) {
        pendingBoost = null;
        trackedPlayerId = null;
        contactStartedAt = 0;
        powerShotActive = false;
        return;
    }
    // Consumirlo solo si lo tiene activado ese jugador.
    if (powerShotActive &&
        trackedPlayerId === player.id) {
        pendingBoost = {
            playerId: player.id,
            waitTicks: 1,
            attempts: 8
        };
    }
    trackedPlayerId = null;
    contactStartedAt = 0;
    powerShotActive = false;
};
exports.handlePowerShotKick = handlePowerShotKick;
// ========================================
// REINICIAR EL ESTADO
// ========================================
const resetPowerShot = () => {
    trackedPlayerId = null;
    contactStartedAt = 0;
    powerShotActive = false;
    pendingBoost = null;
};
exports.resetPowerShot = resetPowerShot;
// ========================================
// LIMPIAR CUANDO SE VA UN JUGADOR
// ========================================
const clearPowerShotForPlayer = (playerId) => {
    if (trackedPlayerId === playerId) {
        trackedPlayerId = null;
        contactStartedAt = 0;
        powerShotActive = false;
    }
    if ((pendingBoost === null || pendingBoost === void 0 ? void 0 : pendingBoost.playerId) === playerId) {
        pendingBoost = null;
    }
};
exports.clearPowerShotForPlayer = clearPowerShotForPlayer;
