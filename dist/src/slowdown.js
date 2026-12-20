"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applySlowdown = void 0;
const index_1 = require("../index");
const foul_1 = require("./foul");
const applySlowdown = () => {
    index_1.room
        .getPlayerList()
        .filter((p) => p.team != 0)
        .forEach((p) => {
        const pAug = (0, index_1.toAug)(p);
        const now = Date.now();
        if (now >= pAug.slowdownUntil) {
            if (pAug.slowdown) {
                pAug.slowdown = 0;
                // No borrar un emoji de falta mientras todavía esté vigente.
                // getPreferredPlayerAvatar también limpia los estados ya vencidos.
                const foulAvatar = (0, foul_1.getPreferredPlayerAvatar)(p.id);
                index_1.room.setPlayerAvatar(p.id, foulAvatar !== null && foulAvatar !== void 0 ? foulAvatar : null);
                index_1.room.setPlayerDiscProperties(p.id, {
                    xgravity: 0,
                    ygravity: 0,
                });
            }
            return;
        }
        const props = index_1.room.getPlayerDiscProperties(p.id);
        if (!props) {
            return;
        }
        // No comprobar truthiness de xspeed/yspeed: un eje puede ser cero
        // mientras el otro todavía necesita desaceleración.
        index_1.room.setPlayerDiscProperties(p.id, {
            xgravity: -props.xspeed * pAug.slowdown,
            ygravity: -props.yspeed * pAug.slowdown,
        });
    });
};
exports.applySlowdown = applySlowdown;
