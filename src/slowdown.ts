import { room, toAug } from "../index";
import { getPreferredPlayerAvatar } from "./foul";

export const applySlowdown = () => {
  room
    .getPlayerList()
    .filter((p) => p.team != 0)
    .forEach((p) => {
      const pAug = toAug(p);
      const now = Date.now();

      if (now >= pAug.slowdownUntil) {
        if (pAug.slowdown) {
          pAug.slowdown = 0;

          // No borrar un emoji de falta mientras todavía esté vigente.
          // getPreferredPlayerAvatar también limpia los estados ya vencidos.
          const foulAvatar = getPreferredPlayerAvatar(p.id);
          room.setPlayerAvatar(
            p.id,
            foulAvatar ?? (null as any),
          );

          room.setPlayerDiscProperties(p.id, {
            xgravity: 0,
            ygravity: 0,
          });
        }
        return;
      }

      const props = room.getPlayerDiscProperties(p.id);
      if (!props) {
        return;
      }

      // No comprobar truthiness de xspeed/yspeed: un eje puede ser cero
      // mientras el otro todavía necesita desaceleración.
      room.setPlayerDiscProperties(p.id, {
        xgravity: -props.xspeed * pAug.slowdown,
        ygravity: -props.yspeed * pAug.slowdown,
      });
    });
};