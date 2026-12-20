import { room, players, PlayerAugmented, Game } from "../index";
import { sendMessage } from "./message";
import { freeKick, penalty } from "./out";
import { defaults, mapBounds } from "./settings";
import { sleep } from "./utils";
import { getPreferredPlayerAvatar, isPenalty } from "./foul";

// Tiempo de activación de la barrida.
const SLIDE_HOLD_TICKS = 45;

const slideHoldTicks = new Map<number, number>();
const slideTriggeredDuringHold = new Set<number>();

// Restaurar el avatar normal sin pisar la curita o la X de una falta activa.
const restorePlayerAvatar = (playerId: number): void => {
  const foulAvatar = getPreferredPlayerAvatar(playerId);

  if (foulAvatar) {
    room.setPlayerAvatar(playerId, foulAvatar);
    return;
  }

  room.setPlayerAvatar(playerId, null as any);
};

/**
 * Detectar si Kick está presionado.
 * Usar input cuando la API lo soporte.
 * Mantener damping como alternativa para versiones anteriores.
 */
const isKickPressed = (
  playerId: number,
  damping: number,
): boolean => {
  const roomApi = room as any;

  const playerApi =
    typeof roomApi.getPlayer === "function"
      ? roomApi.getPlayer(playerId)
      : null;

  const kickFlag = roomApi.InputFlags?.kick;

  if (
    typeof playerApi?.input === "number" &&
    typeof kickFlag === "number"
  ) {
    return (playerApi.input & kickFlag) !== 0;
  }

  return damping === defaults.kickingDamping;
};

export const checkAllX = (game: Game) => {
  players
    .filter((p) => p.team != 0)
    .forEach((pp) => {
      const props = room.getPlayerDiscProperties(pp.id);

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

        if (
          Date.now() < pp.canCallFoulUntil &&
          pp.activation > 27 &&
          Math.abs(pp.fouledAt.x) < mapBounds.x
        ) {
          if (!game.inPlay) {
            return;
          }

          sendMessage(`⚽ ${pp.name} reclamó la falta.`);

          // No convertir la misma pulsación en barrida.
          slideHoldTicks.delete(pp.id);
          slideTriggeredDuringHold.add(pp.id);

          if (isPenalty(pp)) {
            penalty(game, pp.team, { ...pp.fouledAt });
            pp.activation = 0;
            pp.canCallFoulUntil = 0;
            return;
          }

          // Pasar también el ID de quien reclama la falta.
          // Así podemos evitar que golpee accidentalmente
          // la pelota cuando aparece en el punto del tiro libre.
          freeKick(
            game,
            pp.team,
            { ...pp.fouledAt },
            pp.id,
          );

          pp.activation = 0;
          pp.canCallFoulUntil = 0;
          return;
        }

        // Durante la recuperación, exigir soltar Kick.
        if (
          pp.slowdown &&
          Date.now() > pp.canCallFoulUntil
        ) {
          pp.activation = 0;
          slideHoldTicks.delete(pp.id);
          slideTriggeredDuringHold.add(pp.id);
          return;
        }

        // Una barrida como máximo por pulsación.
        if (slideTriggeredDuringHold.has(pp.id)) {
          return;
        }

        const heldTicks =
          (slideHoldTicks.get(pp.id) ?? 0) + 1;

        slideHoldTicks.set(pp.id, heldTicks);

        if (heldTicks < SLIDE_HOLD_TICKS) {
          return;
        }

        // Marcar antes de activar la barrida.
        slideHoldTicks.delete(pp.id);
        slideTriggeredDuringHold.add(pp.id);

        if (!game.inPlay) {
          room.setPlayerAvatar(pp.id, "🚫");

          setTimeout(() => {
            restorePlayerAvatar(pp.id);
          }, 200);

          return;
        }

        // Activar inmediatamente sin esperar a soltar Kick.
        void slide(game, pp);
      } else {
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

const slide = async (
  game: Game,
  p: PlayerAugmented,
) => {
  if (p.slowdown) {
    return;
  }

  if (game.animation) {
    restorePlayerAvatar(p.id);
    return;
  }

  const props = room.getPlayerDiscProperties(p.id);

  if (!props) {
    restorePlayerAvatar(p.id);
    return;
  }

  if (p.cooldownUntil > Date.now()) {
    sendMessage(
      `Cooldown: ${Math.ceil(
        (p.cooldownUntil - Date.now()) / 1000,
      )}s`,
      p,
    );

    p.activation = 0;
    room.setPlayerAvatar(p.id, "🚫");

    setTimeout(() => {
      restorePlayerAvatar(p.id);
    }, 200);

    return;
  }

  // Aceleración propia de la barrida. Se conserva.
  room.setPlayerDiscProperties(p.id, {
    xspeed: props.xspeed * 3.4,
    yspeed: props.yspeed * 3.4,
    xgravity: -props.xspeed * 0.026,
    ygravity: -props.yspeed * 0.026,
  });

  // Mostrar el emoji solo durante la barrida.
  room.setPlayerAvatar(p.id, "👟");

  p.cooldownUntil = Date.now() + 23000;

  if (process.env.DEBUG) {
    p.cooldownUntil = Date.now() + 3000;
  }

  p.sliding = true;

  await sleep(900);

  p.sliding = false;
  p.slowdown = 0.13;
  p.slowdownUntil = Date.now() + 1000 * 3;

  // La restauración respeta el emoji de falta si este jugador la recibió.
  restorePlayerAvatar(p.id);
};

export const rotateBall = (game: Game) => {
  if (game.ballRotation.power < 0.02) {
    game.ballRotation.power = 0;

    room.setDiscProperties(0, {
      xgravity: 0,
      ygravity: 0,
    });

    return;
  }

  room.setDiscProperties(0, {
    xgravity:
      0.01 * game.ballRotation.x * game.ballRotation.power,

    ygravity:
      0.01 * game.ballRotation.y * game.ballRotation.power,
  });

  // Reducir progresivamente la rotación de la pelota.
  game.ballRotation.power *= 0.735;
};