import { AddonBanner, PageHead } from "@/components/Status";
import { Bar, Empty, fmtDate, Kpi, LineChart, money } from "@/components/ui";
import { getState } from "@/lib/state";

const COLORS = ["#d9a94e", "#63c174", "#6aa7e8", "#e5675c", "#b583f0", "#e5a45c"];
const REACT = ["", "Haï", "Hostile", "Inamical", "Neutre", "Amical", "Honoré", "Révéré", "Exalté"];

export default async function Progression() {
  const s = await getState();
  const h = s.history;
  const lvl = h.filter((x) => x.lvl != null).map((x) => [x.t, x.lvl!] as [number, number]);
  const gold = h.filter((x) => x.money != null).map((x) => [x.t, x.money! / 10000] as [number, number]);
  const profNames = [...new Set(h.flatMap((x) => Object.keys(x.p ?? {})))];
  const profSeries = profNames.map((n, i) => ({ label: n, color: COLORS[i % COLORS.length], points: h.filter((x) => x.p?.[n] != null).map((x) => [x.t, x.p[n]] as [number, number]) }));
  const first = h[0];
  const levelUps = h.filter((x, i) => i > 0 && x.lvl != null && h[i - 1].lvl != null && Math.floor(x.lvl) > Math.floor(h[i - 1].lvl!)).slice(-12).reverse();
  return (
    <>
      <PageHead s={s} title="Progression" sub="Niveau, or et métiers dans le temps : un point à chaque connexion, niveau gagné ou point de métier." />
      <AddonBanner s={s} />
      <div className="kpis">
        <Kpi label="Depuis" value={first ? fmtDate(first.t, false) : "–"} sub={`${h.length} points d'historique`} />
        <Kpi label="Rythme (7 j)" value={s.perDay != null ? `${s.perDay.toFixed(2).replace(".", ",")} niv./j` : "–"} sub={s.eta60 ? `60 dans ≈ ${s.eta60} j` : "pas assez d'historique"} />
        <Kpi label="Or gagné" value={gold.length > 1 ? money(Math.round((gold[gold.length - 1][1] - gold[0][1]) * 10000), true) : "–"} sub="depuis le début du suivi" />
      </div>

      <h2>Niveau</h2>
      <div className="card"><LineChart series={[{ label: "Niveau", color: "#b583f0", points: lvl }]} fmt={(v) => v.toFixed(1).replace(".", ",")} /></div>

      <div className="grid" style={{ ["--min" as string]: "420px", marginTop: 14 }}>
        <div className="card"><h3>Or (po)</h3><LineChart series={[{ label: "Or", color: "#d9a94e", points: gold }]} fmt={(v) => `${Math.round(v)}`} /></div>
        <div className="card"><h3>Métiers</h3>{profSeries.length ? <LineChart series={profSeries} yMin={0} /> : <Empty>Les métiers arrivent avec l&apos;addon.</Empty>}</div>
      </div>

      <div className="grid" style={{ ["--min" as string]: "420px", marginTop: 14 }}>
        <div className="card">
          <h3>Derniers niveaux gagnés</h3>
          {levelUps.length ? <table className="t"><tbody>{levelUps.map((x) => <tr key={x.t}><td>Niveau {Math.floor(x.lvl!)}</td><td className="num muted">{fmtDate(x.t)}</td></tr>)}</tbody></table> : <Empty>Rien encore.</Empty>}
        </div>
        <div className="card">
          <h3>Réputations</h3>
          {s.reps.length ? (
            <table className="t"><tbody>
              {[...s.reps].sort((a, b) => b.reaction - a.reaction || b.value - a.value).slice(0, 14).map((r) => (
                <tr key={r.id || r.name}><td>{r.name}<div className="faint">{REACT[r.reaction] ?? ""}</div></td>
                  <td style={{ width: "40%" }}><Bar value={r.max > r.min ? (r.value - r.min) / (r.max - r.min) : 1} tone="good" /><div className="faint num">{r.value - r.min} / {r.max - r.min}</div></td></tr>
              ))}
            </tbody></table>
          ) : <Empty>Les réputations arrivent avec l&apos;addon.</Empty>}
        </div>
      </div>
    </>
  );
}
