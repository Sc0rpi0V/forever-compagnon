// Plan de montée de métier le moins cher, avec les prix de l'HV du jour.
// Pour chaque point à gagner, on prend la recette au coût net le plus bas par point espéré :
// (composants − revente de l'objet créé) / chance de gagner un point. Les points consécutifs sur la même recette forment une étape.
import type { Price } from "./prices";
import { learnAt, recipeColor, skillChance, VENDOR_REAGENTS, type Wago, type WRecipe } from "./wago";

export type PlanMat = { id: number; name: string; n: number; have: number; price: number | null; vendor: boolean };
export type PlanStep = {
  from: number; to: number; spell: number; name: string; item: number | null; known: boolean; learnAt: number;
  color: number; crafts: number; mats: PlanMat[]; cost: number; resale: number; net: number; unknownPrice: boolean;
};
export type RecipeNow = { spell: number; name: string; item: number | null; known: boolean; color: number; chance: number;
  costPerPoint: number | null; craftable: number; mats: PlanMat[] };

export function unitPrice(w: Wago, prices: Map<number, Price>, id: number): { price: number | null; vendor: boolean } {
  if (VENDOR_REAGENTS.has(id) && w.items[id]?.buy) return { price: w.items[id].buy, vendor: true };
  const p = prices.get(id);
  return { price: p ? p.min : null, vendor: false };
}
// Revente d'un objet créé : HV (commission 5 %) si listé, sinon marchand
export function resaleOf(w: Wago, prices: Map<number, Price>, id: number | null) {
  if (!id) return 0;
  const p = prices.get(id);
  return Math.max(p ? Math.round(p.min * 0.95) : 0, w.items[id]?.sell ?? 0);
}

// Pour monter un métier on compte la revente au marchand : seule valeur garantie quand on crafte des dizaines d'exemplaires
function craftCost(w: Wago, prices: Map<number, Price>, r: WRecipe) {
  let cost = 0, unknown = false;
  for (const m of r.mats) {
    const { price } = unitPrice(w, prices, m.id);
    if (price == null) { unknown = true; cost += 1_000_000; } else cost += price * m.n; // prix inconnu : recette à éviter
  }
  return { cost, unknown, resale: (r.item ? w.items[r.item]?.sell ?? 0 : 0) * r.qty };
}

// Recettes proposées : apprises (addon) + celles que le guide Wowhead donne au maître ou chez un marchand.
// Les autres viennent souvent de patrons rares : le DB2 ne permet pas de les distinguer.
const allowedRecipe = (r: WRecipe, known: Set<number> | null, allowed: Map<number, number> | null) =>
  (!known && !allowed) || !!known?.has(r.spell) || !!allowed?.has(r.spell);

// Niveau d'apprentissage : apprise = tout de suite ; sinon celui du guide (les recettes s'apprennent pendant leur phase orange,
// avant le début du jaune que donne le DB2) ; à défaut, le début du jaune
const learnLevel = (r: WRecipe, known: Set<number> | null, allowed: Map<number, number> | null) =>
  known?.has(r.spell) ? 0 : allowed?.get(r.spell) ?? learnAt(r);

export function levelPlan(opts: {
  w: Wago; line: number; rank: number; target: number; prices: Map<number, Price>;
  known: Set<number> | null;        // recettes apprises (addon) ; null = inconnues
  allowed: Map<number, number> | null; // recettes du guide (maître, marchands) -> rang où le guide les fait
  onlyKnown: boolean; have: (id: number) => number;
}): PlanStep[] {
  const { w, line, rank, target, prices, known, allowed, onlyKnown, have } = opts;
  const pool = w.recipes.filter((r) => r.line === line && r.mats.length && allowedRecipe(r, known, allowed) && (!onlyKnown || !known || known.has(r.spell)));
  const costs = new Map(pool.map((r) => [r.spell, craftCost(w, prices, r)]));
  const steps: PlanStep[] = [];
  for (let s = rank; s < target; s++) {
    let best: WRecipe | null = null, bestScore = Infinity;
    for (const r of pool) {
      if (s < learnLevel(r, known, allowed)) continue;
      const ch = skillChance(r, s);
      if (ch <= 0.05) continue;
      const c = costs.get(r.spell)!;
      // Petit bonus aux recettes déjà apprises (pas de patron à acheter ni de maître à aller voir)
      const score = (c.cost - c.resale) / ch + (known && !known.has(r.spell) ? 200 : 0);
      if (score < bestScore) { bestScore = score; best = r; }
    }
    if (!best) break;
    const ch = skillChance(best, s);
    const last = steps[steps.length - 1];
    if (last && last.spell === best.spell) { last.to = s + 1; last.crafts += 1 / ch; }
    else steps.push({ from: s, to: s + 1, spell: best.spell, name: best.name, item: best.item, known: !known || known.has(best.spell),
      learnAt: learnLevel(best, known, allowed), color: recipeColor(best, s), crafts: 1 / ch, mats: [], cost: 0, resale: 0, net: 0, unknownPrice: costs.get(best.spell)!.unknown });
  }
  for (const st of steps) {
    st.crafts = Math.ceil(st.crafts);
    const r = pool.find((x) => x.spell === st.spell)!;
    const c = costs.get(st.spell)!;
    st.mats = r.mats.map((m) => ({ id: m.id, name: w.items[m.id]?.n ?? `Objet ${m.id}`, n: m.n * st.crafts, have: have(m.id), ...unitPrice(w, prices, m.id) }));
    st.cost = st.mats.reduce((a, m) => a + (m.price ?? 0) * m.n, 0);
    st.resale = c.resale * st.crafts;
    st.net = st.cost - st.resale;
  }
  return steps;
}

// Recettes qui font monter au rang actuel, triées par coût net par point
export function recipesNow(opts: { w: Wago; line: number; rank: number; prices: Map<number, Price>; known: Set<number> | null; allowed: Map<number, number> | null; have: (id: number) => number }): RecipeNow[] {
  const { w, line, rank, prices, known, allowed, have } = opts;
  return w.recipes.filter((r) => r.line === line && r.mats.length && allowedRecipe(r, known, allowed) && rank >= learnLevel(r, known, allowed) && recipeColor(r, rank) < 3)
    .map((r) => {
      const c = craftCost(w, prices, r);
      const chance = skillChance(r, rank);
      const mats = r.mats.map((m) => ({ id: m.id, name: w.items[m.id]?.n ?? `Objet ${m.id}`, n: m.n, have: have(m.id), ...unitPrice(w, prices, m.id) }));
      return { spell: r.spell, name: r.name, item: r.item, known: !known || known.has(r.spell), color: recipeColor(r, rank), chance,
        costPerPoint: c.unknown ? null : (c.cost - c.resale) / Math.max(0.05, chance),
        craftable: Math.min(...mats.map((m) => Math.floor(m.have / m.n))), mats };
    })
    .sort((a, b) => Number(b.known) - Number(a.known) || (a.costPerPoint ?? 1e12) - (b.costPerPoint ?? 1e12));
}
