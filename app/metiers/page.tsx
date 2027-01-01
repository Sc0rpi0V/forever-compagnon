import { AddonBanner, PageHead } from "@/components/Status";
import { ago, Badge, Bar, Empty, Item, money } from "@/components/ui";
import { getState, type ProfView } from "@/lib/state";
import { WH } from "@/lib/sources";
import { pickView, profView, VIEWS } from "@/lib/views";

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

      {p.plan && p.plan.length > 0 && (
        <>
          <div className="sub">Plan le moins cher jusqu&apos;à {p.planTarget} <span className="faint">(données du jeu + prix HV du jour)</span></div>
          <table className="t"><tbody>{p.plan.slice(0, 8).map((st, i) => (
            <tr key={i} className={i === 0 ? "hl" : ""}>
              <td className="muted" style={{ width: 78 }}>{st.from}–{st.to}</td>
              <td>
                <a className={`d${st.color}`} href={`${WH}spell=${st.spell}`} target="_blank" rel="noopener">{st.name}</a> × <b>{st.crafts}</b>
                {!st.known && <> <Badge tone="info">à apprendre dès {st.learnAt}</Badge></>}
                <div className="mats" style={{ marginTop: 3 }}>{st.mats.map((m) => (
                  <span key={m.id} className={m.have >= m.n ? "okk" : "miss"} title={m.price != null ? `${money(m.price)} l'unité${m.vendor ? " (marchand)" : " (HV)"}` : "prix inconnu"}>
                    {m.n} {m.name} <span className="faint">({m.have})</span>
                  </span>
                ))}</div>
              </td>
              <td className="num">{st.unknownPrice ? <span className="faint">prix ?</span> : <span className={st.net < 0 ? "good" : ""}>{st.net < 0 ? `+${money(-st.net, true)}` : money(st.net, true)}</span>}
                <div className="faint">{st.net < 0 ? "gain à la revente" : "coût net"}</div></td>
            </tr>
          ))}</tbody></table>
          <p className="faint" style={{ margin: "6px 0 0" }}>
            Total {p.planNet != null && p.planNet < 0 ? `≈ +${money(-p.planNet, true)} de bénéfice` : `≈ ${money(p.planNet ?? 0, true)} de coût net`} (composants au prix HV le plus bas, fil/sel/teintures au prix marchand, objets revendus au marchand).
            Recettes proposées : celles que tu connais et celles du maître ou des marchands (guide Wowhead). Crafts = nombre espéré selon la chance de point (orange 100 %, puis décroissante jusqu&apos;au gris). Entre parenthèses : ce que tu as en sacs + banque.
          </p>
        </>
      )}

      {!p.plan?.length && cur && (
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
      {!p.plan?.length && next.length > 0 && (
        <>
          <div className="sub">Ensuite</div>
          <table className="t"><tbody>{next.map((x, i) => (
            <tr key={i}><td className="muted" style={{ width: 80 }}>{x.from}–{x.to}</td><td>{x.recipe} × {x.crafts}<div className="faint">{x.mats.map((m) => `${m.n} ${m.name}`).join(" · ")}</div></td><td className="faint">{x.learned}</td></tr>
          ))}</tbody></table>
        </>
      )}

      {p.now && p.now.length > 0 && (
        <>
          <div className="sub">Recettes qui font monter à {p.rank} <span className="faint">(couleurs calculées d&apos;après les données du jeu)</span></div>
          <table className="t"><tbody>{p.now.slice(0, 10).map((r) => (
            <tr key={r.spell} className={r.known ? "" : "dim"}>
              <td><a className={`d${r.color}`} href={`${WH}spell=${r.spell}`} target="_blank" rel="noopener">{r.name}</a>{!r.known && <span className="faint"> · pas apprise</span>}</td>
              <td className="faint">{DIFF[r.color]} ({Math.round(r.chance * 100)} %)</td>
              <td className="num">{r.costPerPoint == null ? <span className="faint">prix ?</span> : r.costPerPoint < 0 ? <span className="good">+{money(-r.costPerPoint, true)}/pt</span> : `${money(r.costPerPoint, true)}/pt`}</td>
              <td className="num">{r.craftable > 0 ? <Badge tone="ok">{r.craftable} faisable(s)</Badge> : <span className="faint">manque des matières</span>}</td>
            </tr>
          ))}</tbody></table>
        </>
      )}

      {!p.now?.length && p.recipes && (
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

export default async function Metiers({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  // Une sous-partie par métier appris (dans l'ordre : fabrication, récolte, secondaires), puis stock et zones de dépeçage
  const order = { craft: 0, gather: 1, secondary: 2 } as const;
  const profs = [...s.profs].sort((a, b) => order[a.kind] - order[b.kind]);
  const views = [...profs.map((p) => ({ vue: profView(p.name, p.slug), label: p.name })), ...VIEWS["/metiers"]];
  const view = pickView(views, (await searchParams).vue);
  const prof = profs.find((p) => profView(p.name, p.slug) === view.vue);
  return (
    <>
      <PageHead s={s} title={`Métiers · ${view.label}`} sub={prof
        ? "Ton niveau réel, le plan de montée le moins cher, les matières qui te manquent et tes recettes qui font monter."
        : view.vue === "stock" ? "Ce que tu as en sacs et en banque, valorisé aux prix de l'HV." : "Où dépecer selon ta compétence."} />
      <AddonBanner s={s} />
      {prof && <Prof p={prof} known={s.profKnown} />}

      {view.vue === "stock" && <div className="card">
        {s.leather.length ? (
          <table className="t"><thead><tr><th>Matière</th><th className="num">Quantité</th><th className="num">Prix HV (unité)</th><th className="num">Valeur HV</th><th className="num">Valeur marchand</th></tr></thead>
            <tbody>{s.leather.map((l) => <tr key={l.id}><td><Item name={l.name} icon={l.icon} url={`${WH}item=${l.id}`} /></td><td className="num">{l.n}</td>
              <td className="num muted">{l.ah != null ? money(l.ah, true) : "–"}</td><td className="num">{l.ah != null ? money(l.ah * l.n, true) : "–"}</td><td className="num muted">{money(l.sell * l.n, true)}</td></tr>)}</tbody></table>
        ) : <Empty>{s.addon.source === "addon" ? "Pas de cuir dans tes sacs (ouvre ta banque en jeu pour la compter aussi)." : "Les sacs et la banque arrivent avec l'addon."}</Empty>}
        <p className="faint" style={{ margin: "10px 0 0" }}>Prix HV : plus bas prix Forever (Europe) fourni par NaowhForever, ou tes propres scans. Pour savoir s&apos;il vaut mieux crafter : onglet <a className="link" href="/rentabilite">Rentabilité</a>.{s.addon.bankAt ? ` Banque lue ${ago(s.addon.bankAt)}.` : " Banque jamais lue : ouvre-la une fois en jeu."}</p>
      </div>}

      {view.vue === "depecage" && <div className="card">
        <table className="t"><thead><tr><th>Compétence</th><th>Zone (Alliance)</th><th>Bêtes</th><th>Cuir</th><th>Maître</th></tr></thead>
          <tbody>{s.skinZones.map((z) => { const sk = s.profs.find((p) => p.slug === "skinning"); const on = sk && s.profKnown && sk.rank >= z.from && sk.rank < z.to;
            return <tr key={z.from} className={on ? "hl" : ""}><td>{z.from}–{z.to}</td><td>{z.zone}</td><td>{z.mobs}</td><td>{z.leather}</td><td className="faint">{z.train ?? ""}</td></tr>; })}</tbody></table>
        <p className="faint" style={{ margin: "10px 0 0" }}>Source RankedBoost : zones et niveaux estimés, pas encore confirmés pour Forever.</p>
      </div>}
    </>
  );
}
