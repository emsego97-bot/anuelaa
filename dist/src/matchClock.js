"use strict";
/**
 * Reloj central de Kroleague sincronizado con el tiempo interno de HaxBall.
 *
 * room.getScores().time es el tiempo transcurrido de la simulación en segundos.
 * Se usa como referencia para no depender de asumir que cada callback llegó
 * exactamente 1/60 de segundo después del anterior.
 *
 * Tiempo efectivo: intervalos en los que inPlay=true y animation=false.
 * Tiempo detenido: los demás intervalos mientras la simulación avanza.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMatchTimeExpired = exports.getStoppageTime = exports.getMatchTime = exports.pauseMatchClock = exports.updateMatchClock = exports.resetMatchClock = void 0;
const MATCH_DURATION_SECONDS = process.env.DEBUG ? 60 : 5 * 60;
let activePlaySeconds = 0;
let stoppageSeconds = 0;
let lastEngineTime = null;
let previousIntervalWasActive = false;
let clockPaused = true;
const isValidTime = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const formatSeconds = (seconds) => {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safeSeconds / 60);
    const remainder = safeSeconds % 60;
    return `${minutes}:${String(remainder).padStart(2, "0")}`;
};
/**
 * Acumula el tiempo transcurrido según el reloj interno de HaxBall.
 * El delta se asigna al estado del intervalo anterior, evitando desfases
 * cuando inPlay cambia entre dos ticks.
 */
const syncElapsedTime = (engineTimeSeconds) => {
    if (clockPaused || !isValidTime(engineTimeSeconds))
        return;
    if (lastEngineTime === null || engineTimeSeconds < lastEngineTime) {
        lastEngineTime = engineTimeSeconds;
        return;
    }
    const delta = engineTimeSeconds - lastEngineTime;
    if (delta > 0) {
        if (previousIntervalWasActive) {
            activePlaySeconds += delta;
        }
        else {
            stoppageSeconds += delta;
        }
    }
    lastEngineTime = engineTimeSeconds;
};
/** Reinicia los contadores al comenzar un partido nuevo. */
const resetMatchClock = (engineTimeSeconds, inPlay = false, animation = false) => {
    activePlaySeconds = 0;
    stoppageSeconds = 0;
    lastEngineTime = isValidTime(engineTimeSeconds) ? engineTimeSeconds : null;
    previousIntervalWasActive = inPlay && !animation;
    clockPaused = false;
};
exports.resetMatchClock = resetMatchClock;
/** Debe llamarse desde onGameTick con room.getScores()?.time. */
const updateMatchClock = (inPlay, animation, engineTimeSeconds) => {
    if (clockPaused)
        return;
    syncElapsedTime(engineTimeSeconds);
    previousIntervalWasActive = inPlay && !animation;
};
exports.updateMatchClock = updateMatchClock;
/** Congela el reloj al terminar o detener el partido. */
const pauseMatchClock = () => {
    clockPaused = true;
};
exports.pauseMatchClock = pauseMatchClock;
/**
 * Devuelve el tiempo efectivo. Se puede pasar el tiempo actual de HaxBall
 * para sincronizarlo inmediatamente antes de crear un mensaje.
 */
const getMatchTime = (engineTimeSeconds, inPlay, animation) => {
    syncElapsedTime(engineTimeSeconds);
    if (typeof inPlay === "boolean" && typeof animation === "boolean") {
        previousIntervalWasActive = inPlay && !animation;
    }
    return formatSeconds(activePlaySeconds);
};
exports.getMatchTime = getMatchTime;
/** Devuelve el tiempo detenido acumulado. */
const getStoppageTime = (engineTimeSeconds, inPlay, animation) => {
    syncElapsedTime(engineTimeSeconds);
    if (typeof inPlay === "boolean" && typeof animation === "boolean") {
        previousIntervalWasActive = inPlay && !animation;
    }
    return formatSeconds(stoppageSeconds);
};
exports.getStoppageTime = getStoppageTime;
/** Indica si ya transcurrieron cinco minutos de tiempo efectivo (o un minuto en DEBUG). */
const isMatchTimeExpired = () => activePlaySeconds >= MATCH_DURATION_SECONDS;
exports.isMatchTimeExpired = isMatchTimeExpired;
