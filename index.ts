import http from 'http'; const server = http.createServer((req, res) => { res.writeHead(200); res.end('OK'); }); const PORT = process.env.PORT || 3000; server.listen(PORT);
import HaxballJS from "haxball.js";

import {
  resetMatchClock,
  updateMatchClock,
  pauseMatchClock,
  getMatchTime,
  getStoppageTime,
  beginAddedTime,
  isRegulationTimeReached,
  isAddedTimeExpired,
} from "./src/matchClock";

import {
  addToGame,
  duringDraft,
  handlePlayerLeaveOrAFK,
  handleRankedMatchEnd,
} from "./src/chooser";

import {
  isCommand,
  handleCommand,
  isPlayerMuted,
  clearMutedPlayer,
} from "./src/command";

import { playerMessage, sendMessage } from "./src/message";

import {
  handleBallOutOfBounds,
  handleBallInPlay,
  clearThrowInBlocks,
  consumeRestartKickBoost,
  cancelRestartKickBoost,
} from "./src/out";

import { checkAllX, rotateBall } from "./src/superpower";
import { handleLastTouch } from "./src/offside";

import {
  checkFoul,
  resetFoulTracking,
  clearFoulTrackingForPlayer,
  getPreferredPlayerAvatar,
} from "./src/foul";

import * as fs from "fs";
import { applySlowdown } from "./src/slowdown";
import initChooser from "./src/chooser";
import { welcomePlayer, initPlayer } from "./src/welcome";
import { initDb } from "./src/db";
import { setBallInvMassAndColor } from "./src/teamplayBoost";
import { applyRotation } from "./src/rotateBall";
import { afk } from "./src/afk";

import * as crypto from "node:crypto";
import config from "./config";

import {
  updatePowerShot,
  handlePowerShotKick,
  resetPowerShot,
  clearPowerShotForPlayer,
} from "./src/powershot";

export const version = "1.3.7 (21/12/2025)";

export interface lastTouch {
  byPlayer: PlayerAugmented;
  x: number;
  y: number;
}

export interface previousTouch {
  byPlayer: PlayerAugmented;
  x: number;
  y: number;
}

export interface holdPlayer {
  id: number;
  auth: string;
  team: TeamID;
}

let gameId = 0;

export class PlayerAugmented {
  id: number;
  name: string;
  auth: string;
  foulsMeter: number;
  cardsAnnounced: number;
  sliding: boolean;
  conn: string;
  activation: number;
  team: 0 | 1 | 2;
  slowdown: number;
  slowdownUntil: number;
  cooldownUntil: number;
  fouledAt: { x: number; y: number };
  canCallFoulUntil: number;
  afk: boolean;
  afkCounter: number;
  elo: number;
  rankedMatches: number;

  constructor(p: PlayerObject & Partial<PlayerAugmented>) {
    this.id = p.id;
    this.name = p.name;
    this.auth = p.auth;
    this.conn = p.conn;
    this.team = p.team;
    this.foulsMeter = p.foulsMeter || 0;
    this.cardsAnnounced = p.cardsAnnounced || 0;
    this.activation = 0;
    this.sliding = false;
    this.slowdown = p.slowdown || 0;
    this.slowdownUntil = p.slowdownUntil || 0;
    this.cooldownUntil = p.cooldownUntil || 0;
    this.canCallFoulUntil = 0;
    this.fouledAt = { x: 0, y: 0 };
    this.afk = false;
    this.afkCounter = 0;
    this.elo = 1200;
    this.rankedMatches = Number(p.rankedMatches ?? 0);
  }

  get position() {
    return room.getPlayer(this.id).position;
  }
}

export class Game {
  id: number;
  inPlay: boolean;
  animation: boolean;
  eventCounter: number;
  lastTouch: lastTouch | null;
  previousTouch: previousTouch | null;
  lastKick: PlayerObject | null;
  ballRotation: { x: number; y: number; power: number };
  positionsDuringPass: PlayerObject[];
  skipOffsideCheck: boolean;
  holdPlayers: holdPlayer[];
  rotateNextKick: boolean;
  boostCount: number;

