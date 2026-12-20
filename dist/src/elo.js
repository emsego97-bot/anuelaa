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
exports.getRankByElo = exports.placementMatchesRequired = exports.changeElo = void 0;
const __1 = require("..");
const ranks_1 = require("./ranks");
Object.defineProperty(exports, "getRankByElo", { enumerable: true, get: function () { return ranks_1.getRankByElo; } });
// K-factor variable según rango: Bronce 30, Plata 27, Oro 24,
// Diamante 21 y Maestro 18. El máximo posible para Bronce es +30.
const getUpsetProbability = (elo, enemyTeamElo) => 1 / (1 + 10 ** ((elo - enemyTeamElo) / 400));
const getAvgElo = (team) => {
    if (team.length === 0) {
        throw new Error("No hay jugadores de uno de los equipos para calcular el ELO.");
    }
    return team.reduce((sum, player) => sum + player.elo, 0) / team.length;
};
/**
 * Actualiza ELO y suma un partido de clasificación a cada participante válido
 * de game.holdPlayers. winnerTeamId=null representa un empate.
 */
const changeElo = (currentGame, winnerTeamId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const participants = [];
    for (const heldPlayer of currentGame.holdPlayers) {
        if (heldPlayer.team !== 1 && heldPlayer.team !== 2) {
            continue;
        }
        const record = yield __1.db.get(`SELECT elo, ranked_matches AS rankedMatches FROM players WHERE auth=?`, [heldPlayer.auth]);
        // Un jugador sin registro no puede recibir ELO; los demás siguen normalmente.
        if (!record) {
            console.warn(`No se encontró registro ELO para auth ${heldPlayer.auth}.`);
            continue;
        }
        participants.push({
            id: heldPlayer.id,
            auth: heldPlayer.auth,
            team: heldPlayer.team,
            elo: Number((_a = record.elo) !== null && _a !== void 0 ? _a : 1200),
            rankedMatches: Number((_b = record.rankedMatches) !== null && _b !== void 0 ? _b : 0),
        });
    }
    const winners = participants.filter((player) => player.team === winnerTeamId);
    const redTeam = participants.filter((player) => player.team === 1);
    const blueTeam = participants.filter((player) => player.team === 2);
    if (redTeam.length === 0 || blueTeam.length === 0) {
        throw new Error("No se puede procesar el ELO: falta un equipo completo.");
    }
    const redTeamElo = getAvgElo(redTeam);
    const blueTeamElo = getAvgElo(blueTeam);
    const results = participants.map((player) => {
        const enemyTeamElo = player.team === 1 ? blueTeamElo : redTeamElo;
        const upsetProbability = getUpsetProbability(player.elo, enemyTeamElo);
        const kFactor = (0, ranks_1.getPlayerKFactor)(player.elo, player.rankedMatches);
        let outcome;
        let change = 0;
        if (winnerTeamId === null) {
            outcome = "draw";
        }
        else if (player.team === winnerTeamId) {
            outcome = "win";
            change = Math.round(kFactor * upsetProbability);
        }
        else {
            outcome = "loss";
            change = -Math.round(kFactor * (1 - upsetProbability));
        }
        if (!Number.isFinite(change)) {
            throw new Error("El cambio de ELO calculado no es válido.");
        }
        const matchesPlayed = player.rankedMatches + 1;
        const eloAfter = Math.max(0, player.elo + change);
        const actualChange = eloAfter - player.elo;
        return {
            id: player.id,
            auth: player.auth,
            team: player.team,
            change: actualChange,
            eloBefore: player.elo,
            eloAfter,
            matchesPlayed,
            outcome,
            rankBefore: (0, ranks_1.getPlayerRank)(player.elo, player.rankedMatches),
            rankAfter: (0, ranks_1.getPlayerRank)(eloAfter, matchesPlayed),
        };
    });
    // Guardar el ELO y el contador juntos para no dejar un jugador con solo
    // una de las dos modificaciones aplicadas si ocurre un error de SQLite.
    yield __1.db.run("BEGIN TRANSACTION");
    try {
        for (const result of results) {
            yield __1.db.run(`UPDATE players SET elo=?, ranked_matches=? WHERE auth=?`, [result.eloAfter, result.matchesPlayed, result.auth]);
        }
        yield __1.db.run("COMMIT");
    }
    catch (error) {
        try {
            yield __1.db.run("ROLLBACK");
        }
        catch (_c) {
            // Conservamos el error original.
        }
        throw error;
    }
    return results;
});
exports.changeElo = changeElo;
exports.placementMatchesRequired = ranks_1.PLACEMENT_MATCHES;
