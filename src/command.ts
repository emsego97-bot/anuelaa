import { sendMessage } from "./message";
import { room, PlayerAugmented, adminPass } from "../index";
import { addToGame, handlePlayerLeaveOrAFK } from "./chooser";
import config from "../config";
import { getRankByElo, PLACEMENT_MATCHES } from "./ranks";

// ========================================
// PROCESAMIENTO DE COMANDOS
// ========================================

export const isCommand = (msg: string): boolean =>
  msg.trim().startsWith("!");

export const handleCommand = (
  p: PlayerAugmented,
  msg: string,
): void => {
  const commandText = msg.trim().slice(1);
  const parts = commandText.split(/\s+/);
  const commandName = (parts.shift() ?? "").toLowerCase();
  const commandArgs = parts;

  if (commands[commandName]) {
    commands[commandName](p, commandArgs);
  } else {
    sendMessage(
      'Comando desconocido. Escribí "!help" para ver los comandos.',
      p,
    );
  }
};

type commandFunc = (
  p: PlayerAugmented,
  args: string[],
) => void;

// ========================================
// COMANDOS DISPONIBLES
// ========================================

const commands: { [key: string]: commandFunc } = {
  help: (p) => showHelp(p),
  elo: (p) => showElo(p),
  afk: (p) => setAfk(p),
  back: (p) => setBack(p),
  bb: (p) => bb(p),
  admin: (p, args) => adminLogin(p, args),

  kick: (p, args) => kickCommand(p, args),
  mute: (p, args) => muteCommand(p, args),
  unmute: (p, args) => unmuteCommand(p, args),
  report: (p, args) => reportCommand(p, args),
};

// ========================================
// !ELO
// Mensaje público para todos.
// ========================================

const showElo = (p: PlayerAugmented): void => {
  if (p.rankedMatches < PLACEMENT_MATCHES) {
    const remaining = PLACEMENT_MATCHES - p.rankedMatches;

    sendMessage(
      `⚡ ${p.name} | UNRANKED | Partidos restantes: ${remaining}`,
    );

    return;
  }

  const rank = getRankByElo(p.elo);

  sendMessage(
    `⚡ ${p.name} | ELO: ${p.elo} | Rango: ${rank.emoji} ${rank.name}`,
  );
};

// ========================================
// ADMINISTRADOR
// ========================================

const adminLogin = (
  p: PlayerAugmented,
  args: string[],
): void => {
  if (args.length < 1) {
    sendMessage("Uso: !admin contraseña", p);
    return;
  }

  if (args[0] === adminPass) {
    room.setPlayerAdmin(p.id, true);
    sendMessage("Acceso de administrador concedido.", p);
  } else {
    sendMessage("Contraseña incorrecta.", p);
  }
};

const requireAdmin = (p: PlayerAugmented): boolean => {
  const currentPlayer = room.getPlayer(p.id);

  if (!currentPlayer?.admin) {
    sendMessage(
      "Este comando es solo para administradores.",
      p,
    );
    return false;
  }

  return true;
};

// ========================================
// BUSCAR JUGADORES
// ========================================

// Busca el nombre completo, aunque contenga espacios.
const findExactPlayer = (
  args: string[],
): PlayerObject | undefined => {
  const searchedName = args.join(" ").trim().toLowerCase();

  if (!searchedName) {
    return undefined;
  }

  return room.getPlayerList().find(
    (player) =>
      player.name.trim().toLowerCase() === searchedName,
  );
};

// Busca el nombre más largo al principio de los argumentos.
// Esto permite usar !report nombre del jugador motivo del reporte.
const findTargetAndConsumed = (
  args: string[],
): { target: PlayerObject; consumed: number } | null => {
  for (let length = args.length; length >= 1; length--) {
    const searchedName = args
      .slice(0, length)
      .join(" ")
      .trim()
      .toLowerCase();

    if (!searchedName) {
      continue;
    }

    const target = room.getPlayerList().find(
      (player) =>
        player.name.trim().toLowerCase() === searchedName,
    );

    if (target) {
      return { target, consumed: length };
    }
  }

  return null;
};

// ========================================
// !KICK
// Uso: !kick nombre
// Solo administradores.
// ========================================

const kickCommand = (
  p: PlayerAugmented,
  args: string[],
): void => {
  if (!requireAdmin(p)) {
    return;
  }

  const target = findExactPlayer(args);

  if (!target) {
    sendMessage("Uso: !kick nombre", p);
    return;
  }

  if (target.id === p.id) {
    sendMessage(
      "No podés expulsarte a vos mismo.",
      p,
    );
    return;
  }

  if (room.getPlayer(target.id)?.admin) {
    sendMessage(
      "No podés expulsar a otro administrador.",
      p,
    );
    return;
  }

  room.kickPlayer(
    target.id,
    "Expulsado por un administrador de Kroleague.",
    false,
  );

  sendMessage(
    `${target.name} fue expulsado de Kroleague.`,
    p,
  );
};

