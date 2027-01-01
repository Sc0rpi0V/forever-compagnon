// Catalogue d'objets WoW Forever de MetaForge (https://metaforge.app, API publique et gratuite).
// Conditions d'utilisation : citer MetaForge avec un lien visible, garder les réponses en cache, s'identifier par un nom
// de projet, et 20 requêtes par minute au plus sans clé. On télécharge donc l'équipement utilisable par la classe,
// une page toutes les 3,2 s, une fois par semaine, et on n'en garde qu'une version compacte.
import { cached, peek } from "./http";

const BASE = "https://metaforge.app/api/wow-forever";
const UA = { "User-Agent": "ForeverCompagnon/0.1 (application compagnon personnelle)", Accept: "application/json" };
const WEEK = 7 * 86400_000;
const GAP = 3200; // 20 requêtes par minute
export const METAFORGE_URL = "https://metaforge.app/wow-forever/fr/database/items";

export const MF_CLASS: Record<string, number> = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
const TABS = ["armor", "weapons"] as const;

export type MFSource = { kind: "drop" | "craft" | "vendor" | "quest" | null; name?: string; zone?: string };
export type MFItem = {
  id: number; name: string; icon: string | null; inv: number; sub: number; weapon: boolean; q: number; il: number; req: number;
  stats: Record<string, number>; dps: number; src: MFSource; isNew: boolean; changed: boolean;
};

// Noms de caractéristiques MetaForge -> clés courtes
const STAT: Record<string, string> = {
  Agility: "agi", Stamina: "sta", Strength: "str", Intellect: "int", Spirit: "spi", "Attack Power": "ap",
  "Ranged Attack Power": "rap", Crit: "crit", Hit: "hit", "Spell Power": "sp", Defense: "def", Dodge: "dodge",
};

type Raw = {
  id: number; name: string; icon?: string; quality: number; itemLevel: number; requiredLevel: number; status: string; tab: string;
  extra?: { dropName?: string; dropZone?: string; crafted?: boolean; skill?: string; sold?: boolean; quest?: string; dps?: number };
  data?: { inventoryType?: number; subclassId?: number; ptr_only?: boolean; new_in_forever?: boolean; damage?: { dps?: number };
    stats_display?: { stat: string; value: number }[] };
};

function compact(r: Raw): MFItem | null {
  const d = r.data ?? {};
  if (d.ptr_only) return null; // seulement sur le serveur de test : absent du jeu
  const stats: Record<string, number> = {};
  for (const s of d.stats_display ?? []) { const k = STAT[s.stat]; if (k) stats[k] = (stats[k] ?? 0) + s.value; }
  const e = r.extra ?? {};
  const src: MFSource = e.crafted ? { kind: "craft", name: e.skill } : e.quest ? { kind: "quest", name: e.quest }
    : e.dropName ? { kind: "drop", name: e.dropName, zone: e.dropZone } : e.sold ? { kind: "vendor" } : { kind: null };
  return { id: r.id, name: r.name, icon: r.icon ?? null, inv: d.inventoryType ?? 0, sub: d.subclassId ?? -1, weapon: r.tab === "weapons", q: r.quality,
    il: r.itemLevel, req: r.requiredLevel, stats, dps: d.damage?.dps ?? e.dps ?? 0, src, isNew: !!d.new_in_forever || r.status === "new",
    changed: r.status === "changed" };
}

async function fetchPage(cls: number, tab: string, page: number) {
  const url = `${BASE}/items/list?tab=${tab}&class=${cls}&maxReq=60&quality=2,3,4&full=1&locale=fr&page=${page}`;
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (r.status === 429) throw new Error(`MetaForge : limite atteinte, réessayer dans ${r.headers.get("retry-after") ?? "?"} s`);
  if (!r.ok) throw new Error(`MetaForge : HTTP ${r.status}`);
  const j = await r.json() as { items: Raw[]; pages: number };
  return { pages: j.pages, items: j.items.map(compact).filter((x): x is MFItem => !!x) };
}

// Clé de cache par page (préfixe à changer si le format compact évolue, pour forcer une nouvelle synchronisation)
const key = (cls: number, tab: string, page: number) => `mf:${cls}:${tab}:${page}`;
type Page = { pages: number; items: MFItem[] };
const g = globalThis as { __mfSync?: Promise<void>; __mfProgress?: { done: number; total: number; error: string | null } };

// Synchronisation en arrière-plan (une seule à la fois), au rythme autorisé par MetaForge
export function syncCatalog(clsToken: string | null) {
  const cls = clsToken ? MF_CLASS[clsToken] : undefined;
  if (!cls || g.__mfSync) return;
  g.__mfSync = (async () => {
    const progress = (g.__mfProgress = { done: 0, total: 0, error: null as string | null });
    let lastCall = 0;
    const pace = async () => { const wait = lastCall + GAP - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); lastCall = Date.now(); };
    try {
      for (const tab of TABS) {
        // La page 1 donne le nombre de pages
        let first = peek<Page>(key(cls, tab, 1));
        const c1 = await cached<Page>(key(cls, tab, 1), WEEK, async () => { await pace(); return fetchPage(cls, tab, 1); });
        first = c1.value ?? first;
        if (!first) throw new Error(c1.error ?? "MetaForge injoignable");
        progress.total += first.pages;
        progress.done++;
        for (let p = 2; p <= first.pages; p++) {
          await cached<Page>(key(cls, tab, p), WEEK, async () => { await pace(); return fetchPage(cls, tab, p); });
          progress.done++;
        }
      }
    } catch (e) {
      progress.error = e instanceof Error ? e.message : String(e);
    }
  })().finally(() => { g.__mfSync = undefined; });
}

// Catalogue disponible en cache (complet ou non) et avancement de la synchronisation
export function catalog(clsToken: string | null) {
  const cls = clsToken ? MF_CLASS[clsToken] : undefined;
  const items: MFItem[] = [];
  let pages = 0, have = 0;
  if (cls) for (const tab of TABS) {
    const first = peek<Page>(key(cls, tab, 1));
    if (!first) continue;
    pages += first.pages;
    for (let p = 1; p <= first.pages; p++) { const pg = peek<Page>(key(cls, tab, p)); if (pg) { have++; items.push(...pg.items); } }
  }
  const pr = g.__mfProgress;
  return { items, pages, have, complete: pages > 0 && have >= pages, syncing: !!g.__mfSync, error: pr?.error ?? null };
}
