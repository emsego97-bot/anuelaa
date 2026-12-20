import { room, Game, toAug } from "../index";
import {
  mapBounds,
  goals,
  defaults,
  thirdBallId,
  penaltyPoint,
} from "./settings";
import { sleep } from "./utils";
import { announceCards } from "./foul";
import { resetTeamplayBoost } from "./teamplayBoost";

// ========================================
// CONFIGURACIÓN DE LA PELOTA
// ========================================

const BALL_COLOR = 0xA855F7;

// Potencia normal de los saques.
const RESTART_KICK_MASS_BONUS = 1.00;

// El lateral conserva su potencia anterior.
const THROW_IN_KICK_MASS_BONUS = 0.25;

// Tiempo de preparación de la pelota.
const RESTART_BALL_LOCK_MS = 300;

interface RestartKickState {
  eventCounter: number;
  ready: boolean;
}

// Control de potencia temporal.
const restartKickStates = new WeakMap<Game, RestartKickState>();

// ========================================
// RESTAURAR LA FÍSICA NORMAL
// ========================================

const restoreRestartKickBoost = (game: Game): void => {
  const state = restartKickStates.get(game);

  if (!state) {
    return;
  }

  restartKickStates.delete(game);

  room.setDiscProperties(0, {
    invMass: defaults.ballInvMass,
    color: BALL_COLOR,
    cMask: room.CollisionFlags.all,
  });
};

// Se ejecuta al producirse el primer remate.
export const consumeRestartKickBoost = (
  game: Game,
): void => {
  const state = restartKickStates.get(game);

  if (!state || !state.ready) {
    return;
  }

  restoreRestartKickBoost(game);
};

// Se ejecuta si el partido termina antes del primer remate.
export const cancelRestartKickBoost = (
  game: Game,
): void => {
  restoreRestartKickBoost(game);
};

// ========================================
// SEPARAR JUGADORES DEL PUNTO DEL TIRO LIBRE
// ========================================