  constructor() {
    gameId += 1;

    this.id = gameId;
    this.eventCounter = 0;
    this.inPlay = true;
    this.lastTouch = null;
    this.previousTouch = null;
    this.lastKick = null;
    this.animation = false;
    this.ballRotation = { x: 0, y: 0, power: 0 };
    this.positionsDuringPass = [];
    this.skipOffsideCheck = false;

    this.holdPlayers = JSON.parse(
      JSON.stringify(
        players.map((p) => ({
          id: p.id,
          auth: p.auth,
          team: p.team,
        })),
      ),
    );

    this.rotateNextKick = false;
    this.boostCount = 0;
  }

  rotateBall() {
    rotateBall(this);
  }

  handleBallTouch() {
    const ball = room.getDiscProperties(0);

    if (!ball) {
      return;
    }

    for (const p of room.getPlayerList()) {
      const prop = room.getPlayerDiscProperties(p.id);

      if (!prop) {
        continue;
      }

      const dist = Math.sqrt(
        (prop.x - ball.x) ** 2 +
        (prop.y - ball.y) ** 2,
      );

      const isTouching =
        dist < prop.radius + ball.radius + 0.1;

      if (isTouching) {
        const pAug = toAug(p);
        pAug.sliding = false;
        handleLastTouch(this, pAug);
      }

      if (this.lastKick?.team == p.team || !this.inPlay) {
        continue;
      }

      const distPredicted = Math.sqrt(
        (
          prop.x + prop.xspeed * 2 -
          (ball.x + ball.xspeed * 2)
        ) ** 2 +
        (
          prop.y + prop.yspeed * 2 -
          (ball.y + ball.yspeed * 2)
        ) ** 2,
      );

      const isAlmostTouching =
        distPredicted < prop.radius + ball.radius + 5;

      if (isAlmostTouching) {
        this.boostCount = 0;
        this.lastKick = null;
        setBallInvMassAndColor(this);
      }
    }
  }

  handleBallOutOfBounds() {
    handleBallOutOfBounds(this);
  }

  handleBallInPlay() {
    handleBallInPlay(this);
  }

  checkAllX() {
    checkAllX(this);
  }

  checkFoul() {
    checkFoul(this);
  }

  applySlowdown() {
    applySlowdown();
  }
}

export let players: PlayerAugmented[] = [];

export let toAug = (p: PlayerObject) => {
  const found = players.find((pp) => pp.id == p.id);

  if (!found) {
    throw new Error(
      `Lookup for player with id ${p.id} failed. Player is not in the players array: ${JSON.stringify(players)}`,
    );
  }

  return found;
};

export let room: RoomObject;
export let game: Game | null;
export let db: any;

export let adminPass: string =
  crypto.randomBytes(6).toString("hex");

// ========================================
// POSICIONES DE ENTRADA
// ========================================

// Coordenadas del cuarto de cancha de cada equipo.
// Rojo ocupa el sector izquierdo y azul el derecho.
const FIELD_SPAWN_ROWS = [-180, 0, 180];

const positionPlayerInQuarter = (
  playerId: number,
): void => {
  const player = room.getPlayer(playerId);

  if (
    !player ||
    (player.team !== 1 && player.team !== 2)
  ) {
    return;
  }

  const teammates = room
    .getPlayerList()
    .filter((p) => p.team === player.team)
    .sort((a, b) => a.id - b.id);

  const playerIndex = teammates.findIndex(
    (p) => p.id === playerId,
  );

  if (playerIndex < 0) {
    return;
  }

  const column = Math.floor(playerIndex / 3);
  const row = playerIndex % 3;

  const absoluteX = 680 - column * 145;

  const x =
    player.team === 1
      ? -absoluteX
      : absoluteX;

  const y = FIELD_SPAWN_ROWS[row] ?? 0;

  const disc = room.getPlayerDiscProperties(playerId);

  if (!disc) {
    return;
  }

  room.setPlayerDiscProperties(playerId, {
    x,
    y,
    xspeed: 0,
    yspeed: 0,
    xgravity: 0,
    ygravity: 0,
  });
};

// Los suplentes aparecen detrás de su propio arco.
const positionPlayerBehindGoal = (
  playerId: number,
): void => {
  const player = room.getPlayer(playerId);

  if (
    !player ||
    (player.team !== 1 && player.team !== 2)
  ) {
    return;
  }

  const disc = room.getPlayerDiscProperties(playerId);

  if (!disc) {
    return;
  }

  const x =
    player.team === 1
      ? -1270
      : 1270;

  room.setPlayerDiscProperties(playerId, {
    x,
    y: 0,
    xspeed: 0,
    yspeed: 0,
    xgravity: 0,
    ygravity: 0,
  });
};

