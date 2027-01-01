import Link from "next/link";
import { AddonBanner, Freshness, PageHead } from "@/components/Status";
import { LiveKpis } from "@/components/LiveKpis";
import { Badge, Empty, Item, LineChart, money } from "@/components/ui";
import { getState } from "@/lib/state";
import { pickView, VIEWS } from "@/lib/views";

export default async function Home({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const view = pickView(VIEWS["/"], (await searchParams).vue);
  const p = s.perso;
  const weak = s.slots.filter((x) => x.weak).length;
  // Métier principal : le premier métier de fabrication, sinon le premier appris ; le second s'affiche en dessous
  const main = s.profs.find((x) => x.kind === "craft") ?? s.profs[0];
  const other = s.profs.find((x) => x !== main && x.kind !== "secondary");
  const lvlSeries = s.history.filter((h) => h.lvl != null).map((h) => [h.t, h.lvl!] as [number, number]);
  return (
    <>
      <PageHead s={s} title={p.name} sub={[`${s.profile.classe} ${s.profile.race.toLowerCase()}`, `niveau ${p.level}`, p.guild && `<${p.guild}>`, p.realm, s.profile.metiers].filter(Boolean).join(" · ")} />
      <AddonBanner s={s} />

      {/* Indicateurs rafraîchis en direct (niveau, XP, or, métiers) pendant que WoW tourne : visibles dans les deux vues */}
      <LiveKpis init={{
        level: p.level, xp: p.xp, xpMax: p.xpMax, lvlFloat: p.lvlFloat, rested: p.rested, money: p.money, ilvl: p.ilvl, weak, perDay: s.perDay,
        prof: main && s.profKnown ? { name: main.name, rank: main.rank, max: main.max, capped: main.capped ? `rang ${main.capped.next}` : null } : null,
        second: other && s.profKnown ? { name: other.name, rank: other.rank, max: other.max } : null,
      }} />
      <Freshness s={s} />

      {view.vue === "afaire" && (
        <>
          <h2>À faire maintenant</h2>
          <div className="card">
            <ol className="todo">
              {s.actions.map((a, i) => (
                <li key={i} className={a.tone === "warn" ? "warn" : ""}>
                  <span className="n">{i + 1}</span><b>{a.quoi}</b><Badge tone={a.tone ?? ""}>{a.tag}</Badge>
                  <span className="d">{a.detail}</span>
                </li>
              ))}
            </ol>
          </div>
        </>
      )}

      {view.vue === "apercu" && (
        <>
          <h2>Où tu en es</h2>
          <div className="grid" style={{ ["--min" as string]: "380px" }}>
            <div className="card">
              <table className="t"><tbody>
                <tr><td className="muted">Zone</td><td>{p.zone ? <>{p.zone}{p.subzone ? ` · ${p.subzone}` : ""}{p.x ? <span className="faint"> ({p.x.toFixed(1).replace(".", ",")} ; {p.y?.toFixed(1).replace(".", ",")})</span> : null}</> : <span className="faint">addon requis</span>}</td></tr>
                <tr><td className="muted">Zone conseillée</td><td>{s.here ? <>{s.here.zone} <span className="faint">· {s.here.note}</span></> : "–"}</td></tr>
                <tr><td className="muted">Sacs</td><td>{p.bagSlots ? `${p.bagFree} place(s) libre(s) sur ${p.bagSlots}` : <span className="faint">addon requis</span>}{s.bagValue ? <span className="faint"> · valeur marchand {money(s.bagValue, true)}</span> : null}</td></tr>
                <tr><td className="muted">Quêtes</td><td>{s.quests.length ? `${s.quests.length} en cours, ${s.quests.filter((q) => q.done).length} à rendre` : <span className="faint">addon requis</span>}</td></tr>
                <tr><td className="muted">Temps de jeu</td><td>{p.played ? `${Math.round(p.played / 3600)} h` : <span className="faint">tape /played en jeu</span>}</td></tr>
              </tbody></table>
            </div>
            <div className="card">
              <h3>Crafts qui améliorent ton équipement</h3>
              {s.upgrades.length ? (
                <table className="t"><tbody>
                  {s.upgrades.slice(0, 5).map((u) => (
                    <tr key={u.url + u.now}>
                      <td>{u.now ? <Badge tone="ok">maintenant</Badge> : <Badge tone="info">niv. {u.need}</Badge>}</td>
                      <td><Item name={u.name} url={u.url} icon={u.icon} quality={u.quality} /><div className="faint">{u.slot} · {u.prof}{u.bonus ? ` · ${u.bonus}` : ""}</div></td>
                      <td className="num good">+{u.gain}</td>
                    </tr>
                  ))}
                </tbody></table>
              ) : <Empty>Aucun craft meilleur que ton équipement pour ce niveau.</Empty>}
              <p className="faint" style={{ margin: "8px 0 0" }}><Link className="link" href="/equipement?vue=crafts">Tous les crafts de tes métiers →</Link></p>
            </div>
          </div>
          <div className="grid" style={{ ["--min" as string]: "380px", marginTop: 14 }}>
            <div className="card">
              <h3>Niveau dans le temps</h3>
              <LineChart series={[{ label: "Niveau", color: "#b583f0", points: lvlSeries }]} fmt={(v) => v.toFixed(1).replace(".", ",")} />
              <p className="faint" style={{ margin: "8px 0 0" }}><Link className="link" href="/progression">Toute la progression →</Link></p>
            </div>
            {s.news.length > 0 && (
              <div className="card">
                <h3>Dernier message Blizzard</h3>
                <a className="link" href={s.news[0].url} target="_blank" rel="noopener">{s.news[0].title}</a> {s.news[0].hunter && <Badge tone="warn">chasseur</Badge>}
                <div className="faint">{s.news[0].resume.slice(0, 260)}</div>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
