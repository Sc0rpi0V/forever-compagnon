"use client";
// Calculateur de rentabilité : mêmes formules que le classeur Excel (colonnes G à N), préremplies avec ton stock,
// les prix de l'HV Forever et tes recettes. Toutes les cases sont modifiables et enregistrées.
import { useEffect, useMemo, useRef, useState } from "react";
import type { CustomRow, Material, ProfitSaved, RowEdit } from "@/lib/profit";
import { Badge, money } from "./ui";

const DIFF = ["d0", "d1", "d2", "d3"];
const DIFF_TXT = ["orange", "jaune", "vert", "gris"];

// "1po 2pa 3pc", "1a50", "150", "2,5 po" -> cuivre
export function parseMoney(s: string): number | null {
  const t = s.trim().toLowerCase().replace(/\s+/g, "");
  if (!t) return null;
  if (/^\d+$/.test(t)) return +t;
  let total = 0, ok = false;
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)(po|o|g|pa|a|s|pc|c)?/g)) {
    const v = parseFloat(m[1].replace(",", "."));
    const u = m[2] ?? "c";
    total += v * (u.startsWith("po") || u === "o" || u === "g" ? 10000 : u === "pa" || u === "a" || u === "s" ? 100 : 1);
    ok = true;
  }
  return ok ? Math.round(total) : null;
}

