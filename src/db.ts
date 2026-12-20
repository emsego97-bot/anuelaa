import { AsyncDatabase as Database } from "promised-sqlite3";

export let db: any;

const createTables = async (database: any): Promise<void> => {
  await database.run(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auth TEXT NOT NULL,
      name TEXT,
      elo INTEGER NOT NULL DEFAULT 1200,
      ranked_matches INTEGER NOT NULL DEFAULT 0
    );
  `);

  await database.run(
    `CREATE UNIQUE INDEX IF NOT EXISTS auth ON players(auth)`,
  );

  // Compatibilidad con la base anterior, que todavía no tenía ranked_matches.
  // Todos comienzan con 0 partidos de clasificación.
  try {
    await database.run(
      `ALTER TABLE players ADD COLUMN ranked_matches INTEGER NOT NULL DEFAULT 0`,
    );
  } catch (error) {
    const message = String(error).toLowerCase();

    if (!message.includes("duplicate column name")) {
      throw error;
    }
  }

  await database.run(`
    CREATE TABLE IF NOT EXISTS krl_schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL
    );
  `);

  // Esta migración se ejecuta una sola vez.
  // Conserva el ELO, pero reinicia el contador de clasificación a 0
  // para que todos deban completar sus 20 partidos.
  const placementMigration = await database.get(
    `SELECT version FROM krl_schema_migrations WHERE version=?`,
    [1],
  );

  if (!placementMigration) {
    await database.run("BEGIN TRANSACTION");

    try {
      await database.run(
        `UPDATE players SET ranked_matches=0`,
      );

      await database.run(
        `INSERT INTO krl_schema_migrations(version, name) VALUES (?, ?)`,
        [1, "reset-placement-progress-for-20-match-classification"],
      );

      await database.run("COMMIT");
    } catch (error) {
      try {
        await database.run("ROLLBACK");
      } catch {
        // Mantener el error original.
      }

      throw error;
    }
  }
};

export const initDb = async () => {
  db = await Database.open("db.sqlite");

  await createTables(db);

  console.log("Database ready.");

  return db;
};

export interface ReadPlayer {
  elo: number;
  rankedMatches: number;
}

export const getOrCreatePlayer = async (
  p: { auth: string; name: string },
): Promise<ReadPlayer> => {
  const playerInDb = await db.get(
    `SELECT elo, ranked_matches AS rankedMatches FROM players WHERE auth=?`,
    [p.auth],
  );

  if (!playerInDb) {
    await db.run(
      `INSERT INTO players(auth, name, elo, ranked_matches) VALUES (?, ?, ?, ?)`,
      [p.auth, p.name, 1200, 0],
    );

    return {
      elo: 1200,
      rankedMatches: 0,
    };
  }

  return {
    elo: Number(playerInDb.elo ?? 1200),
    rankedMatches: Number(playerInDb.rankedMatches ?? 0),
  };
};