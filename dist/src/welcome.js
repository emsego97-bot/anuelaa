"use strict";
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
exports.initPlayer = exports.welcomePlayer = void 0;
const message_1 = require("./message");
const db_1 = require("./db");
const __1 = require("..");
const welcomePlayer = (room, p) => {
    (0, message_1.sendMessage)(`¡Bienvenido a Kroleague (KRL)!\nEscribe "!help" para ver los comandos disponibles.`, p);
    (0, message_1.sendMessage)("• barrida: mantener [x]\n• powershot: posesión continua del balón (1 s).", p);
};
exports.welcomePlayer = welcomePlayer;
const initPlayer = (p) => __awaiter(void 0, void 0, void 0, function* () {
    let newPlayer = new __1.PlayerAugmented(p);
    if (__1.game) {
        const found = __1.game.holdPlayers.find((pp) => pp.auth == p.auth);
        // Si se reconecta durante el mismo partido, conserva su plaza original.
        if (found) {
            newPlayer = new __1.PlayerAugmented(Object.assign(Object.assign({}, p), { foulsMeter: 2, cardsAnnounced: 2 }));
            found.id = p.id;
        }
        else {
            // Quien entra con el partido iniciado no participa del ELO de ese partido.
            __1.game.holdPlayers.push({ id: p.id, auth: p.auth, team: 0 });
        }
    }
    __1.players.push(newPlayer);
    const readPlayer = yield (0, db_1.getOrCreatePlayer)(p);
    newPlayer.elo = readPlayer.elo;
    newPlayer.rankedMatches = readPlayer.rankedMatches;
    yield __1.db.run("UPDATE players SET name=? WHERE auth=?", [p.name, p.auth]);
});
exports.initPlayer = initPlayer;
