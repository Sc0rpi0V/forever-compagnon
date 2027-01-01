// Données du client WoW Forever extraites par wago.tools (tables DB2 du build en cours, en français) :
// objets (nom, niveau, qualité, prix marchand), recettes de métier (seuils de couleur, composants, objet créé).
// Téléchargées une seule fois par build, gardées dans DATA_DIR/wago/<build>.json.
import fs from "node:fs";
import path from "node:path";
import { cached, getText } from "./http";
import { DATA_DIR } from "./paths";

const PRODUCT = "wowf";
const DIR = () => path.join(DATA_DIR, "wago");

// Lignes de compétence (SkillLine) des métiers
export const SKILL_LINE: Record<string, number> = {
  "Travail du cuir": 165, "Dépeçage": 393, "Cuisine": 185, "Secourisme": 129, "Premiers soins": 129, "Pêche": 356,
  "Forge": 164, "Alchimie": 171, "Couture": 197, "Ingénierie": 202, "Enchantement": 333, "Minage": 186, "Herboristerie": 182,
};

export type WItem = {
  n: string; q: number; il: number; rl: number; inv: number; sell: number; buy: number;
  c: number; s: number;      // catégorie (2 arme, 4 armure) et sous-type (1 tissu, 2 cuir, 3 mailles, 4 plaques ; 2 arc, 3 fusil…)
  ac: number;                // classes autorisées (masque, -1 = toutes)
  rs: number; rsr: number;   // métier et rang requis pour l'utiliser (lunettes d'ingénieur…)
};
// Format du cache : à incrémenter quand on ajoute des champs (force un nouveau téléchargement)
const FORMAT = 2;
export type WRecipe = {
  spell: number; line: number; name: string;
  min: number; lo: number; hi: number;   // rang requis, début du jaune, début du gris (vert = milieu)
  acq: number;                           // AcquireMethod (0 : maître ou patron, 1 : appris automatiquement)
  mats: { id: number; n: number }[]; item: number | null; qty: number;
};
export type Wago = { build: string; date: string | null; items: Record<number, WItem>; recipes: WRecipe[] };
export type WBuild = { version: string; created_at: string };

// Builds publiés pour WoW Forever (le premier est le plus récent)
export async function wagoBuilds(force = false) {
  return cached<WBuild[]>("wago:builds", 6 * 3600_000, async () => {
    const j = JSON.parse(await getText("https://wago.tools/api/builds", 20000));
    const list: WBuild[] = (j[PRODUCT] ?? []).map((b: WBuild) => ({ version: b.version, created_at: b.created_at }));
    if (!list.length) throw new Error("aucun build wowf sur wago.tools");
    return list.slice(0, 12);
  }, force);
}

// CSV (champs entre guillemets, "" pour un guillemet) -> lignes
function parseCSV(txt: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], f = "", q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) {
      if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function table(txt: string) {
  const rows = parseCSV(txt);
  const head = rows[0] ?? [];
  const idx = (name: string) => head.indexOf(name);
  return { rows: rows.slice(1).filter((r) => r.length > 1), idx };
}

async function download(build: string): Promise<Wago> {
  const csv = (t: string) => getText(`https://wago.tools/db2/${t}/csv?build=${build}&locale=frFR`, 60000);
  const [sparse, sla, reag, eff, names, item] = await Promise.all(["ItemSparse", "SkillLineAbility", "SpellReagents", "SpellEffect", "SpellName", "Item"].map(csv));

  const items: Record<number, WItem> = {};
  const s = table(sparse);
  const [iId, iName, iQ, iIl, iRl, iInv, iSell, iBuy, iAc, iRs, iRsr] = ["ID", "Display_lang", "OverallQualityID", "ItemLevel", "RequiredLevel",
    "InventoryType", "SellPrice", "BuyPrice", "AllowableClass", "RequiredSkill", "RequiredSkillRank"].map(s.idx);
  const num = (r: string[], i: number, d = 0) => (i >= 0 && r[i] !== undefined && r[i] !== "" ? +r[i] : d);
  for (const r of s.rows) items[+r[iId]] = { n: r[iName], q: +r[iQ], il: +r[iIl], rl: +r[iRl], inv: +r[iInv], sell: +r[iSell], buy: +r[iBuy],
    c: -1, s: -1, ac: num(r, iAc, -1), rs: num(r, iRs), rsr: num(r, iRsr) };
  const it = table(item);
  const [tId, tC, tS] = ["ID", "ClassID", "SubclassID"].map(it.idx);
  for (const r of it.rows) { const x = items[+r[tId]]; if (x) { x.c = +r[tC]; x.s = +r[tS]; } }

  const lines = new Set(Object.values(SKILL_LINE));
  const a = table(sla);
  const [aLine, aSpell, aMin, aLo, aHi, aAcq] = ["SkillLine", "Spell", "MinSkillLineRank", "TrivialSkillLineRankLow", "TrivialSkillLineRankHigh", "AcquireMethod"].map(a.idx);
  const recipes = new Map<number, WRecipe>();
  for (const r of a.rows) {
    const line = +r[aLine];
    if (!lines.has(line) || !+r[aHi]) continue; // sans seuil de gris : pas une recette qui fait monter
    recipes.set(+r[aSpell], { spell: +r[aSpell], line, name: "", min: +r[aMin], lo: +r[aLo], hi: +r[aHi], acq: +r[aAcq], mats: [], item: null, qty: 1 });
  }
  const g = table(reag);
  const gSpell = g.idx("SpellID");
  for (const r of g.rows) {
    const rec = recipes.get(+r[gSpell]);
    if (!rec) continue;
    for (let k = 0; k < 8; k++) {
      const id = +r[g.idx(`Reagent_${k}`)], n = +r[g.idx(`ReagentCount_${k}`)];
      if (id > 0 && n > 0) rec.mats.push({ id, n });
    }
  }
  const e = table(eff);
  const [eSpell, eEff, eItem, eBase] = ["SpellID", "Effect", "EffectItemType", "EffectBasePointsF"].map(e.idx);
  for (const r of e.rows) {
    if (r[eEff] !== "24") continue; // 24 = créer un objet
    const rec = recipes.get(+r[eSpell]);
    if (rec && !rec.item) { rec.item = +r[eItem] || null; rec.qty = Math.max(1, Math.round(+r[eBase] || 1)); }
  }
  const nm = table(names);
  const [nId, nName] = ["ID", "Name_lang"].map(nm.idx);
  for (const r of nm.rows) { const rec = recipes.get(+r[nId]); if (rec) rec.name = r[nName]; }
  for (const rec of recipes.values()) if (!rec.name && rec.item) rec.name = items[rec.item]?.n ?? `Recette ${rec.spell}`;

  const count = Object.keys(items).length;
  if (count < 1000 || recipes.size < 100) throw new Error(`tables wago incomplètes (${count} objets, ${recipes.size} recettes)`);
  return { build, date: null, items, recipes: [...recipes.values()] };
}

const gw = globalThis as { __wago?: Wago; __wagoLoading?: Promise<Wago | null> };

function latestOnDisk(): Wago | null {
  try {
    const files = fs.readdirSync(DIR()).filter((f) => f.endsWith(`.v${FORMAT}.json`)).map((f) => path.join(DIR(), f))
      .sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs);
    return files[0] ? JSON.parse(fs.readFileSync(files[0], "utf8")) : null;
  } catch {
    return null;
  }
}