// Distribuye a los equipos en su cuarto de cancha.
const positionStartingTeams = (): void => {
  room
    .getPlayerList()
    .filter((p) => p.team === 1 || p.team === 2)
    .forEach((p) => {
      positionPlayerInQuarter(p.id);
    });
};

// ========================================
// INICIO DE LA SALA
// ========================================

const roomBuilder = async () => {
  const HBInit = await HaxballJS();

  const args: RoomConfigObject = {
    ...config,
    noPlayer: true,
    geo: { code: "AR", lat: -34.6, lon: -58.4 },
  };

  room = HBInit(args);
  db = await initDb();

  const rsStadium = fs.readFileSync("./maps/rs5.hbs", {
    encoding: "utf8",
    flag: "r",
  });

  room.setCustomStadium(rsStadium);

  // El reloj personalizado controla toda la duración.
  // Se desactiva el límite nativo para permitir jugar la adición.
  room.setTimeLimit(0);
  room.setScoreLimit(0);
  room.setTeamsLock(true);

  let i = 0;

  let matchEnding = false;
  let matchHasStarted = false;

  let addedTimeAnnounced = false;
  let addedTimeSeconds = 0;

  let lastPlayAnnounced = false;
  let lastPlayHasStarted = false;

  // ========================================
  // MARCAR EL COMIENZO REAL DEL PARTIDO
  // ========================================

  const markMatchStarted = (): void => {
    if (matchHasStarted) {
      return;
    }

    matchHasStarted = true;

    const scores = room.getScores();

    // El reloj comienza en el primer saque, no al iniciar la sala.
    resetMatchClock(
      scores?.time,
      game?.inPlay ?? false,
      game?.animation ?? false,
    );
  };

  // ========================================
  // FINALIZACIÓN CENTRALIZADA
  // ========================================

  const finishMatch = async (
    reason: "time" | "goal-difference",
  ): Promise<void> => {
    if (matchEnding) {
      return;
    }

    matchEnding = true;
    pauseMatchClock();

    const scores = room.getScores();

    // Congelar el juego mientras se procesa el resultado.
    room.pauseGame(true);

    if (scores) {
      if (reason === "goal-difference") {
        sendMessage(
          `🏁 Kroleague: partido terminado por diferencia de 4 goles. Resultado final ${scores.red}-${scores.blue}.`,
        );
      } else {
        sendMessage(
          `🏁 Kroleague: FINAL DEL PARTIDO. Resultado ${scores.red}-${scores.blue}. Tiempo oficial: ${getMatchTime()}. Tiempo adicionado: ${addedTimeSeconds} segundos. Tiempo detenido acumulado: ${getStoppageTime()}.`,
        );
      }
    }

    try {
      // Procesar ELO antes de stopGame(), porque onGameStop limpia game.
      if (scores) {
        await handleRankedMatchEnd(scores);
      }
    } catch (error) {
      console.log(
        "Error al finalizar y procesar el ELO:",
        error,
      );
    } finally {
      room.stopGame();

      setTimeout(() => {
        room.startGame();
      }, 4000);
    }
  };

  // ========================================
  // MENSAJE DE GOL Y ASISTENCIA
  // ========================================

  room.onTeamGoal = (team) => {
    markMatchStarted();

    const scores = room.getScores();

    if (!scores) {
      return;
    }

    const scorer = game?.lastTouch?.byPlayer;
    const previous = game?.previousTouch?.byPlayer;

    let goalDescription = "Gol";

    if (scorer && scorer.team === team) {
      const hasAssist =
        previous != null &&
        previous.id !== scorer.id &&
        previous.team === scorer.team;

      goalDescription =
        `Gol de ${scorer.name}` +
        (hasAssist ? ` (Asis: ${previous.name})` : "");
    } else if (scorer) {
      goalDescription = `Gol en contra de ${scorer.name}`;
    }

    const matchTime = getMatchTime(
      scores.time,
      game?.inPlay ?? false,
      game?.animation ?? false,
    );

    sendMessage(
      `🔴 RED ${scores.red} — ${scores.blue} BLUE 🔵 | ${goalDescription} • ⏱️ ${matchTime}`,
    );
  };

  // ========================================
  // CICLO PRINCIPAL DEL JUEGO
  // ========================================

  room.onGameTick = () => {
    if (!game || matchEnding) {
      return;
    }

    try {
      i++;

      // Sincronizar con el tiempo interno de HaxBall.
      const scoresAtTick = room.getScores();

      if (matchHasStarted) {
        updateMatchClock(
          game.inPlay,
          game.animation,
          scoresAtTick?.time,
        );
      }

      // Detección de faltas y contactos.
      game.checkFoul();
      game.handleBallTouch();

      // PowerShot y sistema de X.
      updatePowerShot(game);
      game.checkAllX();

      // Procesamiento periódico original.
      if (i > 6) {
        if (game.inPlay) {
          game.handleBallOutOfBounds();
          game.rotateBall();
        } else {
          game.handleBallInPlay();
        }

        game.applySlowdown();
        afk.onTick();

        i = 0;
      }

      const scores = room.getScores();

      const goalDifference = scores
        ? Math.abs(scores.red - scores.blue)
        : 0;

      // Cierre por diferencia de goles.
      if (goalDifference >= 4) {
        void finishMatch("goal-difference");
        return;
      }

      // ========================================
      // TIEMPO REGLAMENTARIO Y ADICIÓN
      // ========================================

      if (
        matchHasStarted &&
        !addedTimeAnnounced &&
        isRegulationTimeReached()
      ) {
        addedTimeSeconds = beginAddedTime(
          scoresAtTick?.time,
          game.inPlay,
          game.animation,
        );

        addedTimeAnnounced = true;

        if (addedTimeSeconds > 0) {
          sendMessage(
            `⏱️ ¡TIEMPO REGLAMENTARIO CUMPLIDO! Se adicionan ${addedTimeSeconds} segundos.`,
          );
        } else {
          sendMessage(
            "⏱️ ¡TIEMPO REGLAMENTARIO CUMPLIDO! No se registró tiempo detenido para adicionar.",
          );
        }
      }

      // ========================================
      // ÚLTIMA JUGADA
      // ========================================

      if (
        addedTimeAnnounced &&
        !lastPlayAnnounced &&
        isAddedTimeExpired()
      ) {
        lastPlayAnnounced = true;
        lastPlayHasStarted = game.inPlay;

        sendMessage(
          "⏱️ ¡ÚLTIMA JUGADA! El partido terminará cuando finalice esta jugada y la pelota vuelva a estar fuera de juego.",
        );
      }

      if (lastPlayAnnounced) {
        // Si el aviso llegó durante una interrupción,
        // esperar a que comience la siguiente jugada.
        if (game.inPlay) {
          lastPlayHasStarted = true;
        }

        // Terminar cuando esa jugada haya concluido.
        if (!game.inPlay && lastPlayHasStarted) {
          void finishMatch("time");
          return;
        }
      }
    } catch (e) {
      console.log("Error:", e);
    }
  };

  // ========================================
  // ACTIVIDAD DE JUGADORES
  // ========================================

  room.onPlayerActivity = (p) => {
    afk.onActivity(p);
  };

  // ========================================
  // ENTRADA DE JUGADORES
  // ========================================

  room.onPlayerJoin = async (p) => {
    // Guardar el estado antes de esperar la base de datos.
    const enteredDuringMatch = matchHasStarted;

    if (!p.auth) {
      room.kickPlayer(
        p.id,
        "Your auth key is invalid. Change at haxball.com/playerauth",
        false,
      );
      return;
    }

    if (process.env.DEBUG) {
      room.setPlayerAdmin(p.id, true);
    } else {
      if (players.map((pp) => pp.auth).includes(p.auth)) {
        room.kickPlayer(
          p.id,
          "You are already on the server.",
          false,
        );
        return;
      }
    }

    welcomePlayer(room, p);
    room.setPlayerAvatar(p.id, null as any);

    await initPlayer(p);
    addToGame(room, p);

    // Esperar a que HaxBall asigne el equipo y cree el disco.
    setTimeout(() => {
      const currentPlayer = room.getPlayer(p.id);

      if (!currentPlayer || currentPlayer.team === 0) {
        return;
      }

      if (enteredDuringMatch) {
        // Reemplazo durante el partido: detrás del arco.
        positionPlayerBehindGoal(p.id);
      } else {
        // Antes del primer saque: cuarto de cancha.
        positionPlayerInQuarter(p.id);
      }
    }, 150);
  };

  // ========================================
  // SALIDA DE JUGADORES
  // ========================================

  room.onPlayerLeave = async (p) => {
    clearMutedPlayer(p.id);
    clearPowerShotForPlayer(p.id);
    clearFoulTrackingForPlayer(p.id);

    players = players.filter((pp) => p.id != pp.id);

    await handlePlayerLeaveOrAFK();

    if (players.filter((pp) => !pp.afk).length < 1) {
      if (game) {
        game.eventCounter += 1;
      }

      room.stopGame();
      room.startGame();
    }
  };

  // ========================================
  // CHAT Y COMANDOS
  // ========================================

  room.onPlayerChat = (p, msg) => {
    const pp = toAug(p);

    if (
      isPlayerMuted(p.id) &&
      !room.getPlayer(p.id)?.admin
    ) {
      return false;
    }

    if (process.env.DEBUG) {
      if (msg == "a") {
        room.setPlayerDiscProperties(p.id, { x: -10 });
      }
    }

    if (msg == "!debug") {
      console.log(game);
      return false;
    }

    if (isCommand(msg)) {
      handleCommand(pp, msg);
      return false;
    }

    playerMessage(pp, msg);
    return false;
  };

  // ========================================
  // COMIENZO DE PARTIDO
  // ========================================

  room.onGameStart = (_) => {
    matchEnding = false;
    matchHasStarted = false;

    addedTimeAnnounced = false;
    addedTimeSeconds = 0;

    lastPlayAnnounced = false;
    lastPlayHasStarted = false;

    i = 0;

    if (game) {
      cancelRestartKickBoost(game);
    }

    resetPowerShot();
    resetFoulTracking();

    players.forEach((p) => {
      p.slowdownUntil = 0;
      p.foulsMeter = 0;
      p.cardsAnnounced = 0;
      p.activation = 0;
      p.sliding = false;
      p.slowdown = 0;
      p.cooldownUntil = 0;
      p.canCallFoulUntil = 0;
    });

    if (!duringDraft) {
      game = new Game();
    }

    clearThrowInBlocks();

    const initialScores = room.getScores();

    // El reloj queda preparado, pero no empieza a contar
    // hasta que markMatchStarted() detecte el primer saque.
    resetMatchClock(
      initialScores?.time,
      false,
      true,
    );

    room.getPlayerList().forEach((p) => {
      room.setPlayerAvatar(p.id, null as any);
    });

    // Reubicar a todos cuando HaxBall termine de reiniciar posiciones.
    setTimeout(() => {
      if (!game || matchHasStarted) {
        return;
      }

      positionStartingTeams();
    }, 150);
  };

  // ========================================
  // REINICIO DE POSICIONES
  // ========================================

  room.onPositionsReset = () => {
    resetPowerShot();
    clearThrowInBlocks();

    if (game) {
      game.animation = false;

      room.setDiscProperties(0, {
        xspeed: 0,
        yspeed: 0,
        xgravity: 0,
        ygravity: 0,
      });

      game.ballRotation = {
        x: 0,
        y: 0,
        power: 0,
      };
    }
  };

  // ========================================
  // FINALIZAR PARTIDO
  // ========================================

  room.onGameStop = (_) => {
    pauseMatchClock();
    resetPowerShot();

    if (game) {
      cancelRestartKickBoost(game);
      game = null;
    }
  };

  // ========================================
  // CAMBIO DE EQUIPO
  // ========================================

  room.onPlayerTeamChange = (p) => {
    toAug(p).team = p.team;
  };

  // ========================================
  // GOLPE A LA PELOTA
  // ========================================

  room.onPlayerBallKick = (p) => {
    if (!game) {
      return;
    }

    // El primer golpe inicia el reloj del partido.
    markMatchStarted();

    const pp = toAug(p);

    handlePowerShotKick(p, game);
    consumeRestartKickBoost(game);

    applyRotation(game, p);
    handleLastTouch(game, pp);

    if (pp.activation > 27) {
      pp.activation = 0;

      const foulAvatar = getPreferredPlayerAvatar(p.id);

      room.setPlayerAvatar(
        p.id,
        foulAvatar ?? (null as any),
      );
    }
  };

  // ========================================
  // ENLACE DE LA SALA Y CONTRASEÑA ADMIN
  // ========================================

  room.onRoomLink = (url) => {
    console.log(`Room link: ${url}`);
    console.log(`Admin Password: ${adminPass}`);
  };

  initChooser(room);
  room.startGame();
};

roomBuilder();
