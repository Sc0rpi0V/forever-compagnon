// Suivi en direct pendant que WoW Forever tourne.
// WoW n'écrit les SavedVariables qu'à la déconnexion / au /reload, mais le journal de discussion (Logs/WoWChatLog.txt,
// activé par l'addon) est écrit au fil de l'eau : XP gagnée, butin, or ramassé, points de métier, quêtes rendues.
// On part de la dernière sauvegarde de l'addon et on y ajoute ce que le journal raconte depuis.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getConfig } from "./config";
import { all, get, run } from "./db";
import { loadPrices } from "./prices";
import { readAddonChar, type AddonChar } from "./savedvars";

// XP nécessaire par niveau (valeurs classiques), utilisée tant que l'addon n'a pas vu le niveau en jeu
const XP_TABLE: Record<number, number> = { 1: 400, 2: 900, 3: 1400, 4: 2100, 5: 2800, 6: 3600, 7: 4500, 8: 5400, 9: 6500, 10: 7600,
  11: 8800, 12: 10100, 13: 11400, 14: 12900, 15: 14400, 16: 16000, 17: 17700, 18: 19400, 19: 21300, 20: 23200, 21: 25200, 22: 27300,
  23: 29400, 24: 31700, 25: 34000, 26: 36400, 27: 38900, 28: 41400, 29: 44300, 30: 47400, 31: 50800, 32: 54500, 33: 58600, 34: 62800,
  35: 67100, 36: 71600, 37: 76100, 38: 80800, 39: 85700, 40: 90700, 41: 95800, 42: 101000, 43: 106300, 44: 111800, 45: 117500,
  46: 123200, 47: 129100, 48: 135100, 49: 141200, 50: 147500, 51: 153900, 52: 160400, 53: 167100, 54: 173900, 55: 180800, 56: 187900,
  57: 195000, 58: 202300, 59: 209800 };

// Textes par défaut tant que l'addon n'a pas sauvegardé ceux du jeu (frFR supposé, puis enUS)
const DEFAULTS: Record<string, string[]> = {
  LOOT_ITEM_SELF: ["Vous recevez le butin : %s.", "You receive loot: %s."],
  LOOT_ITEM_SELF_MULTIPLE: ["Vous recevez le butin : %sx%d.", "You receive loot: %sx%d."],
  LOOT_ITEM_PUSHED_SELF: ["Vous recevez l'objet : %s.", "You receive item: %s."],
  LOOT_ITEM_PUSHED_SELF_MULTIPLE: ["Vous recevez l'objet : %sx%d.", "You receive item: %sx%d."],
  LOOT_ITEM_CREATED_SELF: ["Vous créez : %s.", "You create: %s."],
  LOOT_ITEM_CREATED_SELF_MULTIPLE: ["Vous créez : %sx%d.", "You create: %sx%d."],
  YOU_LOOT_MONEY: ["Vous ramassez %s", "You loot %s"],
  LOOT_MONEY_SPLIT: ["Votre part du butin est de %s.", "Your share of the loot is %s."],
  COMBATLOG_XPGAIN_FIRSTPERSON: ["%s meurt, vous gagnez %d points d'expérience.", "%s dies, you gain %d experience."],
  COMBATLOG_XPGAIN_FIRSTPERSON_UNNAMED: ["Vous gagnez %d points d'expérience.", "You gain %d experience."],
  SKILL_RANK_UP: ["Votre compétence en %s est maintenant de %d.", "Your skill in %s has increased to %d."],
  ERR_QUEST_COMPLETE_S: ["%s terminée.", "%s completed."],
  ERR_QUEST_REWARD_EXP_I: ["Expérience gagnée : %d.", "Experience gained: %d."],
  ERR_QUEST_REWARD_MONEY_S: ["Reçu : %s.", "Received %s."],
  ERR_ZONE_EXPLORED_XP: ["Découverte : %s : %d points d'expérience gagnés", "Discovered %s: %d experience gained"],
  GOLD_AMOUNT: ["%d Or", "%d Gold"],
  SILVER_AMOUNT: ["%d Argent", "%d Silver"],
  COPPER_AMOUNT: ["%d Cuivre", "%d Copper"],
};

