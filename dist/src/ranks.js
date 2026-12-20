"use strict";
/**
 * Rangos y presentación del sistema ELO de Kroleague.
 * Los límites conservan la escala que se había propuesto:
 * Bronce < 1130; Plata 1130-1309; Oro 1310-1439;
 * Diamante 1440-1549; Maestro >= 1550.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPlayerKFactor = exports.getPlayerRank = exports.getRankByElo = exports.RANKS = exports.PLACEMENT_MATCHES = void 0;
exports.PLACEMENT_MATCHES = 20;
exports.RANKS = [
    {
        key: "bronze",
        name: "Bronce",
        emoji: "🥉",
        color: 0xcd7f32,
        minElo: 0,
        maxElo: 1129,
        kFactor: 30,
    },
    {
        key: "silver",
        name: "Plata",
        emoji: "🥈",
        color: 0xc0c0c0,
        minElo: 1130,
        maxElo: 1309,
        kFactor: 27,
    },
    {
        key: "gold",
        name: "Oro",
        emoji: "🥇",
        color: 0xffd700,
        minElo: 1310,
        maxElo: 1439,
        kFactor: 24,
    },
    {
        key: "diamond",
        name: "Diamante",
        emoji: "💎",
        color: 0x40e0d0,
        minElo: 1440,
        maxElo: 1549,
        kFactor: 21,
    },
    {
        key: "master",
        name: "Maestro",
        emoji: "👑",
        color: 0xb266ff,
        minElo: 1550,
        maxElo: null,
        kFactor: 18,
    },
];
/** Devuelve el rango correspondiente al ELO, independientemente de la clasificación. */
const getRankByElo = (elo) => {
    const safeElo = Number.isFinite(elo) ? elo : 1200;
    for (const rank of exports.RANKS) {
        if (safeElo >= rank.minElo && (rank.maxElo === null || safeElo <= rank.maxElo)) {
            return rank;
        }
    }
    return exports.RANKS[0];
};
exports.getRankByElo = getRankByElo;
/** Devuelve null mientras el jugador no haya completado sus 20 partidos. */
const getPlayerRank = (elo, rankedMatches) => {
    if (rankedMatches < exports.PLACEMENT_MATCHES) {
        return null;
    }
    return (0, exports.getRankByElo)(elo);
};
exports.getPlayerRank = getPlayerRank;
/**
 * Los jugadores UNRANKED usan provisionalmente el K-factor de Bronce.
 * Así el máximo teórico durante la clasificación también es +30.
 */
const getPlayerKFactor = (elo, rankedMatches) => {
    if (rankedMatches < exports.PLACEMENT_MATCHES) {
        return exports.RANKS[0].kFactor;
    }
    return (0, exports.getRankByElo)(elo).kFactor;
};
exports.getPlayerKFactor = getPlayerKFactor;
