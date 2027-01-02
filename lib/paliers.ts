// Équipement par palier de 5 niveaux, calculé sur le catalogue MetaForge (objets WoW Forever, noms français, vraies sources).
// Pour chaque palier et chaque emplacement : le meilleur objet portable par la classe à ce niveau, selon les caractéristiques
// utiles (variante JcE) ou en privilégiant l'Endurance (variante JcJ). Pré-raid : les objets de raid sont exclus.
import { armorMinLevel } from "./gearcraft";
import type { MFItem } from "./metaforge";

export type PalSlot = { key: string; label: string; inv: number[]; eq: string[]; grp: "dist" | "melee" | "armor"; n?: number };
// Emplacements (InventoryType du jeu) -> clés de l'équipement porté
export const SLOTS: PalSlot[] = [
  { key: "ranged", label: "Distance", inv: [15, 26, 25], eq: ["RANGED"], grp: "dist" },
  { key: "melee", label: "Deux mains", inv: [17], eq: ["MAIN_HAND"], grp: "melee" },
  { key: "head", label: "Tête", inv: [1], eq: ["HEAD"], grp: "armor" },
  { key: "neck", label: "Cou", inv: [2], eq: ["NECK"], grp: "armor" },
  { key: "shoulder", label: "Épaules", inv: [3], eq: ["SHOULDER"], grp: "armor" },
  { key: "back", label: "Dos", inv: [16], eq: ["BACK"], grp: "armor" },
  { key: "chest", label: "Torse", inv: [5, 20], eq: ["CHEST"], grp: "armor" },
  { key: "wrist", label: "Poignets", inv: [9], eq: ["WRIST"], grp: "armor" },
  { key: "hands", label: "Mains", inv: [10], eq: ["HANDS"], grp: "armor" },
  { key: "waist", label: "Taille", inv: [6], eq: ["WAIST"], grp: "armor" },
  { key: "legs", label: "Jambes", inv: [7], eq: ["LEGS"], grp: "armor" },
  { key: "feet", label: "Pieds", inv: [8], eq: ["FEET"], grp: "armor" },
  { key: "finger", label: "Doigt", inv: [11], eq: ["FINGER_1", "FINGER_2"], grp: "armor", n: 2 },
  { key: "trinket", label: "Bijou", inv: [12], eq: ["TRINKET_1", "TRINKET_2"], grp: "armor", n: 2 },
];

// Poids des caractéristiques (JcE) par classe ; JcJ = même base, Endurance renforcée
const PVE: Record<string, Record<string, number>> = {
  HUNTER: { agi: 1, rap: 0.5, ap: 0.45, crit: 0.9, hit: 1, sta: 0.3, int: 0.15 },
  ROGUE: { agi: 1, ap: 0.5, str: 0.5, crit: 0.9, hit: 1, sta: 0.3 },
  WARRIOR: { str: 1, ap: 0.5, agi: 0.5, crit: 0.9, hit: 1, sta: 0.5, def: 0.3 },
  PALADIN: { str: 1, int: 0.6, ap: 0.45, crit: 0.8, hit: 0.8, sta: 0.5, sp: 0.5 },
  SHAMAN: { int: 0.8, str: 0.7, agi: 0.6, ap: 0.4, sp: 0.6, crit: 0.7, sta: 0.4 },
  DRUID: { int: 0.7, agi: 0.7, str: 0.6, sp: 0.6, ap: 0.4, sta: 0.5 },
  PRIEST: { int: 1, sp: 0.9, spi: 0.5, sta: 0.4 }, MAGE: { int: 1, sp: 1, crit: 0.6, hit: 0.8, sta: 0.4 }, WARLOCK: { int: 1, sp: 1, hit: 0.8, sta: 0.6 },
};
const RAID_ZONES = /Cœur du Magma|Molten Core|Onyxia|Aile noire|Blackwing|Zul'Gurub|Ahn'Qiraj|Naxxramas/i;
// Boss de raid et boss mondiaux (MetaForge ne donne pas toujours la zone du butin)
const RAID_BOSSES = /Ragnaros|Nefarian|Onyxia|Ouro|C'Thun|Cthun|Hakkar|Kel'Thuzad|Vaelastrasz|Chromaggus|Flamegor|Ebonroc|Firemaw|Broodlord|Razorgore|Golemagg|Majordomo|Garr|Magmadar|Lucifron|Gehennas|Shazzrah|Sulfuron|Baron Geddon|Viscidus|Huhuran|Skeram|Fankriss|Sartura|Twin Emperors|Vek'|Rajaxx|Ossirian|Moam|Buru|Ayamiss|Kurinnaxx|Anub'Rekhan|Faerlina|Maexxna|Noth|Heigan|Loatheb|Razuvious|Gothik|Patchwerk|Grobbulus|Gluth|Thaddius|Sapphiron|Jin'do|Mandokir|Arlokk|Mar'li|Jeklik|Venoxis|Thekal|Gahz'ranka|Azuregos|Kazzak|Emeriss|Lethon|Ysondre|Taerar/i;
// Récompenses de rang JcP (grand maréchal, connétable…) : hors de portée pour monter ou préparer les raids
const PVP_RANK = /maréchal|connétable|de champion en|de champion de|chevalier-capitaine|chevalier-champion|seigneur de guerre|champion de légion|général|Marshal|Warlord|Knight-|Legionnaire|Champion's/i;
// Armes portables : distance (arc 2, fusil 3, arbalète 18, jet 16, baguette 19) et deux mains (hache 1, masse 5, arme d'hast 6, épée 8, bâton 10)
const RANGED_OK: Record<string, number[]> = { HUNTER: [2, 3, 18], WARRIOR: [2, 3, 18, 16], ROGUE: [2, 3, 18, 16], PRIEST: [19], MAGE: [19], WARLOCK: [19] };
const TWOH_OK: Record<string, number[]> = { HUNTER: [1, 6, 8, 10], WARRIOR: [1, 5, 6, 8, 10], PALADIN: [1, 5, 6, 8], SHAMAN: [1, 5, 10], DRUID: [5, 6, 10],
  ROGUE: [], PRIEST: [10], MAGE: [10], WARLOCK: [10] };

