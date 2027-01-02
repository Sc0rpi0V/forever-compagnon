import fs from "node:fs";
import path from "node:path";
import { list, parseSavedVariables, type LuaTable, type LuaValue } from "./lua";

// Données exportées par l'addon ForeverCompagnon (écrites par WoW à la déconnexion ou après /reload)
export type AddonProf = { name: string; rank: number; max: number; bonus?: number; line?: number };
export type AddonRecipe = { id: number; name: string; diff: number; n: number; item?: number; qty?: number; mats?: { id: number; n: number }[] };
export type AddonTrait = { spell: number; name: string; rank: number; x: number; y: number; tree: number; ti: number; sub: number };
export type AddonTalentTab ={ name: string; points: number; list: { n: string; r: number }[] };
export type AddonChar = {
  key: string; name: string; realm: string; faction?: string; class?: string; race?: string;
  level: number; xp?: number; xpMax?: number; rested?: number; money?: number;
  zone?: string; subzone?: string; mapId?: number; x?: number; y?: number; guild?: string;
  professions: AddonProf[]; skills: AddonProf[];
  gear: Record<number, number>;           // emplacement d'inventaire -> id d'objet
  bags: Record<number, number>; bank: Record<number, number>; bagFree?: number; bagSlots?: number;
  bankUpdated?: number;
  quests: { id: number; title: string; level: number; done: boolean }[];
  reps: { id: number; name: string; reaction: number; value: number; min: number; max: number }[];
  recipes: Record<string, { t: number; skill: number; max: number; list: AddonRecipe[] }>;
  history: { t: number; lvl: number; xp: number; xpMax: number; money: number; p: Record<string, number> }[];
  played?: number; playedAt?: number;
  xpByLevel: Record<number, number>;      // XP nécessaire par niveau, vue en jeu
  strings: Record<string, string>;        // textes localisés du jeu (pour lire WoWChatLog.txt)
  gameItems: Record<number, GameItem>;    // objets vérifiés en jeu par l'addon (nom français exact ou introuvable)
  talents?: AddonTalentTab[];             // arbres de talents dans l'ordre du jeu (points et talents pris)
  proficiencies?: string[];               // armes et armures maîtrisées (bow, gun, mail, staff…), lues en jeu
  traits?: { trees: number; total: number; list: AddonTrait[] };   // talents du système moderne (client Forever)
  updated: number;     // secondes (horloge du jeu)
  fileMtime: number;   // ms : date d'écriture du fichier par WoW
  source: "addon" | "naowh";
};

const n = (v: LuaValue | undefined) => (typeof v === "number" ? v : 0);
const s = (v: LuaValue | undefined) => (typeof v === "string" ? v : "");
const counts = (t: LuaValue | undefined) => {
  const out: Record<number, number> = {};
  if (t && typeof t === "object") for (const [k, v] of Object.entries(t)) if (typeof v === "number") out[+k] = v;
  return out;
};

function accountDirs(wowDir: string) {
  const base = path.join(wowDir, "WTF", "Account");
  try {
    return fs.readdirSync(base).filter((d) => d !== "SavedVariables").map((d) => path.join(base, d, "SavedVariables"));
  } catch {
    return [];
  }
}

function readLua(file: string) {
  const src = fs.readFileSync(file, "utf8");
  return { vars: parseSavedVariables(src), mtime: fs.statSync(file).mtimeMs };
}

const norm = (x: string) => x.toLowerCase().replace(/[\s-]/g, "");
const sameName = (a: string, b: string) => norm(a) === norm(b);
// En jeu le perso s'appelle « Ddjok », l'armurerie affiche « Ddjok Scorp » : on accepte le premier mot
const matchesChar = (inGame: string, configured: string) =>
  !!inGame && (sameName(inGame, configured) || norm(configured.split(/\s+/)[0] ?? "") === norm(inGame));

const CAPS = [75, 150, 225, 300];

