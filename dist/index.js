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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminPass = exports.db = exports.game = exports.room = exports.toAug = exports.players = exports.Game = exports.PlayerAugmented = exports.version = void 0;
const haxball_js_1 = __importDefault(require("haxball.js"));
const matchClock_1 = require("./src/matchClock");
const chooser_1 = require("./src/chooser");
const command_1 = require("./src/command");
const message_1 = require("./src/message");
const out_1 = require("./src/out");
const superpower_1 = require("./src/superpower");
const offside_1 = require("./src/offside");
const foul_1 = require("./src/foul");
const fs = __importStar(require("fs"));
const slowdown_1 = require("./src/slowdown");
const chooser_2 = __importDefault(require("./src/chooser"));
const welcome_1 = require("./src/welcome");
const db_1 = require("./src/db");
const teamplayBoost_1 = require("./src/teamplayBoost");
const rotateBall_1 = require("./src/rotateBall");
const afk_1 = require("./src/afk");
const crypto = __importStar(require("node:crypto"));
const config_1 = __importDefault(require("./config"));
const powershot_1 = require("./src/powershot");
exports.version = "1.3.7 (21/12/2025)";
let gameId = 0;
class PlayerAugmented {
    constructor(p) {
        var _a;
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
        this.rankedMatches = Number((_a = p.rankedMatches) !== null && _a !== void 0 ? _a : 0);
    }
    get position() {
        return exports.room.getPlayer(this.id).position;
    }
}
exports.PlayerAugmented = PlayerAugmented;
class Game {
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
        this.holdPlayers = JSON.parse(JSON.stringify(exports.players.map((p) => ({
            id: p.id,
            auth: p.auth,
            team: p.team,
        }))));
        this.rotateNextKick = false;
        this.boostCount = 0;
    }
    rotateBall() {
        (0, superpower_1.rotateBall)(this);
    }
    handleBallTouch() {
        var _a;
        const ball = exports.room.getDiscProperties(0);
        if (!ball) {
            return;
        }
        for (const p of exports.room.getPlayerList()) {
            const prop = exports.room.getPlayerDiscProperties(p.id);
            if (!prop) {
                continue;
            }
            const dist = Math.sqrt((prop.x - ball.x) ** 2 +
                (prop.y - ball.y) ** 2);
            const isTouching = dist < prop.radius + ball.radius + 0.1;
            if (isTouching) {
                const pAug = (0, exports.toAug)(p);
                pAug.sliding = false;
                (0, offside_1.handleLastTouch)(this, pAug);
            }
            // Conservar la lógica original de colisiones.
            if (((_a = this.lastKick) === null || _a === void 0 ? void 0 : _a.team) == p.team || !this.inPlay) {
                continue;
            }
            const distPredicted = Math.sqrt((prop.x + prop.xspeed * 2 -
                (ball.x + ball.xspeed * 2)) ** 2 +
                (prop.y + prop.yspeed * 2 -
                    (ball.y + ball.yspeed * 2)) ** 2);
            const isAlmostTouching = distPredicted < prop.radius + ball.radius + 5;
            if (isAlmostTouching) {
                this.boostCount = 0;
                this.lastKick = null;
                (0, teamplayBoost_1.setBallInvMassAndColor)(this);
            }
        }
    }
    handleBallOutOfBounds() {
        (0, out_1.handleBallOutOfBounds)(this);
    }
    handleBallInPlay() {
        (0, out_1.handleBallInPlay)(this);
    }
    checkAllX() {
        (0, superpower_1.checkAllX)(this);
    }
    checkFoul() {
        (0, foul_1.checkFoul)(this);
    }
    applySlowdown() {
        (0, slowdown_1.applySlowdown)();
    }
}
exports.Game = Game;
exports.players = [];
let toAug = (p) => {
    const found = exports.players.find((pp) => pp.id == p.id);
    if (!found) {
        throw new Error(`Lookup for player with id ${p.id} failed. Player is not in the players array: ${JSON.stringify(exports.players)}`);
    }
    return found;
};
exports.toAug = toAug;
exports.adminPass = crypto.randomBytes(6).toString("hex");
const roomBuilder = () => __awaiter(void 0, void 0, void 0, function* () {
    const HBInit = yield (0, haxball_js_1.default)();
    const args = Object.assign(Object.assign({}, config_1.default), { noPlayer: true });
    exports.room = HBInit(args);
    exports.db = yield (0, db_1.initDb)();
    const rsStadium = fs.readFileSync("./maps/rs5.hbs", {
        encoding: "utf8",
        flag: "r",
    });
    exports.room.setCustomStadium(rsStadium);
    // La duración y el final los controla exclusivamente matchClock.ts.
    exports.room.setTimeLimit(0);
    exports.room.setScoreLimit(0);
    exports.room.setTeamsLock(true);
    let i = 0;
    let matchEnding = false;
    // ========================================
    // MENSAJE DE GOL Y ASISTENCIA
    // ========================================
    exports.room.onTeamGoal = (team) => {
        var _a, _b, _c, _d;
        const scores = exports.room.getScores();
        if (!scores) {
            return;
        }
        const scorer = (_a = exports.game === null || exports.game === void 0 ? void 0 : exports.game.lastTouch) === null || _a === void 0 ? void 0 : _a.byPlayer;
        const previous = (_b = exports.game === null || exports.game === void 0 ? void 0 : exports.game.previousTouch) === null || _b === void 0 ? void 0 : _b.byPlayer;
        let goalDescription = "Gol";
        if (scorer && scorer.team === team) {
            const hasAssist = previous != null &&
                previous.id !== scorer.id &&
                previous.team === scorer.team;
            goalDescription =
                `Gol de ${scorer.name}` +
                    (hasAssist ? ` (Asis: ${previous.name})` : "");
        }
        else if (scorer) {
            goalDescription = `Gol en contra de ${scorer.name}`;
        }
        const matchTime = (0, matchClock_1.getMatchTime)(scores.time, (_c = exports.game === null || exports.game === void 0 ? void 0 : exports.game.inPlay) !== null && _c !== void 0 ? _c : false, (_d = exports.game === null || exports.game === void 0 ? void 0 : exports.game.animation) !== null && _d !== void 0 ? _d : false);
        (0, message_1.sendMessage)(`🔴 RED ${scores.red} — ${scores.blue} BLUE 🔵 | ${goalDescription} • ⏱️ ${matchTime}`);
    };
    // ========================================
    // CICLO PRINCIPAL DEL JUEGO
    // ========================================
    exports.room.onGameTick = () => {
        if (!exports.game) {
            return;
        }
        try {
            i++;
            const scoresAtTick = exports.room.getScores();
            if (!matchEnding) {
                (0, matchClock_1.updateMatchClock)(exports.game.inPlay, exports.game.animation, scoresAtTick === null || scoresAtTick === void 0 ? void 0 : scoresAtTick.time);
            }
            exports.game.checkFoul();
            exports.game.handleBallTouch();
            const scores = exports.room.getScores();
            const goalDifference = scores
                ? Math.abs(scores.red - scores.blue)
                : 0;
            const timeExpired = (0, matchClock_1.isMatchTimeExpired)();
            const goalDifferenceReached = goalDifference >= 4;
            if (!matchEnding &&
                (timeExpired || goalDifferenceReached)) {
                matchEnding = true;
                (0, matchClock_1.pauseMatchClock)();
                if (scores) {
                    if (goalDifferenceReached) {
                        (0, message_1.sendMessage)(`Kroleague: partido terminado por diferencia de 4 goles. Resultado final ${scores.red}-${scores.blue}. Tiempo efectivo: ${(0, matchClock_1.getMatchTime)()}.`);
                    }
                    else {
                        (0, message_1.sendMessage)(`Kroleague: tiempo cumplido. Resultado final ${scores.red}-${scores.blue}. Tiempo efectivo: ${(0, matchClock_1.getMatchTime)()}. Tiempo detenido acumulado: ${(0, matchClock_1.getStoppageTime)()}.`);
                    }
                }
                const finishAndRestart = () => __awaiter(void 0, void 0, void 0, function* () {
                    try {
                        if (scores) {
                            yield (0, chooser_1.handleRankedMatchEnd)(scores);
                        }
                    }
                    catch (error) {
                        console.log("Error al finalizar y procesar el ELO:", error);
                    }
                    finally {
                        exports.room.stopGame();
                        setTimeout(() => {
                            exports.room.startGame();
                        }, 4000);
                    }
                });
                void finishAndRestart();
                return;
            }
            // PowerShot individual.
            (0, powershot_1.updatePowerShot)(exports.game);
            exports.game.checkAllX();
            if (i > 6) {
                if (exports.game.inPlay) {
                    exports.game.handleBallOutOfBounds();
                    exports.game.rotateBall();
                }
                else {
                    exports.game.handleBallInPlay();
                }
                exports.game.applySlowdown();
                afk_1.afk.onTick();
                i = 0;
            }
        }
        catch (e) {
            console.log("Error:", e);
        }
    };
    exports.room.onPlayerActivity = (p) => {
        afk_1.afk.onActivity(p);
    };
    // ========================================
    // ENTRADA DE JUGADORES
    // ========================================
    exports.room.onPlayerJoin = (p) => __awaiter(void 0, void 0, void 0, function* () {
        if (!p.auth) {
            exports.room.kickPlayer(p.id, "Your auth key is invalid. Change at haxball.com/playerauth", false);
            return;
        }
        if (process.env.DEBUG) {
            exports.room.setPlayerAdmin(p.id, true);
        }
        else {
            if (exports.players.map((pp) => pp.auth).includes(p.auth)) {
                exports.room.kickPlayer(p.id, "You are already on the server.", false);
                return;
            }
        }
        (0, welcome_1.welcomePlayer)(exports.room, p);
        exports.room.setPlayerAvatar(p.id, null);
        yield (0, welcome_1.initPlayer)(p);
        (0, chooser_1.addToGame)(exports.room, p);
    });
    // ========================================
    // SALIDA DE JUGADORES
    // ========================================
    exports.room.onPlayerLeave = (p) => __awaiter(void 0, void 0, void 0, function* () {
        (0, command_1.clearMutedPlayer)(p.id);
        (0, powershot_1.clearPowerShotForPlayer)(p.id);
        (0, foul_1.clearFoulTrackingForPlayer)(p.id);
        exports.players = exports.players.filter((pp) => p.id != pp.id);
        yield (0, chooser_1.handlePlayerLeaveOrAFK)();
        if (exports.players.filter((pp) => !pp.afk).length < 1) {
            if (exports.game) {
                exports.game.eventCounter += 1;
            }
            exports.room.stopGame();
            exports.room.startGame();
        }
    });
    // ========================================
    // CHAT Y COMANDOS
    // ========================================
    exports.room.onPlayerChat = (p, msg) => {
        var _a;
        const pp = (0, exports.toAug)(p);
        if ((0, command_1.isPlayerMuted)(p.id) && !((_a = exports.room.getPlayer(p.id)) === null || _a === void 0 ? void 0 : _a.admin)) {
            return false;
        }
        if (process.env.DEBUG) {
            if (msg == "a") {
                exports.room.setPlayerDiscProperties(p.id, { x: -10 });
            }
        }
        if (msg == "!debug") {
            console.log(exports.game);
            return false;
        }
        if ((0, command_1.isCommand)(msg)) {
            (0, command_1.handleCommand)(pp, msg);
            return false;
        }
        (0, message_1.playerMessage)(pp, msg);
        return false;
    };
    // ========================================
    // COMIENZO DE PARTIDO
    // ========================================
    exports.room.onGameStart = (_) => {
        var _a, _b;
        matchEnding = false;
        (0, powershot_1.resetPowerShot)();
        (0, foul_1.resetFoulTracking)();
        if (exports.game) {
            (0, out_1.cancelRestartKickBoost)(exports.game);
        }
        exports.players.forEach((p) => {
            p.slowdownUntil = 0;
            p.foulsMeter = 0;
            p.cardsAnnounced = 0;
            p.activation = 0;
            p.sliding = false;
            p.slowdown = 0;
            p.cooldownUntil = 0;
            p.canCallFoulUntil = 0;
        });
        if (!chooser_1.duringDraft) {
            exports.game = new Game();
        }
        (0, out_1.clearThrowInBlocks)();
        const initialScores = exports.room.getScores();
        (0, matchClock_1.resetMatchClock)(initialScores === null || initialScores === void 0 ? void 0 : initialScores.time, (_a = exports.game === null || exports.game === void 0 ? void 0 : exports.game.inPlay) !== null && _a !== void 0 ? _a : false, (_b = exports.game === null || exports.game === void 0 ? void 0 : exports.game.animation) !== null && _b !== void 0 ? _b : false);
        exports.room.getPlayerList().forEach((p) => {
            exports.room.setPlayerAvatar(p.id, null);
        });
    };
    // ========================================
    // REINICIO DE POSICIONES
    // ========================================
    exports.room.onPositionsReset = () => {
        (0, powershot_1.resetPowerShot)();
        (0, out_1.clearThrowInBlocks)();
        if (exports.game) {
            exports.game.animation = false;
            exports.room.setDiscProperties(0, {
                xspeed: 0,
                yspeed: 0,
                xgravity: 0,
                ygravity: 0,
            });
            exports.game.ballRotation = { x: 0, y: 0, power: 0 };
        }
    };
    // ========================================
    // FINALIZAR PARTIDO
    // ========================================
    exports.room.onGameStop = (_) => {
        (0, matchClock_1.pauseMatchClock)();
        (0, powershot_1.resetPowerShot)();
        if (exports.game) {
            // Restaurar cualquier potencia de saque que haya quedado pendiente.
            (0, out_1.cancelRestartKickBoost)(exports.game);
            exports.game = null;
        }
    };
    // ========================================
    // CAMBIO DE EQUIPO
    // ========================================
    exports.room.onPlayerTeamChange = (p) => {
        if (process.env.DEBUG) {
            //room.setPlayerDiscProperties(p.id, { x: -10, y: 0 });
        }
        (0, exports.toAug)(p).team = p.team;
    };
    // ========================================
    // GOLPE A LA PELOTA
    // ========================================
    exports.room.onPlayerBallKick = (p) => {
        if (exports.game) {
            const pp = (0, exports.toAug)(p);
            (0, powershot_1.handlePowerShotKick)(p, exports.game);
            // Al primer remate de la reanudación,
            // restaurar la masa inversa normal.
            (0, out_1.consumeRestartKickBoost)(exports.game);
            (0, rotateBall_1.applyRotation)(exports.game, p);
            (0, offside_1.handleLastTouch)(exports.game, pp);
            if (pp.activation > 27) {
                pp.activation = 0;
                const foulAvatar = (0, foul_1.getPreferredPlayerAvatar)(p.id);
                exports.room.setPlayerAvatar(p.id, foulAvatar !== null && foulAvatar !== void 0 ? foulAvatar : null);
            }
        }
    };
    // ========================================
    // ENLACE DE LA SALA Y CONTRASEÑA ADMIN
    // ========================================
    exports.room.onRoomLink = (url) => {
        console.log(`Room link: ${url}`);
        console.log(`Admin Password: ${exports.adminPass}`);
    };
    (0, chooser_2.default)(exports.room);
    exports.room.startGame();
});
roomBuilder();