// ========================================
// SISTEMA DE SILENCIOS
// ========================================

const mutedPlayerIds = new Set<number>();

export const isPlayerMuted = (id: number): boolean =>
  mutedPlayerIds.has(id);

export const clearMutedPlayer = (id: number): void => {
  mutedPlayerIds.delete(id);
};

// ========================================
// !MUTE
// Uso: !mute nombre
// Solo administradores.
// ========================================

const muteCommand = (
  p: PlayerAugmented,
  args: string[],
): void => {
  if (!requireAdmin(p)) {
    return;
  }

  const target = findExactPlayer(args);

  if (!target) {
    sendMessage("Uso: !mute nombre", p);
    return;
  }

  if (target.id === p.id) {
    sendMessage(
      "No podés silenciarte a vos mismo.",
      p,
    );
    return;
  }

  if (room.getPlayer(target.id)?.admin) {
    sendMessage(
      "No podés silenciar a otro administrador.",
      p,
    );
    return;
  }

  if (mutedPlayerIds.has(target.id)) {
    sendMessage(
      "Ese jugador ya está silenciado.",
      p,
    );
    return;
  }

  mutedPlayerIds.add(target.id);

  sendMessage(
    `${target.name} fue silenciado.`,
    p,
  );

  sendMessage(
    "Fuiste silenciado por un administrador.",
    target,
  );
};

// ========================================
// !UNMUTE
// Uso: !unmute nombre
// Solo administradores.
// ========================================

const unmuteCommand = (
  p: PlayerAugmented,
  args: string[],
): void => {
  if (!requireAdmin(p)) {
    return;
  }

  const target = findExactPlayer(args);

  if (!target) {
    sendMessage("Uso: !unmute nombre", p);
    return;
  }

  if (!mutedPlayerIds.has(target.id)) {
    sendMessage(
      "Ese jugador no está silenciado.",
      p,
    );
    return;
  }

  mutedPlayerIds.delete(target.id);

  sendMessage(
    `Se quitó el silencio a ${target.name}.`,
    p,
  );

  sendMessage(
    "Ya podés volver a escribir en el chat.",
    target,
  );
};

// ========================================
// !REPORT
// Uso: !report nombre motivo
// Disponible para todos.
// ========================================

const reportCommand = (
  p: PlayerAugmented,
  args: string[],
): void => {
  const match = findTargetAndConsumed(args);

  if (!match) {
    sendMessage(
      "Uso: !report nombre motivo",
      p,
    );
    return;
  }

  const { target, consumed } = match;
  const reason = args.slice(consumed).join(" ").trim();

  if (!reason) {
    sendMessage(
      "Tenés que indicar el motivo del reporte.",
      p,
    );
    return;
  }

  if (target.id === p.id) {
    sendMessage(
      "No podés reportarte a vos mismo.",
      p,
    );
    return;
  }

  const reportText =
    `[KRL REPORT] ${p.name} reporta a ${target.name}: ${reason}`;

  console.log(reportText);

  const admins = room
    .getPlayerList()
    .filter((player) => room.getPlayer(player.id)?.admin);

  if (admins.length === 0) {
    sendMessage(
      "Reporte registrado en la consola. No hay administradores conectados.",
      p,
    );
    return;
  }

  admins.forEach((admin) => {
    sendMessage(reportText, admin);
  });

  sendMessage(
    "Tu reporte fue enviado a los administradores.",
    p,
  );
};

// ========================================
// !AFK
// ========================================

const setAfk = (p: PlayerAugmented): void => {
  if (p.afk) {
    sendMessage(
      "Ya estás marcado como AFK.",
      p,
    );
    return;
  }

  p.afk = true;
  room.setPlayerTeam(p.id, 0);

  sendMessage("Ahora estás AFK.", p);

  handlePlayerLeaveOrAFK();
};

// ========================================
// !BACK
// ========================================

const setBack = (p: PlayerAugmented): void => {
  if (!p.afk) {
    sendMessage(
      "Ya estás jugando.",
      p,
    );
    return;
  }

  p.afk = false;

  addToGame(room, room.getPlayer(p.id));

  sendMessage("Volviste al juego.", p);
};

// ========================================
// !HELP
// ========================================

const showHelp = (p: PlayerAugmented): void => {
  sendMessage(
    `${config.roomName}\nComandos: ${Object.keys(commands)
      .map((command) => "!" + command)
      .join(", ")}`,
    p,
  );
};

// ========================================
// !BB
// Salir de la sala.
// ========================================

const bb = (p: PlayerAugmented): void => {
  room.kickPlayer(
    p.id,
    "¡Hasta luego!",
    false,
  );
};