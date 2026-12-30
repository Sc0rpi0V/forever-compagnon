"use client";
import { Badge, Bar, Empty, fmtDate, fmtInt, Kpi, LineChart, money } from "./ui";
import { useLive } from "./LiveBar";

const dur = (h: number) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
const KIND: Record<string, [string, "ok" | "info" | "gold" | "warn" | ""]> = {
  xp: ["XP", "info"], loot: ["butin", ""], money: ["or", "gold"], skill: ["métier", "ok"], quest: ["quête", "ok"], create: ["craft", ""],
};

export function LiveDetails() {
  const l = useLive();
  if (!l) return <p className="faint">Lecture…</p>;
  const s = l.session, c = l.live;
  return (
    <div className="stack">
      <div className={`banner ${l.running ? "info" : ""}`}>
        <div>
          <b>{l.running ? "WoW Forever est lancé : suivi en direct" : "WoW Forever est fermé"}</b>
          {l.running
            ? <>Session commencée le {fmtDate(l.since)}. Les chiffres se mettent à jour toutes les 3 s à partir du journal de discussion du jeu.</>
            : <>Ci-dessous : ta dernière session{l.since ? ` (commencée le ${fmtDate(l.since)})` : ""}. Le suivi reprend tout seul quand tu relances le jeu.</>}
          {!l.log.exists && <> Aucun journal trouvé : en jeu, tape <code>/reload</code> une fois l&apos;addon à jour (il active le journal), ou <code>/chatlog</code>.</>}
          {l.log.exists && l.running && !l.log.active && <> Le journal n&apos;a rien reçu depuis 10 min : <code>/fc live on</code> en jeu.</>}
        </div>
      </div>

      <div className="kpis">
        <Kpi label="Durée" value={s.hours ? dur(s.hours) : "–"} sub={`${s.kills} mobs tués · ${s.quests} quêtes rendues`} />
        <Kpi label="XP gagnée" value={fmtInt(s.xp)} sub={`${fmtInt(s.xpPerHour)} XP/h`} />
        <Kpi label="Or ramassé" value={money(s.money, true)} sub={`${money(Math.round(s.moneyPerHour), true)}/h`} />
        <Kpi label="Butin (valeur HV)" value={money(Math.round(s.lootValue), true)} sub={`${money(Math.round(s.lootPerHour), true)}/h · prix marchand si absent de l'HV`} />
        <Kpi label="Niveau en direct" value={c ? c.level : "–"} sub={c && c.xpMax ? <><Bar value={c.xp / c.xpMax} tone="xp" />{fmtInt(c.xp)} / {fmtInt(c.xpMax)} XP{l.toNext ? ` · suivant ≈ ${dur(l.toNext / 3600_000)}` : ""}</> : "addon requis"} />
      </div>

      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card"><h3>XP cumulée sur la session</h3><LineChart series={[{ label: "XP", color: "#b583f0", points: s.xpCurve }]} yMin={0} /></div>
        <div className="card">
          <h3>Personnage en direct</h3>
          {c ? (
            <table className="t"><tbody>
              <tr><td className="muted">Or</td><td className="num">{money(c.money)}{c.moneyApprox && <div className="faint">dernière sauvegarde + or ramassé (achats et ventes non suivis)</div>}</td></tr>
              {Object.entries(c.profs).map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td className="num">{v.rank}{v.max ? ` / ${v.max}` : ""}</td></tr>)}
              <tr><td className="muted">Base</td><td className="num faint">sauvegarde de l&apos;addon du {fmtDate(c.base)} + {c.changed} événement(s)</td></tr>
            </tbody></table>
          ) : <Empty>Il faut une première sauvegarde de l&apos;addon (/reload en jeu).</Empty>}
          {s.skills.length > 0 && (<><div className="sub">Points de métier gagnés</div>
            <table className="t"><tbody>{s.skills.map((k) => <tr key={k.name}><td>{k.name}</td><td className="num">{k.from} → <b>{k.to}</b> <span className="good">+{k.to - k.from}</span></td></tr>)}</tbody></table></>)}
        </div>
      </div>

      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card">
          <h3>Butin de la session</h3>
          {s.loot.length ? (
            <table className="t"><thead><tr><th>Objet</th><th className="num">Qté</th><th className="num">Prix unitaire</th><th className="num">Valeur</th></tr></thead>
              <tbody>{s.loot.map((x) => (
                <tr key={x.name}><td>{x.id ? <a className="link" href={`https://www.wowhead.com/forever/fr/item=${x.id}`} target="_blank" rel="noopener">{x.name}</a> : x.name}</td>
                  <td className="num">{x.n}</td><td className="num muted">{x.ah != null ? money(x.ah, true) : x.sell ? `${money(x.sell, true)} (marchand)` : "?"}</td><td className="num">{money(Math.round(x.value), true)}</td></tr>
              ))}</tbody></table>
          ) : <Empty>Rien ramassé pour l&apos;instant.</Empty>}
          {s.created.length > 0 && <p className="faint" style={{ margin: "10px 0 0" }}>Fabriqué : {s.created.map((x) => `${x.n} × ${x.name}`).join(", ")}</p>}
        </div>
        <div className="card">
          <h3>Fil des événements</h3>
          {s.recent.length ? (
            <table className="t"><tbody>{s.recent.map((e, i) => (
              <tr key={i}><td className="faint" style={{ width: 64 }}>{new Date(e.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</td>
                <td><Badge tone={KIND[e.kind]?.[1]}>{KIND[e.kind]?.[0] ?? e.kind}</Badge> {e.text.replace(/\|c[0-9a-f]{8}|\|r|\|H[^|]*\|h|\|h/gi, "")}</td></tr>
            ))}</tbody></table>
          ) : <Empty>Aucun événement lu.</Empty>}
        </div>
      </div>

      <div className="card">
        <h3>Comment marche le direct</h3>
        <p className="note" style={{ margin: 0 }}>
          WoW n&apos;écrit les données des addons qu&apos;à la déconnexion ou au <code>/reload</code>. Pour suivre en direct, l&apos;addon active le journal de discussion du jeu
          (<code>Logs/WoWChatLog.txt</code>), que WoW écrit au fil de l&apos;eau : XP, butin, or ramassé, points de métier, quêtes rendues. L&apos;app part de la dernière sauvegarde
          et y ajoute ces événements. Le journal contient aussi tes conversations : l&apos;app n&apos;en lit que les messages de jeu ci-dessus et n&apos;enregistre rien. Pour le couper : <code>/fc live off</code>.
          Ce que le journal ne voit pas (achats, ventes, équipement, sacs) se met à jour au prochain <code>/reload</code>.
          {l.addon.strings ? ` Textes du jeu lus depuis l'addon (${l.addon.strings}).` : " Textes du jeu : valeurs par défaut en attendant la sauvegarde de l'addon."}
        </p>
      </div>
    </div>
  );
}