export type Wt = { w: Record<string, number>; dist: number; melee: number };
export function score(it: MFItem, wt: Wt, grp: PalSlot["grp"], pvp: boolean) {
  const w = wt.w;
  let s = 0;
  for (const [k, v] of Object.entries(it.stats)) s += v * ((pvp && k === "sta" ? 1.5 : 0) + (w[k] ?? 0));
  if (grp === "dist") s += it.dps * wt.dist;   // dégâts de l'arme : importance selon la spécialisation (talents)
  if (grp === "melee") s += it.dps * wt.melee;
  s += it.il * 0.05;                         // départage au niveau d'objet
  return it.src.kind ? s : s * 0.85;         // source inconnue : on préfère un objet dont on sait où le trouver
}

// Niveau requis fiable : MetaForge n'en donne pas pour ~18 % des objets (0 ou 1). On prend alors celui des données
// du client (wago), sinon une estimation classique d'après le niveau d'objet (−5, et 60 pour un épique de niveau ≥ 60).
export function effectiveReq(it: MFItem, clientReq?: number) {
  if (it.req > 1 || it.il <= 10) return it.req;
  if (clientReq && clientReq > 1) return clientReq;
  if (it.q >= 4 && it.il >= 60) return 60;
  return Math.max(1, Math.min(60, it.il - 5));
}

// Sous-types d'objets -> maîtrise en jeu (clés écrites par l'addon, lues via les sorts de maîtrise)
export const WEAPON_PROF: Record<number, string> = { 0: "axe1", 1: "axe2", 2: "bow", 3: "gun", 4: "mace1", 5: "mace2", 6: "polearm",
  7: "sword1", 8: "sword2", 10: "staff", 13: "fist", 15: "dagger", 16: "thrown", 18: "crossbow", 19: "wand" };
export const ARMOR_PROF: Record<number, string> = { 1: "cloth", 2: "leather", 3: "mail", 4: "plate", 6: "shield" };

// Peut-on porter cet objet ? Avec les maîtrises lues en jeu : seulement ce que le personnage sait porter
// (une armure que la classe apprend à un niveau pas encore atteint reste possible pour les paliers à venir, ex. mailles au 40).
// Sans elles : règles générales de la classe.
export function canWear(it: { weapon: boolean; sub: number; inv: number }, cls: string, cap: number, level: number, profs?: Set<string> | null) {
  if (it.weapon) {
    if (profs) return !!WEAPON_PROF[it.sub] && profs.has(WEAPON_PROF[it.sub]);
    const ok = [15, 26, 25].includes(it.inv) ? RANGED_OK[cls] : it.inv === 17 ? TWOH_OK[cls] : null;
    return !ok || ok.includes(it.sub);
  }
  if (it.sub === 0 || [2, 11, 12, 16].includes(it.inv)) return true; // cou, anneau, bijou, cape, divers
  const lvl = armorMinLevel(cls, it.sub);
  if (profs && ARMOR_PROF[it.sub] && profs.has(ARMOR_PROF[it.sub])) return true;
  if (lvl == null || lvl > cap) return false;
  return !profs || lvl > level; // maîtrises connues : seulement une armure pas encore apprenable à ton niveau
}

