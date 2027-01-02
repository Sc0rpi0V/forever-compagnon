// Assemble tout ce que l'app affiche : personnage (armurerie + addon), équipement par palier, métiers, farm, héritage, actions.
import { getConfig } from "./config";
import { all, run } from "./db";
import * as G from "./guide-data";
import { classToken, gearCrafts, type GearCraftGroup } from "./gearcraft";
import { levelPlan, recipesNow, type PlanStep, type RecipeNow } from "./levelplan";
import { loadPrices } from "./prices";
import { loadWago, SKILL_LINE, wagoBuilds } from "./wago";
import { catalog, METAFORGE_URL, syncCatalog, type MFItem } from "./metaforge";
import { bonusText, buildPaliers, effectiveReq, sourceText, weightsFor } from "./paliers";
import { instanceLoot, instances } from "./instances";
import { specOf, tabsFromTraits } from "./talents";
import { readAddonChar, writeCheckList, type AddonChar } from "./savedvars";
import {
  armory, armoryPage, foreverwow, news, PROF_SLUG, profGuide, SLOT_TS, srcFr, timesaver, tips, iconUrl, WH,
  type Armory, type FwRow, type ProfStep, type Tip, type TsRow,
} from "./sources";

export const SLOT_FR: Record<string, string> = {
  HEAD: "Tête", NECK: "Cou", SHOULDER: "Épaules", BACK: "Dos", CHEST: "Torse", WRIST: "Poignets", HANDS: "Mains", WAIST: "Taille",
  LEGS: "Jambes", FEET: "Pieds", FINGER_1: "Doigt 1", FINGER_2: "Doigt 2", TRINKET_1: "Bijou 1", TRINKET_2: "Bijou 2",
  MAIN_HAND: "Main droite", OFF_HAND: "Main gauche", RANGED: "Distance",
};
const INV: Record<number, string> = { 1: "HEAD", 2: "NECK", 3: "SHOULDER", 5: "CHEST", 6: "WAIST", 7: "LEGS", 8: "FEET", 9: "WRIST", 10: "HANDS",
  11: "FINGER_1", 12: "FINGER_2", 13: "TRINKET_1", 14: "TRINKET_2", 15: "BACK", 16: "MAIN_HAND", 17: "OFF_HAND", 18: "RANGED" };
const QUAL = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY"];
export const QUAL_FR: Record<string, string> = { POOR: "Médiocre", COMMON: "Commun", UNCOMMON: "Bon", RARE: "Rare", EPIC: "Épique", LEGENDARY: "Légendaire" };
const TREE_FR: Record<string, string> = { "Beast Mastery": "Maîtrise des bêtes", Marksmanship: "Précision", Survival: "Survie" };
const ARM_KEY: Record<string, string[]> = { Head: ["HEAD"], Neck: ["NECK"], Shoulder: ["SHOULDER"], Back: ["BACK"], Chest: ["CHEST"], Wrist: ["WRIST"],
  Hands: ["HANDS"], Waist: ["WAIST"], Legs: ["LEGS"], Feet: ["FEET"], Finger: ["FINGER_1", "FINGER_2"], Trinket: ["TRINKET_1", "TRINKET_2"],
  "Main Hand": ["MAIN_HAND"], "Two-Hand": ["MAIN_HAND"], "Off Hand": ["OFF_HAND"], Ranged: ["RANGED"] };

export type Worn = { slot: string; slotFr: string; id: number | null; name: string; ilvl: number | null; quality: string; icon: string | null; weak: boolean; url: string | null };
export type Cell = { id: number; name: string; url: string; src: string; ilvl: number | null; bonus: string; sta: number; worn: boolean; gain: number | null; icon: string | null;
  verified: boolean;   // nom et existence confirmés en jeu par l'addon
  isNew?: boolean;     // objet ajouté par WoW Forever (absent de Classic)
};
export type Action = { quoi: string; detail: string; tag: string; tone?: "ok" | "warn" | "info" };

export type ProfView = {
  name: string; rank: number; max: number; slug: string | null; kind: "craft" | "gather" | "secondary";
  capped: { next: string; upTo: number } | null;
  steps: (ProfStep & { status: "done" | "current" | "todo"; craftsLeft: number; matsLeft: { id: number; name: string; need: number; have: number; icon: string | null }[] })[];
  guideErr: string | null;
  recipes: { name: string; diff: number; n: number; id: number }[] | null; recipesAt: number | null;
  skinZone?: (typeof G.SKIN_ZONES)[number] & { maxMob: number };
  // Données du jeu (wago.tools) : plan de montée le moins cher aux prix HV du jour, recettes qui font monter maintenant
  plan: PlanStep[] | null; planTarget: number | null; planNet: number | null; now: RecipeNow[] | null;
};

export type State = Awaited<ReturnType<typeof buildState>>;

const g = globalThis as { __foreverState?: { at: number; value: State; building?: Promise<State> } };

// État en mémoire, reconstruit au plus toutes les 5 min (ou sur demande)
export async function getState(force = false): Promise<State> {
  const cur = g.__foreverState;
  if (!force && cur && Date.now() - cur.at < 5 * 60_000) return cur.value;
  if (cur?.building) return cur.value && !force ? cur.value : cur.building;
  const building = buildState(force).then((value) => {
    g.__foreverState = { at: Date.now(), value };
    return value;
  }).finally(() => { if (g.__foreverState) g.__foreverState.building = undefined; });
  g.__foreverState = { ...(cur ?? { at: 0, value: undefined as unknown as State }), building };
  return cur?.value && !force ? cur.value : building;
}
export function invalidateState() {
  if (g.__foreverState) g.__foreverState.at = 0;
}

