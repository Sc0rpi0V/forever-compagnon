"use client";
// Classement des crafts : formules du classeur « Calculateur_craft_WoW.xlsx » (onglets Rentabilite et Dashboard).
// Vente nette = prix HV × (1 − commission) ; composants nets = ce que rapporterait leur revente à l'HV ;
// gain vs composants = vente nette − composants nets ; bénéfice achat = vente nette − coût d'achat ; ROI = bénéfice / coût.
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { CraftRow, CraftSaved } from "@/lib/craftrank";
import { MoneyInput, NumInput } from "./ProfitCalc";
import { Badge, money } from "./ui";

const WH = "https://www.wowhead.com/forever/fr/";
const DIFF = ["d0", "d1", "d2", "d3"];
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${money(Math.round(Math.abs(v)), true)}`;

type Calc = CraftRow & { cost: number | null; missing: string[]; unitSale: number | null; saleSrc: string; net: number | null; compNet: number | null;
  gain: number | null; profit: number | null; roi: number | null; decision: "CRAFTER" | "VENDRE COMPOSANTS" | "ÉQUIVALENT" | null; qtyN: number };

export function CraftRanking({ rows, saved: initial }: { rows: CraftRow[]; saved: CraftSaved }) {
  const router = useRouter();
  const [s, setS] = useState<CraftSaved>(initial);
  const [prof, setProf] = useState<string>("tous");
  const [onlyCraftable, setOnlyCraftable] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { fetch("/api/profit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ craft: s }) }); }, 400);
    return () => clearTimeout(t);
  }, [s]);
  const setPrice = (id: number, v: number) => setS({ ...s, catalog: { ...s.catalog, [id]: v } });
  const resetPrice = (id: number) => { const c = { ...s.catalog }; delete c[id]; setS({ ...s, catalog: c }); };
  const c = s.commission;

  const calc: Calc[] = useMemo(() => rows.map((r) => {
    const missing: string[] = [];
    let cost = 0, compNet = 0;
    for (const m of r.mats) {
      const p = s.catalog[m.id] ?? m.price;
      if (p == null) { missing.push(m.name); continue; }
      cost += p * m.n;
      // Composants revendables à l'HV ; le fil, le sel ou les teintures achetés au marchand ne se revendent pas
      if (!m.vendor || s.catalog[m.id] != null) compNet += p * m.n * (1 - c);
    }
    const override = r.item ? s.catalog[r.item] : undefined;
    const unitSale = override ?? r.sale ?? (r.vendorSell || null);
    const saleSrc = override != null ? "saisi" : r.sale != null ? `HV${r.listed != null ? ` · ${r.listed}` : ""}` : r.vendorSell ? "marchand" : "prix inconnu";
    const viaAh = override != null || r.sale != null;
    const net = unitSale != null ? unitSale * r.qty * (viaAh ? 1 - c : 1) : null;
    const ok = net != null && !missing.length;
    const gain = ok ? net! - compNet : null;
    const profit = ok ? net! - cost : null;
    return { ...r, cost: missing.length ? null : cost, missing, unitSale, saleSrc, net, compNet: missing.length ? null : compNet, gain, profit,
      roi: ok && cost > 0 ? profit! / cost : null,
      decision: gain == null ? null : gain > 0 ? "CRAFTER" : gain < 0 ? "VENDRE COMPOSANTS" : "ÉQUIVALENT", qtyN: s.qty[r.spell] ?? 1 };
  }), [rows, s, c]);

  const profs = [...new Set(rows.map((r) => r.prof))];
  const shown = calc.filter((r) => (prof === "tous" || r.prof === prof) && (!onlyCraftable || r.craftable > 0) && (!q || r.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.gain ?? -1e12) - (a.gain ?? -1e12));
  const ranked = shown.filter((r) => r.gain != null);
  const best = ranked[0];
  const totalGain = ranked.filter((r) => (r.gain ?? 0) > 0).reduce((a, r) => a + (r.gain ?? 0) * r.qtyN, 0);

  return (
    <div className="stack">
      <div className="card">
        <div className="grid" style={{ ["--min" as string]: "180px", alignItems: "end" }}>
          <label className="f">Métier
            <select className="input" value={prof} onChange={(e) => setProf(e.target.value)}>
              <option value="tous">Tous</option>
              {profs.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="f">Recettes
            <select className="input" value={s.scope} onChange={async (e) => {
              const scope = e.target.value as CraftSaved["scope"];
              setS({ ...s, scope });
              await fetch("/api/profit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ craft: { ...s, scope } }) });
              router.refresh();
            }}>
              <option value="known">Mes recettes apprises</option>
              <option value="guide">+ celles du maître et des marchands</option>
              <option value="all">Toutes les recettes du jeu</option>
            </select>
          </label>
          <label className="f">Commission HV
            <select className="input" value={c} onChange={(e) => setS({ ...s, commission: +e.target.value })}>
              {[0, 0.05, 0.1, 0.15].map((v) => <option key={v} value={v}>{Math.round(v * 100)} %</option>)}
            </select>
          </label>
          <label className="f">Rechercher
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de la recette" />
          </label>
          <label className="faint" style={{ paddingBottom: 8 }}><input type="checkbox" checked={onlyCraftable} onChange={(e) => setOnlyCraftable(e.target.checked)} /> seulement ce que je peux crafter</label>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><div className="kpi-label">Recettes classées</div><div className="kpi-value">{ranked.length}</div><div className="kpi-sub">{shown.length - ranked.length} sans prix complet</div></div>
        <div className={`kpi ${best && (best.gain ?? 0) > 0 ? "ok" : ""}`}><div className="kpi-label">Meilleur craft</div><div className="kpi-value" style={{ fontSize: 17 }}>{best ? best.name : "–"}</div><div className="kpi-sub">{best ? `${signed(best.gain!)} par craft vs revente des composants` : ""}</div></div>
        <div className="kpi"><div className="kpi-label">Gain total</div><div className={`kpi-value ${totalGain > 0 ? "good" : ""}`}>{money(Math.round(totalGain), true)}</div><div className="kpi-sub">crafts rentables × quantité choisie</div></div>
      </div>

      <div className="card">
        <div style={{ overflowX: "auto" }}>
          <table className="t profit">
            <thead><tr>
              <th className="num">#</th><th>Objet à crafter</th><th className="num">Coût composants</th><th className="num">Prix HV</th><th className="num">Vente nette</th>
              <th className="num">Gain vs composants</th><th className="num">Bénéfice achat</th><th className="num">ROI</th><th>Décision</th><th className="num">Qté</th><th className="num">Gain total</th>
            </tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <Fragment key={r.spell}>
                  <tr className={i === 0 && (r.gain ?? 0) > 0 ? "hl" : ""} style={{ cursor: "pointer" }} onClick={() => setOpen(open === r.spell ? null : r.spell)}>
                    <td className="num faint">{r.gain != null ? ranked.indexOf(r) + 1 : ""}</td>
                    <td style={{ minWidth: 200 }}>
                      <a className={r.color != null ? DIFF[r.color] : ""} href={`${WH}spell=${r.spell}`} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>{r.name}</a>
                      {r.qty > 1 && <span className="faint"> ×{r.qty}</span>}
                      <div className="faint">{r.prof}{r.known ? "" : " · pas apprise"}{r.craftable > 0 ? ` · ${r.craftable} faisable(s)` : ""}</div>
                    </td>
                    <td className="num">{r.cost != null ? money(Math.round(r.cost), true) : <span className="warn" title={r.missing.join(", ")}>prix manquant</span>}</td>
                    <td className="num">{r.unitSale != null ? money(Math.round(r.unitSale), true) : "–"}<div className="faint">{r.saleSrc}</div></td>
                    <td className="num">{r.net != null ? money(Math.round(r.net), true) : "–"}</td>
                    <td className={`num ${r.gain == null ? "" : r.gain > 0 ? "good" : "bad"}`}>{r.gain != null ? signed(r.gain) : "–"}</td>
                    <td className={`num ${r.profit == null ? "" : r.profit > 0 ? "good" : "bad"}`}>{r.profit != null ? signed(r.profit) : "–"}</td>
                    <td className="num">{r.roi != null ? `${Math.round(r.roi * 100)} %` : "–"}</td>
                    <td>{r.decision && <Badge tone={r.decision === "CRAFTER" ? "ok" : r.decision === "VENDRE COMPOSANTS" ? "warn" : ""}>{r.decision}</Badge>}</td>
                    <td className="num" onClick={(e) => e.stopPropagation()}><NumInput value={r.qtyN} onChange={(v) => setS({ ...s, qty: { ...s.qty, [r.spell]: v } })} width={52} /></td>
                    <td className={`num ${(r.gain ?? 0) > 0 ? "good" : ""}`}>{r.gain != null ? signed(r.gain * r.qtyN) : "–"}</td>
                  </tr>
                  {open === r.spell && (
                    <tr><td></td><td colSpan={10}>
                      <table className="t" style={{ margin: "4px 0 8px" }}><thead><tr><th>Composant</th><th className="num">Qté</th><th className="num">Prix unitaire</th><th className="num">Coût</th><th className="num">En stock</th><th></th></tr></thead>
                        <tbody>
                          {r.mats.map((m) => (
                            <tr key={m.id}>
                              <td><a className="link" href={`${WH}item=${m.id}`} target="_blank" rel="noopener">{m.name}</a>{m.vendor && <span className="faint"> · marchand</span>}</td>
                              <td className="num">{m.n}</td>
                              <td className="num"><MoneyInput value={s.catalog[m.id] ?? m.price ?? 0} onChange={(v) => setPrice(m.id, v)} />
                                {s.catalog[m.id] != null && <button className="faint" title="Revenir au prix du marché" onClick={() => resetPrice(m.id)}> ↺</button>}</td>
                              <td className="num">{money((s.catalog[m.id] ?? m.price ?? 0) * m.n, true)}</td>
                              <td className="num muted">{m.have}</td><td></td>
                            </tr>
                          ))}
                          {r.item && (
                            <tr className="hl"><td><b>{r.itemName}</b> <span className="faint">(objet créé, prix de vente unitaire)</span></td><td className="num">{r.qty}</td>
                              <td className="num"><MoneyInput value={Math.round(s.catalog[r.item] ?? r.sale ?? r.vendorSell)} onChange={(v) => setPrice(r.item!, v)} />
                                {s.catalog[r.item] != null && <button className="faint" title="Revenir au prix du marché" onClick={() => resetPrice(r.item!)}> ↺</button>}</td>
                              <td className="num faint">médiane {money(r.saleMedian, true)}</td><td className="num faint">marchand {money(r.vendorSell, true)}</td><td></td></tr>
                          )}
                        </tbody></table>
                    </td></tr>
                  )}
                </Fragment>
              ))}
              {!shown.length && <tr><td colSpan={11} className="faint">Aucune recette. Ouvre ton métier en jeu pour que l&apos;addon lise tes recettes, ou élargis la liste.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="faint" style={{ margin: "10px 0 0" }}>
          Sous le prix HV : nombre d&apos;annonces en vente (peu d&apos;annonces = marché étroit). Clique une ligne pour voir et corriger les prix de ses composants (comme l&apos;onglet Catalogue du classeur) : un prix saisi vaut pour toutes les recettes.
          Prix par défaut : HV le plus bas, fil/sel/teintures au prix marchand. Le fil et les autres achats marchands ne sont pas comptés dans la revente des composants.
          Dépôts et frais annexes exclus, comme dans le classeur.
        </p>
      </div>
    </div>
  );
}