const clearPlayersAroundFreeKickBall = (
  pos: { x: number; y: number },
  forTeam: TeamID,
  claimantId?: number,
): void => {
  const safeDistance =
    defaults.playerRadius +
    defaults.ballRadius +
    12;

  const minX = -mapBounds.x + defaults.playerRadius;
  const maxX = mapBounds.x - defaults.playerRadius;
  const minY = -mapBounds.y + defaults.playerRadius;
  const maxY = mapBounds.y - defaults.playerRadius;

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      const props = room.getPlayerDiscProperties(p.id);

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

      let targetX = Math.max(
        minX,
        Math.min(maxX, pos.x + nx * safeDistance),
      );

      let targetY = Math.max(
        minY,
        Math.min(maxY, pos.y + ny * safeDistance),
      );

      let finalDistance = Math.hypot(
        targetX - pos.x,
        targetY - pos.y,
      );

      if (finalDistance < safeDistance * 0.85) {
        const verticalDirection =
          p.team === forTeam ? -1 : 1;

        targetX = Math.max(
          minX,
          Math.min(maxX, pos.x),
        );

        targetY = Math.max(
          minY,
          Math.min(
            maxY,
            pos.y + verticalDirection * safeDistance,
          ),
        );

        finalDistance = Math.hypot(
          targetX - pos.x,
          targetY - pos.y,
        );
      }

      if (finalDistance < safeDistance * 0.75) {
        return;
      }

      room.setPlayerDiscProperties(p.id, {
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

// ========================================
// ESPERA DE LOS SAQUES
// ========================================

const blink = async (
  game: Game,
  savedEventCounter: number,
  forTeam: TeamID,
  durationTicks = 140,
) => {
  const blinkStartTick = Math.max(0, durationTicks - 30);

  for (let i = 0; i < durationTicks; i++) {
    if (!room.getScores()) {
      room.setDiscProperties(0, {
        color: BALL_COLOR,
      });
      return;
    }

    if (
      game.inPlay ||
      savedEventCounter != game.eventCounter
    ) {
      room.setDiscProperties(0, {
        color: BALL_COLOR,
      });
      return true;
    }

    // Titilar únicamente durante los últimos 3 segundos.
    if (i >= blinkStartTick) {
      const shouldFlash =
        Math.floor((i - blinkStartTick) / 2) % 2 === 0;

      room.setDiscProperties(0, {
        color: shouldFlash ? 0xFFFFFF : BALL_COLOR,
      });
    }

    await sleep(100);
  }

  // Restaurar siempre el color violeta original.
  room.setDiscProperties(0, {
    color: BALL_COLOR,
  });
};

// ========================================
// DETECTAR LA PELOTA FUERA DEL CAMPO
// ========================================

export const handleBallOutOfBounds = (game: Game) => {
  if (!game.inPlay || game.animation) {
    return;
  }

  const ball = room.getDiscProperties(0);

  if (!ball) {
    return;
  }

  const lastTouchTeamId = game.lastTouch?.byPlayer.team;

  if (
    Math.abs(ball.x) > mapBounds.x &&
    Math.abs(ball.y) > goals.y
  ) {
    if (ball.x < 0) {
      if (lastTouchTeamId == 1) {
        cornerKick(game, 2, ball);
      } else if (lastTouchTeamId == 2) {
        goalKick(game, 1, ball);
      }
    } else {
      if (lastTouchTeamId == 1) {
        goalKick(game, 2, ball);
      } else if (lastTouchTeamId == 2) {
        cornerKick(game, 1, ball);
      }
    }
  } else if (
    Math.abs(ball.y) > mapBounds.y &&
    Math.abs(ball.x) < mapBounds.x
  ) {
    // Lateral: utiliza potencia reducida.
    throwIn(game, lastTouchTeamId == 1 ? 2 : 1, ball);
  }
};

// ========================================
// CÓRNER
// ========================================

const cornerKick = async (
  game: Game,
  forTeam: TeamID,
  pos: { x: number; y: number },
) => {
  announceCards(game);

  game.eventCounter += 1;
  const savedEventCounter = game.eventCounter;

  void throwRealBall(
    game,
    forTeam,
    {
      x: Math.sign(pos.x) * (mapBounds.x - 10),
      y: (mapBounds.y - 20) * Math.sign(pos.y),
    },
    savedEventCounter,
  );

  const blockerId = forTeam == 1 ? 2 : 1;
  const notBlockerId = forTeam == 1 ? 1 : 2;

  room.setDiscProperties(blockerId, {
    x: (mapBounds.x + 60) * Math.sign(pos.x),
    y: (mapBounds.y + 60) * Math.sign(pos.y),
    radius: 420,
  });

  room.setDiscProperties(notBlockerId, {
    x: 500,
    y: 1200,
  });

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        invMass: 1000000,
      });
    });

  game.rotateNextKick = true;

  const r = await blink(
    game,
    savedEventCounter,
    forTeam,
    90,
  );

  if (r) {
    return;
  }

  clearCornerBlocks();
};

// ========================================
// SAQUE DE ARCO
// ========================================

const goalKick = async (
  game: Game,
  forTeam: TeamID,
  pos: { x: number; y: number },
) => {
  announceCards(game);

  game.eventCounter += 1;
  const savedEventCounter = game.eventCounter;

  void throwRealBall(
    game,
    forTeam,
    {
      x: Math.sign(pos.x) * (mapBounds.x - 80),
      y: 0,
    },
    savedEventCounter,
  );

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        invMass: 1000000,
      });

      if (p.team != forTeam) {
        room.setPlayerDiscProperties(p.id, {
          cGroup:
            room.CollisionFlags.red |
            room.CollisionFlags.blue |
            room.CollisionFlags.c0,
        });

        if (
          Math.sign(pos.x) * p.position.x > 830 &&
          p.position.y > -330 &&
          p.position.y < 330
        ) {
          room.setPlayerDiscProperties(p.id, {
            x: Math.sign(pos.x) * 825,
          });
        }
      }
    });

  game.rotateNextKick = true;

  const r = await blink(
    game,
    savedEventCounter,
    forTeam,
    90,
  );

  if (r) {
    return;
  }

  clearGoalKickBlocks();
};

