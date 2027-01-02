// Crafts qui améliorent l'équipement, pour chaque métier de fabrication appris par le personnage (pas seulement le travail du cuir).
// Un objet n'est proposé que s'il existe dans les deux sources : les données du client WoW Forever (wago.tools)
// et Wowhead Forever (infobulle trouvée). Classe, armure portable, niveau requis et métier requis sont vérifiés.
import type { Price } from "./prices";
import { unitPrice } from "./levelplan";
import { iconUrl, tips, WH, type Tip } from "./sources";
import { learnAt, SKILL_LINE, type Wago, type WItem } from "./wago";
import { canWear } from "./paliers";

// InventoryType -> emplacement(s) de l'armurerie
const INV_SLOT: Record<number, string[]> = {
  1: ["HEAD"], 2: ["NECK"], 3: ["SHOULDER"], 5: ["CHEST"], 20: ["CHEST"], 6: ["WAIST"], 7: ["LEGS"], 8: ["FEET"], 9: ["WRIST"],
  10: ["HANDS"], 11: ["FINGER_1", "FINGER_2"], 12: ["TRINKET_1", "TRINKET_2"], 16: ["BACK"], 15: ["RANGED"], 26: ["RANGED"],
  25: ["RANGED"], 14: ["OFF_HAND"],
};
const CLASS_BIT: Record<string, number> = { WARRIOR: 1, PALADIN: 2, HUNTER: 4, ROGUE: 8, PRIEST: 16, SHAMAN: 64, MAGE: 128, WARLOCK: 256, DRUID: 1024 };
const CLASS_TOKEN: Record<string, string> = { Warrior: "WARRIOR", Paladin: "PALADIN", Hunter: "HUNTER", Rogue: "ROGUE", Priest: "PRIEST",
  Shaman: "SHAMAN", Mage: "MAGE", Warlock: "WARLOCK", Druid: "DRUID" };
// Armures portables : [sous-type, niveau minimum] (mailles et plaques s'apprennent au niveau 40)
const ARMOR: Record<string, [number, number][]> = {
  WARRIOR: [[1, 1], [2, 1], [3, 1], [4, 40], [6, 1]], PALADIN: [[1, 1], [2, 1], [3, 1], [4, 40], [6, 1]],
  HUNTER: [[1, 1], [2, 1], [3, 40]], SHAMAN: [[1, 1], [2, 1], [3, 40], [6, 1]], ROGUE: [[1, 1], [2, 1]], DRUID: [[1, 1], [2, 1]],
  PRIEST: [[1, 1]], MAGE: [[1, 1]], WARLOCK: [[1, 1]],
};
// Armes à distance portables (arc 2, fusil 3, arbalète 18, baguette 19, armes de jet 16)
const RANGED: Record<string, number[]> = { HUNTER: [2, 3, 18, 16], WARRIOR: [2, 3, 18, 16], ROGUE: [2, 3, 18, 16], PRIEST: [19], MAGE: [19], WARLOCK: [19] };
// Poids des caractéristiques par classe (pour écarter les objets sans intérêt et départager)
const WEIGHTS: Record<string, Partial<Record<"agi" | "sta" | "str" | "int", number>>> = {
  HUNTER: { agi: 1, sta: 0.5, int: 0.3 }, ROGUE: { agi: 1, str: 0.4, sta: 0.5 }, WARRIOR: { str: 1, sta: 0.7, agi: 0.4 },
  PALADIN: { str: 1, int: 0.6, sta: 0.6 }, SHAMAN: { int: 0.8, str: 0.6, agi: 0.5, sta: 0.5 }, DRUID: { int: 0.7, agi: 0.7, str: 0.5, sta: 0.5 },
  PRIEST: { int: 1, sta: 0.6 }, MAGE: { int: 1, sta: 0.6 }, WARLOCK: { int: 1, sta: 0.6 },
};
const SLOT_FR: Record<string, string> = { HEAD: "Tête", NECK: "Cou", SHOULDER: "Épaules", BACK: "Dos", CHEST: "Torse", WRIST: "Poignets",
  HANDS: "Mains", WAIST: "Taille", LEGS: "Jambes", FEET: "Pieds", FINGER_1: "Doigt", FINGER_2: "Doigt", TRINKET_1: "Bijou", TRINKET_2: "Bijou",
  OFF_HAND: "Main gauche", RANGED: "Distance" };