type Kind = "loot" | "create" | "money" | "xp" | "skill" | "quest";
export type LiveEvent = { t: number; kind: Kind; text: string; item?: string; itemId?: number; n?: number; xp?: number; money?: number; mob?: string; skill?: string; rank?: number;
  est?: boolean; // XP estimée (mob vu dans le journal de combat, pas encore dans le journal de discussion)
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Format WoW ("%s", "%d", "%1$s") -> expression régulière
export function toRegex(fmt: string, anchorEnd = true) {
  const parts: string[] = [];
  const re = /%(\d+\$)?([sd])/g;
  let m: RegExpExecArray | null, last = 0;
  while ((m = re.exec(fmt))) {
    parts.push(esc(fmt.slice(last, m.index)));
    // Dernier champ texte d'un motif non ancré : gourmand, sinon il ne capte qu'un caractère
    const isLast = !/%(\d+\$)?[sd]/.test(fmt.slice(m.index + m[0].length)) && !anchorEnd && !fmt.slice(m.index + m[0].length).trim();
    parts.push(m[2] === "d" ? "(\\d[\\d\\u00a0\\u202f .,]*\\d|\\d)" : isLast ? "(.+)" : "(.+?)");
    last = m.index + m[0].length;
  }
  parts.push(esc(fmt.slice(last)));
  return new RegExp("^" + parts.join("") + (anchorEnd ? "$" : ""));
}
const int = (s: string) => parseInt(s.replace(/[^\d]/g, ""), 10) || 0;

function patterns(strings: Record<string, string>) {
  const pick = (k: string) => (strings[k] ? [strings[k]] : []).concat(DEFAULTS[k] ?? []);
  const rx = (k: string, end = true) => pick(k).map((f) => toRegex(f, end));
  const coin = (k: string) => pick(k).map((f) => new RegExp(esc(f).replace("%d", "(\\d+)")));
  return {
    // Seulement le butin ramassé : « Vous recevez l'objet » couvre aussi les achats chez les marchands (balles, fil…)
    lootMulti: rx("LOOT_ITEM_SELF_MULTIPLE"),
    loot: rx("LOOT_ITEM_SELF"),
    createMulti: rx("LOOT_ITEM_CREATED_SELF_MULTIPLE"),
    // Chaque craft est écrit deux fois (« Vous créez X. » puis « Vous créez : X. ») : on ne garde que la seconde forme
    create: rx("LOOT_ITEM_CREATED_SELF"),
    money: rx("YOU_LOOT_MONEY", false).concat(rx("LOOT_MONEY_SPLIT", false), rx("ERR_QUEST_REWARD_MONEY_S", false)),
    xpKill: rx("COMBATLOG_XPGAIN_FIRSTPERSON", false),
    xp: rx("COMBATLOG_XPGAIN_FIRSTPERSON_UNNAMED", false).concat(rx("ERR_QUEST_REWARD_EXP_I", false)),
    xpZone: rx("ERR_ZONE_EXPLORED_XP", false),
    skill: rx("SKILL_RANK_UP", false),
    quest: rx("ERR_QUEST_COMPLETE_S"),
    gold: coin("GOLD_AMOUNT"), silver: coin("SILVER_AMOUNT"), copper: coin("COPPER_AMOUNT"),
  };
}
type Pat = ReturnType<typeof patterns>;

function coins(s: string, p: Pat) {
  const f = (l: RegExp[]) => { for (const r of l) { const m = r.exec(s); if (m) return +m[1]; } return 0; };
  return f(p.gold) * 10000 + f(p.silver) * 100 + f(p.copper);
}

// "|cff1eff00|Hitem:4234::::|h[Cuir lourd]|h|r" ou "[Cuir lourd]" -> nom + id
function itemOf(raw: string) {
  const id = /\|Hitem:(\d+)/.exec(raw);
  const name = /\[([^\]]+)\]/.exec(raw);
  return { itemId: id ? +id[1] : undefined, item: (name ? name[1] : raw).replace(/\|c[0-9a-f]{8}|\|r|\|H[^|]*\|h|\|h/gi, "").trim() };
}

