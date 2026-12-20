import { db, Game } from "..";
import {
  getPlayerKFactor,
  getRankByElo,
  getPlayerRank,
  PLACEMENT_MATCHES,
  RankInfo,
} from "./ranks";

export type MatchOutcome = "win" | "loss" | "draw";

export interface EloChangeResult {
  id: number;
  auth: string;
  team: TeamID;
  change: number;
  eloBefore: number;
  eloAfter: number;
  matchesPlayed: number;
  outcome: MatchOutcome;
  rankBefore: RankInfo | null;
  rankAfter: RankInfo | null;
}

// K-factor variable según rango: Bronce 30, Plata 27, Oro 24,
// Diamante 21 y Maestro 18. El máximo posible para Bronce es +30.
const getUpsetProbability = (elo: number, enemyTeamElo: number): number =>
  1 / (1 + 10 ** ((elo - enemyTeamElo) / 400));

const getAvgElo = (team: { elo: number }[]): number => {
  if (team.length === 0) {
    throw new Error("No hay jugadores de uno de los equipos para calcular el ELO.");
  }
  return team.reduce((sum, player) => sum + player.elo, 0) / team.length;
};

/**
 * Actualiza ELO y suma un partido de clasificación a cada participante válido
 * de game.holdPlayers. winnerTeamId=null representa un empate.
 */
export const changeElo = async (
  currentGame: Game,
  winnerTeamId: TeamID | null,
): Promise<EloChangeResult[]> => {
  const participants: Array<{
    id: number;
    auth: string;
    team: TeamID;
    elo: number;
    rankedMatches: number;
  }> = [];

  for (const heldPlayer of currentGame.holdPlayers) {
    if (heldPlayer.team !== 1 && heldPlayer.team !== 2) {
      continue;
    }

    const record = await db.get(
      `SELECT elo, ranked_matches AS rankedMatches FROM players WHERE auth=?`,
      [heldPlayer.auth],
    );

    // Un jugador sin registro no puede recibir ELO; los demás siguen normalmente.
    if (!record) {
      console.warn(`No se encontró registro ELO para auth ${heldPlayer.auth}.`);
      continue;
    }

    participants.push({
      id: heldPlayer.id,
      auth: heldPlayer.auth,
      team: heldPlayer.team,
      elo: Number(record.elo ?? 1200),
      rankedMatches: Number(record.rankedMatches ?? 0),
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

  const results: EloChangeResult[] = participants.map((player) => {
    const enemyTeamElo = player.team === 1 ? blueTeamElo : redTeamElo;
    const upsetProbability = getUpsetProbability(player.elo, enemyTeamElo);
    const kFactor = getPlayerKFactor(player.elo, player.rankedMatches);

    let outcome: MatchOutcome;
    let change = 0;

    if (winnerTeamId === null) {
      outcome = "draw";
    } else if (player.team === winnerTeamId) {
      outcome = "win";
      change = Math.round(kFactor * upsetProbability);
    } else {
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
      rankBefore: getPlayerRank(player.elo, player.rankedMatches),
      rankAfter: getPlayerRank(eloAfter, matchesPlayed),
    };
  });

  // Guardar el ELO y el contador juntos para no dejar un jugador con solo
  // una de las dos modificaciones aplicadas si ocurre un error de SQLite.
  await db.run("BEGIN TRANSACTION");
  try {
    for (const result of results) {
      await db.run(
        `UPDATE players SET elo=?, ranked_matches=? WHERE auth=?`,
        [result.eloAfter, result.matchesPlayed, result.auth],
      );
    }
    await db.run("COMMIT");
  } catch (error) {
    try {
      await db.run("ROLLBACK");
    } catch {
      // Conservamos el error original.
    }
    throw error;
  }

  return results;
};

export const placementMatchesRequired = PLACEMENT_MATCHES;

// Se mantiene exportada para poder consultar el rango que corresponde a un ELO.
export { getRankByElo };
