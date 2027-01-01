// Spécialisation du personnage d'après ses talents, et poids des caractéristiques qui en découlent pour choisir l'équipement.
// Source : l'addon (talents lus en jeu, à jour au dernier /reload), sinon l'armurerie (souvent en retard de plusieurs semaines).
// Chaque arbre a son profil ; on les mélange au prorata des points dépensés (26/5/0 ≈ profil du 1er arbre).
import type { AddonTalentTab, AddonTrait } from "./savedvars";

type W = Record<string, number>;
// Pour chaque classe, les 3 arbres dans l'ordre du jeu : nom anglais (armurerie), nom français, poids des caractéristiques,
// et importance des dégâts de l'arme à distance / de mêlée.
type Tree = { en: string; fr: string; w: W; dist: number; melee: number };
const T = (en: string, fr: string, w: W, dist = 0, melee = 0): Tree => ({ en, fr, w, dist, melee });

const TREES: Record<string, Tree[]> = {
  HUNTER: [
    T("Beast Mastery", "Maîtrise des bêtes", { agi: 1, rap: 0.5, ap: 0.5, crit: 0.8, hit: 1, sta: 0.35, int: 0.2 }, 10, 1.5),
    T("Marksmanship", "Précision", { agi: 1, rap: 0.55, ap: 0.4, crit: 1, hit: 1.1, sta: 0.3, int: 0.15 }, 12, 1),
    T("Survival", "Survie", { agi: 1.15, ap: 0.5, str: 0.3, crit: 0.9, hit: 1, sta: 0.4 }, 6, 8),
  ],
  WARRIOR: [
    T("Arms", "Armes", { str: 1, ap: 0.5, crit: 1, hit: 1, agi: 0.5, sta: 0.4 }, 0, 10),
    T("Fury", "Fureur", { str: 1, ap: 0.5, crit: 1, hit: 1.1, agi: 0.5, sta: 0.4 }, 0, 8),
    T("Protection", "Protection", { sta: 1, def: 1, dodge: 0.8, str: 0.5, agi: 0.4, hit: 0.5 }, 0, 4),
  ],
  PALADIN: [
    T("Holy", "Sacré", { int: 1, sp: 0.9, spi: 0.5, sta: 0.4 }),
    T("Protection", "Protection", { sta: 1, def: 1, str: 0.5, sp: 0.4, int: 0.3 }, 0, 3),
    T("Retribution", "Vindicte", { str: 1, crit: 0.9, hit: 1, ap: 0.5, agi: 0.4, int: 0.3, sta: 0.4 }, 0, 10),
  ],
  ROGUE: [
    T("Assassination", "Assassinat", { agi: 1, ap: 0.5, crit: 1, hit: 1, str: 0.5, sta: 0.3 }, 0, 6),
    T("Combat", "Combat", { agi: 1, ap: 0.5, hit: 1.1, crit: 0.9, str: 0.5, sta: 0.3 }, 0, 9),
    T("Subtlety", "Finesse", { agi: 1, ap: 0.5, crit: 0.9, hit: 1, sta: 0.4 }, 0, 6),
  ],
  PRIEST: [
    T("Discipline", "Discipline", { int: 1, sp: 0.8, spi: 0.7, sta: 0.4 }),
    T("Holy", "Sacré", { int: 0.9, sp: 0.9, spi: 0.8, sta: 0.4 }),
    T("Shadow", "Ombre", { sp: 1, int: 0.7, hit: 0.8, spi: 0.4, sta: 0.5 }),
  ],
  SHAMAN: [
    T("Elemental", "Élémentaire", { sp: 1, int: 0.8, crit: 0.6, hit: 0.8, sta: 0.4 }),
    T("Enhancement", "Amélioration", { str: 1, agi: 0.8, ap: 0.5, crit: 0.9, hit: 1, int: 0.3, sta: 0.4 }, 0, 10),
    T("Restoration", "Restauration", { int: 1, sp: 0.9, spi: 0.4, sta: 0.4 }),
  ],
  MAGE: [
    T("Arcane", "Arcanes", { int: 1, sp: 1, spi: 0.4, hit: 0.8, sta: 0.4 }),
    T("Fire", "Feu", { sp: 1, int: 0.8, crit: 0.7, hit: 0.9, sta: 0.4 }),
    T("Frost", "Givre", { sp: 1, int: 0.8, hit: 0.9, crit: 0.5, sta: 0.5 }),
  ],
  WARLOCK: [
    T("Affliction", "Affliction", { sp: 1, int: 0.7, hit: 0.9, sta: 0.6 }),
    T("Demonology", "Démonologie", { sp: 1, int: 0.7, sta: 0.8, hit: 0.8 }),
    T("Destruction", "Destruction", { sp: 1, int: 0.7, crit: 0.6, hit: 0.9, sta: 0.5 }),
  ],
  DRUID: [
    T("Balance", "Équilibre", { sp: 1, int: 0.8, crit: 0.6, hit: 0.8, sta: 0.4 }),
    T("Feral Combat", "Combat farouche", { agi: 1, str: 0.9, ap: 0.5, crit: 0.9, hit: 1, sta: 0.6 }, 0, 2),
    T("Restoration", "Restauration", { int: 1, sp: 0.9, spi: 0.6, sta: 0.4 }),
  ],
};

