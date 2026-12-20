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
const createTables = (db) => __awaiter(void 0, void 0, void 0, function* () {
    const createStatements = [
        `CREATE TABLE "players" (
            "id"	INTEGER,
            "auth"	TEXT NOT NULL,
            "name"	TEXT,
            "elo"	INTEGER,
            PRIMARY KEY("id" AUTOINCREMENT)
    );`,
        `CREATE UNIQUE INDEX auth ON players(auth)`,
    ];
    for (const t of createStatements) {
        yield db.run(t);
    }
});
const initDb = () => __awaiter(void 0, void 0, void 0, function* () {
    exports.db = yield promised_sqlite3_1.AsyncDatabase.open("db.sqlite");
    // Uncomment for DB SQL Debug:
    //db.inner.on("trace", (sql: any) => console.log("[TRACE]", sql));
    try {
        console.log("Creating DB...");
        yield createTables(exports.db);
    }
    catch (e) {
        console.log("\nDB tables already created.");
    }
    return exports.db;
});
exports.initDb = initDb;
const getOrCreatePlayer = (p) => __awaiter(void 0, void 0, void 0, function* () {
    const auth = p.auth;
    const playerInDb = yield exports.db.get("SELECT elo FROM players WHERE auth=?", [
        auth,
    ]);
    if (!playerInDb) {
        yield exports.db.run("INSERT INTO players(auth, name, elo) VALUES (?, ?, ?)", [
            p.auth,
            p.name,
            1200,
        ]);
        const newPlayer = { elo: 1200 };
        return newPlayer;
    }
    return playerInDb;
});
exports.getOrCreatePlayer = getOrCreatePlayer;
