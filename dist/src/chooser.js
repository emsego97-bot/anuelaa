"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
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
exports.addToGame = exports.handleRankedMatchEnd = exports.handlePlayerLeaveOrAFK = exports.changeDuringDraft = exports.duringDraft = void 0;
const __1 = require("..");
const fs = __importStar(require("fs"));
const draft_1 = require("./draft/draft");
const message_1 = require("./message");
const __2 = require("..");
const utils_1 = require("./utils");
const __3 = require("..");
const settings_1 = require("./settings");
const elo_1 = require("./elo");
const ranks_1 = require("./ranks");
/* This manages teams and players depending
 * on being during ranked game or draft phase. */
const maxTeamSize = process.env.DEBUG ? 1 : settings_1.teamSize;
let isRunning = false;
let isRanked = false;
exports.duringDraft = false;
let changeDuringDraft = (m) => (exports.duringDraft = m);
exports.changeDuringDraft = changeDuringDraft;
// Evita que el mismo partido sea procesado dos veces cuando coinciden
// el final por reloj personalizado y el evento onTeamVictory.
const processedRankedGameIds = new Set();
const balanceTeams = () => {
    if (exports.duringDraft || isRanked) {
        return;
    }
    // To be used only during unranked
    if (red().length > blue().length + 1) {
        __1.room.setPlayerTeam(red()[0].id, 2);
    }
    else if (red().length + 1 < blue().length) {
        __1.room.setPlayerTeam(blue()[0].id, 1);
    }
};
const handlePlayerLeaveOrAFK = () => __awaiter(void 0, void 0, void 0, function* () {
    if (__1.players.filter((p) => !p.afk).length < 1) {
        __1.room.stopGame();
        (0, utils_1.sleep)(5000); // this is important to cancel all ongoing animations when match stops
        __1.room.startGame();
    }
    yield (0, utils_1.sleep)(100);
    if (!exports.duringDraft && !isRanked) {
        balanceTeams();
    }
    if (isRanked && !process.env.DEBUG) {
        if ([...red(), ...blue()].length <= 2) {
            isRanked = false;
            (0, message_1.sendMessage)("MODO ENTRENAMIENTO", null, 0xffffff);
        }
    }
});
exports.handlePlayerLeaveOrAFK = handlePlayerLeaveOrAFK;
const announceMatchResult = (result) => {
    const onlinePlayer = __1.players.find((player) => player.auth === result.auth);
    if (!onlinePlayer) {
        return;
    }
    // Mantener el ELO y los partidos sincronizados en memoria para el chat,
    // el draft y el comando !elo.
    onlinePlayer.elo = result.eloAfter;
    onlinePlayer.rankedMatches = result.matchesPlayed;
    if (!__1.room.getPlayer(onlinePlayer.id)) {
        return;
    }
    if (result.matchesPlayed < ranks_1.PLACEMENT_MATCHES) {
        const outcomeText = result.outcome === "win"
            ? "🏆 ¡Victoria!"
            : result.outcome === "loss"
                ? "❌ Derrota."
                : "🤝 ¡Empate!";
        (0, message_1.sendMessage)(`${outcomeText} | UNRANKED | Partidos de clasificación: ${result.matchesPlayed}/${ranks_1.PLACEMENT_MATCHES}.`, onlinePlayer);
        return;
    }
    const rank = result.rankAfter;
    if (!rank) {
        return;
    }
    if (result.matchesPlayed === ranks_1.PLACEMENT_MATCHES) {
        (0, message_1.sendMessage)(`🎉 ¡Clasificación completada! ELO: ${result.eloAfter} | Rango inicial: ${rank.emoji} ${rank.name}.`, onlinePlayer);
        return;
    }
    let outcomeText;
    if (result.outcome === "win") {
        outcomeText = `🏆 ¡Victoria! Ganaste +${result.change} ELO.`;
    }
    else if (result.outcome === "loss") {
        outcomeText = `❌ Derrota. Perdiste ${Math.abs(result.change)} ELO.`;
    }
    else {
        outcomeText = "🤝 ¡Empate! No ganaste ni perdiste ELO.";
    }
    (0, message_1.sendMessage)(`${outcomeText} ELO: ${result.eloAfter} | Rango: ${rank.emoji} ${rank.name}.`, onlinePlayer);
    if (result.rankBefore &&
        result.rankBefore.key !== rank.key) {
        const oldRankIndex = [
            "bronze",
            "silver",
            "gold",
            "diamond",
            "master",
        ].indexOf(result.rankBefore.key);
        const newRankIndex = [
            "bronze",
            "silver",
            "gold",
            "diamond",
            "master",
        ].indexOf(rank.key);
        if (newRankIndex > oldRankIndex) {
            (0, message_1.sendMessage)(`🎉 ¡ASCENSO! Ahora sos ${rank.emoji} ${rank.name}.`, onlinePlayer);
        }
        else {
            (0, message_1.sendMessage)(`📉 Descendiste a ${rank.emoji} ${rank.name}.`, onlinePlayer);
        }
    }
};
/**
 * Procesa un partido Ranked terminado. También contabiliza los empates como
 * partido jugado, pero sin modificar el ELO. Los partidos Unranked de sala
 * quedan fuera del sistema de clasificación.
 */