// À la déconnexion, les anciennes versions de l'addon écrasaient or, XP, métiers et sacs par des valeurs vides.
// On reprend alors la dernière photo valide de l'historique (et on écarte les photos vides).
function repairWiped(ch: AddonChar) {
  ch.history = ch.history.filter((h) => h.xpMax > 0 || Object.keys(h.p).length > 0);
  const wiped = ch.xpMax === 0 && ch.level < 60;
  const good = [...ch.history].reverse().find((h) => h.xpMax > 0);
  if (wiped && good) {
    ch.level = good.lvl; ch.xp = good.xp; ch.xpMax = good.xpMax;
    if (!ch.money) ch.money = good.money;
  }
  if (!ch.professions.length && good && Object.keys(good.p).length) {
    ch.professions = Object.entries(good.p).map(([name, rank]) => ({
      name, rank, max: ch.recipes[name]?.max || CAPS.find((c) => rank < c) || 300,
    }));
  }
  return ch;
}

export function savedVarsFiles(wowDir: string) {
  return accountDirs(wowDir).flatMap((d) => ["ForeverCompagnon.lua", "NaowhForever.lua"].map((f) => path.join(d, f))).filter((f) => fs.existsSync(f));
}

export function readAddonChar(wowDir: string, name: string): { char: AddonChar | null; installed: boolean; error: string | null } {
  let best: AddonChar | null = null;
  let error: string | null = null;
  const installed = fs.existsSync(path.join(wowDir, "Interface", "AddOns", "ForeverCompagnon", "ForeverCompagnon.toc"));
  for (const dir of accountDirs(wowDir)) {
    const file = path.join(dir, "ForeverCompagnon.lua");
    if (!fs.existsSync(file)) continue;
    try {
      const { vars, mtime } = readLua(file);
      const db = vars.ForeverCompagnonDB as LuaTable | undefined;
      for (const [key, raw] of Object.entries((db?.chars as LuaTable) || {})) {
        const c = raw as LuaTable;
        if (!matchesChar(s(c.name), name)) continue;
        const gear: Record<number, number> = {};
        // Emplacement vide (chemise, tabard…) écrit `nil` par WoW : on l'ignore
        for (const [slot, g] of Object.entries((c.gear as LuaTable) || {})) if (g && typeof g === "object" && n((g as LuaTable).id)) gear[+slot] = n((g as LuaTable).id);
        const recipes: AddonChar["recipes"] = {};
        for (const [prof, r] of Object.entries((c.recipes as LuaTable) || {})) {
          const rt = r as LuaTable;
          recipes[prof] = { t: n(rt.t), skill: n(rt.skill), max: n(rt.max), list: list<LuaTable>(rt.list).map((x) => ({ id: n(x.id), name: s(x.name), diff: n(x.diff), n: n(x.n), item: n(x.item) || undefined, qty: n(x.qty) || undefined,
            mats: x.mats ? list<LuaTable>(x.mats).map((m) => ({ id: n(m.id), n: n(m.n) || 1 })) : undefined })) };
        }
        const ch: AddonChar = {
          key, name: s(c.name), realm: s(c.realm), faction: s(c.faction), class: s(c.class), race: s(c.race),
          level: n(c.level), xp: n(c.xp), xpMax: n(c.xpMax), rested: n(c.rested), money: n(c.money),
          zone: s(c.zone), subzone: s(c.subzone), mapId: n(c.mapId), x: n(c.x), y: n(c.y), guild: s(c.guild),
          professions: list<LuaTable>(c.professions).map((p) => ({ name: s(p.name), rank: n(p.rank), max: n(p.max), bonus: n(p.bonus), line: n(p.line) })),
          skills: list<LuaTable>(c.skills).map((p) => ({ name: s(p.name), rank: n(p.rank), max: n(p.max) })),
          gear, bags: counts(c.bags), bank: counts(c.bank), bagFree: n(c.bagFree), bagSlots: n(c.bagSlots), bankUpdated: n(c.bankUpdated) || undefined,
          quests: list<LuaTable>(c.quests).map((q) => ({ id: n(q.id), title: s(q.title), level: n(q.level), done: q.done === true })),
          reps: list<LuaTable>(c.reps).map((r) => ({ id: n(r.id), name: s(r.name), reaction: n(r.reaction), value: n(r.value), min: n(r.min), max: n(r.max) })),
          recipes,
          history: list<LuaTable>(c.history).map((h) => ({ t: n(h.t), lvl: n(h.lvl), xp: n(h.xp), xpMax: n(h.xpMax), money: n(h.money), p: Object.fromEntries(Object.entries((h.p as LuaTable) || {}).map(([k, v]) => [k, n(v)])) })),
          played: n(c.played) || undefined, playedAt: n(c.playedAt) || undefined,
          xpByLevel: counts(c.xpByLevel),
          strings: Object.fromEntries(Object.entries((db?.strings as LuaTable) || {}).filter(([, v]) => typeof v === "string")) as Record<string, string>,
          gameItems: gameItemsOf(db?.items),
          proficiencies: c.proficiencies && typeof c.proficiencies === "object"
            ? Object.entries(c.proficiencies as LuaTable).filter(([, v]) => v === true).map(([k]) => k) : undefined,
          traits: c.traits && typeof c.traits === "object" ? { trees: n((c.traits as LuaTable).trees), total: n((c.traits as LuaTable).total),
            list: list<LuaTable>((c.traits as LuaTable).list).filter(Boolean).map((x) => ({ spell: n(x.s), name: s(x.n), rank: n(x.r), x: n(x.x), y: n(x.y),
              tree: n(x.tree), ti: n(x.ti), sub: n(x.sub) })) } : undefined,
          talents: c.talents ? list<LuaTable>(c.talents).map((t) => ({ name: s(t?.name), points: n(t?.points),
            list: list<LuaTable>(t?.list).map((x) => ({ n: s(x?.n), r: n(x?.r) })) })) : undefined,
          updated: n(c.updated), fileMtime: mtime, source: "addon",
        };
        repairWiped(ch);
        if (!best || ch.updated > best.updated) best = ch;
      }
    } catch (e) {
      error = `ForeverCompagnon.lua : ${e instanceof Error ? e.message : e}`;
    }
  }
  if (best) return { char: best, installed, error };

  // Repli tant que l'addon n'a rien écrit : NaowhForever garde niveau et or de chaque perso
  for (const dir of accountDirs(wowDir)) {
    const file = path.join(dir, "NaowhForever.lua");
    if (!fs.existsSync(file)) continue;
    try {
      const { vars, mtime } = readLua(file);
      const alts = ((vars.NaowhForeverDB as LuaTable)?.alts ?? findKey(vars, "alts")) as LuaTable | undefined;
      for (const [realm, chars] of Object.entries(alts || {})) {
        for (const [cname, raw] of Object.entries((chars as LuaTable) || {})) {
          if (!matchesChar(cname, name) && !matchesChar(name, cname)) continue;
          const c = raw as LuaTable;
          const ch: AddonChar = {
            key: `${realm}|${cname}`, name: cname, realm: realm.replace(/-(Alliance|Horde)$/, ""), class: s(c.class),
            level: n(c.level), money: n(c.money), professions: [], skills: [], gear: {}, bags: {}, bank: {}, quests: [], reps: [],
            recipes: {}, history: [], xpByLevel: {}, strings: {}, gameItems: {}, updated: Math.floor(mtime / 1000), fileMtime: mtime, source: "naowh",
          };
          if (!best || ch.level > best.level) best = ch;
        }
      }
    } catch (e) {
      error = `NaowhForever.lua : ${e instanceof Error ? e.message : e}`;
    }
  }
  return { char: best, installed, error };
}

