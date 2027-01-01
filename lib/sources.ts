// Sources web : armurerie WoW Forever, Wowhead Forever (FR), Timesaver, foreverwow.gg, flux Blizzard.
// Tout passe par le cache SQLite : l'app reste utilisable hors ligne avec les dernières données connues.
import { cached, clean, getText, peek, pool } from "./http";

const H = 3600_000;
export const WH = "https://www.wowhead.com/forever/fr/";

// ---------- Armurerie ----------
export type ArmoryItem = { slot: string; id: number; name: string; quality: string; ilvl: number; icon?: string };
export type Armory = {
  name: string; level: number; race: string; className: string; faction: string; guild?: string;
  lastLogin?: number; averageIlvl?: number; gearscore?: number; avatar?: string; render?: string;
  items: ArmoryItem[]; stats: Record<string, number>;
  talents: { active: boolean; trees: { name: string; points: number }[] }[];
};
export const armoryPage = (c: { name: string; region: string; server: string }) =>
  `https://armorywowforever.com/c/forever/${c.region}/${c.server}/${c.name.replace(/ /g, "-")}`;

export function armory(c: { name: string; region: string; server: string }, force = false) {
  const slug = encodeURIComponent(c.name.replace(/ /g, "-"));
  return cached<Armory>(`armory:${c.region}:${c.server}:${slug}`, 30 * 60_000, async () =>
    JSON.parse(await getText(`https://armorywowforever.com/api/character/forever/${c.region}/${c.server}/${slug}`, 25000)), force);
}

// ---------- Infobulles Wowhead (noms FR, stats, prix vendeur, icône) ----------
export type Tip = {
  id: number; name: string | null; quality?: number; icon?: string; sell: number; req: number | null; ilvl: number | null;
  slot: string | null; type: string | null; hunterOk: boolean; agi: number; sta: number; str: number; int: number; dps: number;
  bonus: string[]; err?: string;
};
const TT_SLOT: Record<string, string> = {
  "Tête": "HEAD", "Cou": "NECK", "Epaule": "SHOULDER", "Épaule": "SHOULDER", "Épaules": "SHOULDER", "Dos": "BACK", "Torse": "CHEST",
  "Poignets": "WRIST", "Mains": "HANDS", "Taille": "WAIST", "Jambes": "LEGS", "Pieds": "FEET", "Doigt": "FINGER", "Bijou": "TRINKET",
  "Distance": "RANGED", "Deux mains": "MAIN_HAND", "À une main": "MAIN_HAND", "Main droite": "MAIN_HAND", "Main gauche": "OFF_HAND",
};
function gold(html: string) {
  let out = 0;
  for (const [k, mult] of [["moneygold", 10000], ["moneysilver", 100], ["moneycopper", 1]] as const) {
    const m = new RegExp(k + '">(\\d+)<').exec(html);
    if (m) out += +m[1] * mult;
  }
  return out;
}
async function loadTip(id: number): Promise<Tip> {
  const j = JSON.parse(await getText(`https://nether.wowhead.com/forever/tooltip/item/${id}?locale=2`, 15000));
  const raw: string = j.tooltip || "";
  const t = raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const num = (re: RegExp) => { const m = re.exec(t); return m ? +m[1] : null; };
  const sl = /\b(Tête|Cou|Épaules|Épaule|Epaule|Dos|Torse|Poignets|Mains|Taille|Jambes|Pieds|Doigt|Bijou|Distance|Deux mains|À une main|Main droite|Main gauche)\b/.exec(t);
  const ty = /\b(Cuir|Mailles|Tissu|Plaques)\b/.exec(t);
  const cl = /Classes : ([^.]+?) Niveau/.exec(t);
  const dps = /\(([\d.,]+) dégâts par seconde\)/.exec(t);
  return {
    id, name: j.name ?? null, quality: j.quality, icon: j.icon, sell: gold(raw), req: num(/Niveau (\d+) requis/),
    ilvl: num(/Niveau d'objet (\d+)/), slot: sl ? TT_SLOT[sl[1]] : null, type: ty ? ty[1] : null,
    hunterOk: !cl || cl[1].includes("Chasseur"),
    agi: num(/\+(\d+) Agilité/) ?? 0, sta: num(/\+(\d+) Endurance/) ?? 0, str: num(/\+(\d+) Force/) ?? 0, int: num(/\+(\d+) Intelligence/) ?? 0,
    dps: dps ? parseFloat(dps[1].replace(",", ".")) : 0,
    bonus: t.match(/\+\d+ (?:Agilité|Endurance|Intelligence|Force|Esprit)/g) ?? [],
  };
}
export async function tips(ids: number[]): Promise<Record<number, Tip>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  const res = await pool(uniq, 8, async (id) => {
    const r = await cached<Tip>(`tip:${id}`, 14 * 24 * H, () => loadTip(id));
    const t = r.value ?? ({ id, name: null, sell: 0, req: null, ilvl: null, slot: null, type: null, hunterOk: true, agi: 0, sta: 0, str: 0, int: 0, dps: 0, bonus: [], err: r.error ?? "" } as Tip);
    // Nom pas encore traduit sur Wowhead Forever ("[Eyegouger]") : l'objet vient de Classic, où il l'est ("Arrache-yeux")
    if (t.name?.startsWith("[")) {
      const fr = await cached<string | null>(`tipfr:${id}`, 30 * 24 * H, async () =>
        JSON.parse(await getText(`https://nether.wowhead.com/classic/tooltip/item/${id}?locale=2`, 15000)).name ?? null);
      if (fr.value && !fr.value.startsWith("[")) return { ...t, name: fr.value };
    }
    return t;
  });
  return Object.fromEntries(res.map((t) => [t.id, t]));
}
export const tipNow = (id: number) => peek<Tip>(`tip:${id}`);
export const iconUrl = (icon?: string, size: "small" | "medium" | "large" = "large") =>
  icon ? `https://wow.zamimg.com/images/wow/icons/${size}/${icon}.jpg` : null;

