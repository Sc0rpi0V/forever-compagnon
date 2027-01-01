"use client";
// Page « En direct » : la session en cours (ou la dernière), et l'historique des sessions précédentes résumées.
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { pickView, VIEWS } from "@/lib/views";
import { Badge, Bar, BarChart, Empty, fmtDate, fmtInt, Kpi, LineChart, money } from "./ui";
import { FlushCountdown, useLive } from "./LiveBar";

const dur = (h: number) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };
const hhmm = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const KIND: Record<string, [string, "ok" | "info" | "gold" | "warn" | ""]> = {
  xp: ["XP", "info"], loot: ["butin", ""], money: ["or", "gold"], skill: ["métier", "ok"], quest: ["quête", "ok"], create: ["craft", ""],
};
const clean = (t: string) => t.replace(/\|c[0-9a-f]{8}|\|r|\|H[^|]*\|h|\|h/gi, "");

export function LiveDetails() {
  const l = useLive();
  // Sous-partie choisie dans la barre latérale (session, butin, activite, historique)
  const vue = pickView(VIEWS["/direct"], useSearchParams().get("vue")).vue;
  const [busy, setBusy] = useState(false);
  if (!l) return <p className="faint">Lecture…</p>;
  const s = l.session, c = l.live;
  const gainPerHour = s.moneyPerHour + s.lootPerHour;
  const others = l.history.filter((h) => !h.current);
  const dayAgo = Date.now() - 86400_000, weekAgo = Date.now() - 7 * 86400_000;
  const total = (from: number) => l.history.filter((h) => h.start >= from).reduce((a, h) => ({ hours: a.hours + h.hours, xp: a.xp + h.xp, gold: a.gold + h.money + h.lootValue, n: a.n + 1 }), { hours: 0, xp: 0, gold: 0, n: 0 });
  const today = total(dayAgo), week = total(weekAgo);

  return (
    <div className="stack">
      {/* En-tête de session */}
      <div className="card session-head">
        <div className="session-state">
          <span className={`dot ${l.running ? "on" : ""}`} />
          <div>
            <b>{l.running ? `Session en cours depuis ${l.since ? hhmm(l.since) : "?"}` : l.since ? `Dernière session : ${fmtDate(l.since)} → ${hhmm(l.since + s.hours * 3600_000)}` : "Aucune session"}</b>
            <div className="faint">
              {s.hours ? dur(s.hours) : ""}{l.zone ? ` · ${l.zone}` : ""}
              {l.running && l.log.open === false ? "" : l.running && !l.log.active ? " · le journal n'a rien reçu depuis 10 min (pause, ou /reload en jeu)" : ""}
            </div>
            {l.running && l.log.open !== false && <div className="faint"><FlushCountdown l={l} long /></div>}
          </div>
        </div>
        <button className="btn" disabled={busy} title="Repartir de zéro maintenant : la session actuelle est gardée dans l'historique"
          onClick={async () => { setBusy(true); try { await fetch("/api/session", { method: "POST" }); } finally { setBusy(false); } }}>
          {busy ? "…" : "⟲ Nouvelle session"}
        </button>
      </div>

      {l.running && l.log.open === false && (
        <div className="banner">
          <div>
            <b>Le jeu n&apos;écrit pas le journal de combat : les mobs tués ne peuvent pas s&apos;afficher en direct</b>
            En jeu, tape <code>/reload</code> (l&apos;addon allume le journal de combat à chaque connexion), ou <code>/fc live</code> pour voir l&apos;état des journaux.
            Si rien ne change, vérifie que « Forever Compagnon » est coché dans la liste des addons.
          </div>
        </div>
      )}

      {vue === "session" && <>
      <div className="kpis">
        <Kpi label="Durée" value={s.hours ? dur(s.hours) : "–"} sub={l.since ? `depuis ${hhmm(l.since)}` : ""} />
        <Kpi label="XP gagnée" value={`${s.xpEstimated ? "≈ " : ""}${fmtInt(s.xp)}`} sub={`${fmtInt(s.xpPerHour)} XP/h${s.levelsGained ? ` · +${s.levelsGained} niveau${s.levelsGained > 1 ? "x" : ""}` : ""}${s.xpEstimated ? ` · dont ≈ ${fmtInt(s.xpEstimated)} estimées` : ""}`} />
        <Kpi label="Niveau en direct" value={c ? c.level : "–"} sub={c && c.xpMax ? <><Bar value={c.xp / c.xpMax} tone="xp" />{Math.round((c.xp / c.xpMax) * 100)} %{l.toNext ? ` · suivant ≈ ${dur(l.toNext / 3600_000)}` : ""}</> : "addon requis"} />
        <Kpi label="Gain par heure" value={money(Math.round(gainPerHour), true)} sub="or ramassé + butin au prix HV" tone={gainPerHour > 0 ? "ok" : undefined} />
        <Kpi label="Or ramassé" value={money(s.money, true)} sub={`${money(Math.round(s.moneyPerHour), true)}/h`} />
        <Kpi label="Butin" value={money(Math.round(s.lootValue), true)} sub={`${s.loot.length} objet(s) différent(s) · ${money(Math.round(s.lootPerHour), true)}/h`} />
        <Kpi label="Mobs tués" value={fmtInt(s.kills)} sub={s.kills ? `${fmtInt(s.xpPerKill)} XP en moyenne${s.killsLive ? ` · ${s.killsLive} vus en direct` : ""}` : ""} />
        <Kpi label="Quêtes rendues" value={fmtInt(s.quests)} sub={s.questXp ? `${fmtInt(s.questXp)} XP de quêtes et découvertes` : ""} />
      </div>

      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card"><h3>XP cumulée</h3><LineChart series={[{ label: "XP", color: "#b583f0", points: s.xpCurve }]} yMin={0} /></div>
        <div className="card"><h3>Gains cumulés <span className="faint">(or + butin, po)</span></h3><LineChart series={[{ label: "Gains", color: "#d9a94e", points: s.gainCurve.map(([t, v]) => [t, v / 10000] as [number, number]) }]} yMin={0} fmt={(v) => `${Math.round(v)}`} /></div>
      </div>

      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card"><h3>XP par tranche de 10 min</h3><BarChart bars={s.buckets.map((b) => ({ label: hhmm(b.t), value: b.xp }))} /></div>
        <div className="card"><h3>Gains par tranche de 10 min <span className="faint">(po)</span></h3><BarChart color="#d9a94e" bars={s.buckets.map((b) => ({ label: hhmm(b.t), value: b.gold / 10000 }))} fmt={(v) => v.toFixed(1).replace(".", ",")} /></div>
      </div>
      </>}

      {vue === "butin" && <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card">
          <h3>Butin de la session</h3>
          {s.loot.length ? (
            <table className="t"><thead><tr><th>Objet</th><th className="num">Qté</th><th className="num">Prix unitaire</th><th className="num">Valeur</th><th style={{ width: 80 }}>Part</th></tr></thead>
              <tbody>{s.loot.slice(0, 15).map((x) => (
                <tr key={x.name}><td>{x.id ? <a className="link" href={`https://www.wowhead.com/forever/fr/item=${x.id}`} target="_blank" rel="noopener">{x.name}</a> : x.name}</td>
                  <td className="num">{x.n}</td><td className="num muted">{x.ah != null ? money(x.ah, true) : x.sell ? `${money(x.sell, true)} (marchand)` : "?"}</td>
                  <td className="num">{money(Math.round(x.value), true)}</td><td><Bar value={s.lootValue ? x.value / s.lootValue : 0} /></td></tr>
              ))}</tbody></table>
          ) : <Empty>Rien ramassé pour l&apos;instant.</Empty>}
        </div>
        <div className="card">
          <h3>Mobs les plus tués</h3>
          {s.mobs.length ? (
            <table className="t"><thead><tr><th>Mob</th><th className="num">Tués</th><th className="num">XP</th><th className="num">XP / mob</th></tr></thead>
              <tbody>{s.mobs.map((m) => <tr key={m.name}><td>{m.name}</td><td className="num">{m.n}</td><td className="num">{fmtInt(m.xp)}</td><td className="num muted">{fmtInt(m.xp / m.n)}</td></tr>)}</tbody></table>
          ) : <Empty>Aucun mob tué pour l&apos;instant.</Empty>}
        </div>
      </div>}

      {vue === "activite" && <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card">
          <h3>Métiers, crafts et quêtes</h3>
          {s.skills.length > 0 && (<><div className="sub" style={{ marginTop: 0 }}>Points de compétence</div>
            <table className="t"><tbody>{s.skills.map((k) => <tr key={k.name}><td>{k.name}</td><td className="num">{k.from} → <b>{k.to}</b> <span className="good">+{k.to - k.from}</span></td></tr>)}</tbody></table></>)}
          {s.created.length > 0 && (<><div className="sub">Fabriqué</div><p style={{ margin: 0 }}>{s.created.map((x) => `${x.n} × ${x.name}`).join(", ")}</p></>)}
          {s.questList.length > 0 && (<><div className="sub">Quêtes rendues</div>
            <table className="t"><tbody>{s.questList.map((q, i) => <tr key={i}><td className="faint" style={{ width: 56 }}>{hhmm(q.t)}</td><td>{q.name}</td></tr>)}</tbody></table></>)}
          {!s.skills.length && !s.created.length && !s.questList.length && <Empty>Rien pour l&apos;instant.</Empty>}
          {c && Object.keys(c.profs).length > 0 && (<><div className="sub">Métiers en direct</div>
            <table className="t"><tbody>{Object.entries(c.profs).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v.rank}{v.max ? ` / ${v.max}` : ""}</td></tr>)}</tbody></table></>)}
        </div>
        <div className="card">
          <h3>Fil des événements</h3>
          {s.recent.length ? (
            <table className="t"><tbody>{s.recent.map((e, i) => (
              <tr key={i}><td className="faint" style={{ width: 56 }}>{hhmm(e.t)}</td>
                <td><Badge tone={KIND[e.kind]?.[1]}>{KIND[e.kind]?.[0] ?? e.kind}</Badge> {clean(e.text)}</td></tr>
            ))}</tbody></table>
          ) : <Empty>Aucun événement lu.</Empty>}
        </div>
      </div>}

      {vue === "historique" && <>
      <div className="kpis">
        <Kpi label="24 dernières heures" value={dur(today.hours)} sub={`${today.n} session(s) · ${fmtInt(today.xp)} XP · ${money(Math.round(today.gold), true)}`} />
        <Kpi label="7 derniers jours" value={dur(week.hours)} sub={`${week.n} session(s) · ${fmtInt(week.xp)} XP · ${money(Math.round(week.gold), true)}`} />
        <Kpi label="Gain moyen" value={week.hours ? `${money(Math.round(week.gold / week.hours), true)}/h` : "–"} sub={week.hours ? `${fmtInt(week.xp / week.hours)} XP/h sur 7 jours` : ""} />
      </div>
      <div className="card">
        {l.history.length ? (
          <table className="t">
            <thead><tr><th>Session</th><th className="num">Durée</th><th className="num">XP</th><th className="num">XP/h</th><th className="num">Or</th><th className="num">Butin</th><th className="num">Gain/h</th><th className="num">Mobs</th><th>Meilleur butin</th></tr></thead>
            <tbody>{l.history.map((h) => (
              <tr key={h.start} className={h.current ? "hl" : ""}>
                <td>{fmtDate(h.start)} → {hhmm(h.end)} {h.current ? <Badge tone="ok">{h.running ? "en cours" : "affichée"}</Badge> : null}{h.levels ? <> <Badge tone="gold">+{h.levels} niv.</Badge></> : null}</td>
                <td className="num">{dur(h.hours)}</td><td className="num">{fmtInt(h.xp)}</td><td className="num muted">{fmtInt(h.xp / Math.max(h.hours, 1 / 60))}</td>
                <td className="num">{money(h.money, true)}</td><td className="num">{money(Math.round(h.lootValue), true)}</td>
                <td className="num good">{money(Math.round((h.money + h.lootValue) / Math.max(h.hours, 1 / 60)), true)}</td>
                <td className="num">{h.kills}</td><td className="faint">{h.loot[0] ? `${h.loot[0].n} × ${h.loot[0].name}` : ""}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty>Pas encore de session terminée.</Empty>}
        <p className="faint" style={{ margin: "10px 0 0" }}>
          Une session commence au lancement du jeu, après 20 min sans activité (déconnexion, pause) ou avec « Nouvelle session ». Chaque session est gardée ici sous forme de résumé ;
          le journal de discussion (actuellement {(l.log.size / 1024 / 1024).toFixed(1).replace(".", ",")} Mo) est vidé automatiquement à la fermeture du jeu dès qu&apos;il dépasse 5 Mo.
          {others.length ? ` ${others.length} session(s) précédente(s).` : ""}
        </p>
      </div>

      <details className="card">
        <summary>Comment marche le direct</summary>
        <p className="note" style={{ margin: 0 }}>
          WoW n&apos;écrit les données des addons qu&apos;à la déconnexion ou au <code>/reload</code>, et le journal de discussion (<code>Logs/WoWChatLog.txt</code> : XP exacte, butin,
          or ramassé, points de métier, quêtes) au même moment. En revanche il écrit le <b>journal de combat</b> (<code>Logs/WoWCombatLog.txt</code>) en continu : l&apos;addon
          l&apos;allume, et l&apos;app y voit chaque mob tué par toi ou ton familier, en direct, avec une XP estimée d&apos;après l&apos;XP habituelle de ce mob.
          Au prochain <code>/reload</code>, l&apos;estimation est remplacée par l&apos;XP exacte, le butin et l&apos;or. Le journal contient aussi tes conversations : l&apos;app n&apos;en lit que les messages de jeu et n&apos;enregistre que les résumés de session.
          Pour le couper : <code>/fc live off</code>. Ce que le journal ne voit pas (achats, ventes, équipement, sacs) se met à jour au prochain <code>/reload</code>.
          {l.addon.strings ? ` Textes du jeu lus depuis l'addon (${l.addon.strings}).` : " Textes du jeu : valeurs par défaut en attendant la sauvegarde de l'addon."}
        </p>
      </details>
      </>}
    </div>
  );
}
