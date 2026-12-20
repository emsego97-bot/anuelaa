"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyRotation = void 0;
const __1 = require("..");
const applyRotation = (game, p) => {
    var _a, _b;
    const props = __1.room.getPlayerDiscProperties(p.id);
    if (!props) {
        return;
    }
    const spMagnitude = Math.hypot((_a = props.xspeed) !== null && _a !== void 0 ? _a : 0, (_b = props.yspeed) !== null && _b !== void 0 ? _b : 0);
    // Evitar divisiones por cero y valores NaN.
    if (!Number.isFinite(spMagnitude) ||
        spMagnitude < 0.05) {
        game.ballRotation = {
            x: 0,
            y: 0,
            power: 0,
        };
        __1.room.setDiscProperties(0, {
            xgravity: 0,
            ygravity: 0,
        });
        // No consumir rotateNextKick:
        // se conserva para el siguiente remate válido.
        return;
    }
    const vecXsp = props.xspeed / spMagnitude;
    const vecYsp = props.yspeed / spMagnitude;
    game.ballRotation = {
        x: -vecXsp,
        y: -vecYsp,
        power: spMagnitude ** 0.5 * 4,
    };
    if (game.rotateNextKick) {
        game.ballRotation = {
            x: -vecXsp,
            y: -vecYsp,
            power: spMagnitude ** 0.5 * 11,
        };
    }
    game.rotateNextKick = false;
};
exports.applyRotation = applyRotation;