// ---------- Guides de métier Wowhead (étapes 1-300 avec matériaux) ----------
export type ProfStep = { from: number; to: number; recipe: string; spell: number | null; crafts: number; mats: { id: number; n: number; name: string }[]; learned: string };
export const PROF_SLUG: Record<string, string> = {
  "Travail du cuir": "leatherworking", "Dépeçage": "skinning", "Cuisine": "cooking", "Secourisme": "first-aid", "Premiers soins": "first-aid",
  "Pêche": "fishing", "Alchimie": "alchemy", "Forge": "blacksmithing", "Enchantement": "enchanting", "Ingénierie": "engineering",
  "Couture": "tailoring", "Minage": "mining", "Herboristerie": "herbalism",
  Leatherworking: "leatherworking", Skinning: "skinning", Cooking: "cooking", "First Aid": "first-aid", Fishing: "fishing",
};
export function profGuide(slug: string, force = false) {
  return cached<ProfStep[]>(`guide:${slug}`, 24 * H, async () => {
    const b = await getText(`${WH}profession-leveling-guides/${slug}`, 25000);
    const steps: ProfStep[] = [];
    for (const tr of b.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
      const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      if (tds.length < 4) continue;
      const range = /(\d+)\s*[–-]\s*(\d+)/.exec(clean(tds[0]));
      if (!range) continue;
      const spell = /spell=(\d+)/.exec(tds[1]);
      const mats = [...tds[3].matchAll(/(\d+)\s*<a[^>]*?item=(\d+)[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ n: +m[1], id: +m[2], name: clean(m[3]) }));
      steps.push({ from: +range[1], to: +range[2], recipe: clean(tds[1]), spell: spell ? +spell[1] : null, crafts: +clean(tds[2]) || 0, mats, learned: clean(tds[4] ?? "") });
    }
    if (!steps.length) throw new Error("tableau du guide introuvable");
    return steps;
  }, force);
}

// ---------- Timesaver : équipement par palier de 5 niveaux ----------
export type TsRow = [slot: string, id: number | null, name: string | null, src: string];
const SRC_FR: [string, string][] = [["Quest:", "Quête :"], ["Crafted: Leatherworking", "Craft : travail du cuir"], ["Crafted:", "Craft :"],
  ["Vendor:", "Marchand :"], ["Container", "Conteneur"], ["Drop:", "Butin :"]];
