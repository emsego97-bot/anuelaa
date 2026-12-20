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
exports.getOrCreatePlayer = exports.initDb = exports.db = void 0;
const promised_sqlite3_1 = require("promised-sqlite3");
const createTables = (database) => __awaiter(void 0, void 0, void 0, function* () {
    yield database.run(`
    CREATE TABLE IF NOT EXISTS players (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auth TEXT NOT NULL,
      name TEXT,
      elo INTEGER NOT NULL DEFAULT 1200,
      ranked_matches INTEGER NOT NULL DEFAULT 0
    );
  `);
    yield database.run(`CREATE UNIQUE INDEX IF NOT EXISTS auth ON players(auth)`);
    // Compatibilidad con la base anterior, que todavía no tenía ranked_matches.
    // Todos comienzan con 0 partidos de clasificación.
    try {
        yield database.run(`ALTER TABLE players ADD COLUMN ranked_matches INTEGER NOT NULL DEFAULT 0`);
    }
    catch (error) {
        const message = String(error).toLowerCase();
        if (!message.includes("duplicate column name")) {
            throw error;
        }
    }
    yield database.run(`
    CREATE TABLE IF NOT EXISTS krl_schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL
    );
  `);
    // Esta migración se ejecuta una sola vez.
    // Conserva el ELO, pero reinicia el contador de clasificación a 0
    // para que todos deban completar sus 20 partidos.
    const placementMigration = yield database.get(`SELECT version FROM krl_schema_migrations WHERE version=?`, [1]);
    if (!placementMigration) {
        yield database.run("BEGIN TRANSACTION");
        try {
            yield database.run(`UPDATE players SET ranked_matches=0`);
            yield database.run(`INSERT INTO krl_schema_migrations(version, name) VALUES (?, ?)`, [1, "reset-placement-progress-for-20-match-classification"]);
            yield database.run("COMMIT");
        }
        catch (error) {
            try {
                yield database.run("ROLLBACK");
            }
            catch (_a) {
                // Mantener el error original.
            }
            throw error;
        }
    }
});
const initDb = () => __awaiter(void 0, void 0, void 0, function* () {
    exports.db = yield promised_sqlite3_1.AsyncDatabase.open("db.sqlite");
    yield createTables(exports.db);
    console.log("Database ready.");
    return exports.db;
});
exports.initDb = initDb;
const getOrCreatePlayer = (p) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    const playerInDb = yield exports.db.get(`SELECT elo, ranked_matches AS rankedMatches FROM players WHERE auth=?`, [p.auth]);
    if (!playerInDb) {
        yield exports.db.run(`INSERT INTO players(auth, name, elo, ranked_matches) VALUES (?, ?, ?, ?)`, [p.auth, p.name, 1200, 0]);
        return {
            elo: 1200,
            rankedMatches: 0,
        };
    }
    return {
        elo: Number((_a = playerInDb.elo) !== null && _a !== void 0 ? _a : 1200),
        rankedMatches: Number((_b = playerInDb.rankedMatches) !== null && _b !== void 0 ? _b : 0),
    };
});
exports.getOrCreatePlayer = getOrCreatePlayer;
