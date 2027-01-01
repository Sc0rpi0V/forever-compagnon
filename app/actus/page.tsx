import { PageHead } from "@/components/Status";
import { Badge, Empty, fmtDate } from "@/components/ui";
import { getState } from "@/lib/state";

export default async function Actus() {
  const s = await getState();
  const H = s.hunterPatch;
  return (
    <>
      <PageHead s={s} title="Mises à jour du jeu" sub="Versions du client et messages de Blizzard sur WoW Forever (titres en anglais, comme publiés)." />
      <div className="card" style={{ marginBottom: 14 }}>
        <h3>Version du jeu utilisée par l&apos;app {s.game.build && <Badge tone="gold">{s.game.build}</Badge>}</h3>
        {s.game.build ? (
          <>
            <p className="note">
              Objets, recettes, seuils de couleur et prix marchands lus dans les données du client via <a className="link" href="https://wago.tools/" target="_blank" rel="noopener">wago.tools</a> :
              {" "}{s.game.items.toLocaleString("fr-FR")} objets, {s.game.recipes.toLocaleString("fr-FR")} recettes de métier.
              Rechargées automatiquement à chaque nouveau build.
            </p>
            <table className="t"><thead><tr><th>Build</th><th>Publié</th><th></th></tr></thead>
              <tbody>{s.game.builds.slice(0, 6).map((b, i) => (
                <tr key={b.version}><td>{b.version}</td><td className="muted">{fmtDate(b.created_at.replace(" ", "T") + "Z")}</td>
                  <td>{b.version === s.game.build ? <Badge tone="ok">utilisé</Badge> : i === 0 ? <Badge tone="warn">nouveau</Badge> : null}</td></tr>
              ))}</tbody></table>
          </>
        ) : <Empty>Données du jeu indisponibles (wago.tools injoignable et rien en cache).</Empty>}
      </div>
      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card">
          <h3>{H.titre} <Badge tone="info">{fmtDate(H.date, false)}</Badge></h3>
          <table className="t"><tbody>{H.points.map(([k, v]) => <tr key={k}><td>{k}</td><td className="muted">{v}</td></tr>)}</tbody></table>
          <p className="faint" style={{ margin: "10px 0 0" }}><a className="link" href={H.url} target="_blank" rel="noopener">Lire le message complet</a></p>
        </div>
        <div className="card">
          <h3>Derniers messages Blizzard</h3>
          {s.news.length ? (
            <table className="t"><tbody>{s.news.map((n) => (
              <tr key={n.url}><td className="muted" style={{ width: 70 }}>{n.date ? fmtDate(n.date, false) : ""}</td>
                <td><a className="link" href={n.url} target="_blank" rel="noopener">{n.title}</a> {n.hunter && <Badge tone="warn">chasseur</Badge>}<div className="faint">{n.resume.slice(0, 220)}</div></td></tr>
            ))}</tbody></table>
          ) : <Empty>Flux indisponible{s.newsErr ? ` : ${s.newsErr}` : ""}.</Empty>}
        </div>
      </div>
    </>
  );
}