export function parseLine(t: number, text: string, p: Pat): LiveEvent | null {
  const first = (l: RegExp[]) => { for (const r of l) { const m = r.exec(text); if (m) return m; } return null; };
  let m: RegExpExecArray | null;
  if ((m = first(p.xpKill))) return { t, kind: "xp", text, mob: m[1], xp: int(m[2]) };
  if ((m = first(p.xpZone))) return { t, kind: "xp", text, xp: int(m[2]) };
  if ((m = first(p.xp))) return { t, kind: "xp", text, xp: int(m[1]) };
  if ((m = first(p.skill))) return { t, kind: "skill", text, skill: m[1], rank: int(m[2]) };
  if ((m = first(p.lootMulti))) return { t, kind: "loot", text, ...itemOf(m[1]), n: int(m[2]) };
  if ((m = first(p.loot))) return { t, kind: "loot", text, ...itemOf(m[1]), n: 1 };
  if ((m = first(p.createMulti))) return { t, kind: "create", text, ...itemOf(m[1]), n: int(m[2]) };
  if ((m = first(p.create))) return { t, kind: "create", text, ...itemOf(m[1]), n: 1 };
  if ((m = first(p.money))) { const c = coins(m[1], p); return c ? { t, kind: "money", text, money: c } : null; }
  if ((m = first(p.quest))) return { t, kind: "quest", text, item: m[1] };
  return null;
}
export const patternsFor = patterns;

// ---------- Processus WoW ----------
// Windows : PowerShell donne le chemin et l'heure de lancement de chaque processus (un peu lent : résultat gardé 10 s)
let winProc: { at: number; value: { pid: number; since: number } | null } | null = null;
function wowProcessWindows(wowDir: string) {
  if (winProc && Date.now() - winProc.at < 10_000) return winProc.value;
  let value: { pid: number; since: number } | null = null;
  try {
    const script = "Get-Process | Where-Object { $_.Path -like '*.exe' -and $_.Path -like '*\\_forever_\\*' } | "
      + "ForEach-Object { '{0}|{1}|{2}' -f $_.Id, ([DateTimeOffset]$_.StartTime).ToUnixTimeMilliseconds(), $_.Path }";
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 8000, windowsHide: true });
    const dir = wowDir.toLowerCase();
    for (const line of out.split(/\r?\n/)) {
      const [pid, since, exe] = line.split("|");
      if (!exe || !exe.toLowerCase().startsWith(dir) || /launcher|crash|voice|agent/i.test(path.basename(exe))) continue;
      value = { pid: +pid, since: +since };
      break;
    }
  } catch { /* PowerShell indisponible */ }
  winProc = { at: Date.now(), value };
  return value;
}

export function wowProcess(wowDir: string): { pid: number; since: number } | null {
  if (process.platform === "win32") return wowProcessWindows(wowDir);
  try {
    const out = execFileSync("ps", ["-axo", "pid=,lstart=,command="], { encoding: "utf8", timeout: 3000 });
    for (const line of out.split("\n")) {
      if (!line.includes("World of Warcraft.app/Contents/MacOS/")) continue;
      if (!line.includes(path.basename(wowDir))) continue;
      // "  4521 Mon Dec 28 15:01:02 2026     /Applications/World of Warcraft/_forever_/World of Warcraft.app/..."
      const m = /^\s*(\d+)\s+\w{3}\s+(\w{3})\s+(\d+)\s+(\d+:\d+:\d+)\s+(\d{4})\s/.exec(line);
      if (m) return { pid: +m[1], since: Date.parse(`${m[2]} ${m[3]} ${m[5]} ${m[4]}`) };
    }
  } catch { /* ps indisponible */ }
  return null;
}

// Le jeu a-t-il le fichier journal ouvert ? (vérifié seulement quand le journal ne bouge plus : lsof coûte un peu)
function logOpenBy(pid: number, file: string): boolean | null {
  if (process.platform === "win32") return null; // pas d'équivalent simple à lsof : état inconnu
  try {
    const out = execFileSync("lsof", ["-p", String(pid), "-Fn"], { encoding: "utf8", timeout: 3000 });
    return out.includes(path.basename(file)) || /WoWCombatLog[^\n]*\.txt/.test(out);
  } catch {
    return null;
  }
}

// ---------- Lecture incrémentale du journal ----------
type Tail = { file: string; ino: number; offset: number; events: LiveEvent[]; partial: string; patKey: string };
const g = globalThis as { __foreverTail?: Tail };
const MAX_BACK = 8 * 1024 * 1024; // au premier passage, on ne relit que la fin du fichier