// Données du build le plus récent ; en cas d'échec réseau, le dernier build téléchargé
export async function loadWago(): Promise<Wago | null> {
  if (gw.__wagoLoading) return gw.__wagoLoading;
  gw.__wagoLoading = (async () => {
    const builds = (await wagoBuilds()).value;
    const latest = builds?.[0];
    if (latest && gw.__wago?.build === latest.version) return gw.__wago;
    if (latest) {
      const file = path.join(DIR(), `${latest.version}.v${FORMAT}.json`);
      try {
        if (fs.existsSync(file)) gw.__wago = JSON.parse(fs.readFileSync(file, "utf8"));
        else {
          const w = await download(latest.version);
          w.date = latest.created_at;
          fs.mkdirSync(DIR(), { recursive: true });
          fs.writeFileSync(file, JSON.stringify(w));
          gw.__wago = w;
          // Un seul build gardé sur disque : on supprime les anciens (autres builds ou ancien format)
          for (const f of fs.readdirSync(DIR())) if (f.endsWith(".json") && path.join(DIR(), f) !== file) fs.rmSync(path.join(DIR(), f), { force: true });
        }
        return gw.__wago ?? null;
      } catch (e) {
        console.error("[forever] wago :", e);
      }
    }
    gw.__wago ??= latestOnDisk() ?? undefined;
    return gw.__wago ?? null;
  })().finally(() => { setTimeout(() => { gw.__wagoLoading = undefined; }, 60_000); });
  return gw.__wagoLoading;
}

// Couleur d'une recette à un rang donné, règle vérifiée sur les couleurs lues en jeu : 0 orange, 1 jaune, 2 vert, 3 gris
export function recipeColor(r: WRecipe, rank: number) {
  const mid = Math.floor((r.lo + r.hi) / 2);
  return rank < r.lo ? 0 : rank < mid ? 1 : rank < r.hi ? 2 : 3;
}
// Chance de gagner un point : orange = sûr, puis décroissance linéaire jusqu'au gris
export function skillChance(r: WRecipe, rank: number) {
  if (rank >= r.hi) return 0;
  if (rank < r.lo) return 1;
  return Math.max(0, Math.min(1, (r.hi - rank) / Math.max(1, r.hi - r.lo)));
}
// Rang à partir duquel la recette peut être apprise (le DB2 ne le donne pas toujours : on prend le début du jaune)
export const learnAt = (r: WRecipe) => (r.min > 1 ? r.min : r.lo);

// Composants vendus par les marchands (fil, sel, teintures, fioles…) : prix d'achat du DB2
export const VENDOR_REAGENTS = new Set([2320, 2321, 4291, 8343, 14341, 4289, 2324, 2325, 4340, 4341, 4342, 2604, 2605, 6260, 6261, 10290, 3371, 3372, 8925, 18256, 2678, 2692, 3713, 159, 1179, 2880, 3466, 3857]);
