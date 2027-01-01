import Link from "next/link";
import { AddonBanner, Freshness, PageHead } from "@/components/Status";
import { Badge, Bar, Empty, fmtInt, Item, Kpi, LineChart, money } from "@/components/ui";
import { getState } from "@/lib/state";

export default async function Home() {
  const s = await getState();
  const p = s.perso;
  const xpPct = p.xpMax ? (p.xp ?? 0) / p.xpMax : p.lvlFloat - p.level;
  const weak = s.slots.filter((x) => x.weak).length;
  const lw = s.profs.find((x) => x.slug === "leatherworking");
  const skin = s.profs.find((x) => x.slug === "skinning");
  const lvlSeries = s.history.filter((h) => h.lvl != null).map((h) => [h.t, h.lvl!] as [number, number]);
  return (
    <>
      <PageHead s={s} title={p.name} sub={[`${s.profile.classe} ${s.profile.race.toLowerCase()}`, `niveau ${p.level}`, p.guild && `<${p.guild}>`, p.realm, s.profile.metiers].filter(Boolean).join(" · ")} />
      <AddonBanner s={s} />

      <div className="kpis">
        <Kpi label="Niveau" value={p.level} sub={
          <>
            <Bar value={xpPct} tone="xp" title={`${Math.round(xpPct * 100)} % du niveau`} />
            <span>{p.level < 60 ? `${Math.round(xpPct * 100)} % · ${60 - p.level} niveaux avant 60` : "niveau max"}{p.rested ? ` · repos ${fmtInt(p.rested)} XP` : ""}</span>
          </>
        } />
        <Kpi label="Or" value={money(p.money, true)} sub={p.money != null ? money(p.money) : "addon requis"} />
        <Kpi label="Niveau d'objet moyen" value={fmtInt(p.ilvl)} sub={`${weak} emplacement(s) à améliorer`} tone={weak > 4 ? "warn" : undefined} />
        <Kpi label="Travail du cuir" value={lw && s.profKnown ? `${lw.rank}/${lw.max}` : "?"} sub={lw?.capped ? `bloqué : rang ${lw.capped.next} à apprendre` : skin && s.profKnown ? `Dépeçage ${skin.rank}/${skin.max}` : "addon requis"} tone={lw?.capped ? "warn" : undefined} />
        <Kpi label="Rythme" value={s.perDay != null ? `${s.perDay.toFixed(1).replace(".", ",")} niv./j` : "–"} sub={s.eta60 ? `60 dans ≈ ${s.eta60} jours à ce rythme` : "calculé sur 7 jours d'historique"} />
      </div>
      <Freshness s={s} />

      <h2>À faire maintenant</h2>
      <div className="grid" style={{ ["--min" as string]: "380px" }}>
        <div className="card">
          <h3>Prochaines étapes</h3>
          <ol className="todo">
            {s.actions.map((a, i) => (
              <li key={i} className={a.tone === "warn" ? "warn" : ""}>
                <span className="n">{i + 1}</span><b>{a.quoi}</b><Badge tone={a.tone ?? ""}>{a.tag}</Badge>
                <span className="d">{a.detail}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="stack">
          <div className="card">
            <h3>Où tu en es</h3>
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
          </div>
        </div>
      </div>

      <h2>Progression</h2>
      <div className="card">
        <LineChart series={[{ label: "Niveau", color: "#b583f0", points: lvlSeries }]} fmt={(v) => v.toFixed(1).replace(".", ",")} />
        <p className="faint" style={{ margin: "8px 0 0" }}><Link className="link" href="/progression">Toute la progression →</Link></p>
      </div>

      {s.news.length > 0 && (
        <>
          <h2>Dernier message Blizzard</h2>
          <div className="card">
            <a className="link" href={s.news[0].url} target="_blank" rel="noopener">{s.news[0].title}</a> {s.news[0].hunter && <Badge tone="warn">chasseur</Badge>}
            <div className="faint">{s.news[0].resume.slice(0, 260)}</div>
          </div>
        </>
      )}
    </>
  );
}
