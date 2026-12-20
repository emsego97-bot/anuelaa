import { Game, room, PlayerAugmented } from "../index";

// Se conserva el registro del último toque para no afectar
// otros sistemas que puedan utilizar esta información.
export const handleLastTouch = async (
  game: Game,
  p: PlayerAugmented,
) => {
  savePositionsOnTouch(game);

  const ballPos = room.getBallPosition();

  if (!game.lastTouch || p.id !== game.lastTouch.byPlayer.id) {
    game.previousTouch = game.lastTouch;

    game.lastTouch = {
      byPlayer: p,
      x: ballPos.x,
      y: ballPos.y,
    };
  }
};

// Se conserva el registro de posiciones para mantener
// la compatibilidad con el resto del script.
const savePositionsOnTouch = (game: Game) => {
  const positions = room
    .getPlayerList()
    .filter((p) => p.team != 0);

  game.positionsDuringPass = positions;
};