function readTail(file: string, p: Pat, patKey: string): LiveEvent[] {
  let st: fs.Stats;
  try { st = fs.statSync(file); } catch { g.__foreverTail = undefined; return []; }
  let tail = g.__foreverTail;
  if (!tail || tail.file !== file || tail.ino !== st.ino || st.size < tail.offset || tail.patKey !== patKey) {
    tail = { file, ino: st.ino, offset: Math.max(0, st.size - MAX_BACK), events: [], partial: "", patKey };
    g.__foreverTail = tail;
  }
  if (st.size > tail.offset) {
    const fd = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(st.size - tail.offset);
      fs.readSync(fd, buf, 0, buf.length, tail.offset);
      tail.offset = st.size;
      const lines = (tail.partial + buf.toString("utf8")).split(/\r?\n/);
      tail.partial = lines.pop() ?? "";
      const now = Date.now();
      for (const line of lines) {
        // "12/28 15:42:10.123  Vous recevez le butin : [Cuir lourd]x2."
        const m = /^(\d{1,2})\/(\d{1,2}) (\d{1,2}):(\d{2}):(\d{2})(?:\.(\d+))?\s+(.*)$/.exec(line);
        if (!m) continue;
        const y = new Date().getFullYear();
        let t = new Date(y, +m[1] - 1, +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)).getTime();
        if (t > now + 86400_000) t = new Date(y - 1, +m[1] - 1, +m[2], +m[3], +m[4], +m[5]).getTime(); // journal de l'an dernier
        const ev = parseLine(t, m[7].trim(), p);
        if (ev) tail.events.push(ev);
      }
      if (tail.events.length > 50000) tail.events = tail.events.slice(-30000);
    } finally {
      fs.closeSync(fd);
    }
  }
  return tail.events;
}

// ---------- Journal de combat : mobs tués en temps réel ----------
// WoW l'écrit en continu (contrairement au journal de discussion, écrit au /reload). Un mob compte comme tué par toi
// s'il meurt après avoir été touché par toi ou ton familier (drapeau « à moi » du journal de combat).
type CTail = { file: string; ino: number; offset: number; partial: string; kills: { t: number; mob: string }[]; tagged: Map<string, number> };
const gc = globalThis as { __foreverCombat?: CTail };
const COMBAT_BACK = 4 * 1024 * 1024;
const MINE = 0x1; // COMBATLOG_OBJECT_AFFILIATION_MINE

// Découpe les premiers champs d'une ligne du journal de combat (noms entre guillemets)
function fields(s: string, max: number) {
  const out: string[] = [];
  let i = 0;
  while (i < s.length && out.length < max) {
    if (s[i] === '"') { const e = s.indexOf('"', i + 1); out.push(s.slice(i + 1, e < 0 ? s.length : e)); i = (e < 0 ? s.length : e) + 2; }
    else { const e = s.indexOf(",", i); out.push(s.slice(i, e < 0 ? s.length : e)); i = e < 0 ? s.length : e + 1; }
  }
  return out;
}