// ========================================
// LATERAL
// ========================================

const throwIn = async (
  game: Game,
  forTeam: TeamID,
  pos: { x: number; y: number },
) => {
  announceCards(game);

  const currentGameId = game.id;

  game.eventCounter += 1;
  game.skipOffsideCheck = true;

  const savedEventCounter = game.eventCounter;

  // IMPORTANTE:
  // El lateral utiliza +0.68 en lugar de +1.00.
  void throwRealBall(
    game,
    forTeam,
    {
      x: pos.x,
      y: Math.sign(pos.y) * mapBounds.y,
    },
    savedEventCounter,
    THROW_IN_KICK_MASS_BONUS,
  );

  if (forTeam == 1) {
    if (pos.y < 0) {
      room.setDiscProperties(17, { x: 1149 });
      room.setDiscProperties(19, { x: -1149 });
    } else {
      room.setDiscProperties(21, { x: 1149 });
      room.setDiscProperties(23, { x: -1149 });
    }
  } else {
    if (pos.y < 0) {
      room.setDiscProperties(19, { x: 1149 });
      room.setDiscProperties(17, { x: -1149 });
    } else {
      room.setDiscProperties(23, { x: 1149 });
      room.setDiscProperties(21, { x: -1149 });
    }
  }

  const throwInBarrierGroup =
    pos.y < 0
      ? room.CollisionFlags.c1
      : room.CollisionFlags.c3;

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      if (!room.getScores()) {
        return;
      }

      room.setPlayerDiscProperties(p.id, {
        invMass: 1000000,
      });

      const defCf =
        p.team == 1
          ? room.CollisionFlags.red
          : room.CollisionFlags.blue;

      if (p.team == forTeam) {
        room.setPlayerDiscProperties(p.id, {
          cGroup: defCf,
        });
      } else {
        room.setPlayerDiscProperties(p.id, {
          cGroup:
            room.CollisionFlags.red |
            room.CollisionFlags.blue |
            throwInBarrierGroup,
        });

        if (p.position.y < -450 && pos.y < 0) {
          room.setPlayerDiscProperties(p.id, {
            y: -440,
          });
        } else if (p.position.y > 450 && pos.y > 0) {
          room.setPlayerDiscProperties(p.id, {
            y: 440,
          });
        }
      }
    });

  const r = await blink(
    game,
    savedEventCounter,
    forTeam,
    90,
  );

  if (r) {
    return;
  }

  if (!room.getScores()) {
    return;
  }

  if (
    game.id != currentGameId ||
    game.eventCounter != savedEventCounter
  ) {
    return;
  }

  const newForTeam = forTeam == 1 ? 2 : 1;

  game.animation = true;

  throwIn(game, newForTeam, pos);
};

// ========================================
// TIRO LIBRE
// ========================================