async function buildState(force: boolean) {
  const cfg = getConfig();
  const addonRes = readAddonChar(cfg.wowDir, cfg.name);
  const ad = addonRes.char;
  const [arm, nw, tsBm, tsMm, tsSv] = await Promise.all([
    armory(cfg, force), news(force), timesaver("bm", force), timesaver("mm", force), timesaver("sv", force),
  ]);
  const ch: Armory | null = arm.value;

  // ---------- Fraîcheur : l'addon gagne s'il est plus récent que la dernière connexion vue par l'armurerie ----------
  const armoryAt = ch?.lastLogin ?? 0;
  const addonAt = ad ? ad.updated * 1000 : 0;
  const addonFresh = !!ad && ad.source === "addon" && addonAt >= armoryAt;
  const level = Math.max(ad?.level ?? 0, ch?.level ?? 0) || 1;

  // ---------- Équipement porté ----------
  const gearFromAddon = addonFresh && Object.keys(ad!.gear).length > 0;
  const wornIds = gearFromAddon ? Object.values(ad!.gear) : (ch?.items ?? []).map((i) => i.id);

  // ---------- Objets à décrire (infobulles FR) ----------
  const ts = { bm: tsBm.value ?? {}, mm: tsMm.value ?? {}, sv: tsSv.value ?? {} } as Record<"bm" | "mm" | "sv", Record<number, TsRow[]>>;
  const lv0 = level;
  const start = Math.max(5, Math.floor(lv0 / 5) * 5);
  const brackets = [...Array.from({ length: Math.floor((60 - start) / 5) + 1 }, (_, i) => start + i * 5), 61];
  const tsIds = Object.values(ts).flatMap((byLvl) => brackets.flatMap((b) => (byLvl[b] ?? []).map((r) => r[1] ?? 0)));
  const fwLevels = [...new Set(brackets.map((b) => Math.min(b, 60)))];
  const fwRes = await Promise.all(fwLevels.map((L) => foreverwow(L, force)));
  const fw: Record<number, Record<string, FwRow[]>> = Object.fromEntries(fwLevels.map((L, i) => [L, fwRes[i].value ?? {}]));

  const profsRaw = ad?.professions ?? [];
  const craftProfs = profsRaw.filter((p) => PROF_SLUG[p.name] && PROF_SLUG[p.name] !== "skinning");
  if (!craftProfs.some((p) => PROF_SLUG[p.name] === "leatherworking") && !profsRaw.length) craftProfs.push({ name: "Travail du cuir", rank: 0, max: 0 });
  const guides = await Promise.all(craftProfs.map((p) => profGuide(PROF_SLUG[p.name], force)));
  const guideMatIds = guides.flatMap((gd) => (gd.value ?? []).flatMap((s) => s.mats.map((m) => m.id)));
  const bagIds = ad ? [...Object.keys(ad.bags), ...Object.keys(ad.bank)].map(Number) : [];

  const info: Record<number, Tip> = await tips([
    ...wornIds, ...G.ENDGAME_GEAR.map((x) => x.id), ...tsIds, ...guideMatIds, ...bagIds.slice(0, 200),
    ...Object.values(fw).flatMap((bySlot) => Object.values(bySlot).flatMap((rows) => rows.map((r) => r.id))),
  ]);
  const tip = (id: number | null | undefined) => (id ? info[id] : undefined);
  // Données du client (wago.tools) : noms français même quand Wowhead ne les a pas encore traduits
  const w = await loadWago();
  const witem = (id: number) => w?.items[id];
  // Objets vérifiés en jeu par l'addon : le nom donné par le serveur fait foi, et un objet introuvable n'est pas proposé
  const game = ad?.source === "addon" ? ad.gameItems : {};
  const missing = (id: number | null | undefined) => !!id && !!game[id]?.missing;
  // Priorité : nom vérifié en jeu, puis nom du client français (wago), puis Wowhead (qui renvoie parfois l'anglais)
  const frname = (id: number, fallback?: string | null) => {
    const n = game[id]?.name || witem(id)?.n || tip(id)?.name || fallback || "";
    return n.startsWith("[") && n.endsWith("]") ? n.slice(1, -1) : n;
  };

  // ---------- Équipement porté (vue) ----------
  const eq: Record<string, { id: number; ilvl: number | null; quality: string; name: string; icon: string | null }> = {};
  if (gearFromAddon) {
    for (const [slot, id] of Object.entries(ad!.gear)) {
      const key = INV[+slot];
      if (!key || !id) continue;
      const t = tip(id);
      eq[key] = { id, ilvl: t?.ilvl ?? witem(id)?.il ?? null, quality: QUAL[t?.quality ?? witem(id)?.q ?? 1] ?? "COMMON", name: frname(id), icon: iconUrl(t?.icon) };
    }
  } else {
    for (const it of ch?.items ?? []) eq[it.slot] = { id: it.id, ilvl: it.ilvl, quality: it.quality, name: frname(it.id, it.name), icon: it.icon ?? iconUrl(tip(it.id)?.icon) };
  }
  const slots: Worn[] = Object.entries(SLOT_FR).flatMap(([k, fr]) => {
    const it = eq[k];
    if (k === "OFF_HAND" && !it) return [];
    const weak = !it || ["POOR", "COMMON"].includes(it.quality) || (it.ilvl != null && it.ilvl < level - 8);
    return [{ slot: k, slotFr: fr, id: it?.id ?? null, name: it?.name ?? "— vide —", ilvl: it?.ilvl ?? null, quality: it?.quality ?? "",
      icon: it?.icon ?? null, weak, url: it ? `${WH}item=${it.id}` : null }];
  });
  const ilvls = slots.map((s) => s.ilvl).filter((x): x is number => x != null);
  const avgIlvl = gearFromAddon ? (ilvls.length ? Math.round(ilvls.reduce((a, b) => a + b, 0) / ilvls.length) : null) : ch?.averageIlvl ?? null;

  const lwRank = profsRaw.find((p) => PROF_SLUG[p.name] === "leatherworking")?.rank ?? null;
  // Les crafts qui améliorent l'équipement sont calculés plus bas, pour chaque métier appris (voir gearCrafts)

  // ---------- Paliers d'équipement (Timesaver JcE + variante JcJ foreverwow) ----------
  const wornSet = new Set(Object.values(eq).map((e) => e.id));
  const WEAPON_MELEE = new Set(["Main Hand", "Off Hand", "Two-Hand"]);
  const pvpScore = (d: { agi?: number; sta?: number; str?: number; dps?: number }, slot: string) =>
    (d.agi ?? 0) + 1.5 * (d.sta ?? 0) + 0.5 * (d.str ?? 0) + (slot === "Ranged" ? 10 : WEAPON_MELEE.has(slot) ? 4 : 0) * (d.dps ?? 0);
  const cell = (id: number, slot: string, idx: number, src: string, nameEn?: string | null): Cell => {
    const d = info[id];
    const keys = ARM_KEY[slot] ?? [];
    const cur = keys.length ? eq[keys[Math.min(idx, keys.length - 1)]] : undefined;
    const bonus = [...(d?.bonus ?? [])];
    if (d?.dps) bonus.unshift(`${d.dps.toFixed(1).replace(".", ",")} DPS`);
    const il = d?.ilvl ?? null;
    return { id, name: frname(id, nameEn), url: `${WH}item=${id}`, src, ilvl: il, bonus: bonus.join(", "), sta: d?.sta ?? 0,
      worn: wornSet.has(id), gain: il ? il - (cur?.ilvl ?? 0) : null, icon: iconUrl(d?.icon, "medium"), verified: !!game[id]?.name };
  };
  const proposed = new Set<number>(); // objets affichés : envoyés à l'addon pour vérification en jeu
  type PalRow = { slot: string; grp: "dist" | "melee" | "armor"; pve: Cell | null; pvp: Cell | null; same: boolean };
  const paliers: { level: number; label: string; current: boolean; next: boolean; rows: PalRow[] }[] = [];
  for (const b of brackets) {
    const order = (ts.bm[b] ?? ts.sv[b] ?? []).map((r) => r[0]);
    if (!order.includes("Off Hand") && (ts.sv[b] ?? []).some((r) => r[0] === "Off Hand")) order.push("Off Hand");
    const rows: PalRow[] = [];
    const seen: Record<string, number> = {};
    const usedPvp: Record<string, Set<number>> = {};
    for (const slot of order) {
      const idx = seen[slot] ?? 0;
      seen[slot] = idx + 1;
      const pick = (k: "bm" | "mm" | "sv") => (ts[k][b] ?? []).filter((r) => r[0] === slot)[idx];
      // JcE : spécialisation préférée, sinon le choix d'une autre spécialisation si l'objet est introuvable en jeu
      const prefs = WEAPON_MELEE.has(slot) ? (["sv", "bm", "mm"] as const) : (["bm", "mm", "sv"] as const);
      const main = prefs.map(pick).find((r) => r?.[1] && !missing(r[1]));
      const pve = main?.[1] ? cell(main[1], slot, idx, main[3], main[2]) : null;
      const pool: [number, number, string, string | null][] = [];
      for (const k of ["bm", "mm", "sv"] as const) {
        const r = pick(k);
        if (r?.[1]) { proposed.add(r[1]); if (!missing(r[1])) pool.push([pvpScore(info[r[1]] ?? {}, slot), r[1], r[3], r[2]]); }
      }
      const lvlCap = b === 61 ? 60 : b;
      const ilCap = b === 61 ? 65 : b + 7;
      for (const c of fw[Math.min(b, 60)]?.[slot] ?? []) {
        if (c.confirmed && c.lvl <= lvlCap && c.ilvl <= ilCap && !/^(Container|Random|Unknown|Opened)/.test(c.src) && !pool.some((p) => p[1] === c.id) && !missing(c.id))
          pool.push([pvpScore(c, slot), c.id, srcFr(c.src.replace(/ · /g, " — ")), c.name_en]);
      }
      const used = (usedPvp[slot] ??= new Set());
      const pv = pool.filter((p) => !used.has(p[1])).sort((x, y) => y[0] - x[0])[0];
      if (pv) { used.add(pv[1]); proposed.add(pv[1]); }
      if (!pve && !pv) continue;
      const pvp = pv ? cell(pv[1], slot, idx, pv[2], pv[3]) : null;
      rows.push({ slot: (SLOT_TS[slot] ?? slot) + (slot === "Finger" || slot === "Trinket" ? ` ${idx + 1}` : ""),
        grp: slot === "Ranged" ? "dist" : WEAPON_MELEE.has(slot) ? "melee" : "armor", pve, pvp, same: !!(pve && pvp && pve.id === pvp.id) });
    }
    if (rows.length) paliers.push({ level: b, label: b === 61 ? "Pré-raid 60" : `Niveau ${b}`,
      current: b < 61 ? b <= lv0 && lv0 < b + 5 : lv0 >= 60, next: b < 61 ? b > lv0 && b - 5 <= lv0 : false, rows });
  }

  // ---------- Paliers depuis MetaForge (objets WoW Forever, noms français, vraies sources) ----------
  // Remplace Timesaver / foreverwow.gg dès que le catalogue est chargé (synchronisé en arrière-plan une fois par semaine)
  const cls = classToken(ad?.class || ch?.className);
  // Spécialisation d'après les talents (addon, sinon armurerie) : elle fixe les caractéristiques recherchées
  const spec = specOf(cls, tabsFromTraits(cls, ad?.traits, ch?.talents) ?? ad?.talents, ch?.talents);
  // Armes et armures maîtrisées (lues en jeu par l'addon 1.5.1+) : on ne propose que ce que le personnage sait porter
  const wearProfs = ad?.proficiencies?.length ? new Set(ad.proficiencies) : null;
  syncCatalog(cls);
  const mf = catalog(cls);
  let palierSource: "metaforge" | "timesaver" = "timesaver";
  if (mf.complete && mf.items.length) {
    const mfCell = (it: MFItem, eqKeys: string[], idx: number): Cell => {
      const cur = eq[eqKeys[Math.min(idx, eqKeys.length - 1)]];
      proposed.add(it.id);
      return { id: it.id, name: game[it.id]?.name || it.name, url: `${WH}item=${it.id}`, src: sourceText(it), ilvl: it.il, bonus: bonusText(it),
        sta: it.stats.sta ?? 0, worn: wornSet.has(it.id), gain: it.il - (cur?.ilvl ?? 0), icon: it.icon ? iconUrl(it.icon, "medium") : null,
        verified: !!game[it.id]?.name, isNew: it.isNew };
    };
    paliers.length = 0;
    // Niveau requis corrigé (manquant chez MetaForge pour ~18 % des objets) : données du client, sinon estimation
    const mfItems = mf.items.map((it) => ({ ...it, req: effectiveReq(it, witem(it.id)?.rl) }));
    for (const p of buildPaliers(mfItems, cls ?? "HUNTER", brackets, missing, spec, wearProfs, lv0)) {
      const b = p.level;
      paliers.push({ level: b, label: b === 61 ? "Pré-raid 60" : `Niveau ${b}`,
        current: b < 61 ? b <= lv0 && lv0 < b + 5 : lv0 >= 60, next: b < 61 ? b > lv0 && b - 5 <= lv0 : false,
        rows: p.rows.map((r) => {
          const pve = r.pve ? mfCell(r.pve, r.slot.eq, r.idx) : null, pvp = r.pvp ? mfCell(r.pvp, r.slot.eq, r.idx) : null;
          return { slot: r.slot.label + (r.slot.n ? ` ${r.idx + 1}` : ""), grp: r.slot.grp, pve, pvp, same: !!(pve && pvp && pve.id === pvp.id) };
        }) });
    }
    palierSource = "metaforge";
  }

  // ---------- Donjons et raids : l'équipement à y obtenir pour ce personnage ----------
  let dungeons: ReturnType<typeof instanceLoot> = [];
  let instError: string | null = null;
  if (mf.complete && mf.items.length && cls) {
    try {
      const inst = await instances();
      instError = inst.error;
      dungeons = instanceLoot({
        list: inst.list, items: mf.items.map((it) => ({ ...it, req: effectiveReq(it, witem(it.id)?.rl) })),
        cls, level: lv0, wt: weightsFor(cls, spec.source !== "none" ? spec : null), profs: wearProfs,
        equipped: Object.fromEntries(Object.entries(eq).map(([k, v]) => [k, { ilvl: v.ilvl, name: v.name }])), isMissing: missing,
      });
    } catch (e) {
      instError = e instanceof Error ? e.message : String(e);
    }
  }
  const instCell = (l: (typeof dungeons)[number]["loot"][number]) => ({
    id: l.it.id, name: game[l.it.id]?.name || l.it.name, url: `${WH}item=${l.it.id}`, icon: l.it.icon ? iconUrl(l.it.icon, "medium") : null,
    quality: l.it.q, ilvl: l.it.il, req: l.it.req, bonus: bonusText(l.it), slot: l.slot.label, boss: l.boss, gain: l.gain, upgrade: l.upgrade,
    current: l.current, worn: wornSet.has(l.it.id), verified: !!game[l.it.id]?.name, isNew: l.it.isNew,
  });
  const instView = dungeons.map((d) => ({ slug: d.slug, name: d.name, kind: d.kind, zone: d.zone, min: d.min, max: d.max, bosses: d.bosses.length,
    isNew: d.isNew, upcoming: d.upcoming, players: d.players, status: d.status, upgrades: d.upgrades, loot: d.loot.map(instCell) }));

  const lieu = (src: string) => {
    const q = /\(([^)]+)\)\s*$/.exec(src); // « Butin : boss (zone) » ou « Quête : … (zone) » : la zone
    if (q) return q[1];
    if (src.startsWith("Craft")) return src;
    const m = /^(?:Butin|Marchand) : (.+)/.exec(src);
    const s = (m ? m[1] : src).split(" — ")[0];
    return s.includes(":") ? s.slice(0, s.lastIndexOf(":")).trim() : s;
  };
  const farmPalier: { palier: string; lieu: string; n: number; objets: string }[] = [];
  for (const p of paliers.filter((p) => p.current || p.next)) {
    const cnt = new Map<string, Set<string>>();
    for (const r of p.rows) if (r.pve?.src && !r.pve.worn) { const l = lieu(r.pve.src); if (!cnt.has(l)) cnt.set(l, new Set()); cnt.get(l)!.add(r.pve.name); }
    for (const [l, names] of [...cnt.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 6))
      farmPalier.push({ palier: p.label, lieu: l, n: names.size, objets: [...names].sort().slice(0, 4).join(", ") });
  }

  // ---------- Métiers ----------
  const have = (id: number) => (ad?.bags[id] ?? 0) + (ad?.bank[id] ?? 0);
  const prices = loadPrices(cfg.wowDir, ad?.faction || ch?.faction?.replace(/^(\w)(\w+)$/, (_, a, b) => a + b.toLowerCase()) || "Alliance");
  const profs: ProfView[] = [];
  const secondary = new Set(["cooking", "first-aid", "fishing"]);
  const gatherSlugs = new Set(["skinning", "mining", "herbalism"]);
  const profList = profsRaw.length ? profsRaw : [{ name: "Travail du cuir", rank: 0, max: 0 }, { name: "Dépeçage", rank: 0, max: 0 }];
  for (const p of profList) {
    const slug = PROF_SLUG[p.name] ?? null;
    const kind = slug && gatherSlugs.has(slug) ? "gather" : slug && secondary.has(slug) ? "secondary" : "craft";
    const cap = G.TRAINER_CAPS.find((c) => p.max === c.max && p.rank >= c.max - 5);
    const gi = craftProfs.findIndex((c) => c.name === p.name);
    const gd = gi >= 0 ? guides[gi] : null;
    const steps = (gd?.value ?? []).map((s) => {
      const status: "done" | "current" | "todo" = p.rank >= s.to ? "done" : p.rank >= s.from ? "current" : "todo";
      const frac = status === "current" ? (s.to - p.rank) / Math.max(1, s.to - s.from) : status === "done" ? 0 : 1;
      const craftsLeft = Math.ceil(s.crafts * frac);
      return { ...s, status, craftsLeft,
        matsLeft: s.mats.map((m) => ({ id: m.id, name: frname(m.id, m.name), need: Math.ceil((m.n / Math.max(1, s.crafts)) * craftsLeft), have: have(m.id), icon: iconUrl(info[m.id]?.icon, "small") })) };
    });
    const rec = Object.entries(ad?.recipes ?? {}).find(([k]) => k === p.name)?.[1];
    const view: ProfView = {
      name: p.name, rank: p.rank, max: p.max, slug, kind, capped: cap ? { next: cap.next, upTo: cap.upTo } : null, steps,
      guideErr: gd?.error ?? null,
      recipes: rec ? rec.list.filter((r) => r.diff <= 2).sort((a, b) => a.diff - b.diff || b.n - a.n).map((r) => ({ name: r.name, diff: r.diff, n: r.n, id: r.id })) : null,
      recipesAt: rec ? rec.t * 1000 : null,
      plan: null, planTarget: null, planNet: null, now: null,
    };
    const line = SKILL_LINE[p.name];
    if (w && line && kind !== "gather" && profsRaw.length) {
      const known = rec ? new Set(rec.list.map((r) => r.id)) : null;
      // Recettes du guide et rang auquel il les fait (premier passage)
      const allowed = new Map<number, number>();
      for (const s of gd?.value ?? []) if (s.spell && !allowed.has(s.spell)) allowed.set(s.spell, s.from);
      // Jusqu'au plafond du rang actuel, ou 300 si le plafond est déjà atteint (après le maître)
      const target = p.rank >= p.max ? 300 : p.max || 300;
      view.plan = levelPlan({ w, line, rank: p.rank, target, prices: prices.byId, known, allowed, onlyKnown: false, have });
      view.planTarget = target;
      view.planNet = view.plan.reduce((a, s) => a + s.net, 0);
      view.now = recipesNow({ w, line, rank: p.rank, prices: prices.byId, known, allowed, have }).slice(0, 12);
    }
    if (slug === "skinning") {
      const z = G.SKIN_ZONES.find((z) => p.rank >= z.from && p.rank < z.to) ?? G.SKIN_ZONES[G.SKIN_ZONES.length - 1];
      view.skinZone = { ...z, maxMob: G.maxSkinnableLevel(p.rank) };
    }
    profs.push(view);
  }
  const profKnown = profsRaw.length > 0;

  // ---------- Crafts qui améliorent l'équipement, pour chaque métier de fabrication appris ----------
  // Sans addon on ne connaît pas les métiers : on part du travail du cuir, le métier prévu pour ce personnage
  const craftList = (profsRaw.length ? profsRaw : [{ name: "Travail du cuir", rank: 300, max: 300 }])
    .filter((p) => SKILL_LINE[p.name] && !["skinning", "mining", "herbalism", "fishing", "cooking", "first-aid"].includes(PROF_SLUG[p.name] ?? ""));
  let gearGroups: GearCraftGroup[] = [];
  try {
    if (w) gearGroups = await gearCrafts({
      w, cls: classToken(ad?.class || ch?.className), level, prices: prices.byId,
      profs: craftList.map((p) => ({ name: p.name, rank: p.rank })),
      known: Object.fromEntries(craftList.map((p) => [p.name, ad?.recipes?.[p.name] ? new Set(ad.recipes[p.name].list.map((r) => r.id)) : null])),
      equipped: Object.fromEntries(Object.entries(eq).map(([k, v]) => [k, { ilvl: v.ilvl, name: v.name }])),
      game: { missing, name: (id) => game[id]?.name, checked: (id) => proposed.add(id) },
      weights: spec.source !== "none" ? spec.w : undefined, wearProfs,
    });
  } catch (e) {
    console.error("[forever] crafts d'équipement :", e);
  }
  // Vue à plat pour l'accueil et les actions : le meilleur par emplacement, tous métiers confondus
  const upgrades = gearGroups.flatMap((g) => g.items).sort((a, b) => Number(b.now) - Number(a.now) || b.gain - a.gain)
    .map((x) => ({ ...x, need: x.req }));

  // ---------- Vérification en jeu des objets proposés ----------
  // L'addon demande chaque objet au serveur au prochain /reload (liste écrite dans Items.lua) : nom exact ou introuvable
  for (const x of G.ENDGAME_GEAR) proposed.add(x.id);
  let checkPending = 0;
  if (ad?.source === "addon" || addonRes.installed) {
    try { checkPending = writeCheckList(cfg.wowDir, [...proposed], game); } catch (e) { console.error("[forever] liste à vérifier :", e); }
  }
  const verifiedCount = [...proposed].filter((id) => game[id]?.name).length;
  const missingCount = [...proposed].filter((id) => game[id]?.missing).length;

  // ---------- Inventaire : valeur des sacs (marchand) et prix de l'HV Forever ----------
  const ahOf = (id: number) => prices.byId.get(id) ?? null;
  const bagValue = ad ? Object.entries(ad.bags).reduce((a, [id, n]) => a + (info[+id]?.sell ?? 0) * n, 0) : null;
  const leatherIds = new Set([2934, 2318, 783, 2319, 4232, 4234, 4235, 4304, 8169, 8170, 8171, 15417, 15408, 15412, 15414, 15415, 15416, 15410, 17012, 15407, 4233, 4236, 4231]);
  const leather = ad ? [...new Set([...Object.keys(ad.bags), ...Object.keys(ad.bank)].map(Number))].filter((id) => leatherIds.has(id))
    .map((id) => ({ id, name: frname(id), n: have(id), sell: info[id]?.sell ?? 0, ah: ahOf(id)?.min ?? null, icon: iconUrl(info[id]?.icon, "small") })).sort((a, b) => b.n - a.n) : [];

  // ---------- Progression (historique addon + photos de l'app) ----------
  recordSnapshot(ad, ch, avgIlvl);
  const snaps = all<{ ts: number; level: number | null; xp: number | null; xp_max: number | null; money: number | null; ilvl: number | null; profs: string | null }>(
    "SELECT ts, level, xp, xp_max, money, ilvl, profs FROM snapshots ORDER BY ts");
  const points = new Map<number, { t: number; lvl: number | null; money: number | null; ilvl: number | null; p: Record<string, number> }>();
  for (const h of ad?.history ?? []) points.set(h.t * 1000, { t: h.t * 1000, lvl: h.lvl + (h.xpMax ? h.xp / h.xpMax : 0), money: h.money, ilvl: null, p: h.p });
  for (const s of snaps) if (!points.has(s.ts)) points.set(s.ts, { t: s.ts, lvl: s.level != null ? s.level + (s.xp_max ? (s.xp ?? 0) / s.xp_max : 0) : null, money: s.money, ilvl: s.ilvl, p: s.profs ? JSON.parse(s.profs) : {} });
  const history = [...points.values()].sort((a, b) => a.t - b.t);
  const lvlNow = level + (addonFresh && ad?.xpMax ? (ad.xp ?? 0) / ad.xpMax : 0);
  const weekAgo = Date.now() - 7 * 86400_000;
  const old = history.find((h) => h.t >= weekAgo && h.lvl != null);
  const perDay = old && Date.now() - old.t > 86400_000 ? (lvlNow - (old.lvl ?? lvlNow)) / ((Date.now() - old.t) / 86400_000) : null;
  const eta60 = perDay && perDay > 0.05 && level < 60 ? Math.ceil((60 - lvlNow) / perDay) : null;

  // ---------- Leveling ----------
  const leveling = G.LEVEL_ZONES.map((z) => ({ ...z, current: (z.from <= level && level < z.to) || (level >= 60 && z.to === 60), done: level >= z.to }));
  const here = leveling.find((z) => z.current) ?? null;
  const gold = G.GOLD_BY_LEVEL.map((x) => ({ ...x, current: x.from <= level && level < x.to }));

  // ---------- Héritage ----------
  const lwR = lwRank ?? -1;
  const chal = (defi: string, condition: string, cat: string, status: string) => ({ defi, condition, cat, status });
  const lvlStatus = (n: number) => (level >= n ? "fait" : `dans ${n - level} niv.`);
  const lwStatus = (n: number) => (lwR < 0 ? "à vérifier en jeu" : lwR >= n ? "fait" : `encore ${n - lwR} pts`);
  const challenges = [
    chal("Chasseur niveau 25", "Atteindre le niveau 25", "Classe", lvlStatus(25)),
    chal("Chasseur niveau 45", "Atteindre le niveau 45", "Classe", lvlStatus(45)),
    chal("Chasseur niveau 60", "Atteindre le niveau 60", "Classe", lvlStatus(60)),
    chal("Travail du cuir 150", "Compétence 150 (débloque aussi l'héritage)", "Métier", lwStatus(150)),
    chal("Travail du cuir 225", "Compétence 225", "Métier", lwStatus(225)),
    chal("Travail du cuir 300", "Compétence 300", "Métier", lwStatus(300)),
    chal("Donjons 15-25", "Boss final de tous les donjons 15-25", "Donjon", "à faire"),
    chal("Donjons 26-45", "Boss final de tous les donjons 26-45", "Donjon", "à faire"),
    chal("Donjons 46-60", "Boss final de tous les donjons 46-60", "Donjon", "à faire"),
    chal("Explorateur", "Explorer toute la carte du monde", "Aventure", "à faire"),
  ];
  const legacy = { unlocked: level >= 25 || lwR >= 150, cap: 16, total: 65, earned: challenges.filter((c) => c.status === "fait").length,
    plan: G.LEGACY_PLAN, alt: G.LEGACY_ALT, perks: G.LEGACY_PERKS, challenges };

  // ---------- À faire maintenant ----------
  const actions: Action[] = [];
  for (const p of profs) if (p.capped) actions.push({ quoi: `${p.name} bloqué à ${p.max}`, detail: `Va voir un maître pour le rang ${p.capped.next} (jusqu'à ${p.capped.upTo}) : sinon tes points sont perdus.`, tag: "Métiers", tone: "warn" });
  if (here) actions.push({ quoi: `Monter dans ${here.zone}`, detail: here.note, tag: "Leveling" });
  const lw = profs.find((p) => p.slug === "leatherworking");
  const lwStep = lw?.steps.find((s) => s.status === "current");
  if (lw && lwStep && profKnown && !lw.plan?.length) {
    const missing = lwStep.matsLeft.filter((m) => m.have < m.need);
    actions.push({ quoi: `Travail du cuir : ${lwStep.recipe} ×${lwStep.craftsLeft}`, tag: "Métiers",
      detail: missing.length ? `Il te manque ${missing.map((m) => `${m.need - m.have} ${m.name}`).join(", ")}` : `Tu as tout ce qu'il faut pour aller jusqu'à ${lwStep.to}`, tone: missing.length ? "info" : "ok" });
  }
  const skin = profs.find((p) => p.slug === "skinning");
  if (skin?.skinZone && profKnown) actions.push({ quoi: `Dépeçage : ${skin.skinZone.zone}`, detail: `Bêtes ${skin.skinZone.mobs} pour monter (tu peux dépecer jusqu'au niveau ${skin.skinZone.maxMob})`, tag: "Farm" });
  // Plan le moins cher (données du jeu + prix HV) : première étape à faire
  for (const p of profs) {
    const st = p.plan?.[0];
    if (!st || p.capped) continue;
    const miss = st.mats.filter((m) => m.have < m.n);
    actions.push({ quoi: `${p.name} : ${st.name} ×${st.crafts} (${st.from}→${st.to})`, tag: "Métiers",
      detail: `${st.known ? "" : `Recette à apprendre (dès ${st.learnAt}). `}${miss.length ? `À acheter : ${miss.map((m) => `${m.n - m.have} ${m.name}`).join(", ")}` : "Tu as tout en stock"}${st.net < 0 ? ` · rapporte ≈ ${Math.round(-st.net / 100)} pa à la revente` : ` · coût net ≈ ${Math.round(st.net / 100)} pa`}`,
      tone: st.known ? "ok" : "info" });
  }
  // Meilleur craft d'équipement faisable maintenant (de préférence une recette déjà apprise)
  const nowUp = upgrades.find((u) => u.now && u.known) ?? upgrades.find((u) => u.now && u.canLearn) ?? upgrades.find((u) => u.now);
  if (nowUp) actions.push({ quoi: `Crafter ${nowUp.name} (${nowUp.prof.toLowerCase()})`, tag: "Craft",
    detail: `${nowUp.slot} : +${nowUp.gain} niveaux d'objet${nowUp.bonus ? ` (${nowUp.bonus})` : ""}, remplace ${nowUp.current}${nowUp.known ? "" : nowUp.canLearn ? " · recette à apprendre" : ` · métier ${nowUp.skillNeeded} requis`}` });
  const empty = slots.filter((s) => s.id == null).map((s) => s.slotFr);
  if (empty.length) actions.push({ quoi: "Remplir les emplacements vides", detail: `${empty.join(", ")} : quêtes et hôtel des ventes`, tag: "Équipement", tone: "warn" });
  const nxt = paliers.find((p) => p.next);
  if (nxt) {
    const best = nxt.rows.map((r) => r.pve).filter((c): c is Cell => !!c && !c.worn && (c.gain ?? 0) > 0).sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0)).slice(0, 3);
    if (best.length) actions.push({ quoi: `Préparer le palier ${nxt.label.toLowerCase()}`, detail: best.map((c) => `${c.name} (+${c.gain}, ${c.src})`).join(" · "), tag: "Palier" });
  }
  if (ad?.bagSlots && (ad.bagFree ?? 99) <= 3) actions.push({ quoi: "Sacs presque pleins", detail: `${ad.bagFree} place(s) libre(s) sur ${ad.bagSlots} : vends le gris, dépose le cuir en banque`, tag: "Inventaire", tone: "warn" });
  if (level < 25) actions.push({ quoi: `Atteindre le niveau 25 (encore ${25 - level})`, detail: "Premier point d'héritage : mets-le dans Thrill of Adventure", tag: "Héritage" });
  else actions.push({ quoi: "Dépenser tes points d'héritage", detail: "Touche Y en jeu, suis le plan (Thrill of Adventure d'abord)", tag: "Héritage" });
  const goldNow = gold.filter((x) => x.current)[0];
  if (goldNow) actions.push({ quoi: `Or : ${goldNow.how}`, detail: `${goldNow.where} — ${goldNow.note}`, tag: "Or" });

  // ---------- Talents ----------
  const talents = spec.source !== "none" ? spec.trees.map((t) => ({ tree: t.name, points: t.points }))
    : (ch?.talents ?? []).filter((t) => t.active).flatMap((t) => t.trees.map((x) => ({ tree: TREE_FR[x.name] ?? x.name, points: x.points })));

  return {
    updated: Date.now(),
    config: cfg,
    profile: G.PROFILE,
    addon: { installed: addonRes.installed, source: ad?.source ?? null, error: addonRes.error, at: ad ? ad.updated * 1000 : null, fresh: addonFresh, bankAt: ad?.bankUpdated ? ad.bankUpdated * 1000 : null },
    armory: { ok: !!ch, error: arm.error, stale: arm.stale, at: arm.ts, lastLogin: ch?.lastLogin ?? null, url: armoryPage(cfg) },
    perso: {
      name: ad?.name || ch?.name || cfg.name, level, lvlFloat: lvlNow, race: ch?.race ?? ad?.race, classe: ch?.className ?? ad?.class,
      guild: ad?.guild || ch?.guild, faction: ch?.faction ?? ad?.faction, realm: ad?.realm ?? null,
      ilvl: avgIlvl, gearscore: ch?.gearscore ?? null, avatar: ch?.avatar ?? null, render: ch?.render ?? null,
      money: ad?.money ?? null, xp: addonFresh ? ad?.xp ?? null : null, xpMax: addonFresh ? ad?.xpMax ?? null : null, rested: addonFresh ? ad?.rested ?? null : null,
      zone: ad?.zone || null, subzone: ad?.subzone || null, x: ad?.x ?? null, y: ad?.y ?? null, played: ad?.played ?? null,
      stats: ch?.stats ?? {}, bagFree: ad?.bagFree ?? null, bagSlots: ad?.bagSlots ?? null,
    },
    slots, talents, upgrades, gearGroups, paliers, farmPalier, gearSource: gearFromAddon ? "addon" : "armory",
    profs, profKnown, leather, bagValue,
    quests: ad?.quests ?? [], reps: ad?.reps ?? [],
    history, perDay, eta60,
    leveling, here, gold, farm: G.FARM_SPOTS, skinZones: G.SKIN_ZONES,
    legacy, actions,
    news: nw.value ?? [], newsErr: nw.error, hunterPatch: G.HUNTER_PATCH,
    stats: G.STATS, endgame: G.ENDGAME_GEAR.map((x) => ({ ...x, name: frname(x.id), url: `${WH}item=${x.id}`, icon: iconUrl(info[x.id]?.icon, "medium"),
      verified: !!game[x.id]?.name, missing: missing(x.id) })),
    guides: G.GUIDES,
    itemCheck: { proposed: proposed.size, verified: verifiedCount, missing: missingCount, pending: checkPending, addon: ad?.source === "addon" },
    instances: { list: instView, error: instError, loading: !mf.complete },
    spec: { source: spec.source, label: spec.label, main: spec.main, trees: spec.trees, addonAt: ad?.talents ? ad.updated * 1000 : null, wear: wearProfs ? [...wearProfs] : null },
    paliersSource: { kind: palierSource, url: METAFORGE_URL, pages: mf.pages, have: mf.have, syncing: mf.syncing, error: mf.error, items: mf.items.length },
    game: { build: w?.build ?? null, date: w?.date ?? null, builds: (await wagoBuilds()).value ?? [], items: w ? Object.keys(w.items).length : 0, recipes: w?.recipes.length ?? 0 },
    errors: { ts: [tsBm, tsMm, tsSv].map((r) => r.error).filter(Boolean), fw: fwRes.map((r) => r.error).filter(Boolean) },
  };
}