export type PalPick = { it: MFItem; slot: PalSlot; idx: number };
// spec : poids issus des talents (lib/talents.ts) ; sans talents connus, profil par défaut de la classe
export function buildPaliers(items: MFItem[], cls: string, brackets: number[], isMissing: (id: number) => boolean, spec?: Wt | null,
  profs?: Set<string> | null, level = 60) {
  const w = weightsFor(cls, spec);
  const out: { level: number; rows: { slot: PalSlot; idx: number; pve: MFItem | null; pvp: MFItem | null }[] }[] = [];
  for (const b of brackets) {
    const cap = b === 61 ? 60 : b;
    const pool = items.filter((it) => {
      if (it.req > cap || isMissing(it.id)) return false;
      if (RAID_ZONES.test(it.src.zone ?? "")) return false; // pas d'objets de raid pour monter de niveau ni en pré-raid
      if (it.src.kind === "drop" && RAID_BOSSES.test(it.src.name ?? "")) return false;
      if (it.q >= 4 && (!it.src.kind || it.src.kind === "vendor")) return false; // épique sans source ou vendu : raid, boss mondial, rang JcP
      if (PVP_RANK.test(it.name)) return false;
      if (it.weapon && !profs) {
        // Sans maîtrises connues, on garde aussi le filtre d'armes de la classe
        const ok = [15, 26, 25].includes(it.inv) ? RANGED_OK[cls] : it.inv === 17 ? TWOH_OK[cls] : null;
        if (ok && !ok.includes(it.sub)) return false;
      }
      return canWear(it, cls, cap, level, profs);
    });
    const rows: (typeof out)[number]["rows"] = [];
    for (const slot of SLOTS) {
      const cands = pool.filter((it) => slot.inv.includes(it.inv) && (slot.grp === "armor") !== it.weapon);
      if (!cands.length) continue;
      const pveSorted = [...cands].sort((a, b2) => score(b2, w, slot.grp, false) - score(a, w, slot.grp, false));
      const pvpSorted = [...cands].sort((a, b2) => score(b2, w, slot.grp, true) - score(a, w, slot.grp, true));
      for (let idx = 0; idx < (slot.n ?? 1); idx++) rows.push({ slot, idx, pve: pveSorted[idx] ?? null, pvp: pvpSorted[idx] ?? null });
    }
    if (rows.length) out.push({ level: b, rows });
  }
  return out;
}

// Texte de source lisible
export function sourceText(it: MFItem) {
  const s = it.src;
  if (s.kind === "drop") return `Butin : ${s.name}${s.zone ? ` (${s.zone})` : ""}`;
  if (s.kind === "craft") return `Craft${s.name ? ` : ${s.name.toLowerCase() === "leatherworking" ? "travail du cuir" : s.name}` : ""}`;
  if (s.kind === "quest") return `Quête : ${s.name}`;
  if (s.kind === "vendor") return "Marchand";
  return "";
}

// Caractéristiques affichées (en français)
const FR: Record<string, string> = { agi: "Agilité", sta: "Endurance", str: "Force", int: "Intelligence", spi: "Esprit", ap: "Puissance d'attaque",
  rap: "PA à distance", crit: "Critique", hit: "Toucher", sp: "Puissance des sorts", def: "Défense", dodge: "Esquive" };
export function bonusText(it: MFItem) {
  const parts = Object.entries(it.stats).map(([k, v]) => `+${v} ${FR[k] ?? k}`);
  if (it.dps) parts.unshift(`${it.dps.toFixed(1).replace(".", ",")} DPS`);
  return parts.join(", ");
}

// Poids des caractéristiques : ceux des talents s'ils sont connus, sinon le profil par défaut de la classe
export function weightsFor(cls: string, spec?: Wt | null): Wt {
  return spec && Object.keys(spec.w).length ? spec : { w: PVE[cls] ?? PVE.HUNTER, dist: cls === "HUNTER" ? 10 : 2, melee: cls === "HUNTER" ? 1.5 : 8 };
}
