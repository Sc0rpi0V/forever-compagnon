import { PageHead } from "@/components/Status";
import { Badge, Kpi } from "@/components/ui";
import { getState } from "@/lib/state";
import { pickView, VIEWS } from "@/lib/views";

export default async function Heritage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const view = pickView(VIEWS["/heritage"], (await searchParams).vue);
  const L = s.legacy;
  return (
    <>
      <PageHead s={s} title={`Héritage · ${view.label}`} sub="Points partagés sur tout le compte : 1 défi validé = 1 point, 65 au total, 16 dépensables par personnage. Menu en jeu : touche Y." />
      <div className="kpis">
        <Kpi label="Système" value={L.unlocked ? "débloqué" : "verrouillé"} sub={L.unlocked ? "dépense tes points (touche Y)" : `niveau 25 ou travail du cuir 150`} tone={L.unlocked ? "ok" : undefined} />
        <Kpi label="Défis validés par ce perso" value={`${L.earned}`} sub={`sur ${L.challenges.length} suivis ici`} />
        <Kpi label="Dépensables" value={`${L.cap}`} sub={`points max par personnage (${L.total} sur le compte)`} />
      </div>

      {view.vue === "plan" && (
        <>
          <h2>Où mettre tes 16 points</h2>
          <div className="card">
            <table className="t"><thead><tr><th>Points</th><th>Talent</th><th>Pourquoi</th></tr></thead>
              <tbody>{L.plan.map((p) => <tr key={p.talent}><td>{p.ordre}</td><td><b>{p.talent}</b><div className="faint">{p.arbre}</div></td><td className="muted">{p.pourquoi}</td></tr>)}</tbody></table>
          </div>
          <h2>Autres répartitions</h2>
          <div className="card"><table className="t"><tbody>{L.alt.map((a) => <tr key={a.build}><td><b>{a.build}</b></td><td>{a.repartition}</td><td className="muted">{a.quand}</td></tr>)}</tbody></table></div>
        </>
      )}

      {view.vue === "defis" && (
        <>
          <h2>Points que ce perso peut gagner</h2>
          <div className="card">
            <table className="t"><tbody>{L.challenges.map((c) => (
              <tr key={c.defi}><td>{c.defi}<div className="faint">{c.condition}</div></td><td className="num"><Badge tone={c.status === "fait" ? "ok" : /^(dans|encore)/.test(c.status) ? "info" : ""}>{c.status}</Badge></td></tr>
            ))}</tbody></table>
          </div>
        </>
      )}

      {view.vue === "talents" && (
        <>
          <h2>Les 21 talents d&apos;héritage</h2>
          <div className="card"><table className="t"><thead><tr><th>Arbre</th><th>Talent</th><th>Effet</th></tr></thead>
            <tbody>{L.perks.map((p) => <tr key={p.talent} className={L.plan.some((x) => x.talent === p.talent) ? "hl" : ""}><td className="muted">{p.arbre}</td><td>{p.talent}</td><td>{p.effet}</td></tr>)}</tbody></table></div>
          <p className="faint">Surlignés : les talents du plan conseillé.</p>
        </>
      )}
    </>
  );
}