// Journaux de combat : ce client en crée un par ouverture, nommé avec la date (WoWCombatLog-010127_181303.txt).
// On lit le plus récent ; les autres sont supprimés quand le jeu est fermé.
function combatLogs(logsDir: string): { file: string; mtime: number }[] {
  try {
    return fs.readdirSync(logsDir).filter((f) => /^WoWCombatLog.*\.txt$/i.test(f))
      .map((f) => { const file = path.join(logsDir, f); return { file, mtime: fs.statSync(file).mtimeMs }; })
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
}

function combatOpenedAt(file: string): number | null {
  const m = /WoWCombatLog-(\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.txt$/i.exec(file);
  if (!m) return null;
  const t = new Date(2000 + +m[3], +m[1] - 1, +m[2], +m[4], +m[5], +m[6]).getTime();
  return Number.isFinite(t) ? t : null;
}

export function readCombat(file: string): { t: number; mob: string }[] {
  let st: fs.Stats;
  try { st = fs.statSync(file); } catch { gc.__foreverCombat = undefined; return []; }
  let c = gc.__foreverCombat;
  if (!c || c.file !== file || c.ino !== st.ino || st.size < c.offset) {
    c = { file, ino: st.ino, offset: Math.max(0, st.size - COMBAT_BACK), partial: "", kills: [], tagged: new Map() };
    gc.__foreverCombat = c;
  }
  if (st.size > c.offset) {
    const fd = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(st.size - c.offset);
      fs.readSync(fd, buf, 0, buf.length, c.offset);
      c.offset = st.size;
      const lines = (c.partial + buf.toString("utf8")).split(/\r?\n/);
      c.partial = lines.pop() ?? "";
      const now = Date.now();
      for (const line of lines) {
        // "1/1/2027 18:01:02.1234-0  UNIT_DIED,…" (ou "1/1 18:01:02.123  …" selon le client)
        const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))? (\d{1,2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:[-+]\d+)?\s+([A-Z_]+),(.*)$/.exec(line);
        if (!m) continue;
        const ev = m[8];
        if (!(ev === "UNIT_DIED" || ev === "PARTY_KILL" || ev.endsWith("_DAMAGE") || ev === "SWING_DAMAGE")) continue;
        const f = fields(m[9], 8); // source GUID, nom, drapeaux, drapeaux raid, cible GUID, nom, drapeaux, drapeaux raid
        const dst = f[4] ?? "";
        if (!dst.startsWith("Creature-") && !dst.startsWith("Vehicle-")) continue;
        const y = m[3] ? +m[3] : new Date().getFullYear();
        let t = new Date(y, +m[1] - 1, +m[2], +m[4], +m[5], +m[6], +((m[7] ?? "0").slice(0, 3).padEnd(3, "0"))).getTime();
        if (!m[3] && t > now + 86400_000) t = new Date(y - 1, +m[1] - 1, +m[2], +m[4], +m[5], +m[6]).getTime();
        const mine = (parseInt(f[2] ?? "0", 16) & MINE) !== 0;
        if (ev === "PARTY_KILL" ? mine : ev === "UNIT_DIED" && c.tagged.has(dst)) {
          if (c.tagged.get(dst) !== -1) c.kills.push({ t, mob: f[5] ?? "?" });
          c.tagged.set(dst, -1); // déjà compté (PARTY_KILL puis UNIT_DIED pour le même mob)
        } else if (mine && ev !== "UNIT_DIED" && c.tagged.get(dst) !== -1) c.tagged.set(dst, t);
      }
      // Ménage : cibles touchées il y a plus de 10 min
      for (const [k, v] of c.tagged) if (v === -1 || now - v > 10 * 60_000) c.tagged.delete(k);
      if (c.kills.length > 20000) c.kills = c.kills.slice(-10000);
    } finally {
      fs.closeSync(fd);
    }
  }
  return c.kills;
}

// Noms d'objets -> id et prix marchand, d'après les infobulles Wowhead déjà en cache
let tipIndex: { at: number; byName: Map<string, number>; sell: Map<number, number> } | null = null;
function tipsIndex() {
  if (tipIndex && Date.now() - tipIndex.at < 5 * 60_000) return tipIndex;
  const byName = new Map<string, number>(), sell = new Map<number, number>();
  for (const r of all<{ body: string }>("SELECT body FROM cache WHERE key LIKE 'tip:%'")) {
    try { const t = JSON.parse(r.body); if (t.name) byName.set(t.name.toLowerCase(), t.id); sell.set(t.id, t.sell ?? 0); } catch { /* */ }
  }
  tipIndex = { at: Date.now(), byName, sell };
  return tipIndex;
}

export type Live = Awaited<ReturnType<typeof getLive>>;

