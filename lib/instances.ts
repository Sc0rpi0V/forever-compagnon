// Donjons et raids de WoW Forever (liste, niveaux et boss : base MetaForge), et l'équipement qu'on peut y obtenir
// pour le personnage : objets portables (maîtrises lues par l'addon), classés selon ses talents, comparés à ce qu'il porte.
// Un objet est rattaché à une instance par le boss qui le lâche (noms français) ou, à défaut, par la zone du butin.
import { cached, peek } from "./http";
import type { MFItem } from "./metaforge";
import { canWear, score, SLOTS, type PalSlot, type Wt } from "./paliers";

const BASE = "https://metaforge.app/api/wow-forever";
const UA = { "User-Agent": "ForeverCompagnon/0.1 (application compagnon personnelle)", Accept: "application/json" };
const WEEK = 7 * 86400_000;

export type Instance = {
  slug: string; name: string; kind: "dungeon" | "raid"; zone: string | null;
  min: number | null; max: number | null; bosses: string[]; isNew: boolean; upcoming: boolean; players: number | null;
};
type RawEntry = {
  slug: string; name: string; zone?: string | null; wing_of?: string | null; upcoming?: boolean; new_in_forever?: boolean; max_players?: number;
  level_range?: { min?: number; max?: number } | null; bosses?: { name: string }[] | null; summary?: string | null;
};

async function fetchTab(tab: "dungeons" | "raids"): Promise<Instance[]> {
  const r = await fetch(`${BASE}/db/${tab}?locale=fr`, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`MetaForge : HTTP ${r.status}`);
  const j = await r.json() as { entries: RawEntry[] };
  const all = j.entries ?? [];
  // Les ailes (Hache-tripes Est, Stratholme porte de service…) sont rangées sous leur instance principale
  const main = all.filter((e) => !e.wing_of);
  return main.map((e) => {
    const wings = all.filter((w) => w.wing_of === e.slug);
    const bosses = [...new Set([...(e.bosses ?? []), ...wings.flatMap((w) => w.bosses ?? [])].map((b) => b.name))];
    // Niveaux absents de certaines fiches : on les lit dans le résumé (« pour les niveaux 46-55 »)
    const lv = /niveaux? (\d+)\s*-\s*(\d+)/i.exec(e.summary ?? "") ?? /levels (\d+)\s*-\s*(\d+)/i.exec(e.summary ?? "");
    const min = e.level_range?.min ?? (lv ? +lv[1] : tab === "raids" ? 60 : null);
    const max = e.level_range?.max ?? (lv ? +lv[2] : tab === "raids" ? 60 : null);
    return { slug: e.slug, name: e.name, kind: tab === "raids" ? "raid" : "dungeon", zone: e.zone ?? null, min, max, bosses,
      isNew: !!e.new_in_forever, upcoming: !!e.upcoming, players: e.max_players ?? null } as Instance;
  });
}

// Liste des instances (une requête par onglet, gardée une semaine)
export async function instances(): Promise<{ list: Instance[]; error: string | null }> {
  const out: Instance[] = [];
  let error: string | null = null;
  for (const tab of ["dungeons", "raids"] as const) {
    const c = await cached<Instance[]>(`mfi:${tab}`, WEEK, () => fetchTab(tab));
    const v = c.value ?? peek<Instance[]>(`mfi:${tab}`);
    if (v) out.push(...v); else error = c.error ?? "MetaForge injoignable";
  }
  return { list: out, error };
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’`]/g, "'").toLowerCase().trim();

export type InstLoot = {
  it: MFItem; slot: PalSlot; boss: string | null; gain: number; score: number; upgrade: boolean; current: string;
};
export type InstView = Instance & {
  loot: InstLoot[];            // meilleurs objets par emplacement (les améliorations d'abord)
  upgrades: number;            // nombre d'emplacements améliorés
  status: "now" | "soon" | "later" | "past";
};

// Équipement à obtenir dans chaque instance pour ce personnage
export function instanceLoot(opts: {
  list: Instance[]; items: MFItem[]; cls: string; level: number; wt: Wt; profs: Set<string> | null;
  equipped: Record<string, { ilvl: number | null; name: string }>; isMissing: (id: number) => boolean;
}): InstView[] {
  const { list, items, cls, level, wt, profs, equipped, isMissing } = opts;
  // Boss -> instance, zone/nom -> instance
  const byBoss = new Map<string, Instance>(), byZone = new Map<string, Instance>();
  for (const i of list) {
    for (const b of i.bosses) byBoss.set(norm(b), i);
    byZone.set(norm(i.name), i);
    if (i.zone && !byZone.has(norm(i.zone))) byZone.set(norm(i.zone), i);
  }
  const groups = new Map<string, { it: MFItem; boss: string | null }[]>();
  for (const it of items) {
    if (it.src.kind !== "drop" || isMissing(it.id)) continue;
    const inst = (it.src.name && byBoss.get(norm(it.src.name))) || (it.src.zone && byZone.get(norm(it.src.zone))) || null;
    if (!inst) continue;
    if (!groups.has(inst.slug)) groups.set(inst.slug, []);
    groups.get(inst.slug)!.push({ it, boss: it.src.name ?? null });
  }
  return list.map((inst) => {
    const cap = Math.max(level, inst.max ?? 60);
    const cands = (groups.get(inst.slug) ?? []).filter(({ it }) => it.req <= cap && canWear(it, cls, cap, level, profs));
    const loot: InstLoot[] = [];
    for (const slot of SLOTS) {
      const mine = cands.filter(({ it }) => slot.inv.includes(it.inv) && (slot.grp === "armor") !== it.weapon);
      if (!mine.length) continue;
      // Emplacement double (anneaux, bijoux) : on compare au plus faible des deux portés
      const curKey = slot.eq.reduce((a, k) => ((equipped[k]?.ilvl ?? 0) < (equipped[a]?.ilvl ?? 0) ? k : a), slot.eq[0]);
      const cur = equipped[curKey];
      const ranked = mine.map(({ it, boss }) => ({ it, boss, score: score(it, wt, slot.grp, false) }))
        .sort((a, b) => b.score - a.score).slice(0, slot.n ?? 1);
      for (const r of ranked) {
        const gain = r.it.il - (cur?.ilvl ?? 0);
        loot.push({ it: r.it, slot, boss: r.boss, gain, score: r.score, upgrade: gain > 0, current: cur?.name ?? "— vide —" });
      }
    }
    loot.sort((a, b) => Number(b.upgrade) - Number(a.upgrade) || b.score - a.score);
    const min = inst.min ?? 0, max = inst.max ?? 60;
    const status: InstView["status"] = level > max + 3 ? "past" : level >= min - 2 ? "now" : level >= min - 8 ? "soon" : "later";
    return { ...inst, loot, upgrades: loot.filter((l) => l.upgrade).length, status };
  });
}