export const freeKick = async (
  game: Game,
  forTeam: TeamID,
  pos: { x: number; y: number },
  claimantId?: number,
) => {
  announceCards(game);

  room.pauseGame(true);
  room.pauseGame(false);

  game.eventCounter += 1;
  const savedEventCounter = game.eventCounter;

  void throwRealBall(
    game,
    forTeam,
    pos,
    savedEventCounter,
  );

  const blockerId = forTeam == 1 ? 2 : 1;
  const notBlockerId = forTeam == 1 ? 1 : 2;
  const defMoveDirection = forTeam == 1 ? 1 : -1;

  room
    .getPlayerList()
    .filter((p) => p.team != forTeam && p.team != 0)
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        x:
          pos.x +
          defMoveDirection * (Math.random() * 200 + 50),
      });
    });

  room.setDiscProperties(blockerId, {
    ...pos,
    radius: 220,
  });

  room.setDiscProperties(notBlockerId, {
    x: 500,
    y: 1200,
  });

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        invMass: 1000000,
      });
    });

  clearPlayersAroundFreeKickBall(
    pos,
    forTeam,
    claimantId,
  );

  await sleep(100);

  game.rotateNextKick = true;

  const r = await blink(
    game,
    savedEventCounter,
    forTeam,
  );

  if (r) {
    return;
  }

  clearCornerBlocks();
};

// ========================================
// DETECTAR CUANDO LA PELOTA VUELVE AL JUEGO
// ========================================

export const handleBallInPlay = async (game: Game) => {
  if (game.animation) {
    return;
  }

  const props = room.getDiscProperties(0);

  if (!props) {
    return;
  }

  if (
    Math.abs(props.xspeed) > 0.1 ||
    Math.abs(props.yspeed) > 0.1
  ) {
    game.inPlay = true;

    room
      .getPlayerList()
      .forEach((p) =>
        room.setPlayerDiscProperties(p.id, {
          invMass: defaults.invMass,
        }),
      );

    clearThrowInBlocks();
    clearCornerBlocks();
    clearGoalKickBlocks();
  }
};

// ========================================
// LIMPIAR BARRERAS DE LATERAL
// ========================================

export const clearThrowInBlocks = () => {
  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      if (p.team == 1) {
        room.setPlayerDiscProperties(p.id, {
          cGroup: room.CollisionFlags.red,
        });
      } else if (p.team == 2) {
        room.setPlayerDiscProperties(p.id, {
          cGroup: room.CollisionFlags.blue,
        });
      }
    });

  room.setDiscProperties(17, { x: -1149 });
  room.setDiscProperties(19, { x: -1149 });
  room.setDiscProperties(21, { x: -1149 });
  room.setDiscProperties(23, { x: -1149 });
};

// ========================================
// LIMPIAR BLOQUEOS DE CÓRNER
// ========================================

export const clearCornerBlocks = () => {
  room.setDiscProperties(1, {
    x: -400,
    y: 1600,
  });

  room.setDiscProperties(2, {
    x: 400,
    y: 1600,
  });
};

// ========================================
// LIMPIAR BLOQUEOS DE SAQUE DE ARCO
// ========================================

export const clearGoalKickBlocks = () => {
  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      if (p.team == 1) {
        room.setPlayerDiscProperties(p.id, {
          cGroup: room.CollisionFlags.red,
        });
      } else if (p.team == 2) {
        room.setPlayerDiscProperties(p.id, {
          cGroup: room.CollisionFlags.blue,
        });
      }
    });
};

// ========================================
// REUBICAR LA PELOTA
// ========================================

