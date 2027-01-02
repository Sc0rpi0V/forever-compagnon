// Donjons et raids : l'équipement qu'on peut y obtenir pour ce personnage (classe, armes et armures maîtrisées,
// talents, comparaison avec ce qu'il porte). Liste des instances et butins : base MetaForge.
import { PageHead } from "@/components/Status";
import { Badge, Empty, Item } from "@/components/ui";
import { getState } from "@/lib/state";
import { pickView, VIEWS } from "@/lib/views";

type S = Awaited<ReturnType<typeof getState>>;
type Inst = S["instances"]["list"][number];

const STATUS: Record<Inst["status"], [string, "ok" | "info" | "warn" | ""]> = {
  now: ["à ton niveau", "ok"], soon: ["bientôt", "info"], later: ["plus tard", ""], past: ["dépassé", ""],
};
const range = (i: Inst) => i.min && i.max ? (i.min === i.max ? `niv. ${i.min}` : `niv. ${i.min}-${i.max}`) : "niveau inconnu";

function Loot({ i }: { i: Inst }) {
  const up = i.loot.filter((l) => l.upgrade), other = i.loot.filter((l) => !l.upgrade);
  if (!i.loot.length) return <p className="faint">Aucun objet connu de cette instance pour ta classe et ce que tu sais porter.</p>;
  const rows = (list: Inst["loot"]) => list.map((l) => (
    <tr key={`${l.id}-${l.slot}`}>
      <td className="muted">{l.slot}</td>
      <td>
        <Item name={l.name} url={l.url} icon={l.icon} /> {l.worn && <Badge tone="ok">porté</Badge>}
        {l.isNew && <span className="verif" title="Objet ajouté par WoW Forever">nouveau dans Forever</span>}
        {l.verified && <span className="verif ok" title="Confirmé en jeu par l'addon">✓ en jeu</span>}
        <div className="faint">{[l.bonus, l.boss ? `Boss : ${l.boss}` : "", l.req > 1 ? `niveau ${l.req}` : ""].filter(Boolean).join(" · ")}</div>
      </td>
      <td className="num">{l.upgrade ? <b className="good">+{l.gain}</b> : <span className="faint">{l.gain}</span>}</td>
      <td className="faint">{l.current}</td>
    </tr>
  ));
  return (
    <table className="t">
      <thead><tr><th>Emplacement</th><th>Objet</th><th className="num">Gain</th><th>Tu portes</th></tr></thead>
      <tbody>{rows(up)}{other.length > 0 && up.length > 0 && <tr><td colSpan={4} className="faint">Pas mieux que ton équipement actuel :</td></tr>}{rows(other)}</tbody>
    </table>
  );
}

function Card({ i, open }: { i: Inst; open: boolean }) {
  const [label, tone] = STATUS[i.status];
  return (
    <details className="card" open={open}>
      <summary style={{ cursor: "pointer", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b>{i.name}</b>
        <span className="faint">{range(i)}{i.zone ? ` · ${i.zone}` : ""}{i.bosses ? ` · ${i.bosses} boss` : ""}{i.players ? ` · ${i.players} joueurs` : ""}</span>
        <Badge tone={tone || undefined}>{label}</Badge>
        {i.isNew && <Badge tone="info">nouveau dans Forever</Badge>}
        {i.upcoming && <Badge tone="warn">à venir</Badge>}
        <span style={{ marginLeft: "auto" }}>{i.upgrades ? <b className="good">{i.upgrades} amélioration{i.upgrades > 1 ? "s" : ""}</b> : <span className="faint">aucune amélioration</span>}</span>
      </summary>
      <div style={{ marginTop: 12 }}><Loot i={i} /></div>
    </details>
  );
}

export default async function Donjons({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const s = await getState();
  const view = pickView(VIEWS["/donjons"], (await searchParams).vue);
  const kind = view.vue === "raids" ? "raid" : "dungeon";
  const order = { now: 0, soon: 1, later: 2, past: 3 };
  const list = s.instances.list.filter((i) => i.kind === kind)
    .sort((a, b) => order[a.status] - order[b.status] || (a.min ?? 99) - (b.min ?? 99) || b.upgrades - a.upgrades);
  const lvl = s.perso.level;
  return (
    <>
      <PageHead s={s} title={`Donjons et raids · ${view.label}`} sub={kind === "raid"
        ? "L'équipement de raid pour ton personnage, à viser une fois au niveau 60."
        : "L'équipement que tu peux obtenir dans chaque donjon, pour ton personnage."} />
      <div className="stack">
        <p className="note">
          Pour chaque {kind === "raid" ? "raid" : "donjon"} : le meilleur objet par emplacement pour ta classe, parmi les armes et armures que tu sais porter,
          classé selon tes talents{s.spec.main ? ` (${s.spec.main})` : ""}. <b>Gain</b> : niveaux d&apos;objet en plus par rapport à ce que tu portes.
          Liste des instances et butins : <a className="link" href="https://metaforge.app/wow-forever/fr/database/items" target="_blank" rel="noopener">MetaForge</a>.
        </p>
        {kind === "raid" && lvl < 60 && <div className="banner info"><div><b>Tu es niveau {lvl}</b>Les raids s&apos;ouvrent au niveau 60 : cette liste sert à préparer la suite.</div></div>}
        {s.instances.loading && <div className="banner info"><div><b>Catalogue d&apos;objets en cours de chargement</b>Ouvre « Équipement · Par palier » pour voir l&apos;avancement ; cette page se remplit ensuite.</div></div>}
        {s.instances.error && !list.length && <div className="banner"><div><b>MetaForge injoignable</b>{s.instances.error}</div></div>}
        {!list.length && !s.instances.loading && !s.instances.error && <Empty>Aucune instance.</Empty>}
        {list.map((i, n) => <Card key={i.slug} i={i} open={i.status === "now" || (kind === "raid" && n === 0)} />)}
      </div>
    </>
  );
}
