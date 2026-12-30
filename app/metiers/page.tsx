import { AddonBanner, PageHead } from "@/components/Status";
import { ago, Badge, Bar, Empty, Item, money } from "@/components/ui";
import { getState, type ProfView } from "@/lib/state";
import { WH } from "@/lib/sources";

const DIFF = ["Orange : 1 point garanti", "Jaune : point probable", "Vert : point rare", "Gris"];

function Prof({ p, known }: { p: ProfView; known: boolean }) {
  const cur = p.steps.find((x) => x.status === "current");
  const next = p.steps.filter((x) => x.status === "todo").slice(0, 2);
  return (
    <div className="card">
      <div className="prof-head">
        <h3 style={{ margin: 0 }}>{p.name}</h3>
        <span className="prof-rank">{known ? p.rank : "?"}<span className="faint">/{known ? p.max : "?"}</span></span>
        <Bar value={known ? p.rank / 300 : 0} tone={p.capped ? undefined : "good"} />
        {p.capped && <Badge tone="warn">rang {p.capped.next} à apprendre</Badge>}
      </div>
      {p.capped && <p className="note warn">Tu es au plafond de ton rang : va voir un maître pour apprendre {p.capped.next} (jusqu&apos;à {p.capped.upTo}), sinon tes crafts ne rapportent plus de points.</p>}

      {p.skinZone && (
        <table className="t"><tbody>
          <tr><td className="muted">Où dépecer</td><td><b>{p.skinZone.zone}</b> <span className="faint">· bêtes {p.skinZone.mobs} · {p.skinZone.leather}</span></td></tr>
          <tr><td className="muted">Ta limite</td><td>Tu peux dépecer les bêtes jusqu&apos;au niveau <b>{p.skinZone.maxMob}</b></td></tr>
          {p.skinZone.train && <tr><td className="muted">Maître</td><td>{p.skinZone.train}</td></tr>}
        </tbody></table>
      )}

      {cur && (
        <>
          <div className="sub">Étape en cours ({cur.from}–{cur.to})</div>
          <p style={{ margin: "0 0 6px" }}>
            <a className="link" href={cur.spell ? `${WH}spell=${cur.spell}` : "#"} target="_blank" rel="noopener">{cur.recipe}</a> × <b>{cur.craftsLeft}</b> <span className="faint">· {cur.learned}</span>
          </p>
          <div className="mats">
            {cur.matsLeft.map((m) => (
              <span key={m.id} className={m.have >= m.need ? "okk" : "miss"}>
                <Item name={`${m.need} ${m.name}`} icon={m.icon} url={`${WH}item=${m.id}`} /> <span className="faint">(tu en as {m.have})</span>
              </span>
            ))}
          </div>
        </>
      )}
      {next.length > 0 && (
        <>
          <div className="sub">Ensuite</div>
          <table className="t"><tbody>{next.map((x, i) => (
            <tr key={i}><td className="muted" style={{ width: 80 }}>{x.from}–{x.to}</td><td>{x.recipe} × {x.crafts}<div className="faint">{x.mats.map((m) => `${m.n} ${m.name}`).join(" · ")}</div></td><td className="faint">{x.learned}</td></tr>
          ))}</tbody></table>
        </>
      )}

      {p.recipes && (
        <>
          <div className="sub">Tes recettes qui font monter <span className="faint">(lues en jeu {ago(p.recipesAt)})</span></div>
          {p.recipes.length ? (
            <table className="t"><tbody>{p.recipes.slice(0, 10).map((r) => (
              <tr key={r.id}><td><a className={`d${r.diff}`} href={`${WH}spell=${r.id}`} target="_blank" rel="noopener">{r.name}</a></td><td className="faint">{DIFF[r.diff]}</td><td className="num">{r.n > 0 ? <Badge tone="ok">{r.n} faisable(s)</Badge> : <span className="faint">manque des matières</span>}</td></tr>
            ))}</tbody></table>
          ) : <Empty>Plus aucune recette orange, jaune ou verte : apprends-en de nouvelles chez le maître.</Empty>}
        </>
      )}
      {p.steps.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary className="faint" style={{ cursor: "pointer" }}>Guide complet 1-300 (Wowhead Forever)</summary>
          <table className="t" style={{ marginTop: 8 }}><thead><tr><th>Compétence</th><th>Recette</th><th className="num">Crafts</th><th>Matériaux</th><th>Appris</th></tr></thead>
            <tbody>{p.steps.map((x, i) => (
              <tr key={i} className={x.status === "current" ? "hl" : x.status === "done" ? "dim" : ""}><td>{x.from}–{x.to}</td><td>{x.recipe}</td><td className="num">{x.crafts}</td><td className="faint">{x.mats.map((m) => `${m.n} ${m.name}`).join(" · ")}</td><td className="faint">{x.learned}</td></tr>
            ))}</tbody></table>
        </details>
      )}
      {p.guideErr && !p.steps.length && <Empty>Guide indisponible : {p.guideErr}</Empty>}
    </div>
  );
}

