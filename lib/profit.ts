// Calculateur de rentabilité (reprend le classeur « calculateur_rentabilite_wow_forever.xlsx ») :
// vaut-il mieux vendre ton cuir directement ou le transformer ? Données préremplies : stock (sacs + banque),
// prix de l'HV Forever, recettes connues avec leurs composants.
import fs from "node:fs";
import path from "node:path";
import { getConfig } from "./config";
import { DATA_DIR } from "./paths";
import { loadPrices } from "./prices";
import { readAddonChar } from "./savedvars";
import type { CraftSaved } from "./craftrank";
import { unitPrice } from "./levelplan";
import { iconUrl, PROF_SLUG, profGuide, spellTips, tips, WH } from "./sources";
import { loadWago, recipeColor, SKILL_LINE } from "./wago";

// Cuirs et peaux proposés comme matière de départ
export const MATERIALS = [2318, 2319, 4234, 4304, 8170, 783, 4232, 4235, 8169, 8171, 15417, 4231, 4233, 4236];
const THREADS = new Set([2320, 2321, 4291, 8343, 14341]);
// Prix d'achat marchand connus ; les autres composants prennent le prix de l'HV
const VENDOR_BUY: Record<number, number> = { 2320: 10, 2321: 100, 4289: 50 };

export type ProfitRow = {
  key: string; spell: number | null; name: string; url: string | null; icon: string | null;
  matPer: number;                 // matière choisie par craft
  threadName: string; threadQty: number; threadPrice: number;
  others: { id: number; name: string; n: number; price: number }[];
  item: number | null; sellAh: number | null; sellMedian: number | null; sellVendor: number;
  diff: number | null;            // couleur de la recette en jeu (0 orange … 3 gris), si lue par l'addon
  known: boolean;                 // recette apprise
};
export type Material = { id: number; name: string; icon: string | null; have: number; ah: number | null; median: number | null; vendor: number; rows: ProfitRow[] };

export type RowEdit = { matPer?: number; threadQty?: number; threadPrice?: number; other?: number; sell?: number; hidden?: boolean };
export type CustomRow = { key: string; name: string; matPer: number; threadQty: number; threadPrice: number; other: number; sell: number };
export type ProfitSaved = {
  material?: number; stock?: number | null; price?: number | null; ahCut?: boolean; priceMode?: "min" | "median" | "vendor";
  rows?: Record<string, RowEdit>; custom?: CustomRow[];
  craft?: Partial<CraftSaved>;   // réglages du classement des crafts
};

const FILE = () => path.join(DATA_DIR, "profit.json");

export function getProfitSaved(): ProfitSaved {
  try {
    return JSON.parse(fs.readFileSync(FILE(), "utf8"));
  } catch {
    // Valeurs du classeur Excel d'origine
    return { material: 4234, stock: null, price: null, priceMode: "min",
      custom: [{ key: "x-cape", name: "Cape d'homme des collines", matPer: 5, threadQty: 2, threadPrice: 90, other: 0, sell: 1027 }] };
  }
}
// Fusionne avec ce qui est enregistré : chaque calculateur n'envoie que ses propres réglages
export function saveProfit(s: ProfitSaved) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE(), JSON.stringify({ ...getProfitSaved(), ...s }, null, 2));
}