export async function getLive() {
  const cfg = getConfig();
  const proc = wowProcess(cfg.wowDir);
  const { char: ad } = readAddonChar(cfg.wowDir, cfg.name);
  const strings = ad?.source === "addon" ? ad.strings : {};
  const patKey = JSON.stringify(strings);
  const file = path.join(cfg.wowDir, "Logs", "WoWChatLog.txt");
  const logExists = fs.existsSync(file);
  const chatEvents = logExists ? readTail(file, patterns(strings), patKey) : [];
  const chatMtime = logExists ? fs.statSync(file).mtimeMs : null;

  // Journal de combat : mobs tués en temps réel. Ceux qui sont plus récents que le journal de discussion
  // (écrit seulement au /reload) deviennent des gains d'XP estimés d'après l'XP habituelle de chaque mob.
  const combatList = combatLogs(path.join(cfg.wowDir, "Logs"));
  const combatFile = combatList[0]?.file ?? path.join(cfg.wowDir, "Logs", "WoWCombatLog.txt");
  const combatExists = combatList.length > 0;
  const combatKills = combatExists ? readCombat(combatFile) : [];
  const combatMtime = combatExists ? fs.statSync(combatFile).mtimeMs : null;
  const lastChatT = chatEvents.length ? chatEvents[chatEvents.length - 1].t : 0;
  const mobXp = new Map<string, number>();
  let sumXp = 0, nXp = 0;
  for (const e of chatEvents) if (e.kind === "xp" && e.mob && e.xp) { mobXp.set(e.mob, e.xp); sumXp += e.xp; nXp++; }
  const avgXp = nXp ? Math.round(sumXp / nXp) : 0;
  const estimated: LiveEvent[] = combatKills.filter((k) => k.t > lastChatT + 1000).map((k) => {
    const xpE = mobXp.get(k.mob) ?? avgXp;
    return { t: k.t, kind: "xp", text: `${k.mob} meurt (≈ ${xpE} XP estimés, confirmés au prochain /reload)`, mob: k.mob, xp: xpE, est: true };
  });
  const events = estimated.length ? [...chatEvents, ...estimated].sort((a, b) => a.t - b.t) : chatEvents;
  const logMtime = Math.max(chatMtime ?? 0, combatMtime ?? 0) || null;

  // Session : elle commence au lancement du jeu, après une pause de plus de 20 min (déconnexion, AFK)
  // ou quand on clique « Nouvelle session ». Seules ses données sont affichées ; les précédentes sont résumées en base.
  const manual = get<{ ts: number }>("SELECT ts FROM cache WHERE key = 'session:manual'")?.ts ?? 0;
  let lastGap = 0;
  for (let i = events.length - 1; i > 0; i--) if (events[i].t - events[i - 1].t >= SESSION_GAP) { lastGap = events[i].t; break; }
  let since: number | null = proc ? Math.max(proc.since, lastGap, manual) : null;
  if (!proc && events.length) since = Math.max(lastGap || events[0].t, manual < events[events.length - 1].t ? manual : 0) || events[0].t;
  const sess = since ? events.filter((e) => e.t >= since! - 1000) : [];
  const end = proc ? Date.now() : sess.length ? sess[sess.length - 1].t : Date.now();
  const hours = since ? Math.max(1 / 60, (end - since) / 3600_000) : 0;

  const prices = loadPrices(cfg.wowDir, ad?.faction || "Alliance");
  const ti = tipsIndex();
  const valueOf = (id: number | undefined, name: string) => {
    const known = id ?? ti.byName.get(name.toLowerCase());
    const p = known ? prices.byId.get(known) : undefined;
    return { id: known, ah: p ? p.median ?? p.min : null, sell: known ? ti.sell.get(known) ?? 0 : 0 };
  };

  const loot = new Map<string, { name: string; id?: number; n: number; ah: number | null; sell: number }>();
  let xp = 0, kills = 0, money = 0, quests = 0, questXp = 0;
  const skills: Record<string, { from: number; to: number }> = {};
  const created = new Map<string, number>();
  const mobs = new Map<string, { n: number; xp: number }>();
  const questList: { t: number; name: string }[] = [];
  // Tranches de 10 min : XP et gains (or ramassé + valeur du butin) pour le graphique de rythme
  const BUCKET = 10 * 60_000;
  const buckets = new Map<number, { xp: number; gold: number }>();
  const bucket = (t: number) => { const k = since ? Math.floor((t - since) / BUCKET) : 0; const b = buckets.get(k) ?? { xp: 0, gold: 0 }; buckets.set(k, b); return b; };
  const gainPts: [number, number][] = [];
  let xpEstimated = 0, killsLive = 0;
  for (const e of sess) {
    if (e.kind === "xp") {
      xp += e.xp ?? 0;
      if (e.est) { xpEstimated += e.xp ?? 0; killsLive++; }
      bucket(e.t).xp += e.xp ?? 0;
      if (e.mob) { kills++; const m = mobs.get(e.mob) ?? { n: 0, xp: 0 }; m.n++; m.xp += e.xp ?? 0; mobs.set(e.mob, m); } else questXp += e.xp ?? 0;
    }
    else if (e.kind === "money") { money += e.money ?? 0; bucket(e.t).gold += e.money ?? 0; gainPts.push([e.t, e.money ?? 0]); }
    else if (e.kind === "quest") { quests++; if (e.item) questList.push({ t: e.t, name: e.item }); }
    else if (e.kind === "skill" && e.skill) { const s = skills[e.skill]; skills[e.skill] = { from: s ? s.from : (e.rank ?? 1) - 1, to: e.rank ?? 0 }; }
    else if (e.kind === "loot" && e.item) {
      const k = e.item.toLowerCase();
      const cur = loot.get(k) ?? { name: e.item, n: 0, ...valueOf(e.itemId, e.item) };
      cur.n += e.n ?? 1;
      loot.set(k, cur);
      const v = (cur.ah ?? cur.sell) * (e.n ?? 1);
      bucket(e.t).gold += v;
      gainPts.push([e.t, v]);
    } else if (e.kind === "create" && e.item) created.set(e.item, (created.get(e.item) ?? 0) + (e.n ?? 1));
  }
  const lootList = [...loot.values()].map((l) => ({ ...l, value: (l.ah ?? l.sell) * l.n })).sort((a, b) => b.value - a.value);
  const lootValue = lootList.reduce((a, l) => a + l.value, 0);

  const live = liveChar(ad, events);
  const xpPerHour = hours ? xp / hours : 0;
  const toNext = live && live.xpMax && xpPerHour > 0 ? ((live.xpMax - live.xp) / xpPerHour) * 3600_000 : null;
  const levelsGained = since ? (live?.levelUps ?? []).filter((t) => t >= since!).length : 0;
  const nBuckets = since ? Math.max(1, Math.ceil((end - since) / BUCKET)) : 0;

  const session = {
    hours, xp, kills, money, quests, lootValue, questXp, levelsGained, xpEstimated, killsLive,
    xpPerHour, moneyPerHour: hours ? money / hours : 0, lootPerHour: hours ? lootValue / hours : 0,
    xpPerKill: kills ? (xp - questXp) / kills : 0,
    skills: Object.entries(skills).map(([name, v]) => ({ name, ...v })), loot: lootList.slice(0, 40),
    mobs: [...mobs.entries()].map(([name, m]) => ({ name, ...m })).sort((a, b) => b.xp - a.xp).slice(0, 12),
    questList: questList.slice(-12).reverse(),
    created: [...created.entries()].map(([name, n]) => ({ name, n })),
    recent: sess.slice(-30).reverse().map(({ t, kind, text }) => ({ t, kind, text })),
    xpCurve: cumulative(sess.filter((e) => e.kind === "xp").map((e) => [e.t, e.xp ?? 0])),
    gainCurve: cumulative(gainPts),
    buckets: Array.from({ length: Math.min(nBuckets, 36) }, (_, i) => {
      const k = nBuckets > 36 ? nBuckets - 36 + i : i;
      return { t: (since ?? 0) + k * BUCKET, ...(buckets.get(k) ?? { xp: 0, gold: 0 }) };
    }),
  };

  // Résumé de la session en base (mis à jour à chaque lecture) : l'historique survit au vidage du journal
  if (since && sess.length) saveSession(since, end, !!proc, session);
  // Jeu fermé et journal volumineux : la session est déjà résumée, on vide le journal pour garder l'app légère
  if (!proc && logExists && fs.statSync(file).size > LOG_MAX) { fs.truncateSync(file, 0); g.__foreverTail = undefined; }
  if (!proc && combatExists) {
    // Jeu fermé : les anciens journaux de combat ne servent plus (les sessions sont résumées), le récent est vidé s'il est trop gros
    for (const old of combatList.slice(1)) fs.rmSync(old.file, { force: true });
    if (fs.statSync(combatFile).size > COMBAT_MAX) { fs.truncateSync(combatFile, 0); gc.__foreverCombat = undefined; }
  }

  return {
    now: Date.now(),
    running: !!proc, pid: proc?.pid ?? null, since, manualSince: manual || null,
    log: {
      exists: logExists, mtime: logMtime, active: !!(logMtime && Date.now() - logMtime < 10 * 60_000),
      size: (logExists ? fs.statSync(file).size : 0) + (combatExists ? fs.statSync(combatFile).size : 0),
      combat: combatExists, combatMtime,
      // WoW écrit le journal de combat sur le disque toutes les 5 min à partir de son ouverture (mesuré) :
      // heure d'ouverture lue dans le nom du fichier (WoWCombatLog-MMJJAA_HHMMSS.txt), pour le compte à rebours
      combatOpened: proc && combatExists ? combatOpenedAt(combatFile) : null,
      // Jeu lancé mais rien d'écrit depuis 2 min (ou depuis le lancement) : le journal de combat est-il seulement ouvert ?
      open: proc && (!combatMtime || combatMtime < proc.since || Date.now() - combatMtime > 2 * 60_000) ? logOpenBy(proc.pid, combatFile) : proc ? true : null,
    },
    addon: { at: ad ? ad.updated * 1000 : null, fileMtime: ad?.fileMtime ?? null, source: ad?.source ?? null, strings: Object.keys(strings).length },
    prices: { at: prices.at, count: prices.byId.size },
    zone: ad?.zone ? [ad.zone, ad.subzone].filter(Boolean).join(" · ") : null,
    session, history: sessionHistory(since), live, toNext,
  };
}