const QUAL = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY"];

export type GearCraft = {
  prof: string; slot: string; slotKey: string; item: number; name: string; url: string; icon: string | null; quality: string;
  ilvl: number; req: number; gain: number; bonus: string; current: string;
  spell: number; recipe: string; known: boolean; rank: number; skillNeeded: number; canLearn: boolean; now: boolean;
  cost: number | null; unknownPrice: boolean;
  verified: boolean;   // nom et existence confirmés en jeu par l'addon
};
export type GearCraftGroup = { prof: string; rank: number; items: GearCraft[]; checked: number; rejected: number };

export function classToken(raw?: string | null) {
  if (!raw) return null;
  return CLASS_BIT[raw.toUpperCase()] ? raw.toUpperCase() : CLASS_TOKEN[raw] ?? null;
}

// Niveau à partir duquel une classe porte ce type d'armure (null : jamais) ; 0 = objets sans type (cape, bijou…)
export function armorMinLevel(cls: string, sub: number): number | null {
  if (sub === 0) return 0;
  const a = ARMOR[cls]?.find(([s]) => s === sub);
  return a ? a[1] : null;
}

// Peut-on porter cet objet ? (classe, armure, arme à distance, niveau où l'armure s'apprend)
function wearable(wi: WItem, cls: string, level: number): { ok: boolean; minLevel: number } {
  if (wi.ac > 0 && !(wi.ac & CLASS_BIT[cls])) return { ok: false, minLevel: 0 };
  if (wi.c === 4) {
    if (wi.inv === 16 || [2, 11, 12].includes(wi.inv) || wi.s === 0) return { ok: true, minLevel: 0 }; // cape, cou, anneau, bijou
    const a = ARMOR[cls]?.find(([sub]) => sub === wi.s);
    return a ? { ok: true, minLevel: a[1] } : { ok: false, minLevel: 0 };
  }
  if (wi.c === 2) return { ok: (RANGED[cls] ?? []).includes(wi.s), minLevel: 0 };
  return { ok: false, minLevel: 0 };
}

const statScore = (t: Tip, cls: string, spec?: Record<string, number>) => {
  const w: Partial<Record<string, number>> = spec ?? WEIGHTS[cls] ?? {};
  return (t.agi ?? 0) * (w.agi ?? 0) + (t.sta ?? 0) * (w.sta ?? 0) + (t.str ?? 0) * (w.str ?? 0) + (t.int ?? 0) * (w.int ?? 0);
};
// Total des caractéristiques principales (Esprit compris, lu dans l'infobulle)
const statTotal = (t: Tip) => t.bonus.reduce((a, b) => a + (parseInt(b.replace(/[^\d]/g, ""), 10) || 0), 0);
// Écart de rang accepté pour une recette pas encore accessible (« bientôt »)
const SKILL_WINDOW = 25;

