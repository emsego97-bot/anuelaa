import type { Game } from "../index";
import { room } from "../index";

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

let trackedPlayerId: number | null = null;
let contactStartedAt = 0;
let powerShotActive = false;

let pendingBoost: {
  playerId: number;
  waitTicks: number;
  attempts: number;
} | null = null;

// ========================================
// DETECTAR AL JUGADOR QUE LLEVA LA PELOTA
// ========================================

const findBallCarrier = (): PlayerObject | null => {
  const ball = room.getDiscProperties(0);

  if (!ball || (typeof ball.radius === "number" && ball.radius <= 0)) {
    return null;
  }

  const ballRadius =
    typeof ball.radius === "number" ? ball.radius : 7.6;

  let closestPlayer: PlayerObject | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const player of room.getPlayerList()) {
    if (player.team === 0) continue;

    const disc = room.getPlayerDiscProperties(player.id);
    if (!disc) continue;

    const dx = ball.x - disc.x;
    const dy = ball.y - disc.y;
    const distance = Math.hypot(dx, dy);

    const playerRadius =
      typeof disc.radius === "number" ? disc.radius : 14;

    const contactDistance =
      playerRadius + ballRadius + CONTACT_TOLERANCE;

    if (
      distance <= contactDistance &&
      distance < closestDistance
    ) {
      closestDistance = distance;
      closestPlayer = player;
    }
  }

  return closestPlayer;
};

// ========================================
// APLICAR EL IMPULSO DESPUÉS DEL KICK
// ========================================

const applyPendingBoost = (): void => {
  if (!pendingBoost) return;

  if (pendingBoost.waitTicks > 0) {
    pendingBoost.waitTicks--;
    return;
  }

  const ball = room.getDiscProperties(0);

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

  const boostedSpeed = Math.min(
    speed * POWER_MULTIPLIER,
    MAX_BALL_SPEED
  );

  const factor = boostedSpeed / speed;

  room.setDiscProperties(0, {
    xspeed: ball.xspeed * factor,
    yspeed: ball.yspeed * factor
  });

  pendingBoost = null;
};

// ========================================
// ACTUALIZAR EL POWERSHOT
// Llamar en cada onGameTick.
// ========================================



const cancelPowerShotState = (): void => {
  // Avisar solamente si el PowerShot llegó a activarse.
  if (powerShotActive && trackedPlayerId !== null) {
    room.sendAnnouncement(
      "POWERSHOT cancelado.",
      trackedPlayerId,
      0xD9D9D9,
      "normal",
      1,
    );
  }

  trackedPlayerId = null;
  contactStartedAt = 0;
  powerShotActive = false;
};

export const updatePowerShot = (game: Game): void => {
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

    room.sendAnnouncement(
      "POWERSHOT listo...",
      carrier.id,
      0xD9D9D9,
      "normal",
      1,
    );
  }
};

// ========================================
// CONSUMIR EL POWERSHOT AL EJECUTAR KICK
// ========================================


export const handlePowerShotKick = (
  player: PlayerObject,
  game: Game,
): void => {
  // Impedir que el PowerShot se use durante una reanudación.
  if (!game.inPlay || game.animation) {
    pendingBoost = null;
    trackedPlayerId = null;
    contactStartedAt = 0;
    powerShotActive = false;
    return;
  }

  // Consumirlo solo si lo tiene activado ese jugador.
  if (
    powerShotActive &&
    trackedPlayerId === player.id
  ) {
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

// ========================================
// REINICIAR EL ESTADO
// ========================================

export const resetPowerShot = (): void => {
  trackedPlayerId = null;
  contactStartedAt = 0;
  powerShotActive = false;
  pendingBoost = null;
};

// ========================================
// LIMPIAR CUANDO SE VA UN JUGADOR
// ========================================

export const clearPowerShotForPlayer = (
  playerId: number
): void => {
  if (trackedPlayerId === playerId) {
    trackedPlayerId = null;
    contactStartedAt = 0;
    powerShotActive = false;
  }

  if (pendingBoost?.playerId === playerId) {
    pendingBoost = null;
  }
};