import { room, Game } from "..";

export const applyRotation = (
  game: Game,
  p: PlayerObject,
) => {
  const props = room.getPlayerDiscProperties(p.id);

  if (!props) {
    return;
  }

  const spMagnitude = Math.hypot(
    props.xspeed ?? 0,
    props.yspeed ?? 0,
  );

  // Evitar divisiones por cero y valores NaN.
  if (
    !Number.isFinite(spMagnitude) ||
    spMagnitude < 0.05
  ) {
    game.ballRotation = {
      x: 0,
      y: 0,
      power: 0,
    };

    room.setDiscProperties(0, {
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