function findKey(v: LuaValue | Record<string, LuaValue>, key: string, depth = 0): LuaValue | undefined {
  if (!v || typeof v !== "object" || depth > 3) return undefined;
  for (const [k, x] of Object.entries(v)) {
    if (k === key) return x;
    const r = findKey(x, key, depth + 1);
    if (r) return r;
  }
  return undefined;
}

// ---------- Objets vérifiés en jeu ----------
// n = nom français donné par le serveur ; x = introuvable (le serveur ne connaît pas l'objet) ; t = date de la vérification (s)
export type GameItem = { name?: string; quality?: number; ilvl?: number; req?: number; missing: boolean; t: number };
function gameItemsOf(v: LuaValue | undefined): Record<number, GameItem> {
  const out: Record<number, GameItem> = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, raw] of Object.entries(v)) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as LuaTable;
    out[+id] = { name: s(e.n) || undefined, quality: typeof e.q === "number" ? e.q : undefined, ilvl: n(e.il) || undefined, req: n(e.rl) || undefined,
      missing: e.x === 1 || e.x === true, t: n(e.t) };
  }
  return out;
}

// Écrit dans l'addon installé la liste des objets à faire vérifier par le serveur au prochain /reload :
// ceux jamais vérifiés, et ceux notés introuvables il y a plus de 7 jours (un serveur lent peut se tromper).
export function writeCheckList(wowDir: string, ids: number[], known: Record<number, GameItem>) {
  const dir = path.join(wowDir, "Interface", "AddOns", "ForeverCompagnon");
  if (!fs.existsSync(path.join(dir, "ForeverCompagnon.toc"))) return 0;
  const weekAgo = Date.now() / 1000 - 7 * 86400;
  const todo = [...new Set(ids.filter((id) => id > 0))].filter((id) => !known[id] || (known[id].missing && known[id].t < weekAgo)).sort((a, b) => a - b).slice(0, 800);
  const body = "-- Liste des objets à vérifier en jeu, réécrite par l'app Forever Compagnon (ne pas modifier à la main).\n"
    + "-- L'addon demande chaque objet au serveur et note son vrai nom français, ou qu'il est introuvable.\n"
    + `ForeverCompagnonCheck = { ${todo.join(", ")} }\n`;
  const file = path.join(dir, "Items.lua");
  try { if (fs.readFileSync(file, "utf8") === body) return todo.length; } catch { /* absent */ }
  fs.writeFileSync(file, body);
  return todo.length;
}