const handleRankedMatchEnd = (scores) => __awaiter(void 0, void 0, void 0, function* () {
    if (!isRanked || exports.duringDraft || !__2.game) {
        return;
    }
    const finishedGame = __2.game;
    if (processedRankedGameIds.has(finishedGame.id)) {
        return;
    }
    // Marcar antes del primer await para bloquear eventos de finalización simultáneos.
    processedRankedGameIds.add(finishedGame.id);
    const winnerTeamId = scores.red > scores.blue
        ? 1
        : scores.blue > scores.red
            ? 2
            : null;
    try {
        const changes = yield (0, elo_1.changeElo)(finishedGame, winnerTeamId);
        changes.forEach(announceMatchResult);
    }
    catch (error) {
        // Permitir un nuevo intento si el guardado falló.
        processedRankedGameIds.delete(finishedGame.id);
        console.log("Error durante el procesamiento del ELO:", error);
        throw error;
    }
});
exports.handleRankedMatchEnd = handleRankedMatchEnd;
const red = () => __1.room.getPlayerList().filter((p) => p.team == 1);
const blue = () => __1.room.getPlayerList().filter((p) => p.team == 2);
const spec = () => __1.room.getPlayerList().filter((p) => p.team == 0);
const both = () => __1.room
    .getPlayerList()
    .filter((p) => p.team == 1 || p.team == 2);
