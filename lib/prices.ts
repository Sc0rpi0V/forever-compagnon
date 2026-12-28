// Prix de l'hôtel des ventes WoW Forever, sans réseau :
// - NaowhForever_AuctionData/Prices.lua : plus bas prix + médiane de chaque HV Forever, mis à jour chaque soir par l'addon
// - SavedVariables de NaowhForever (ahPrices) : tes propres scans en jeu, plus récents quand ils existent
import fs from "node:fs";
import path from "node:path";
import { parseSavedVariables, type LuaTable } from "./lua";

export type Price = { min: number; median: number | null; listed: number | null; src: "scan" | "feed"; at: number };
type Feed = { at: number; byId: Map<number, Price> };

const g = globalThis as { __foreverPrices?: { key: string; feed: Feed } };

function decode(str: string, at: number): Map<number, Price> {
  const out = new Map<number, Price>();
  let id = 0;
  for (const e of str.split(",")) {
    const p = e.split(":");
    if (p.length < 2) continue;
    id += parseInt(p[0], 36);
    out.set(id, { min: parseInt(p[1], 36), listed: p[2] ? parseInt(p[2], 36) : null, median: p[3] ? parseInt(p[3], 36) : null, src: "feed", at });
  }
  return out;
}

function accountSaved(wowDir: string) {
  const base = path.join(wowDir, "WTF", "Account");
  try {
    return fs.readdirSync(base).map((d) => path.join(base, d, "SavedVariables", "NaowhForever.lua")).filter((f) => fs.existsSync(f));
  } catch {
    return [];
  }
}

// faction : Alliance | Horde ; région 3 = Europe (GetCurrentRegion)
export function loadPrices(wowDir: string, faction = "Alliance", region = 3): Feed {
  const feedFile = path.join(wowDir, "Interface", "AddOns", "NaowhForever_AuctionData", "Prices.lua");
  const saved = accountSaved(wowDir);
  const mt = (f: string) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const key = [feedFile, mt(feedFile), ...saved.map(mt), faction, region].join("|");
  if (g.__foreverPrices?.key === key) return g.__foreverPrices.feed;

  let byId = new Map<number, Price>();
  let at = 0;
  try {
    const b = fs.readFileSync(feedFile, "utf8");
    at = (Number(/time = (\d+)/.exec(b)?.[1]) || 0) * 1000;
    // Prix « milieu » des HV de la faction (Naowh l'utilise tant que ton HV n'est pas identifié)
    const mid = b.slice(b.indexOf("middles"));
    const m = new RegExp(`\\[${region}\\] = \\{[^}]*?${faction} = "([^"]+)"`).exec(mid);
    if (m) byId = decode(m[1], at);
  } catch { /* addon Naowh absent : pas de prix */ }

  // Tes scans en jeu (ahPrices["<royaume>-<faction>"]) remplacent le flux quand ils sont plus récents
  for (const f of saved) {
    try {
      const src = fs.readFileSync(f, "utf8");
      const i = src.indexOf('["ahPrices"]');
      if (i < 0) continue;
      // On ne parse que le bloc ahPrices (le fichier complet fait plusieurs Mo)
      let depth = 0, j = src.indexOf("{", i);
      const startBlock = j;
      for (; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) break; }
      const t = parseSavedVariables(`X = ${src.slice(startBlock, j + 1)}`).X as LuaTable;
      for (const [k, v] of Object.entries(t || {})) {
        if (!k.endsWith(`-${faction}`)) continue;
        const prices = (v as LuaTable).prices as LuaTable, seen = (v as LuaTable).seen as LuaTable;
        for (const [id, p] of Object.entries(prices || {})) {
          const ts = ((seen?.[id] as number) || 0) * 1000;
          const cur = byId.get(+id);
          if (typeof p === "number" && (!cur || ts > cur.at)) byId.set(+id, { min: p, median: cur?.median ?? null, listed: cur?.listed ?? null, src: "scan", at: ts });
        }
      }
    } catch { /* fichier en cours d'écriture par WoW */ }
  }
  const feed = { at, byId };
  g.__foreverPrices = { key, feed };
  return feed;
}
