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
exports.playerMessage = exports.sendMessage = void 0;
const index_1 = require("../index");
const ranks_1 = require("./ranks");
const UNRANKED_COLOR = 0x666666;
const sendMessage = (msg, p, color = 0xd6cedb) => {
    if (p) {
        index_1.room.sendAnnouncement(`[DM] ${msg}`, p.id, color, "small", 2);
    }
    else {
        index_1.room.sendAnnouncement(`[Server] ${msg}`, undefined, color, "small", 0);
    }
};
exports.sendMessage = sendMessage;
const playerMessage = (p, msg) => __awaiter(void 0, void 0, void 0, function* () {
    if (p.afk) {
        (0, exports.sendMessage)(`Estás AFK. Escribí "!back" para volver al juego.`, p);
    }
    const card = p.cardsAnnounced < 1
        ? ""
        : p.cardsAnnounced < 2
            ? "🟨 "
            : "🟥 ";
    const hasCard = p.cardsAnnounced >= 1;
    const rank = (0, ranks_1.getPlayerRank)(p.elo, p.rankedMatches);
    const displayName = rank
        ? `${p.name} (${rank.name})`
        : `${p.name} (UNRANKED)`;
    // No mostrar el ELO cuando el jugador tiene tarjeta.
    const eloPrefix = rank && !hasCard
        ? `[${p.elo}] `
        : "";
    const color = rank
        ? rank.color
        : UNRANKED_COLOR;
    index_1.room.sendAnnouncement(`${eloPrefix}${card}${displayName}: ${msg}`, undefined, color, "normal", 1);
});
exports.playerMessage = playerMessage;