const throwRealBall = async (
  game: Game,
  forTeam: TeamID,
  toPos: { x: number; y: number },
  evCounter: number,
  massBonus: number = RESTART_KICK_MASS_BONUS,
) => {
  if (game.eventCounter != evCounter) {
    return;
  }

  void forTeam;

  // Cancelar cualquier potencia anterior pendiente.
  cancelRestartKickBoost(game);

  game.animation = true;
  game.inPlay = false;

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      toAug(p).activation = 0;
    });

  resetTeamplayBoost(game);
  game.ballRotation.power = 0;

  // Ocultar la pelota auxiliar.
  room.setDiscProperties(thirdBallId, {
    x: 1000,
    y: 860,
    xspeed: 0,
    yspeed: 0,
    xgravity: 0,
    ygravity: 0,
    radius: 0,
    cMask: 0,
    cGroup: room.CollisionFlags.c0,
  });

  const restartState: RestartKickState = {
    eventCounter: evCounter,
    ready: false,
  };

  restartKickStates.set(game, restartState);

  // Colocar la pelota en su posición de saque.
  room.setDiscProperties(0, {
    x: toPos.x,
    y: toPos.y,
    xspeed: 0,
    yspeed: 0,
    xgravity: 0,
    ygravity: 0,
    radius: defaults.ballRadius,
    cMask: 0,
    cGroup:
      room.CollisionFlags.ball |
      room.CollisionFlags.kick |
      room.CollisionFlags.score,
    invMass: defaults.ballInvMass + massBonus,
    color: BALL_COLOR,
  });

  game.animation = false;

  // Esperar antes de habilitar nuevamente los contactos.
  await sleep(RESTART_BALL_LOCK_MS);

  const currentState = restartKickStates.get(game);

  if (
    currentState !== restartState ||
    evCounter != game.eventCounter ||
    game.inPlay ||
    !room.getScores()
  ) {
    if (currentState === restartState) {
      cancelRestartKickBoost(game);
    }

    return;
  }

  restartState.ready = true;

  // Habilitar el primer remate con la potencia correspondiente.
  room.setDiscProperties(0, {
    invMass: defaults.ballInvMass + massBonus,
    cMask: room.CollisionFlags.all,
    color: BALL_COLOR,
  });
};

// ========================================
// PENAL
// ========================================

export const penalty = async (
  game: Game,
  forTeam: TeamID,
  fouledAt: { x: number; y: number },
) => {
  const pos = {
    x: Math.sign(fouledAt.x) * penaltyPoint.x,
    y: penaltyPoint.y,
  };

  announceCards(game);

  const oppTeam = forTeam == 1 ? 2 : 1;

  const shooter = room
    .getPlayerList()
    .filter((p) => p.team == forTeam)[0];

  const gk = room
    .getPlayerList()
    .filter(
      (p) =>
        p.team == oppTeam &&
        toAug(p).foulsMeter < 2,
    )[0];

  game.eventCounter += 1;

  const savedEventCounter = game.eventCounter;

  void throwRealBall(
    game,
    forTeam,
    pos,
    savedEventCounter,
  );

  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        invMass: 1000000,
        xspeed: 0,
        yspeed: 0,
      });
    });

  room.pauseGame(true);
  room.pauseGame(false);

  room
    .getPlayerList()
    .filter(
      (p) =>
        p.team != 0 &&
        p.id != gk?.id &&
        p.id != shooter?.id,
    )
    .forEach((p) => {
      room.setPlayerDiscProperties(p.id, {
        cGroup:
          room.CollisionFlags.red |
          room.CollisionFlags.blue |
          room.CollisionFlags.c0,
      });

      if (
        Math.sign(pos.x) * p.position.x > 830 &&
        p.position.y > -330 &&
        p.position.y < 330
      ) {
        room.setPlayerDiscProperties(p.id, {
          x: Math.sign(pos.x) * 825,
        });
      }
    });

  if (shooter) {
    const shooterOffset = 35;

    room.setPlayerDiscProperties(shooter.id, {
      x: pos.x - Math.sign(pos.x) * shooterOffset,
      y: pos.y,
      xspeed: 0,
      yspeed: 0,
      xgravity: 0,
      ygravity: 0,
    });
  }

  if (gk) {
    const defCf =
      gk.team == 1
        ? room.CollisionFlags.red
        : room.CollisionFlags.blue;

    const toSet = {
      x: (mapBounds.x + 15) * Math.sign(pos.x),
      y: pos.y,
      cGroup: defCf | room.CollisionFlags.c2,
    };

    room.setPlayerDiscProperties(gk.id, toSet);
  }

  await sleep(100);

  game.rotateNextKick = true;

  const r = await blink(
    game,
    savedEventCounter,
    forTeam,
  );

  if (r) {
    return;
  }

  clearGoalKickBlocks();
};