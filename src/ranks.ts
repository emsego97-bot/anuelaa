/**
 * Rangos y presentación del sistema ELO de Kroleague.
 * Los límites conservan la escala que se había propuesto:
 * Bronce < 1130; Plata 1130-1309; Oro 1310-1439;
 * Diamante 1440-1549; Maestro >= 1550.
 */

export const PLACEMENT_MATCHES = 20;

export interface RankInfo {
  key: "bronze" | "silver" | "gold" | "diamond" | "master";
  name: string;
  emoji: string;
  color: number;
  minElo: number;
  maxElo: number | null;
  /** K-factor: también define el máximo teórico que puede ganar el rango. */
  kFactor: number;
}

export const RANKS: RankInfo[] = [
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
export const getRankByElo = (elo: number): RankInfo => {
  const safeElo = Number.isFinite(elo) ? elo : 1200;
  for (const rank of RANKS) {
    if (safeElo >= rank.minElo && (rank.maxElo === null || safeElo <= rank.maxElo)) {
      return rank;
    }
  }
  return RANKS[0];
};

/** Devuelve null mientras el jugador no haya completado sus 20 partidos. */
export const getPlayerRank = (
  elo: number,
  rankedMatches: number,
): RankInfo | null => {
  if (rankedMatches < PLACEMENT_MATCHES) {
    return null;
  }
  return getRankByElo(elo);
};

/**
 * Los jugadores UNRANKED usan provisionalmente el K-factor de Bronce.
 * Así el máximo teórico durante la clasificación también es +30.
 */
export const getPlayerKFactor = (
  elo: number,
  rankedMatches: number,
): number => {
  if (rankedMatches < PLACEMENT_MATCHES) {
    return RANKS[0].kFactor;
  }
  return getRankByElo(elo).kFactor;
};
