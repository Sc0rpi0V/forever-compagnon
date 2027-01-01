import { PageHead } from "@/components/Status";
import { Badge, Empty, money } from "@/components/ui";
import { getState } from "@/lib/state";
import { pickView, VIEWS } from "@/lib/views";

export default async function Farm({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const view = pickView(VIEWS["/farm"], (await searchParams).vue);
  return (
    <>
      <PageHead s={s} title={`Farm & or · ${view.label}`} sub={{
        or: "Comment gagner de l'or à ton niveau, et où farmer.",
        leveling: "Les zones à enchaîner pour monter jusqu'au 60.",
        palier: "Où récupérer les objets de ton palier d'équipement et du suivant.",
        quetes: "Ton journal de quêtes, lu par l'addon.",
      }[view.vue]} />

      {view.vue === "or" && (
        <div className="grid" style={{ ["--min" as string]: "440px" }}>
          <div className="card">
            <h3>Gagner de l&apos;or</h3>
            <table className="t"><thead><tr><th>Niveau</th><th>Méthode</th><th>Où</th></tr></thead>
              <tbody>{s.gold.map((x, i) => (
                <tr key={i} className={x.current ? "hl" : s.perso.level >= x.to ? "dim" : ""}>
                  <td>{x.from === 60 ? "60" : `${x.from}–${x.to - 1}`} {x.current && <Badge tone="ok">toi</Badge>}</td>
                  <td>{x.how}<div className="faint">{x.note}</div></td><td>{x.where}</td>
                </tr>
              ))}</tbody></table>
            <p className="faint" style={{ margin: "10px 0 0" }}>Estimations RankedBoost (prix HV du 27/12/2026) et ConquestCapped : à vérifier en jeu.</p>
          </div>
          <div className="stack">
            <div className="card">
              <h3>Ton or</h3>
              <table className="t"><tbody>
                <tr><td className="muted">Sur toi</td><td className="num">{money(s.perso.money)}</td></tr>
                <tr><td className="muted">Sacs (prix marchand)</td><td className="num">{s.bagValue != null ? money(s.bagValue) : "addon requis"}</td></tr>
                <tr><td className="muted">Monture (niveau 40)</td><td className="num">{s.perso.level >= 40 ? <Badge tone="ok">accessible</Badge> : `dans ${40 - s.perso.level} niv.`}</td></tr>
              </tbody></table>
            </div>
            <div className="card">
              <h3>Zones de farm</h3>
              <table className="t"><tbody>{s.farm.map((f) => <tr key={f.zone}><td>{f.zone}</td><td>{f.target}<div className="faint">{f.note}</div></td></tr>)}</tbody></table>
            </div>
          </div>
        </div>
      )}

      {view.vue === "leveling" && (
        <div className="card">
          <table className="t"><thead><tr><th>Niveaux</th><th>Zone</th><th>Conseil</th></tr></thead>
            <tbody>{s.leveling.map((z) => (
              <tr key={z.from} className={z.current ? "hl" : z.done ? "dim" : ""}><td>{z.from}–{z.to}</td><td>{z.zone} {z.current && <Badge tone="ok">tu es ici</Badge>}</td><td className="muted">{z.note}</td></tr>
            ))}</tbody></table>
        </div>
      )}

      {view.vue === "palier" && (
        <div className="card">
          {s.farmPalier.length ? (
            <table className="t"><thead><tr><th>Palier</th><th>Lieu</th><th className="num">Objets</th><th>À récupérer</th></tr></thead>
              <tbody>{s.farmPalier.map((f, i) => <tr key={i}><td>{f.palier}</td><td>{f.lieu}</td><td className="num">{f.n}</td><td className="muted">{f.objets}</td></tr>)}</tbody></table>
          ) : <Empty>Rien à signaler.</Empty>}
        </div>
      )}

      {view.vue === "quetes" && (
        <div className="card">
          {s.quests.length ? (
            <table className="t"><tbody>{[...s.quests].sort((a, b) => Number(b.done) - Number(a.done) || a.level - b.level).map((q) => (
              <tr key={q.id}><td><a className="link" href={`https://www.wowhead.com/forever/fr/quest=${q.id}`} target="_blank" rel="noopener">{q.title}</a></td>
                <td className="num muted">niv. {q.level}</td>
                <td>{q.done ? <Badge tone="ok">à rendre</Badge> : q.level < s.perso.level - 5 ? <Badge>facile, peu d&apos;XP</Badge> : q.level > s.perso.level + 2 ? <Badge tone="warn">difficile</Badge> : null}</td></tr>
            ))}</tbody></table>
          ) : <Empty>Le journal de quêtes arrive avec l&apos;addon.</Empty>}
        </div>
      )}
    </>
  );
}
