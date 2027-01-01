import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";

function init() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, "forever.db"));
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    -- Cache des sources web (armurerie, Wowhead, Timesaver…) : on garde la dernière réponse valide
    CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, ts INTEGER NOT NULL, body TEXT NOT NULL);
    -- Photos du personnage dans le temps (courbes de progression)
    CREATE TABLE IF NOT EXISTS snapshots (
      ts INTEGER NOT NULL,        -- ms
      source TEXT NOT NULL,       -- addon | armory
      level INTEGER, xp INTEGER, xp_max INTEGER, money INTEGER, ilvl REAL, gearscore INTEGER,
      profs TEXT,                 -- JSON {métier: rang}
      PRIMARY KEY (ts, source)
    );
    -- Sessions de jeu : un résumé compact par session (le journal brut peut ensuite être vidé)
    CREATE TABLE IF NOT EXISTS sessions (
      start INTEGER PRIMARY KEY,  -- ms
      end INTEGER NOT NULL,       -- ms
      running INTEGER NOT NULL,   -- 1 tant que la session est en cours
      summary TEXT NOT NULL       -- JSON : XP, or, butin, mobs, métiers…
    );
  `);
  return db;
}

const g = globalThis as { __foreverDb?: DatabaseSync };
export const db = () => (g.__foreverDb ??= init());

type Param = string | number | null;
export function all<T>(sql: string, ...params: Param[]): T[] {
  return db().prepare(sql).all(...params) as unknown as T[];
}
export function get<T>(sql: string, ...params: Param[]): T | undefined {
  return db().prepare(sql).get(...params) as unknown as T | undefined;
}
export function run(sql: string, ...params: Param[]) {
  return db().prepare(sql).run(...params);
}