// ---------- Historique des sessions ----------
const SESSION_GAP = 20 * 60_000;      // une pause plus longue démarre une nouvelle session
const LOG_MAX = 5 * 1024 * 1024;      // au-delà, le journal de discussion est vidé quand le jeu est fermé
const COMBAT_MAX = 20 * 1024 * 1024;  // idem pour le journal de combat (bien plus bavard)
type SessionSummary = ReturnType<typeof summarize>;
function summarize(s: { hours: number; xp: number; kills: number; money: number; quests: number; lootValue: number; levelsGained: number;
  loot: { name: string; n: number; value: number }[]; mobs: { name: string; n: number; xp: number }[]; skills: { name: string; from: number; to: number }[] }) {
  return { hours: s.hours, xp: s.xp, kills: s.kills, money: s.money, quests: s.quests, lootValue: s.lootValue, levels: s.levelsGained,
    loot: s.loot.slice(0, 5).map((l) => ({ name: l.name, n: l.n, value: l.value })), mobs: s.mobs.slice(0, 3).map((m) => ({ name: m.name, n: m.n })),
    skills: s.skills };
}
function saveSession(start: number, end: number, running: boolean, s: Parameters<typeof summarize>[0]) {
  // Une session qui en prolonge une autre (même début à 1 s près) remplace la ligne existante
  run("DELETE FROM sessions WHERE start BETWEEN ? AND ? AND start <> ?", start - 1000, start + 1000, start);
  run("INSERT OR REPLACE INTO sessions (start, end, running, summary) VALUES (?, ?, ?, ?)", start, end, running ? 1 : 0, JSON.stringify(summarize(s)));
  // Sessions plus anciennes marquées terminées, et au plus 200 gardées
  run("UPDATE sessions SET running = 0 WHERE start < ?", start);
  run("DELETE FROM sessions WHERE start NOT IN (SELECT start FROM sessions ORDER BY start DESC LIMIT 200)");
}
function sessionHistory(current: number | null) {
  return all<{ start: number; end: number; running: number; summary: string }>("SELECT start, end, running, summary FROM sessions ORDER BY start DESC LIMIT 30")
    .map((r) => ({ start: r.start, end: r.end, running: !!r.running, current: r.start === current, ...(JSON.parse(r.summary) as SessionSummary) }));
}
// « Nouvelle session » : les données affichées repartent de maintenant
export function startNewSession() {
  run("INSERT OR REPLACE INTO cache (key, ts, body) VALUES ('session:manual', ?, '{}')", Date.now());
}

