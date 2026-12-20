import { room, PlayerAugmented } from "../index";
import { getPlayerRank } from "./ranks";

const UNRANKED_COLOR = 0x666666;

export const sendMessage = (
  msg: string,
  p?: PlayerAugmented | PlayerObject | null,
  color: number = 0xd6cedb,
) => {
  if (p) {
    room.sendAnnouncement(
      `[DM] ${msg}`,
      p.id,
      color,
      "small",
      2,
    );
  } else {
    room.sendAnnouncement(
      `[Server] ${msg}`,
      undefined,
      color,
      "small",
      0,
    );
  }
};

export const playerMessage = async (
  p: PlayerAugmented,
  msg: string,
) => {
  if (p.afk) {
    sendMessage(
      `Estás AFK. Escribí "!back" para volver al juego.`,
      p,
    );
  }

  const card =
    p.cardsAnnounced < 1
      ? ""
      : p.cardsAnnounced < 2
        ? "🟨 "
        : "🟥 ";

  const hasCard = p.cardsAnnounced >= 1;

  const rank = getPlayerRank(
    p.elo,
    p.rankedMatches,
  );

  const displayName = rank
    ? `${p.name} (${rank.name})`
    : `${p.name} (unranked)`;

  // No mostrar el ELO cuando el jugador tiene tarjeta.
  const eloPrefix = rank && !hasCard
    ? `[${p.elo}] `
    : "";

  const color = rank
    ? rank.color
    : UNRANKED_COLOR;

  room.sendAnnouncement(
    `${eloPrefix}${card}${displayName}: ${msg}`,
    undefined,
    color,
    "normal",
    1,
  );
};