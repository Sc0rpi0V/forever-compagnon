import { Freshness, PageHead } from "@/components/Status";
import { Badge, Empty, fmtInt, Item, money } from "@/components/ui";
import { getState, QUAL_FR, type Cell } from "@/lib/state";

const GRP = [["dist", "Armes à distance"], ["melee", "Armes de corps à corps"], ["armor", "Armure et bijoux"]] as const;
const TABS = [["porte", "Équipement porté"], ["crafts", "Crafts de tes métiers"], ["paliers", "Par palier de 5 niveaux"], ["fin", "Fin de jeu"]] as const;
type Tab = (typeof TABS)[number][0];
const WH = "https://www.wowhead.com/forever/fr/";

// Repère de vérification en jeu : ✓ = l'addon a obtenu l'objet du serveur (nom exact)
const Verified = ({ ok }: { ok: boolean }) => ok ? <span className="verif ok" title="Objet confirmé en jeu par l'addon (nom exact donné par le serveur)">✓ en jeu</span>
  : <span className="verif" title="Pas encore vérifié en jeu : /reload en jeu pour lancer la vérification">à vérifier</span>;

function C({ c }: { c: Cell | null }) {
  if (!c) return <span className="faint">pas de meilleur choix</span>;
  return <><Item name={c.name} url={c.url} icon={c.icon} /> {c.worn && <Badge tone="ok">porté</Badge>} {c.isNew && <span className="verif" title="Objet ajouté par WoW Forever (absent de Classic) : souvent sans nom français">nouveau dans Forever</span>} <Verified ok={c.verified} /><div className="faint">{[c.bonus, c.src].filter(Boolean).join(" · ")}</div></>;
}

// Où en est la vérification en jeu des objets proposés
// Spécialisation utilisée pour choisir l'équipement (talents lus par l'addon, sinon par l'armurerie)
type SpecInfo = { source: "addon" | "armory" | "none"; label: string; main: string | null; trees: { name: string; points: number }[]; addonAt: number | null; wear: string[] | null };
const WEAR_FR: Record<string, string> = { bow: "arcs", gun: "fusils", crossbow: "arbalètes", thrown: "armes de jet", wand: "baguettes", axe1: "haches",
  axe2: "haches à deux mains", mace1: "masses", mace2: "masses à deux mains", polearm: "armes d'hast", sword1: "épées", sword2: "épées à deux mains",
  staff: "bâtons", dagger: "dagues", fist: "armes de pugilat", cloth: "tissu", leather: "cuir", mail: "mailles", plate: "plaques", shield: "boucliers" };
const WEAR_ORDER = Object.keys(WEAR_FR);
function WearNote({ wear }: { wear: string[] | null }) {
  if (!wear) return <p className="note">Armes et armures : règles générales de ta classe. Fais <code>/reload</code> en jeu pour que l&apos;addon lise celles que ton personnage sait vraiment porter.</p>;
  return <p className="note"><b>Seulement ce que tu sais porter</b> : {[...wear].sort((a, b) => WEAR_ORDER.indexOf(a) - WEAR_ORDER.indexOf(b)).map((k) => WEAR_FR[k] ?? k).join(", ")}.
    Une arme apprise chez un maître d&apos;armes apparaîtra après un <code>/reload</code>.</p>;
}
function SpecNote({ spec }: { spec: SpecInfo }) {
  if (spec.source === "none") return (
    <div className="banner info"><div>
      <b>Talents inconnus : propositions faites pour un profil standard de ta classe</b>
      En jeu, fais <code>/reload</code> : l&apos;addon lit tes talents et les propositions s&apos;adaptent à ta spécialisation.
    </div></div>
  );
  return (
    <p className="note">
      <b>Adapté à tes talents : {spec.label}</b> ({spec.trees.map((t) => `${t.name} ${t.points}`).join(" · ")}).
      Les caractéristiques recherchées et l&apos;importance des armes suivent la répartition de tes points
      {spec.source === "addon" ? " — talents lus en jeu par l'addon (mis à jour au /reload)." : " — talents de l'armurerie, parfois en retard : fais /reload en jeu pour utiliser ceux de l'addon."}
    </p>
  );
}

