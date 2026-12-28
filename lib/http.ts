import { get, run } from "./db";

const UA = { "User-Agent": "Mozilla/5.0 (Macintosh) forever-compagnon" };

export async function getText(url: string, timeoutMs = 20000): Promise<string> {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`HTTP ${r.status} sur ${new URL(url).host}`);
  return r.text();
}

// Exécute fn sur chaque élément avec au plus n requêtes en parallèle
export async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

export type Cached<T> = { value: T | null; ts: number | null; error: string | null; stale: boolean };

// Lit le cache s'il a moins de ttlMs, sinon recharge ; en cas d'échec, renvoie la dernière valeur connue
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, force = false): Promise<Cached<T>> {
  const row = get<{ ts: number; body: string }>("SELECT ts, body FROM cache WHERE key = ?", key);
  if (row && !force && Date.now() - row.ts < ttlMs) return { value: JSON.parse(row.body), ts: row.ts, error: null, stale: false };
  try {
    const value = await load();
    const ts = Date.now();
    run("INSERT OR REPLACE INTO cache (key, ts, body) VALUES (?, ?, ?)", key, ts, JSON.stringify(value));
    return { value, ts, error: null, stale: false };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    if (row) return { value: JSON.parse(row.body), ts: row.ts, error, stale: true };
    return { value: null, ts: null, error, stale: true };
  }
}

// Lecture du cache seule (pas de réseau) : pour l'affichage instantané des pages
export function peek<T>(key: string): T | null {
  const row = get<{ body: string }>("SELECT body FROM cache WHERE key = ?", key);
  return row ? JSON.parse(row.body) : null;
}

export const clean = (x: string) =>
  x.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/<!-- -->/g, "").replace(/\s+/g, " ").trim();
