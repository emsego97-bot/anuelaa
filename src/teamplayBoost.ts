import { Game } from "..";

// Boost desactivado.
// Se conserva la última referencia al jugador que tocó la pelota
// para no afectar otros sistemas que puedan utilizarla.

export const setBallInvMassAndColor = (
  _game: Game,
  _team?: TeamID,
): void => {
  // No modifica el color ni la física de la pelota.
};

export const teamplayBoost = (
  game: Game,
  p: PlayerObject,
): void => {
  // Conserva el registro del último jugador que tocó la pelota.
  game.lastKick = p;
};

export const resetTeamplayBoost = (game: Game): void => {
  // Conserva el reinicio de estados anteriores.
  game.boostCount = 0;
  game.ballRotation = { x: 0, y: 0, power: 0 };
};