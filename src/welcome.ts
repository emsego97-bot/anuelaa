import { sendMessage } from "./message";
import { getOrCreatePlayer } from "./db";
import { db, game, players, PlayerAugmented } from "..";

export const welcomePlayer = (room: RoomObject, p: PlayerObject) => {
  sendMessage(
    `¡Bienvenido a Kroleague (KRL)!\nEscribe "!help" para ver los comandos disponibles.`,
    p,
  );

  sendMessage(
    "• barrida: mantener [x]\n• powershot: posesión continua del balón (1 s).",
    p,
  );
};

export const initPlayer = async (p: PlayerObject) => {
  let newPlayer = new PlayerAugmented(p);
  if (game) {
    const found = game.holdPlayers.find((pp) => pp.auth == p.auth);
    // Si se reconecta durante el mismo partido, conserva su plaza original.
    if (found) {
      newPlayer = new PlayerAugmented({
        ...p,
        foulsMeter: 2,
        cardsAnnounced: 2,
      });
      found.id = p.id;
    } else {
      // Quien entra con el partido iniciado no participa del ELO de ese partido.
      game.holdPlayers.push({ id: p.id, auth: p.auth, team: 0 });
    }
  }

  players.push(newPlayer);
  const readPlayer = await getOrCreatePlayer(p);
  newPlayer.elo = readPlayer.elo;
  newPlayer.rankedMatches = readPlayer.rankedMatches;
  await db.run("UPDATE players SET name=? WHERE auth=?", [p.name, p.auth]);
};