export function srcFr(x: string) {
  for (const [a, b] of SRC_FR) x = x.split(a).join(b);
  x = x.replace("Illiyana Moonblaze", "Illiyana Moonblaze (réputation Goulet des Chanteguerres)");
  x = x.replace(/ — (Alliance|Horde)\b.*$/, "");
  return x.replace(/ — lvl (\d+(?:-\d+)?)/g, " · niv. $1");
}
export const SLOT_TS: Record<string, string> = {
  Head: "Tête", Neck: "Cou", Shoulder: "Épaules", Back: "Dos", Chest: "Torse", Wrist: "Poignets", Hands: "Mains", Waist: "Taille",
  Legs: "Jambes", Feet: "Pieds", Finger: "Doigt", Trinket: "Bijou", "Main Hand": "Main droite", "Off Hand": "Main gauche",
  "Two-Hand": "Deux mains", Ranged: "Distance",
};
function parseTs(b: string): Record<number, TsRow[]> {
  const out: Record<number, TsRow[]> = {};
  const chunks: [number, string][] = [];
  const pre = /pre-raid BiS \(level 60\)[\s\S]*?<table[\s\S]*?<\/table>/.exec(b);
  if (pre) chunks.push([61, pre[0]]);
  for (const blk of b.split(/<summary[^>]*>/).slice(1)) {
    const m = /^\s*Level (?:<!-- -->)?(\d+)(?:<!-- -->)?/.exec(blk);
    if (m && blk.includes("<table")) chunks.push([+m[1], blk.slice(0, blk.indexOf("</table>"))]);
  }
  for (const [lvl, tb] of chunks) {
    const rows: TsRow[] = [];
    for (const tr of tb.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
      const th = /<th[^>]*>([\s\S]*?)<\/th>/.exec(tr);
      const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => x[1]);
      if (!th || !tds.length) continue;
      const slot = clean(th[1]);
      if (!SLOT_TS[slot]) continue;
      const a = /item=(\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(tds[0]);
      if (!a) { rows.push([slot, null, null, ""]); continue; }
      const srcm = /<span class="block[^"]*"[^>]*>([\s\S]*)<\/span>/.exec(tds[0]);
      rows.push([slot, +a[1], clean(a[2]), srcm ? srcFr(clean(srcm[1])) : ""]);
    }
    if (rows.length) out[lvl] = rows;
  }
  return out;
}
const TS = "https://timesaver.gg/tools/wow-forever/leveling-gear/hunter/";
export const TS_SPECS = { bm: "beast-mastery", mm: "marksmanship", sv: "survival" } as const;
export function timesaver(spec: keyof typeof TS_SPECS, force = false) {
  return cached(`ts:${spec}`, 24 * H, async () => {
    const r = parseTs(await getText(TS + TS_SPECS[spec], 25000));
    if (!Object.keys(r).length) throw new Error("aucun tableau reconnu");
    return r;
  }, force);
}