// Copie l'addon fourni avec l'app dans Interface/AddOns (si la version diffère)
export function installAddon(srcDir: string, wowDir: string): { ok: boolean; message: string } {
  const target = path.join(wowDir, "Interface", "AddOns", "ForeverCompagnon");
  if (!fs.existsSync(path.join(wowDir, "Interface", "AddOns"))) return { ok: false, message: `Dossier AddOns introuvable dans ${wowDir}` };
  const src = path.join(srcDir, "ForeverCompagnon");
  if (!fs.existsSync(src)) return { ok: false, message: "Addon absent de l'app" };
  // Items.lua n'est pas comparé : l'app le réécrit avec la liste des objets à vérifier
  const same = ["ForeverCompagnon.toc", "ForeverCompagnon.lua", "Craft.lua"].every((f) => {
    try { return fs.readFileSync(path.join(src, f), "utf8") === fs.readFileSync(path.join(target, f), "utf8"); } catch { return false; }
  });
  if (same) return { ok: true, message: "Addon déjà à jour" };
  // App.lua installé par l'app (elle signale sa présence à l'addon) : on ne le remplace pas par le modèle vide
  const appLua = path.join(target, "App.lua");
  const keep = fs.existsSync(appLua) ? fs.readFileSync(appLua, "utf8") : null;
  fs.cpSync(src, target, { recursive: true });
  if (keep) fs.writeFileSync(appLua, keep);
  else if (process.env.ADDON_DIR) fs.writeFileSync(appLua, `ForeverCompagnonApp = { installed = true, seen = ${Math.floor(Date.now() / 1000)} }\n`);
  return { ok: true, message: "Addon installé : /reload en jeu pour l'activer" };
}