function cumulative(pts: [number, number][]) {
  let s = 0;
  const out = pts.map(([t, v]) => [t, (s += v)] as [number, number]);
  // au plus 300 points pour la courbe
  const step = Math.ceil(out.length / 300);
  return step > 1 ? out.filter((_, i) => i % step === 0 || i === out.length - 1) : out;
}

function liveChar(ad: AddonChar | null, events: LiveEvent[]) {
  if (!ad) return null;
  const base = ad.updated * 1000;
  const xpMaxOf = (lvl: number) => ad.xpByLevel?.[lvl] || XP_TABLE[lvl] || 0;
  let level = ad.level, xp = ad.xp ?? 0, xpMax = ad.xpMax || xpMaxOf(level), money = ad.money ?? 0;
  const profs: Record<string, { rank: number; max: number }> = Object.fromEntries((ad.professions ?? []).map((p) => [p.name, { rank: p.rank, max: p.max }]));
  let changed = 0;
  const levelUps: number[] = [];
  for (const e of events) {
    if (e.t <= base) continue;
    changed++;
    if (e.kind === "xp" && level < 60) {
      xp += e.xp ?? 0;
      while (xpMax > 0 && xp >= xpMax && level < 60) { xp -= xpMax; level++; xpMax = xpMaxOf(level); levelUps.push(e.t); }
    } else if (e.kind === "money") money += e.money ?? 0;
    // Défense, armes… passent aussi par ce message : on ne met à jour que les métiers connus
    else if (e.kind === "skill" && e.skill && profs[e.skill]) profs[e.skill] = { rank: e.rank ?? 0, max: Math.max(profs[e.skill].max, e.rank ?? 0) };
  }
  // "money" n'ajoute que l'or ramassé : achats et ventes ne passent pas dans le journal
  return { level, xp, xpMax, money, profs, base, changed, moneyApprox: changed > 0, levelUps };
}