function CheckNote({ k }: { k: { proposed: number; verified: number; missing: number; pending: number; addon: boolean } }) {
  if (!k.addon) return <div className="banner info"><div><b>Objets pas encore vérifiés en jeu</b>Les listes viennent de Timesaver et foreverwow.gg. Installe l&apos;addon (Réglages) pour que le jeu confirme chaque objet et donne son vrai nom français.</div></div>;
  return (
    <div className={`banner ${k.pending ? "" : "info"}`}>
      <div>
        <b>{k.verified} objet(s) sur {k.proposed} confirmés en jeu{k.missing ? `, ${k.missing} introuvable(s) écarté(s)` : ""}</b>
        {k.pending
          ? <>{k.pending} objet(s) restent à vérifier. En jeu : <code>/reload</code>, attends une minute (l&apos;addon interroge le serveur), puis <code>/reload</code> à nouveau pour enregistrer les résultats.</>
          : <>Chaque objet affiché a été demandé au serveur par l&apos;addon : les noms sont ceux du jeu, et les objets que le serveur ne connaît pas ne sont plus proposés.</>}
      </div>
    </div>
  );
}
function Gain({ c }: { c: Cell | null }) {
  if (!c || c.worn || c.gain == null) return null;
  return c.gain > 0 ? <span className="good">+{c.gain}</span> : <span className="faint">déjà mieux</span>;
}