export type Spec = {
  source: "addon" | "armory" | "none";
  trees: { name: string; points: number }[];   // dans l'ordre du jeu
  main: string | null;                          // arbre principal (nom français)
  label: string;                                // « Maîtrise des bêtes (26/5/0) »
  w: W; dist: number; melee: number;            // poids mélangés au prorata des points
};

type ArmoryTalents = { active?: boolean; trees: { name: string; points: number; talents?: { spellId?: number }[] }[] }[] | undefined;

// Talents du système moderne (client Forever) -> points par arbre, dans l'ordre du jeu.
// Regroupement : par arbre s'il y en a plusieurs, sinon par sous-arbre, sinon par colonnes de la grille (3 panneaux côte à côte).
// Chaque groupe est rattaché à l'arbre dont l'armurerie connaît le plus de sorts ; à défaut, ordre de gauche à droite.
export function tabsFromTraits(cls: string | null, traits: { trees: number; list: AddonTrait[] } | undefined, armory: ArmoryTalents): AddonTalentTab[] | undefined {
  const trees = cls ? TREES[cls] : undefined;
  if (!trees || !traits?.list.length) return undefined;
  const L = traits.list;
  let groups: AddonTrait[][];
  const byKey = (k: (t: AddonTrait) => number) => { const m = new Map<number, AddonTrait[]>(); for (const t of L) { const v = k(t); if (!m.has(v)) m.set(v, []); m.get(v)!.push(t); } return [...m.values()]; };
  if (new Set(L.map((t) => t.tree)).size >= 2) groups = byKey((t) => t.tree);
  else if (new Set(L.map((t) => t.sub).filter(Boolean)).size >= 2) groups = byKey((t) => t.sub);
  else {
    // Colonnes : on coupe aux deux plus grands écarts horizontaux
    const xs = [...new Set(L.map((t) => t.x))].sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => ({ at: x, gap: x - xs[i] })).sort((a, b) => b.gap - a.gap).slice(0, 2).map((g) => g.at).sort((a, b) => a - b);
    groups = [[], [], []];
    for (const t of L) groups[t.x >= (gaps[1] ?? Infinity) ? 2 : t.x >= (gaps[0] ?? Infinity) ? 1 : 0].push(t);
  }
  groups.sort((a, b) => Math.min(...a.map((t) => t.x)) - Math.min(...b.map((t) => t.x)));
  // Rattachement par les sorts connus de l'armurerie
  const act = armory?.find((t) => t.active) ?? armory?.[0];
  const spellTree = new Map<number, number>();
  trees.forEach((tr, i) => { for (const tal of act?.trees.find((x) => x.name === tr.en)?.talents ?? []) if (tal.spellId) spellTree.set(tal.spellId, i); });
  const out: AddonTalentTab[] = trees.map((tr) => ({ name: tr.fr, points: 0, list: [] }));
  const used = new Set<number>();
  const assign: number[] = groups.map((g) => {
    const votes = [0, 0, 0];
    for (const t of g) { const i = spellTree.get(t.spell); if (i != null) votes[i] += 1; }
    const best = votes.indexOf(Math.max(...votes));
    return votes[best] > 0 ? best : -1;
  });
  groups.forEach((g, gi) => {
    let idx = assign[gi];
    if (idx < 0 || used.has(idx)) idx = [0, 1, 2].find((i) => !used.has(i) && !assign.includes(i)) ?? [0, 1, 2].find((i) => !used.has(i)) ?? gi;
    used.add(idx);
    for (const t of g) { out[idx].points += t.rank; out[idx].list.push({ n: t.name, r: t.rank }); }
  });
  return out;
}

export function specOf(cls: string | null, addon: AddonTalentTab[] | undefined, armory: ArmoryTalents): Spec {
  const trees = cls ? TREES[cls] : undefined;
  const none: Spec = { source: "none", trees: [], main: null, label: "", w: {}, dist: 0, melee: 0 };
  if (!trees) return none;
  let points: number[] | null = null, source: Spec["source"] = "none";
  if (addon && addon.length === 3 && addon.some((t) => t.points > 0)) { points = addon.map((t) => t.points); source = "addon"; }
  else {
    const act = armory?.find((t) => t.active) ?? armory?.[0];
    if (act?.trees?.length) {
      points = trees.map((tr) => act.trees.find((x) => x.name === tr.en)?.points ?? 0);
      if (points.some((p) => p > 0)) source = "armory"; else points = null;
    }
  }
  if (!points) return { ...none, trees: trees.map((t) => ({ name: t.fr, points: 0 })) };
  const total = points.reduce((a, b) => a + b, 0);
  const w: W = {};
  let dist = 0, melee = 0;
  trees.forEach((tr, i) => {
    const share = points![i] / total;
    for (const [k, v] of Object.entries(tr.w)) w[k] = (w[k] ?? 0) + v * share;
    dist += tr.dist * share; melee += tr.melee * share;
  });
  const mainIdx = points.indexOf(Math.max(...points));
  return { source, trees: trees.map((t, i) => ({ name: t.fr, points: points![i] })), main: trees[mainIdx].fr,
    label: `${trees[mainIdx].fr} (${points.join("/")})`, w, dist, melee };
}
