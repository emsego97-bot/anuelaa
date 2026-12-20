"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetTeamplayBoost = exports.teamplayBoost = exports.setBallInvMassAndColor = void 0;
// Boost desactivado.
// Se conserva la última referencia al jugador que tocó la pelota
// para no afectar otros sistemas que puedan utilizarla.
const setBallInvMassAndColor = (_game, _team) => {
    // No modifica el color ni la física de la pelota.
};
exports.setBallInvMassAndColor = setBallInvMassAndColor;
const teamplayBoost = (game, p) => {
    // Conserva el registro del último jugador que tocó la pelota.
    game.lastKick = p;
};
exports.teamplayBoost = teamplayBoost;
const resetTeamplayBoost = (game) => {
    // Conserva el reinicio de estados anteriores.
    game.boostCount = 0;
    game.ballRotation = { x: 0, y: 0, power: 0 };
};
exports.resetTeamplayBoost = resetTeamplayBoost;