export default async function Equipement({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const asked = (await searchParams).vue;
  const tab: Tab = TABS.some(([k]) => k === asked) ? (asked as Tab) : "porte";
  const S = s.perso.stats as Record<string, number>;
  const nCrafts = s.gearGroups.reduce((a, g) => a + g.items.length, 0);
  return (
    <>
      {/* Les sous-parties se choisissent dans le sous-menu « Équipement » de la barre latérale */}
      <PageHead s={s} title={`Équipement · ${TABS.find(([k]) => k === tab)![1]}`} sub={{
        porte: "Ce que tu portes, tes caractéristiques et tes talents.",
        crafts: `Ce que tes métiers peuvent fabriquer pour t'améliorer${nCrafts ? ` : ${nCrafts} proposition(s)` : ""}.`,
        paliers: "Le meilleur choix à chaque palier de 5 niveaux, en JcE et en JcJ.",
        fin: "L'équipement de fin de jeu à viser.",
      }[tab]} />

      {tab === "porte" && (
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
      )}

      {tab === "crafts" && (
        <div className="stack">
          <SpecNote spec={s.spec} />
          <WearNote wear={s.spec.wear} />
          <p className="note">
            Pour chacun de tes métiers de fabrication, les objets que tu peux crafter et qui améliorent un emplacement : portables par ta classe, à ton niveau
            (ou dans les 5 prochains), comparés à ce que tu portes. Chaque objet est vérifié dans les données du client WoW Forever (wago.tools) <b>et</b> sur Wowhead Forever :
            ce qui n&apos;existe pas dans les deux n&apos;est pas proposé.
          </p>
          {s.gearGroups.map((g) => (
            <div key={g.prof} className="card">
              <h3>{g.prof} <span className="faint">· rang {g.rank} · {g.items.length} proposition(s), {g.checked} objets vérifiés{g.rejected ? `, ${g.rejected} écartés` : ""}</span></h3>
              {g.items.length ? (
                <table className="t">
                  <thead><tr><th>Quand</th><th>Objet</th><th className="num">Gain</th><th>Recette</th><th className="num">Coût</th><th>Remplace</th></tr></thead>
                  <tbody>{g.items.map((u) => (
                    <tr key={u.item + String(u.now)}>
                      <td>{u.now ? <Badge tone="ok">maintenant</Badge> : <Badge tone="info">{u.req > s.perso.level ? `niv. ${u.req}` : `rang ${u.skillNeeded}`}</Badge>}</td>
                      <td><Item name={u.name} url={u.url} icon={u.icon} quality={u.quality} /> <Verified ok={u.verified} /><div className="faint">{u.slot} · niv. d&apos;objet {u.ilvl}{u.bonus ? ` · ${u.bonus}` : ""}</div></td>
                      <td className="num good">+{u.gain}</td>
                      <td>
                        <a className="link" href={`${WH}spell=${u.spell}`} target="_blank" rel="noopener">{u.recipe}</a>
                        <div>{u.known ? <Badge tone="ok">apprise</Badge> : u.canLearn ? <Badge tone="info">à apprendre</Badge> : <Badge tone="warn">rang {u.skillNeeded} requis</Badge>}</div>
                      </td>
                      <td className="num">{u.cost != null ? money(u.cost, true) : <span className="faint">prix ?</span>}</td>
                      <td className="muted">{u.current}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : <Empty>Rien de mieux que ton équipement actuel à crafter pour ce niveau.</Empty>}
            </div>
          ))}
          {!s.gearGroups.length && <Empty>{s.profKnown ? "Aucun métier de fabrication appris (dépeçage, minage, herboristerie et métiers secondaires ne fabriquent pas d'équipement)." : "Métiers inconnus : installe l'addon et fais /reload en jeu."}</Empty>}
          <p className="faint" style={{ margin: 0 }}>
            Coût : composants aux prix de l&apos;HV du jour (fil, sel, teintures au prix marchand). « Rang requis » : rang de métier à atteindre avant de pouvoir apprendre la recette.
            Les armes de corps à corps ne sont pas encore proposées.
          </p>
        </div>
      )}

      {tab === "paliers" && (
        <>
          <CheckNote k={s.itemCheck} />
          <SpecNote spec={s.spec} />
          <WearNote wear={s.spec.wear} />
          {s.paliersSource.kind === "metaforge" ? (
            <p className="note">
              Objets de WoW Forever issus de la base <a className="link" href={s.paliersSource.url} target="_blank" rel="noopener">MetaForge</a> ({s.paliersSource.items.toLocaleString("fr-FR")} objets
              portables par ta classe, sources de butin réelles). <b>JcE</b> : meilleur objet pour les caractéristiques utiles à ta spécialisation{s.spec.main ? ` (${s.spec.main})` : ""} ;
              <b> JcJ</b> : même calcul en privilégiant l&apos;Endurance. Armure portable à ton niveau (mailles au 40), objets de raid exclus du pré-raid.
              <b> Gain</b> : niveaux d&apos;objet en plus par rapport à ce que tu portes.
            </p>
          ) : (
            <div className="banner info"><div>
              <b>Chargement du catalogue MetaForge : {s.paliersSource.have}/{s.paliersSource.pages || "?"} pages</b>
              {s.paliersSource.error ? `Erreur : ${s.paliersSource.error}. ` : "Environ 5 minutes la première fois (MetaForge limite à 20 requêtes par minute), puis renouvelé une fois par semaine. "}
              En attendant, anciens choix Timesaver et foreverwow.gg : noms et sources parfois faux.
            </div></div>
          )}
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
        </>
      )}

      {tab === "fin" && (
        <div className="card">
          <h3>Fin de jeu</h3>
          <table className="t"><tbody>{s.endgame.map((x) => <tr key={x.id} className={x.missing ? "dim" : ""}><td className="muted">{x.slot}</td>
            <td><Item name={x.name || String(x.id)} url={x.url} icon={x.icon} /> {x.missing ? <Badge tone="warn">introuvable en jeu</Badge> : <Verified ok={x.verified} />}<div className="faint">{x.source}</div></td>
            <td className="muted">{x.note}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  );
}
