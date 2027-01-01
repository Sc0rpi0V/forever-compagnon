import { PageHead } from "@/components/Status";
import { getState } from "@/lib/state";
import { pickView, VIEWS } from "@/lib/views";

export default async function Guides({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const view = pickView(VIEWS["/guides"], (await searchParams).vue);
  return (
    <>
      <PageHead s={s} title={`Guides · ${view.label}`} sub={view.vue === "sources" ? "Les sites et données utilisés par l'app." : "Les priorités de caractéristiques du chasseur."} />
      {view.vue === "sources" && (
        <div className="card">
          <table className="t"><tbody>
            <tr><td><a className="link" href={s.armory.url} target="_blank" rel="noopener">Ta fiche sur l&apos;armurerie WoW Forever</a></td></tr>
            {s.guides.map((g) => <tr key={g.url}><td><a className="link" href={g.url} target="_blank" rel="noopener">{g.label}</a></td></tr>)}
          </tbody></table>
        </div>
      )}
      {view.vue === "stats" && (
        <div className="card">
          <table className="t"><tbody>{s.stats.map((x) => <tr key={x.stat}><td>{x.stat}</td><td className="muted">{x.note}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  );
}