// Une photo par changement (niveau, XP, or, métiers, iLvl) pour tracer les courbes
function recordSnapshot(ad: AddonChar | null, ch: Armory | null, ilvl: number | null) {
  const last = all<{ level: number; xp: number; money: number; ilvl: number; profs: string }>("SELECT level, xp, money, ilvl, profs FROM snapshots ORDER BY ts DESC LIMIT 1")[0];
  const profs = ad?.professions.length ? JSON.stringify(Object.fromEntries(ad.professions.map((p) => [p.name, p.rank]))) : last?.profs ?? null;
  const row = {
    level: Math.max(ad?.level ?? 0, ch?.level ?? 0) || null,
    xp: ad?.source === "addon" ? ad.xp ?? null : null, xpMax: ad?.source === "addon" ? ad.xpMax ?? null : null,
    money: ad?.money ?? null, ilvl, profs,
  };
  if (last && last.level === row.level && last.xp === row.xp && last.money === row.money && last.ilvl === row.ilvl && last.profs === row.profs) return;
  run("INSERT OR IGNORE INTO snapshots (ts, source, level, xp, xp_max, money, ilvl, gearscore, profs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    Date.now(), ad?.source ?? "armory", row.level, row.xp, row.xpMax, row.money, row.ilvl, ch?.gearscore ?? null, row.profs);
}