export default async function Metiers() {
  const s = await getState();
  const main = s.profs.filter((p) => p.kind !== "secondary");
  const sec = s.profs.filter((p) => p.kind === "secondary");
  return (
    <>
      <PageHead s={s} title="Métiers" sub="Ton niveau réel, l'étape du guide où tu en es, les matières qui te manquent et tes recettes qui font monter." />
      <AddonBanner s={s} />
      <div className="grid" style={{ ["--min" as string]: "460px" }}>
        {main.map((p) => <Prof key={p.name} p={p} known={s.profKnown} />)}
      </div>
      {sec.length > 0 && (<><h2>Métiers secondaires</h2><div className="grid" style={{ ["--min" as string]: "460px" }}>{sec.map((p) => <Prof key={p.name} p={p} known={s.profKnown} />)}</div></>)}

      <h2>Cuir et peaux en stock</h2>
      <div className="card">
        {s.leather.length ? (
          <table className="t"><thead><tr><th>Matière</th><th className="num">Quantité</th><th className="num">Prix HV (unité)</th><th className="num">Valeur HV</th><th className="num">Valeur marchand</th></tr></thead>
            <tbody>{s.leather.map((l) => <tr key={l.id}><td><Item name={l.name} icon={l.icon} url={`${WH}item=${l.id}`} /></td><td className="num">{l.n}</td>
              <td className="num muted">{l.ah != null ? money(l.ah, true) : "–"}</td><td className="num">{l.ah != null ? money(l.ah * l.n, true) : "–"}</td><td className="num muted">{money(l.sell * l.n, true)}</td></tr>)}</tbody></table>
        ) : <Empty>{s.addon.source === "addon" ? "Pas de cuir dans tes sacs (ouvre ta banque en jeu pour la compter aussi)." : "Les sacs et la banque arrivent avec l'addon."}</Empty>}
        <p className="faint" style={{ margin: "10px 0 0" }}>Prix HV : plus bas prix Forever (Europe) fourni par NaowhForever, ou tes propres scans. Pour savoir s&apos;il vaut mieux crafter : onglet <a className="link" href="/rentabilite">Rentabilité</a>.{s.addon.bankAt ? ` Banque lue ${ago(s.addon.bankAt)}.` : " Banque jamais lue : ouvre-la une fois en jeu."}</p>
      </div>

      <h2>Dépeçage : zones par compétence</h2>
      <div className="card">
        <table className="t"><thead><tr><th>Compétence</th><th>Zone (Alliance)</th><th>Bêtes</th><th>Cuir</th><th>Maître</th></tr></thead>
          <tbody>{s.skinZones.map((z) => { const sk = s.profs.find((p) => p.slug === "skinning"); const on = sk && s.profKnown && sk.rank >= z.from && sk.rank < z.to;
            return <tr key={z.from} className={on ? "hl" : ""}><td>{z.from}–{z.to}</td><td>{z.zone}</td><td>{z.mobs}</td><td>{z.leather}</td><td className="faint">{z.train ?? ""}</td></tr>; })}</tbody></table>
        <p className="faint" style={{ margin: "10px 0 0" }}>Source RankedBoost : zones et niveaux estimés, pas encore confirmés pour Forever.</p>
      </div>
    </>
  );
}