// ---------- foreverwow.gg : top 10 par emplacement (variante JcJ) ----------
export type FwRow = { id: number; name_en: string; src: string; lvl: number; agi: number; sta: number; str: number; dps: number; ilvl: number; confirmed: boolean };
function parseFw(b: string): Record<string, FwRow[]> {
  const out: Record<string, FwRow[]> = {};
  const parts = b.split(/best ([A-Za-z -]+?) for [A-Za-z ]+Hunter/);
  for (let k = 1; k < parts.length - 1; k += 2) {
    const slot = parts[k].trim();
    const rows: FwRow[] = [];
    for (const li of parts[k + 1].matchAll(/<li data-f="([a-z]*)"([\s\S]*?)<\/li>/g)) {
      const [, fac, x] = li;
      if (fac && !fac.includes("a")) continue; // objet Horde seulement
      const m = /item=(\d+)"[^>]*data-name[^>]*>([\s\S]*?)<\/a>/.exec(x);
      if (!m) continue;
      const srcm = /<span class="block truncate[^"]*">([\s\S]*?)<\/span>/.exec(x);
      const src = srcm ? clean(srcm[1]) : "";
      const lvm = /title="Usable at level">\s*(\d+)/.exec(x);
      const chips = [...x.matchAll(/<span class="chip[^"]*">([\s\S]*?)<\/span>/g)].map((c) => clean(c[1]));
      const st = (w: string) => chips.filter((c) => new RegExp(`^\\+\\d+ ${w}$`).test(c)).reduce((a, c) => a + parseInt(c.slice(1)), 0);
      const dpsC = chips.find((c) => c.includes("DPS"));
      const ilC = chips.find((c) => /^ilvl \d+$/.test(c));
      rows.push({ id: +m[1], name_en: clean(m[2]), src, lvl: lvm ? +lvm[1] : 0, agi: st("Agility"), sta: st("Stamina"), str: st("Strength"),
        dps: dpsC ? parseFloat(dpsC) : 0, ilvl: ilC ? +ilC.split(" ")[1] : 999, confirmed: !src.includes("unconfirmed") });
    }
    if (rows.length) out[slot] = rows;
  }
  return out;
}
export function foreverwow(level: number, force = false) {
  return cached(`fw:${level}`, 24 * H, async () => {
    const r = parseFw(await getText(`https://foreverwow.gg/hunter/beastmastery/level-${level}/`, 25000));
    if (!Object.keys(r).length) throw new Error("aucun tableau reconnu");
    return r;
  }, force);
}

// ---------- Messages Blizzard (classicwowforever.com) ----------
export type News = { date: string | null; title: string; resume: string; url: string; hunter: boolean };
export function news(force = false) {
  return cached<News[]>("news", 3 * H, async () => {
    const x = await getText("https://classicwowforever.com/blue-tracker/feed.xml", 25000);
    const tag = (s: string, t: string) => {
      const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(s);
      return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim() : "";
    };
    return (x.match(/<item>[\s\S]*?<\/item>/g) ?? []).slice(0, 15).map((it) => {
      const title = clean(tag(it, "title")), desc = clean(tag(it, "description"));
      const d = new Date(tag(it, "pubDate"));
      return { date: isNaN(+d) ? null : d.toISOString(), title: title.replace(/^WoW Forever (blue post|news|patch notes)\s*:?\s*/i, ""),
        resume: desc, url: tag(it, "link"), hunter: /\bHunters?\b|Chasseur/.test(title + " " + desc) };
    });
  }, force);
}

// ---------- Infobulles de recette (composants + objet créé) ----------
export type SpellTip = { id: number; name: string | null; icon?: string; mats: { id: number; n: number; name: string }[]; item: number | null };
async function loadSpell(id: number): Promise<SpellTip> {
  const j = JSON.parse(await getText(`https://nether.wowhead.com/forever/tooltip/spell/${id}?locale=2`, 15000));
  const raw: string = j.tooltip || "";
  const comp = /Composants\s*:?\s*<br \/>\s*<div class="indent[^"]*">([\s\S]*?)<\/div>/.exec(raw);
  const mats = comp ? [...comp[1].matchAll(/item=(\d+)[^"]*">([\s\S]*?)<\/a>(?:&nbsp;\((\d+)\))?/g)].map((m) => ({ id: +m[1], name: clean(m[2]), n: m[3] ? +m[3] : 1 })) : [];
  const after = comp ? raw.slice(raw.indexOf(comp[0]) + comp[0].length) : raw;
  const out = /<span class="q\d?"><a href="\/forever\/fr\/item=(\d+)/.exec(after);
  return { id, name: j.name ?? null, icon: j.icon, mats, item: out ? +out[1] : null };
}
export async function spellTips(ids: number[]): Promise<Record<number, SpellTip>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  const res = await pool(uniq, 8, async (id) => (await cached<SpellTip>(`spell:${id}`, 30 * 24 * H, () => loadSpell(id))).value ?? { id, name: null, mats: [], item: null });
  return Object.fromEntries(res.map((t) => [t.id, t]));
}