export async function gearCrafts(opts: {
  w: Wago; cls: string | null; level: number; prices: Map<number, Price>;
  profs: { name: string; rank: number }[];
  known: Record<string, Set<number> | null>;   // recettes apprises par métier (addon), null si inconnues
  equipped: Record<string, { ilvl: number | null; name: string }>;
  // Vérification en jeu (addon) : objet introuvable, nom exact, et signalement des objets proposés pour les faire vérifier
  game?: { missing: (id: number) => boolean; name: (id: number) => string | undefined; checked: (id: number) => void };
  weights?: Record<string, number>;   // poids des caractéristiques selon les talents (lib/talents.ts)
  wearProfs?: Set<string> | null;     // armes et armures maîtrisées (addon)
}): Promise<GearCraftGroup[]> {
  const { w, cls, level, prices, profs, known, equipped, game, weights, wearProfs } = opts;
  if (!cls) return [];
  const groups: GearCraftGroup[] = [];
  for (const p of profs) {
    const line = SKILL_LINE[p.name];
    if (!line) continue;
    const kn = known[p.name] ?? null;
    // 1. Candidats d'après les données du client
    const cands: { r: (typeof w.recipes)[number]; wi: WItem; slotKey: string; gain: number; need: number; cur: string }[] = [];
    for (const r of w.recipes) {
      if (r.line !== line || !r.item) continue;
      const wi = w.items[r.item];
      const slots = wi && INV_SLOT[wi.inv];
      if (!wi || !slots || wi.q < 1) continue;
      const wear = wearable(wi, cls, level);
      if (!wear.ok) continue;
      // Maîtrises lues en jeu : arme ou armure que le personnage ne sait pas porter -> écartée
      if (wearProfs && !canWear({ weapon: wi.c === 2, sub: wi.s, inv: wi.inv }, cls, level + 5, level, wearProfs)) continue;
      if (wi.rs && wi.rs !== line && !profs.some((x) => SKILL_LINE[x.name] === wi.rs)) continue; // métier requis pour le porter
      const need = Math.max(wi.rl, wear.minLevel);
      if (need > level + 5) continue;
      // Recette accessible : déjà apprise, ou à moins de SKILL_WINDOW rangs
      if (!kn?.has(r.spell) && learnAt(r) > p.rank + SKILL_WINDOW) continue;
      // Anneaux et bijoux : on compare au plus faible des deux emplacements
      const curKey = slots.reduce((a, k) => ((equipped[k]?.ilvl ?? 0) < (equipped[a]?.ilvl ?? 0) ? k : a), slots[0]);
      const gain = wi.il - (equipped[curKey]?.ilvl ?? 0);
      if (gain <= 0) continue;
      cands.push({ r, wi, slotKey: curKey, gain, need, cur: equipped[curKey]?.name ?? "— vide —" });
    }
    // 2. Vérification sur Wowhead Forever (existence + caractéristiques) des meilleurs candidats seulement
    cands.sort((a, b) => b.gain - a.gain);
    const top = cands.slice(0, 60);
    const info = await tips(top.map((c) => c.r.item!));
    let rejected = 0;
    const items: GearCraft[] = [];
    for (const c of top) {
      const t = info[c.r.item!];
      if (!t || !t.name || t.err) { rejected++; continue; } // absent de Wowhead Forever : pas proposé
      if (game?.missing(c.r.item!)) { rejected++; continue; } // introuvable en jeu (vérifié par l'addon)
      if (!t.hunterOk && cls === "HUNTER") { rejected++; continue; }
      // Caractéristiques surtout inutiles pour la classe (ex. Intelligence + Esprit pour un chasseur) : écarté
      const total = statTotal(t);
      if (total > 0 && statScore(t, cls, weights) / total < 0.45) { rejected++; continue; }
      let cost = 0, unknownPrice = false;
      for (const m of c.r.mats) { const up = unitPrice(w, prices, m.id); if (up.price == null) unknownPrice = true; else cost += up.price * m.n; }
      const skillNeeded = learnAt(c.r);
      items.push({
        prof: p.name, slot: SLOT_FR[c.slotKey] ?? c.slotKey, slotKey: c.slotKey, item: c.r.item!,
        name: game?.name(c.r.item!) || c.wi.n || t.name.replace(/^\[|\]$/g, ""), verified: !!game?.name(c.r.item!),
        url: `${WH}item=${c.r.item}`, icon: iconUrl(t.icon, "medium"), quality: QUAL[c.wi.q] ?? "COMMON",
        ilvl: c.wi.il, req: c.need, gain: c.gain,
        bonus: [t.dps ? `${t.dps.toFixed(1).replace(".", ",")} DPS` : "", ...t.bonus].filter(Boolean).join(", "), current: c.cur,
        spell: c.r.spell, recipe: c.r.name, known: !!kn?.has(c.r.spell), rank: p.rank, skillNeeded, canLearn: p.rank >= skillNeeded,
        // « Maintenant » : niveau atteint et recette apprise ou apprenable à ton rang
        now: c.need <= level && (!!kn?.has(c.r.spell) || p.rank >= skillNeeded), cost: unknownPrice ? null : cost, unknownPrice,
      });
    }
    // 3. Le meilleur par emplacement, maintenant et bientôt (départage : recette apprise, puis gain, puis caractéristiques)
    items.sort((a, b) => Number(b.now) - Number(a.now) || Number(b.known) - Number(a.known) || b.gain - a.gain);
    const seen = new Set<string>();
    const best = items.filter((x) => { const k = `${x.slot}|${x.now}`; if (seen.has(k)) return false; seen.add(k); return true; });
    for (const x of best) game?.checked(x.item); // à faire vérifier en jeu
    groups.push({ prof: p.name, rank: p.rank, items: best, checked: top.length, rejected });
  }
  return groups;
}