const ready = () => __1.room.getPlayerList().filter((p) => !(0, __3.toAug)(p).afk);
const addToGame = (room, p) => {
    if (__2.game &&
        isRanked &&
        [...red(), ...blue()].length <= maxTeamSize * 2) {
        return;
    }
    if (__2.game &&
        ((0, __3.toAug)(p).cardsAnnounced >= 2 ||
            (0, __3.toAug)(p).foulsMeter >= 2)) {
        return;
    }
    if (exports.duringDraft) {
        return;
    }
    if (red().length > blue().length) {
        room.setPlayerTeam(p.id, 2);
    }
    else {
        room.setPlayerTeam(p.id, 1);
    }
};
exports.addToGame = addToGame;
const initChooser = (room) => {
    const refill = () => {
        const specs = spec().filter((p) => !(0, __3.toAug)(p).afk);
        for (let i = 0; i < specs.length; i++) {
            const toTeam = i % 2 == 0 ? 1 : 2;
            room.setPlayerTeam(specs[i].id, toTeam);
        }
    };
    const isEnoughPlayers = () => ready().length >= maxTeamSize * 2;
    if (room.getScores()) {
        isRunning = true;
    }
    const _onTeamGoal = room.onTeamGoal;
    room.onTeamGoal = (team) => {
        if (__2.game) {
            __2.game.inPlay = false;
            __2.game.animation = true;
            __2.game.boostCount = 0;
            __2.game.ballRotation.power = 0;
            __2.game.positionsDuringPass = [];
            __1.players.forEach((p) => (p.canCallFoulUntil = 0));
            __2.game.eventCounter += 1;
            if (isRanked && !exports.duringDraft) {
                const evC = __2.game.eventCounter;
                const gameId = __2.game.id;
                const dirKick = team == 1 ? -1 : 1;
                setTimeout(() => {
                    var _a, _b;
                    if (((_a = room.getBallPosition()) === null || _a === void 0 ? void 0 : _a.x) == 0 &&
                        ((_b = room.getBallPosition()) === null || _b === void 0 ? void 0 : _b.y) == 0 &&
                        (__2.game === null || __2.game === void 0 ? void 0 : __2.game.eventCounter) == evC &&
                        (__2.game === null || __2.game === void 0 ? void 0 : __2.game.id) == gameId) {
                        room.setDiscProperties(0, {
                            xspeed: dirKick * 2,
                            yspeed: Math.random(),
                        });
                        (0, message_1.sendMessage)("Ball was not touched for 35 seconds, therefore it is moved automatically.");
                    }
                }, 35000);
            }
        }
        _onTeamGoal(team);
    };
    const _onTeamVictory = room.onTeamVictory;
    room.onTeamVictory = (scores) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if (exports.duringDraft) {
            return;
        }
        if (_onTeamVictory) {
            _onTeamVictory(scores);
        }
        if (isRanked) {
            if (!__2.game) {
                return;
            }
            yield (0, exports.handleRankedMatchEnd)(scores);
        }
        const winTeam = scores.red > scores.blue ? 1 : 2;
        const loseTeam = scores.red > scores.blue ? 2 : 1;
        (0, message_1.sendMessage)("Break time: 10 seconds.");
        yield (0, utils_1.sleep)(10000);
        const winnerIds = room
            .getPlayerList()
            .filter((p) => p.team == winTeam)
            .map((p) => p.id);
        if (ready().length >= maxTeamSize * 2) {
            const rd = ready();
            exports.duringDraft = true;
            room
                .getPlayerList()
                .forEach((p) => room.setPlayerAvatar(p.id, ""));
            const readyAndSorted = rd.sort((a, b) => (0, __3.toAug)(b).elo - (0, __3.toAug)(a).elo);
            const draftResult = yield (0, draft_1.performDraft)(room, readyAndSorted, maxTeamSize, (p) => ((0, __3.toAug)(p).afk = true));
            const rsStadium = fs.readFileSync("./maps/rs5.hbs", {
                encoding: "utf8",
                flag: "r",
            });
            room.setCustomStadium(rsStadium);
            room.getPlayerList().forEach((p) => {
                if (p.team != 0) {
                    room.setPlayerTeam(p.id, 0);
                }
            });
            (_a = draftResult === null || draftResult === void 0 ? void 0 : draftResult.red) === null || _a === void 0 ? void 0 : _a.forEach((p) => room.setPlayerTeam(p.id, 1));
            (_b = draftResult === null || draftResult === void 0 ? void 0 : draftResult.blue) === null || _b === void 0 ? void 0 : _b.forEach((p) => room.setPlayerTeam(p.id, 2));
            exports.duringDraft = false;
            if (((_c = draftResult === null || draftResult === void 0 ? void 0 : draftResult.red) === null || _c === void 0 ? void 0 : _c.length) == maxTeamSize &&
                ((_d = draftResult === null || draftResult === void 0 ? void 0 : draftResult.blue) === null || _d === void 0 ? void 0 : _d.length) == maxTeamSize) {
                isRanked = true;
                (0, message_1.sendMessage)("Ranked game.");
            }
            else {
                isRanked = false;
                (0, message_1.sendMessage)("MODO ENTRENAMIENTO", null, 0xffffff);
                refill();
            }
        }
        else {
            isRanked = false;
            (0, message_1.sendMessage)("MODO ENTRENAMIENTO", null, 0xffffff);
            let i = 0;
            ready().forEach((p) => {
                if (i % 2) {
                    room.setPlayerTeam(p.id, 2);
                }
                else {
                    room.setPlayerTeam(p.id, 1);
                }
                i++;
            });
        }
        room.startGame();
    });
};
exports.default = initChooser;
