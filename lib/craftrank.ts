// Classement des crafts (reprend le classeur « Calculateur_craft_WoW.xlsx ») :
// pour chaque recette, coût des composants, vente nette (commission HV), gain contre la revente des composants,
// bénéfice si on achète tout, ROI et décision. Recettes et composants viennent du jeu, les prix de l'HV.
import { getConfig } from "./config";
import { unitPrice } from "./levelplan";
import { loadPrices } from "./prices";
import { getProfitSaved } from "./profit";
import { readAddonChar } from "./savedvars";
import { PROF_SLUG, profGuide } from "./sources";
import { loadWago, recipeColor, SKILL_LINE } from "./wago";

export type CraftMat = { id: number; name: string; n: number; price: number | null; vendor: boolean; have: number };
export type CraftRow = {
  spell: number; prof: string; name: string; item: number | null; itemName: string; qty: number; known: boolean; color: number | null;
  mats: CraftMat[];
  sale: number | null;          // prix HV d'une unité de l'objet créé (plus bas)
  saleMedian: number | null; vendorSell: number; listed: number | null;
  craftable: number;            // faisable avec ce que tu as (sacs + banque)
};
export type CraftSaved = { commission: number; catalog: Record<number, number>; qty: Record<number, number>; scope: "known" | "guide" | "all" };

export const DEFAULT_CRAFT: CraftSaved = { commission: 0.05, catalog: {}, qty: {}, scope: "known" };

export async function craftData() {
  const cfg = getConfig();
  const { char: ad } = readAddonChar(cfg.wowDir, cfg.name);
  const w = await loadWago();
  const prices = loadPrices(cfg.wowDir, ad?.faction || "Alliance");
  const have = (id: number) => (ad?.bags[id] ?? 0) + (ad?.bank[id] ?? 0);
  const saved = { ...DEFAULT_CRAFT, ...(getProfitSaved().craft ?? {}) } as CraftSaved;
  const profs = (ad?.professions ?? []).filter((p) => SKILL_LINE[p.name] && !["skinning", "mining", "herbalism"].includes(PROF_SLUG[p.name] ?? ""));
  if (!profs.length) profs.push({ name: "Travail du cuir", rank: 0, max: 0 });

  const rows: CraftRow[] = [];
  for (const p of profs) {
    const rec = ad?.recipes?.[p.name];
    const known = new Set((rec?.list ?? []).map((r) => r.id));
    const guide = new Set(((await profGuide(PROF_SLUG[p.name] ?? "leatherworking")).value ?? []).map((s) => s.spell ?? 0));
    const line = SKILL_LINE[p.name];
    const pool = new Map<number, { name: string; mats: { id: number; n: number }[]; item: number | null; qty: number; color: number | null; known: boolean }>();
    // Recettes apprises lues en jeu (composants exacts), puis celles du jeu selon la portée choisie
    for (const r of rec?.list ?? []) if (r.mats?.length) pool.set(r.id, { name: r.name, mats: r.mats, item: r.item ?? null, qty: r.qty ?? 1, color: r.diff, known: true });
    if (w) for (const r of w.recipes) {
      if (r.line !== line || pool.has(r.spell) || !r.mats.length) continue;
      const inScope = saved.scope === "all" || (saved.scope === "guide" && guide.has(r.spell)) || (!rec && guide.has(r.spell));
      if (inScope || known.has(r.spell)) pool.set(r.spell, { name: r.name, mats: r.mats, item: r.item, qty: r.qty, color: p.rank ? recipeColor(r, p.rank) : null, known: known.has(r.spell) });
    }
    for (const [spell, r] of pool) {
      const mats = r.mats.map((m) => {
        const up = w ? unitPrice(w, prices.byId, m.id) : { price: prices.byId.get(m.id)?.min ?? null, vendor: false };
        return { id: m.id, name: w?.items[m.id]?.n ?? `Objet ${m.id}`, n: m.n, price: up.price, vendor: up.vendor, have: have(m.id) };
      });
      const ap = r.item ? prices.byId.get(r.item) : undefined;
      rows.push({
        spell, prof: p.name, name: r.name, item: r.item, itemName: r.item ? w?.items[r.item]?.n ?? r.name : r.name, qty: r.qty, known: r.known, color: r.color,
        mats, sale: ap?.min ?? null, saleMedian: ap?.median ?? null, listed: ap?.listed ?? null, vendorSell: r.item ? w?.items[r.item]?.sell ?? 0 : 0,
        craftable: Math.min(...mats.map((m) => Math.floor(m.have / Math.max(1, m.n)))),
      });
    }
  }
  return { rows, saved, pricesAt: prices.at || null, hasAddon: ad?.source === "addon", recipesRead: Object.keys(ad?.recipes ?? {}) };
}
