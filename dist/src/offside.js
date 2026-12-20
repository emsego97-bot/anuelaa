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
exports.handleLastTouch = void 0;
const index_1 = require("../index");
// Se conserva el registro del último toque para no afectar
// otros sistemas que puedan utilizar esta información.
const handleLastTouch = (game, p) => __awaiter(void 0, void 0, void 0, function* () {
    savePositionsOnTouch(game);
    const ballPos = index_1.room.getBallPosition();
    if (!game.lastTouch || p.id !== game.lastTouch.byPlayer.id) {
        game.previousTouch = game.lastTouch;
        game.lastTouch = {
            byPlayer: p,
            x: ballPos.x,
            y: ballPos.y,
        };
    }
});
exports.handleLastTouch = handleLastTouch;
// Se conserva el registro de posiciones para mantener
// la compatibilidad con el resto del script.
const savePositionsOnTouch = (game) => {
    const positions = index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0);
    game.positionsDuringPass = positions;
};
