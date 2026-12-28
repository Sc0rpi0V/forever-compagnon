import { PageHead } from "@/components/Status";
import { getState } from "@/lib/state";

export default async function Guides() {
  const s = await getState();
  return (
    <>
      <PageHead s={s} title="Guides" sub="Les sources utilisées par l'app, et les priorités de stats du chasseur." />
      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card">
          <h3>Sources</h3>
          <table className="t"><tbody>
            <tr><td><a className="link" href={s.armory.url} target="_blank" rel="noopener">Ta fiche sur l&apos;armurerie WoW Forever</a></td></tr>
            {s.guides.map((g) => <tr key={g.url}><td><a className="link" href={g.url} target="_blank" rel="noopener">{g.label}</a></td></tr>)}
          </tbody></table>
        </div>
        <div className="card">
          <h3>Stats prioritaires (chasseur)</h3>
          <table className="t"><tbody>{s.stats.map((x) => <tr key={x.stat}><td>{x.stat}</td><td className="muted">{x.note}</td></tr>)}</tbody></table>
        </div>
      </div>
    </>
  );
}
