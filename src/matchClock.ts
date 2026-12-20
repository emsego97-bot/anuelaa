/**
 * Reloj central de Kroleague.
 *
 * Usa room.getScores().time como única referencia de tiempo.
 * El tiempo total incluye tanto el juego activo como las interrupciones,
 * para que el chat no quede atrasado respecto del reloj de HaxBall.
 */

const MATCH_DURATION_SECONDS = process.env.DEBUG ? 60 : 300;

let activePlaySeconds = 0;
let stoppageSeconds = 0;
let lastEngineTime: number | null = null;
let previousIntervalWasActive = false;
let clockPaused = true;

// Se fija una sola vez cuando se cumplen los 5 minutos.
let addedTimeSeconds: number | null = null;

const isValidTime = (
  value: number | undefined,
): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0;

const getElapsedSeconds = (): number =>
  activePlaySeconds + stoppageSeconds;

const formatSeconds = (seconds: number): string => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;

  return `${minutes}:${String(remainder).padStart(2, "0")}`;
};

/**
 * Sincroniza el reloj usando el tiempo interno de HaxBall.
 * No supone que cada callback equivale exactamente a 1/60 de segundo.
 */
const syncElapsedTime = (
  engineTimeSeconds?: number,
): void => {
  if (clockPaused || !isValidTime(engineTimeSeconds)) {
    return;
  }

  if (
    lastEngineTime === null ||
    engineTimeSeconds < lastEngineTime
  ) {
    lastEngineTime = engineTimeSeconds;
    return;
  }

  const delta = engineTimeSeconds - lastEngineTime;

  if (delta > 0) {
    if (previousIntervalWasActive) {
      activePlaySeconds += delta;
    } else {
      stoppageSeconds += delta;
    }
  }

  lastEngineTime = engineTimeSeconds;
};

/** Reinicia todos los contadores al comenzar un partido nuevo. */
export const resetMatchClock = (
  engineTimeSeconds?: number,
  inPlay = false,
  animation = false,
): void => {
  activePlaySeconds = 0;
  stoppageSeconds = 0;

  lastEngineTime = isValidTime(engineTimeSeconds)
    ? engineTimeSeconds
    : null;

  previousIntervalWasActive = inPlay && !animation;
  clockPaused = false;
  addedTimeSeconds = null;
};

/** Actualizar en cada onGameTick con room.getScores()?.time. */
export const updateMatchClock = (
  inPlay: boolean,
  animation: boolean,
  engineTimeSeconds?: number,
): void => {
  if (clockPaused) {
    return;
  }

  syncElapsedTime(engineTimeSeconds);
  previousIntervalWasActive = inPlay && !animation;
};

/** Congela el reloj cuando termina el partido. */
export const pauseMatchClock = (): void => {
  clockPaused = true;
};

/**
 * Devuelve el tiempo total transcurrido.
 * Incluye tiempo activo e interrupciones, igual que el reloj interno.
 */
export const getMatchTime = (
  engineTimeSeconds?: number,
  inPlay?: boolean,
  animation?: boolean,
): string => {
  syncElapsedTime(engineTimeSeconds);

  if (
    typeof inPlay === "boolean" &&
    typeof animation === "boolean"
  ) {
    previousIntervalWasActive = inPlay && !animation;
  }

  return formatSeconds(getElapsedSeconds());
};

/** Devuelve cuánto tiempo estuvo detenido el partido. */
export const getStoppageTime = (
  engineTimeSeconds?: number,
  inPlay?: boolean,
  animation?: boolean,
): string => {
  syncElapsedTime(engineTimeSeconds);

  if (
    typeof inPlay === "boolean" &&
    typeof animation === "boolean"
  ) {
    previousIntervalWasActive = inPlay && !animation;
  }

  return formatSeconds(stoppageSeconds);
};

/** Devuelve los segundos exactos de tiempo detenido. */
export const getStoppageSeconds = (): number =>
  stoppageSeconds;

/**
 * Al cumplirse el tiempo reglamentario, fija la adición.
 * Se usa Math.ceil para no quitar una fracción de segundo acumulada.
 */
export const beginAddedTime = (
  engineTimeSeconds?: number,
  inPlay?: boolean,
  animation?: boolean,
): number => {
  syncElapsedTime(engineTimeSeconds);

  if (
    typeof inPlay === "boolean" &&
    typeof animation === "boolean"
  ) {
    previousIntervalWasActive = inPlay && !animation;
  }

  if (addedTimeSeconds === null) {
    addedTimeSeconds = Math.max(
      0,
      Math.ceil(stoppageSeconds),
    );
  }

  return addedTimeSeconds;
};

/** Devuelve la adición fijada para este partido. */
export const getAddedTimeSeconds = (): number =>
  addedTimeSeconds ?? Math.max(0, Math.ceil(stoppageSeconds));

/** Indica si ya se cumplieron los cinco minutos reglamentarios. */
export const isRegulationTimeReached = (): boolean =>
  getElapsedSeconds() >= MATCH_DURATION_SECONDS;

/**
 * Indica si ya se agotaron los segundos adicionales.
 * La adición queda congelada desde el momento en que se anuncia.
 */
export const isAddedTimeExpired = (): boolean => {
  if (addedTimeSeconds === null) {
    return false;
  }

  return (
    getElapsedSeconds() >=
    MATCH_DURATION_SECONDS + addedTimeSeconds
  );
};

/** Compatibilidad con código anterior: indica el fin reglamentario. */
export const isMatchTimeExpired = (): boolean =>
  isRegulationTimeReached();