export async function profitData() {
  const cfg = getConfig();
  const { char: ad } = readAddonChar(cfg.wowDir, cfg.name);
  const prices = loadPrices(cfg.wowDir, ad?.faction || "Alliance");
  const have = (id: number) => (ad?.bags[id] ?? 0) + (ad?.bank[id] ?? 0);

  // Recettes : toutes celles du travail du cuir dans les données du jeu (wago.tools), apprises ou non ;
  // sans elles, repli sur les recettes apprises (addon) + le guide Wowhead
  const learned = Object.entries(ad?.recipes ?? {}).filter(([k]) => PROF_SLUG[k] === "leatherworking").flatMap(([, r]) => r.list);
  const lwRank = ad?.professions.find((p) => PROF_SLUG[p.name] === "leatherworking")?.rank ?? null;
  const w = await loadWago();
  let recipes: { id: number; name: string; mats: { id: number; n: number }[]; item: number | null; qty: number; diff: number | null; known: boolean; icon?: string }[];
  let sp: Record<number, { icon?: string }> = {};
  if (w) {
    const known = new Set(learned.map((r) => r.id));
    recipes = w.recipes.filter((r) => r.line === SKILL_LINE["Travail du cuir"] && r.mats.length).map((r) => ({
      id: r.spell, name: r.name, mats: r.mats, item: r.item, qty: r.qty, known: !learned.length || known.has(r.spell),
      diff: learned.find((l) => l.id === r.spell)?.diff ?? (lwRank != null ? recipeColor(r, lwRank) : null),
    }));
  } else {
    const guide = (await profGuide("leatherworking")).value ?? [];
    const spellIds = [...new Set([...learned.map((r) => r.id), ...guide.map((s) => s.spell ?? 0)].filter(Boolean))];
    sp = await spellTips(spellIds);
    recipes = spellIds.map((id) => {
      const l = learned.find((r) => r.id === id);
      const s = (sp as Record<number, { name?: string | null; mats?: { id: number; n: number }[]; item?: number | null; icon?: string }>)[id];
      return { id, name: l?.name || s?.name || guide.find((x) => x.spell === id)?.recipe || `Recette ${id}`, mats: l?.mats?.length ? l.mats : s?.mats ?? [],
        item: l?.item ?? s?.item ?? null, qty: 1, diff: l ? l.diff : null, known: !!l, icon: s?.icon };
    });
  }
  // Infobulles Wowhead seulement pour les icônes des matières et des recettes qui utilisent une matière proposée
  const used = recipes.filter((r) => r.mats.some((m) => MATERIALS.includes(m.id)));
  const info = await tips([...MATERIALS, ...used.flatMap((r) => [...r.mats.map((m) => m.id), r.item ?? 0])]);
  const ah = (id: number) => prices.byId.get(id);
  const nm = (id: number) => (w?.items[id]?.n || info[id]?.name || `Objet ${id}`).replace(/^\[|\]$/g, "");
  const price = (id: number) => (w ? unitPrice(w, prices.byId, id).price : null) ?? VENDOR_BUY[id] ?? ah(id)?.min ?? info[id]?.sell ?? 0;
  const vendorSell = (id: number | null) => (id ? w?.items[id]?.sell ?? info[id]?.sell ?? 0 : 0);

  const materials: Material[] = MATERIALS.map((mid) => {
    const rows: ProfitRow[] = recipes.filter((r) => r.mats.some((m) => m.id === mid)).map((r) => {
      const thread = r.mats.find((m) => THREADS.has(m.id));
      return {
        key: `s${r.id}`, spell: r.id, name: r.name, url: `${WH}spell=${r.id}`, icon: iconUrl(r.icon ?? info[r.item ?? 0]?.icon, "small"),
        matPer: r.mats.find((m) => m.id === mid)!.n,
        threadName: thread ? nm(thread.id) : "", threadQty: thread?.n ?? 0, threadPrice: thread ? price(thread.id) : 0,
        others: r.mats.filter((m) => m.id !== mid && !THREADS.has(m.id)).map((m) => ({ id: m.id, name: nm(m.id), n: m.n, price: price(m.id) })),
        item: r.item, sellAh: r.item ? ah(r.item)?.min ?? null : null, sellMedian: r.item ? ah(r.item)?.median ?? null : null,
        sellVendor: vendorSell(r.item), diff: r.diff, known: r.known,
      };
    }).sort((a, b) => Number(b.known) - Number(a.known) || (a.diff ?? 9) - (b.diff ?? 9));
    const p = ah(mid);
    return { id: mid, name: nm(mid), icon: iconUrl(info[mid]?.icon, "small"), have: have(mid), ah: p?.min ?? null, median: p?.median ?? null, vendor: vendorSell(mid), rows };
  });
  return { materials, saved: getProfitSaved(), pricesAt: prices.at || null, priceCount: prices.byId.size, addon: ad?.source ?? null,
    recipesKnown: learned.length, game: w ? { build: w.build, recipes: recipes.length } : null };
}