export function MoneyInput({ value, onChange, width = 92 }: { value: number; onChange: (v: number) => void; width?: number }) {
  const [txt, setTxt] = useState<string | null>(null);
  return (
    <input className="input mini" style={{ width }} value={txt ?? money(value)} title="Ex. 1po 2pa 3pc, 1a50 ou 150 (cuivre)"
      onFocus={() => setTxt(money(value))} onChange={(e) => setTxt(e.target.value)}
      onBlur={() => { const v = parseMoney(txt ?? ""); if (v != null) onChange(v); setTxt(null); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
  );
}
export function NumInput({ value, onChange, width = 56 }: { value: number; onChange: (v: number) => void; width?: number }) {
  return <input className="input mini num" style={{ width }} type="number" min={0} value={value} onChange={(e) => onChange(Math.max(0, Math.floor(+e.target.value || 0)))} />;
}

type Calc = { key: string; name: string; url: string | null; icon: string | null; custom: boolean; known: boolean; diff: number | null;
  matPer: number; threadQty: number; threadPrice: number; threadName: string; other: number; otherTxt: string; sell: number; sellHint: string;
  G: number; H: number; I: number; J: number; K: number; L: number; M: number; N: number; perCraft: number; hidden: boolean; edited: boolean };

export function ProfitCalc({ materials, saved: initial, hasAddon }: { materials: Material[]; saved: ProfitSaved; hasAddon: boolean }) {
  const [s, setS] = useState<ProfitSaved>(initial);
  const [onlyKnown, setOnlyKnown] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { fetch("/api/profit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(s) }); }, 500);
    return () => clearTimeout(t);
  }, [s]);

  const mat = materials.find((m) => m.id === (s.material ?? 4234)) ?? materials[0];
  const mode = s.priceMode ?? "min";
  const cut = s.ahCut && mode !== "vendor" ? 0.95 : 1;
  const stock = s.stock ?? mat.have;
  const defPrice = mode === "vendor" ? mat.vendor : mode === "median" ? mat.median ?? mat.ah ?? mat.vendor : mat.ah ?? mat.vendor;
  const price = s.price ?? defPrice;
  const edits = s.rows ?? {};
  const setEdit = (key: string, e: RowEdit) => setS({ ...s, rows: { ...edits, [key]: { ...edits[key], ...e } } });
  const custom = s.custom ?? [];
  const setCustom = (key: string, e: Partial<CustomRow>) => setS({ ...s, custom: custom.map((c) => (c.key === key ? { ...c, ...e } : c)) });

  const rows: Calc[] = useMemo(() => {
    const calc = (base: Omit<Calc, "G" | "H" | "I" | "J" | "K" | "L" | "M" | "N" | "perCraft">): Calc => {
      const G = base.matPer > 0 ? Math.floor(stock / base.matPer) : 0;
      const H = stock - G * base.matPer;
      const I = G * base.sell * cut, J = G * base.threadQty * base.threadPrice, K = G * base.other, L = H * price * cut;
      const M = I - J - K + L;
      return { ...base, G, H, I, J, K, L, M, N: M - stock * price * cut,
        perCraft: base.sell * cut - base.threadQty * base.threadPrice - base.other - base.matPer * price * cut };
    };
    const auto = mat.rows.map((r) => {
      const e = edits[r.key] ?? {};
      const sellDef = mode === "vendor" ? r.sellVendor : mode === "median" ? r.sellMedian ?? r.sellAh ?? r.sellVendor : r.sellAh ?? r.sellVendor;
      const otherDef = r.others.reduce((a, o) => a + o.n * o.price, 0);
      return calc({ key: r.key, name: r.name, url: r.url, icon: r.icon, custom: false, known: r.known, diff: r.diff,
        matPer: e.matPer ?? r.matPer, threadQty: e.threadQty ?? r.threadQty, threadPrice: e.threadPrice ?? r.threadPrice, threadName: r.threadName,
        other: e.other ?? otherDef, otherTxt: r.others.map((o) => `${o.n} ${o.name}`).join(", "),
        sell: e.sell ?? sellDef, sellHint: r.sellAh == null && mode !== "vendor" ? "pas en vente à l'HV : prix marchand" : mode === "vendor" ? "prix marchand" : `HV ${mode === "median" ? "médiane" : "plus bas"}`,
        hidden: !!e.hidden, edited: Object.keys(e).some((k) => k !== "hidden") });
    });
    const own = mat.id === (s.material ?? 4234) ? custom.map((c) => calc({ key: c.key, name: c.name, url: null, icon: null, custom: true, known: true, diff: null,
      matPer: c.matPer, threadQty: c.threadQty, threadPrice: c.threadPrice, threadName: "fil", other: c.other, otherTxt: "", sell: c.sell, sellHint: "saisi",
      hidden: false, edited: false })) : [];
    return [...own, ...auto];
  }, [mat, edits, custom, stock, price, cut, mode, s.material]);

  const visible = rows.filter((r) => (showHidden || !r.hidden) && (!onlyKnown || r.known));
  const direct = stock * price * cut;
  const best = visible.filter((r) => r.G > 0).sort((a, b) => b.M - a.M)[0];
  const hiddenCount = rows.filter((r) => r.hidden).length;

  return (
    <div className="stack">
      <div className="card">
        <h3>Ton stock</h3>
        <div className="grid" style={{ ["--min" as string]: "200px", alignItems: "end" }}>
          <label className="f">Matière
            <select className="input" value={mat.id} onChange={(e) => setS({ ...s, material: +e.target.value, stock: null, price: null })}>
              {materials.map((m) => <option key={m.id} value={m.id}>{m.name}{m.have ? ` (${m.have})` : ""}{m.rows.length ? ` · ${m.rows.length} recettes` : ""}</option>)}
            </select>
          </label>
          <label className="f">Quantité disponible
            <NumInput value={stock} onChange={(v) => setS({ ...s, stock: v })} width={120} />
            <span className="faint">{s.stock == null ? (hasAddon ? "sacs + banque, lus par l'addon" : "addon requis pour la lire") : <button className="link" onClick={() => setS({ ...s, stock: null })}>revenir au stock réel ({mat.have})</button>}</span>
          </label>
          <label className="f">Prix de vente d&apos;une unité
            <MoneyInput value={price} onChange={(v) => setS({ ...s, price: v })} width={140} />
            <span className="faint">{s.price == null ? `HV : plus bas ${money(mat.ah)} · médiane ${money(mat.median)} · marchand ${money(mat.vendor)}` : <button className="link" onClick={() => setS({ ...s, price: null })}>revenir au prix {mode === "vendor" ? "marchand" : "de l'HV"} ({money(defPrice)})</button>}</span>
          </label>
          <label className="f">Prix utilisés par défaut
            <select className="input" value={mode} onChange={(e) => setS({ ...s, priceMode: e.target.value as ProfitSaved["priceMode"], price: null })}>
              <option value="min">HV : prix le plus bas</option>
              <option value="median">HV : prix médian</option>
              <option value="vendor">Marchand</option>
            </select>
            <span className="faint"><label><input type="checkbox" checked={!!s.ahCut} onChange={(e) => setS({ ...s, ahCut: e.target.checked })} /> retirer la commission HV (5 %)</label></span>
          </label>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="kpi-label">Vente directe de tout le stock</div><div className="kpi-value">{money(Math.round(direct), true)}</div><div className="kpi-sub">{stock} × {money(price)}</div></div>
        <div className={`kpi ${best && best.N > 0 ? "ok" : ""}`}><div className="kpi-label">Meilleure recette</div><div className="kpi-value" style={{ fontSize: 17 }}>{best ? best.name : "–"}</div><div className="kpi-sub">{best ? `total ${money(Math.round(best.M), true)} après ${best.G} crafts` : "aucune recette faisable avec ce stock"}</div></div>
        <div className={`kpi ${best ? (best.N > 0 ? "ok" : "warn") : ""}`}><div className="kpi-label">Écart vs vente directe</div><div className={`kpi-value ${best ? (best.N > 0 ? "good" : "bad") : ""}`}>{best ? `${best.N >= 0 ? "+" : "−"}${money(Math.round(Math.abs(best.N)), true)}` : "–"}</div><div className="kpi-sub">{best ? (best.N > 0 ? "crafter rapporte plus" : "mieux vaut vendre le cuir tel quel") : ""}</div></div>
      </div>

      <div className="card">
        <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Recettes qui utilisent {mat.name.toLowerCase()}</h3>
          {hasAddon && <label className="faint"><input type="checkbox" checked={onlyKnown} onChange={(e) => setOnlyKnown(e.target.checked)} /> seulement mes recettes</label>}
          {hiddenCount > 0 && <label className="faint"><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> afficher les {hiddenCount} masquée(s)</label>}
          <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setS({ ...s, custom: [...custom, { key: `x-${Date.now()}`, name: "Nouvel objet", matPer: 1, threadQty: 0, threadPrice: 0, other: 0, sell: 0 }] })}>+ Ajouter une recette</button>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="t profit">
            <thead><tr>
              <th>Objet fabriqué</th><th className="num">Cuir / craft</th><th className="num">Fil / craft</th><th className="num">Prix du fil</th><th className="num">Autres / craft</th>
              <th className="num">Prix de vente</th><th className="num">Crafts</th><th className="num">Restants</th><th className="num">Gain / craft</th><th className="num">Total après craft</th><th className="num">Écart vs vente</th><th></th>
            </tr></thead>
            <tbody>
              {visible.map((r) => {
                const up = (e: RowEdit) => (r.custom ? setCustom(r.key, e as Partial<CustomRow>) : setEdit(r.key, e));
                return (
                  <tr key={r.key} className={best && r.key === best.key ? "hl" : r.hidden ? "dim" : ""}>
                    <td style={{ minWidth: 190 }}>
                      {r.custom ? <input className="input mini" value={r.name} onChange={(e) => setCustom(r.key, { name: e.target.value })} /> :
                        <a className="item" href={r.url ?? "#"} target="_blank" rel="noopener">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {r.icon && <img src={r.icon} alt="" />}<span className={r.diff != null ? DIFF[r.diff] : ""}>{r.name}</span>
                        </a>}
                      <div className="faint">
                        {r.custom ? "ligne ajoutée" : r.known ? (r.diff != null ? `apprise · ${DIFF_TXT[r.diff]}` : "apprise") : "pas encore apprise"}
                        {r.otherTxt ? ` · ${r.otherTxt}` : ""}
                      </div>
                    </td>
                    <td className="num"><NumInput value={r.matPer} onChange={(v) => up({ matPer: v })} /></td>
                    <td className="num"><NumInput value={r.threadQty} onChange={(v) => up({ threadQty: v })} />{r.threadName && !r.custom && <div className="faint">{r.threadName}</div>}</td>
                    <td className="num"><MoneyInput value={r.threadPrice} onChange={(v) => up({ threadPrice: v })} width={80} /></td>
                    <td className="num"><MoneyInput value={Math.round(r.other)} onChange={(v) => up({ other: v })} width={86} /></td>
                    <td className="num"><MoneyInput value={Math.round(r.sell)} onChange={(v) => up({ sell: v })} /><div className="faint">{r.sellHint}</div></td>
                    <td className="num">{r.G}</td>
                    <td className="num muted">{r.H}</td>
                    <td className={`num ${r.perCraft >= 0 ? "good" : "bad"}`}>{r.perCraft >= 0 ? "+" : "−"}{money(Math.round(Math.abs(r.perCraft)), true)}</td>
                    <td className="num">{money(Math.round(r.M), true)}</td>
                    <td className={`num ${r.N > 0 ? "good" : r.N < 0 ? "bad" : ""}`}>{r.G ? `${r.N >= 0 ? "+" : "−"}${money(Math.round(Math.abs(r.N)), true)}` : "–"}</td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      {r.custom ? <button className="faint" title="Supprimer" onClick={() => setS({ ...s, custom: custom.filter((c) => c.key !== r.key) })}>✕</button> : <>
                        {r.edited && <button className="faint" title="Revenir aux valeurs automatiques" onClick={() => setS({ ...s, rows: { ...edits, [r.key]: { hidden: edits[r.key]?.hidden } } })}>↺ </button>}
                        <button className="faint" title={r.hidden ? "Réafficher" : "Masquer"} onClick={() => setEdit(r.key, { hidden: !r.hidden })}>{r.hidden ? "◉" : "–"}</button>
                      </>}
                    </td>
                  </tr>
                );
              })}
              {!visible.length && <tr><td colSpan={12} className="faint">Aucune recette connue n&apos;utilise cette matière. Ajoute une ligne à la main.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="faint" style={{ margin: "10px 0 0" }}>
          Comme dans le classeur : le cuir est déjà possédé ; « Total après craft » = vente des objets − fil − autres composants + valeur des cuirs restants ;
          « Écart » = ce total − la vente directe de tout le stock. « Gain / craft » compte aussi le cuir utilisé à son prix de vente. {best && <Badge tone="gold">meilleure ligne surlignée</Badge>}
        </p>
      </div>
    </div>
  );
}
