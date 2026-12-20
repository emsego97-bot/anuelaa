"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearMutedPlayer = exports.isPlayerMuted = exports.handleCommand = exports.isCommand = void 0;
const message_1 = require("./message");
const index_1 = require("../index");
const chooser_1 = require("./chooser");
const config_1 = __importDefault(require("../config"));
const ranks_1 = require("./ranks");
// ========================================
// PROCESAMIENTO DE COMANDOS
// ========================================
const isCommand = (msg) => msg.trim().startsWith("!");
exports.isCommand = isCommand;
const handleCommand = (p, msg) => {
    var _a;
    const commandText = msg.trim().slice(1);
    const parts = commandText.split(/\s+/);
    const commandName = ((_a = parts.shift()) !== null && _a !== void 0 ? _a : "").toLowerCase();
    const commandArgs = parts;
    if (commands[commandName]) {
        commands[commandName](p, commandArgs);
    }
    else {
        (0, message_1.sendMessage)('Comando desconocido. Escribí "!help" para ver los comandos.', p);
    }
};
exports.handleCommand = handleCommand;
// ========================================
// COMANDOS DISPONIBLES
// ========================================
const commands = {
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
const showElo = (p) => {
    if (p.rankedMatches < ranks_1.PLACEMENT_MATCHES) {
        const remaining = ranks_1.PLACEMENT_MATCHES - p.rankedMatches;
        (0, message_1.sendMessage)(`⚡ ${p.name} | UNRANKED | Partidos restantes: ${remaining}`);
        return;
    }
    const rank = (0, ranks_1.getRankByElo)(p.elo);
    (0, message_1.sendMessage)(`⚡ ${p.name} | ELO: ${p.elo} | Rango: ${rank.emoji} ${rank.name}`);
};
// ========================================
// ADMINISTRADOR
// ========================================
const adminLogin = (p, args) => {
    if (args.length < 1) {
        (0, message_1.sendMessage)("Uso: !admin contraseña", p);
        return;
    }
    if (args[0] === index_1.adminPass) {
        index_1.room.setPlayerAdmin(p.id, true);
        (0, message_1.sendMessage)("Acceso de administrador concedido.", p);
    }
    else {
        (0, message_1.sendMessage)("Contraseña incorrecta.", p);
    }
};
const requireAdmin = (p) => {
    const currentPlayer = index_1.room.getPlayer(p.id);
    if (!(currentPlayer === null || currentPlayer === void 0 ? void 0 : currentPlayer.admin)) {
        (0, message_1.sendMessage)("Este comando es solo para administradores.", p);
        return false;
    }
    return true;
};
// ========================================
// BUSCAR JUGADORES
// ========================================
// Busca el nombre completo, aunque contenga espacios.
const findExactPlayer = (args) => {
    const searchedName = args.join(" ").trim().toLowerCase();
    if (!searchedName) {
        return undefined;
    }
    return index_1.room.getPlayerList().find((player) => player.name.trim().toLowerCase() === searchedName);
};
// Busca el nombre más largo al principio de los argumentos.
// Esto permite usar !report nombre del jugador motivo del reporte.
const findTargetAndConsumed = (args) => {
    for (let length = args.length; length >= 1; length--) {
        const searchedName = args
            .slice(0, length)
            .join(" ")
            .trim()
            .toLowerCase();
        if (!searchedName) {
            continue;
        }
        const target = index_1.room.getPlayerList().find((player) => player.name.trim().toLowerCase() === searchedName);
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
const kickCommand = (p, args) => {
    var _a;
    if (!requireAdmin(p)) {
        return;
    }
    const target = findExactPlayer(args);
    if (!target) {
        (0, message_1.sendMessage)("Uso: !kick nombre", p);
        return;
    }
    if (target.id === p.id) {
        (0, message_1.sendMessage)("No podés expulsarte a vos mismo.", p);
        return;
    }
    if ((_a = index_1.room.getPlayer(target.id)) === null || _a === void 0 ? void 0 : _a.admin) {
        (0, message_1.sendMessage)("No podés expulsar a otro administrador.", p);
        return;
    }
    index_1.room.kickPlayer(target.id, "Expulsado por un administrador de Kroleague.", false);
    (0, message_1.sendMessage)(`${target.name} fue expulsado de Kroleague.`, p);
};
// ========================================
// SISTEMA DE SILENCIOS
// ========================================
const mutedPlayerIds = new Set();
const isPlayerMuted = (id) => mutedPlayerIds.has(id);
exports.isPlayerMuted = isPlayerMuted;
const clearMutedPlayer = (id) => {
    mutedPlayerIds.delete(id);
};
exports.clearMutedPlayer = clearMutedPlayer;
// ========================================
// !MUTE
// Uso: !mute nombre
// Solo administradores.
// ========================================
const muteCommand = (p, args) => {
    var _a;
    if (!requireAdmin(p)) {
        return;
    }
    const target = findExactPlayer(args);
    if (!target) {
        (0, message_1.sendMessage)("Uso: !mute nombre", p);
        return;
    }
    if (target.id === p.id) {
        (0, message_1.sendMessage)("No podés silenciarte a vos mismo.", p);
        return;
    }
    if ((_a = index_1.room.getPlayer(target.id)) === null || _a === void 0 ? void 0 : _a.admin) {
        (0, message_1.sendMessage)("No podés silenciar a otro administrador.", p);
        return;
    }
    if (mutedPlayerIds.has(target.id)) {
        (0, message_1.sendMessage)("Ese jugador ya está silenciado.", p);
        return;
    }
    mutedPlayerIds.add(target.id);
    (0, message_1.sendMessage)(`${target.name} fue silenciado.`, p);
    (0, message_1.sendMessage)("Fuiste silenciado por un administrador.", target);
};
// ========================================
// !UNMUTE
// Uso: !unmute nombre
// Solo administradores.
// ========================================
const unmuteCommand = (p, args) => {
    if (!requireAdmin(p)) {
        return;
    }
    const target = findExactPlayer(args);
    if (!target) {
        (0, message_1.sendMessage)("Uso: !unmute nombre", p);
        return;
    }
    if (!mutedPlayerIds.has(target.id)) {
        (0, message_1.sendMessage)("Ese jugador no está silenciado.", p);
        return;
    }
    mutedPlayerIds.delete(target.id);
    (0, message_1.sendMessage)(`Se quitó el silencio a ${target.name}.`, p);
    (0, message_1.sendMessage)("Ya podés volver a escribir en el chat.", target);
};
// ========================================
// !REPORT
// Uso: !report nombre motivo
// Disponible para todos.
// ========================================
const reportCommand = (p, args) => {
    const match = findTargetAndConsumed(args);
    if (!match) {
        (0, message_1.sendMessage)("Uso: !report nombre motivo", p);
        return;
    }
    const { target, consumed } = match;
    const reason = args.slice(consumed).join(" ").trim();
    if (!reason) {
        (0, message_1.sendMessage)("Tenés que indicar el motivo del reporte.", p);
        return;
    }
    if (target.id === p.id) {
        (0, message_1.sendMessage)("No podés reportarte a vos mismo.", p);
        return;
    }
    const reportText = `[KRL REPORT] ${p.name} reporta a ${target.name}: ${reason}`;
    console.log(reportText);
    const admins = index_1.room
        .getPlayerList()
        .filter((player) => { var _a; return (_a = index_1.room.getPlayer(player.id)) === null || _a === void 0 ? void 0 : _a.admin; });
    if (admins.length === 0) {
        (0, message_1.sendMessage)("Reporte registrado en la consola. No hay administradores conectados.", p);
        return;
    }
    admins.forEach((admin) => {
        (0, message_1.sendMessage)(reportText, admin);
    });
    (0, message_1.sendMessage)("Tu reporte fue enviado a los administradores.", p);
};
// ========================================
// !AFK
// ========================================
const setAfk = (p) => {
    if (p.afk) {
        (0, message_1.sendMessage)("Ya estás marcado como AFK.", p);
        return;
    }
    p.afk = true;
    index_1.room.setPlayerTeam(p.id, 0);
    (0, message_1.sendMessage)("Ahora estás AFK.", p);
    (0, chooser_1.handlePlayerLeaveOrAFK)();
};
// ========================================
// !BACK
// ========================================
const setBack = (p) => {
    if (!p.afk) {
        (0, message_1.sendMessage)("Ya estás jugando.", p);
        return;
    }
    p.afk = false;
    (0, chooser_1.addToGame)(index_1.room, index_1.room.getPlayer(p.id));
    (0, message_1.sendMessage)("Volviste al juego.", p);
};
// ========================================
// !HELP
// ========================================
const showHelp = (p) => {
    (0, message_1.sendMessage)(`${config_1.default.roomName}\nComandos: ${Object.keys(commands)
        .map((command) => "!" + command)
        .join(", ")}`, p);
};
// ========================================
// !BB
// Salir de la sala.
// ========================================
const bb = (p) => {
    index_1.room.kickPlayer(p.id, "¡Hasta luego!", false);
};
