import { Freshness, PageHead } from "@/components/Status";
import { Badge, Empty, fmtInt, Item } from "@/components/ui";
import { getState, QUAL_FR, type Cell } from "@/lib/state";

const GRP = [["dist", "Armes à distance"], ["melee", "Armes de corps à corps"], ["armor", "Armure et bijoux"]] as const;

function C({ c }: { c: Cell | null }) {
  if (!c) return <span className="faint">pas de meilleur choix</span>;
  return <><Item name={c.name} url={c.url} icon={c.icon} /> {c.worn && <Badge tone="ok">porté</Badge>}<div className="faint">{[c.bonus, c.src].filter(Boolean).join(" · ")}</div></>;
}
function Gain({ c }: { c: Cell | null }) {
  if (!c || c.worn || c.gain == null) return null;
  return c.gain > 0 ? <span className="good">+{c.gain}</span> : <span className="faint">déjà mieux</span>;
}

export default async function Equipement() {
  const s = await getState();
  const S = s.perso.stats as Record<string, number>;
  return (
    <>
      <PageHead s={s} title="Équipement" sub="Ce que tu portes, ce qui l'améliore à chaque palier de 5 niveaux, et la fin de jeu." />

      <div className="grid" style={{ ["--min" as string]: "360px" }}>
        <div className="card">
          <h3>Équipement porté <span className="faint">({s.gearSource === "addon" ? "addon, en direct" : "armurerie"})</span></h3>
          <table className="t"><tbody>
            {s.slots.map((x) => (
              <tr key={x.slot}>
                <td className="muted" style={{ width: 92 }}>{x.slotFr}</td>
                <td>{x.url ? <Item name={x.name} url={x.url} icon={x.icon} quality={x.quality} /> : <span className="faint">vide</span>}{x.quality && <div className="faint">{QUAL_FR[x.quality] ?? x.quality}</div>}</td>
                <td className="num">{fmtInt(x.ilvl)}</td>
                <td>{x.weak && <Badge tone="warn">à améliorer</Badge>}</td>
              </tr>
            ))}
          </tbody></table>
          <Freshness s={s} />
        </div>
        <div className="stack">
          <div className="card">
            <h3>Caractéristiques <span className="faint">(armurerie)</span></h3>
            {Object.keys(S).length ? (
              <table className="t"><tbody>
                {([["Agilité", S.agility, "priorité 1"], ["Puissance d'attaque", S.attackPower, "priorité 2"], ["Critique à distance", S.rangedCrit != null ? `${S.rangedCrit.toFixed(2).replace(".", ",")} %` : null, ""],
                  ["Endurance", S.stamina, ""], ["Intellect", S.intellect, ""], ["Vie", S.health, ""], ["Mana", S.power, ""], ["Armure", S.armor, ""]] as [string, number | string | null, string][]).map(([k, v, n]) => (
                  <tr key={k}><td>{k}</td><td className="num">{typeof v === "number" ? fmtInt(v) : v ?? "–"}</td><td>{n && <Badge>{n}</Badge>}</td></tr>
                ))}
              </tbody></table>
            ) : <Empty>Armurerie indisponible.</Empty>}
          </div>
          <div className="card">
            <h3>Talents de classe</h3>
            {s.talents.length ? <table className="t"><tbody>{s.talents.map((t) => <tr key={t.tree}><td>{t.tree}</td><td className="num">{t.points} pts</td></tr>)}</tbody></table> : <Empty>Pas de talents lus.</Empty>}
          </div>
        </div>
      </div>

      <h2>Crafts de travail du cuir qui t&apos;améliorent</h2>
      <div className="card">
        {s.upgrades.length ? (
          <table className="t">
            <thead><tr><th>Quand</th><th>Craft</th><th className="num">Gain</th><th>Remplace</th></tr></thead>
            <tbody>{s.upgrades.map((u) => (
              <tr key={u.url + u.now}><td>{u.now ? <Badge tone="ok">maintenant</Badge> : <Badge tone="info">niv. {u.need}</Badge>}</td>
                <td><Item name={u.name} url={u.url} icon={u.icon} /><div className="faint">{u.slot} · {u.bonus}</div></td>
                <td className="num good">+{u.gain}</td><td className="muted">{u.current}</td></tr>
            ))}</tbody>
          </table>
        ) : <Empty>Aucun craft meilleur que ton équipement pour ce niveau.</Empty>}
      </div>

      <h2>Par palier de 5 niveaux</h2>
      <p className="note"><b>JcE</b> : choix Timesaver (distance et armure = Maîtrise des bêtes, mêlée = Survie). <b>JcJ</b> : même palier en privilégiant l&apos;Endurance, objets confirmés dans Forever (foreverwow.gg). <b>Gain</b> : niveaux d&apos;objet en plus par rapport à ce que tu portes.</p>
      {s.farmPalier.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>Où aller pour ton palier et le suivant</h3>
          <table className="t"><thead><tr><th>Palier</th><th>Lieu</th><th className="num">Objets</th><th>À récupérer</th></tr></thead>
            <tbody>{s.farmPalier.map((f, i) => <tr key={i}><td>{f.palier}</td><td>{f.lieu}</td><td className="num">{f.n}</td><td className="muted">{f.objets}</td></tr>)}</tbody></table>
        </div>
      )}
      <div className="stack">
        {s.paliers.map((p) => (
          <details key={p.level} className="card" open={p.current || p.next}>
            <summary>{p.label} {p.current ? <Badge tone="ok">palier actuel</Badge> : p.next ? <Badge tone="info">prochain palier</Badge> : null}</summary>
            {GRP.map(([g, t]) => {
              const rows = p.rows.filter((r) => r.grp === g);
              if (!rows.length) return null;
              return (
                <div key={g}>
                  <div className="sub">{t}</div>
                  <table className="t" style={{ tableLayout: "fixed" }}>
                    <thead><tr><th style={{ width: 110 }}>Emplacement</th><th>JcE</th><th className="num" style={{ width: 80 }}>Gain</th><th>JcJ</th><th className="num" style={{ width: 80 }}>Gain</th></tr></thead>
                    <tbody>{rows.map((r, i) => (
                      <tr key={i}><td className="muted">{r.slot}</td><td><C c={r.pve} /></td><td className="num"><Gain c={r.pve} /></td>
                        <td>{r.same ? <span className="muted">même objet</span> : <C c={r.pvp} />}</td><td className="num">{r.same ? null : <Gain c={r.pvp} />}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              );
            })}
          </details>
        ))}
        {!s.paliers.length && <Empty>Données d&apos;équipement indisponibles {s.errors.ts.join(", ")}</Empty>}
      </div>

      <h2>Fin de jeu</h2>
      <div className="card">
        <table className="t"><tbody>{s.endgame.map((x) => <tr key={x.id}><td className="muted">{x.slot}</td><td><Item name={x.name || String(x.id)} url={x.url} icon={x.icon} /><div className="faint">{x.source}</div></td><td className="muted">{x.note}</td></tr>)}</tbody></table>
      </div>
    </>
  );
}
