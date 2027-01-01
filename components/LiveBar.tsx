"use client";
// Barre « En direct » en haut de chaque page : interroge /api/live toutes les 3 s pendant que WoW tourne
// (toutes les 30 s sinon) et recharge la page dès que l'addon a écrit une nouvelle sauvegarde.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Live } from "@/lib/live";
import { Bar, money } from "./ui";

// WoW n'écrit le journal de combat que toutes les 5 min après son ouverture (limite du jeu, vérifiée) :
// on affiche quand arrivera le prochain paquet de kills, et quand est arrivé le dernier.
const FLUSH = 5 * 60_000;
export function nextFlush(opened: number | null | undefined, now = Date.now()) {
  if (!opened || opened > now) return null;
  return opened + Math.ceil((now - opened + 1) / FLUSH) * FLUSH;
}
export function FlushCountdown({ l, long }: { l: Live; long?: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const next = nextFlush(l.log.combatOpened, now);
  if (!l.running || !next) return null;
  const left = Math.max(0, Math.round((next - now) / 1000));
  const mmss = `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, "0")}`;
  const last = l.log.combatMtime && l.log.combatMtime > (l.log.combatOpened ?? 0) + 5000
    ? new Date(l.log.combatMtime).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;
  const title = "WoW n'écrit le journal de combat sur le disque que toutes les 5 minutes : tes kills arrivent par paquets. Un /reload en jeu met tout à jour tout de suite.";
  return long
    ? <span title={title}>prochaine mise à jour du jeu dans <b>{mmss}</b>{last ? ` · dernier paquet reçu à ${last}` : " · aucun paquet reçu depuis l'ouverture"} · /reload pour tout mettre à jour</span>
    : <span className="faint" title={title}>⟳ {mmss}</span>;
}

// Une seule interrogation partagée par tous les composants « en direct » de la page (barre, indicateurs de l'accueil…)
const hub: { last: Live | null; subs: Set<(l: Live) => void>; timer: ReturnType<typeof setTimeout> | null; lastSave: number | null; onSave: Set<() => void> } =
  { last: null, subs: new Set(), timer: null, lastSave: null, onSave: new Set() };

async function tick() {
  let delay = 10000;
  try {
    const l: Live = await fetch("/api/live", { cache: "no-store" }).then((r) => r.json());
    hub.last = l;
    hub.subs.forEach((f) => f(l));
    const save = l.addon.fileMtime;
    if (hub.lastSave != null && save != null && save !== hub.lastSave) hub.onSave.forEach((f) => f());
    hub.lastSave = save;
    delay = l.running ? 3000 : 30000;
  } catch { /* app en cours de redémarrage : on réessaie */ }
  hub.timer = hub.subs.size ? setTimeout(tick, delay) : null;
}

export function useLive() {
  const [live, setLive] = useState<Live | null>(hub.last);
  const router = useRouter();
  const refresh = useRef(() => router.refresh());
  refresh.current = () => router.refresh();
  useEffect(() => {
    const onSave = () => refresh.current();
    hub.subs.add(setLive);
    hub.onSave.add(onSave);
    if (!hub.timer) tick();
    return () => {
      hub.subs.delete(setLive);
      hub.onSave.delete(onSave);
      if (!hub.subs.size && hub.timer) { clearTimeout(hub.timer); hub.timer = null; }
    };
  }, []);
  return live;
}

const dur = (ms: number) => { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`; };

export function LiveBar() {
  const l = useLive();
  if (!l) return null;
  const c = l.live;
  if (!l.running) {
    return (
      <div className="livebar off">
        <span className="dot" /> WoW Forever fermé
        {l.session.hours > 0 && <span className="faint"> · dernière session : {dur(l.session.hours * 3600_000)}, {Math.round(l.session.xpPerHour).toLocaleString("fr-FR")} XP/h</span>}
        <Link href="/direct" className="link" style={{ marginLeft: "auto" }}>Session →</Link>
      </div>
    );
  }
  const pct = c && c.xpMax ? c.xp / c.xpMax : 0;
  return (
    <div className="livebar">
      <span className="dot on" /> <b>En jeu</b>
      <span className="faint">depuis {dur(Date.now() - (l.since ?? Date.now()))}</span>
      {c && <span>Niv. <b>{c.level}</b></span>}
      {c && c.xpMax > 0 && <span style={{ width: 120 }}><Bar value={pct} tone="xp" title={`${c.xp} / ${c.xpMax} XP`} /></span>}
      {c && c.xpMax > 0 && <span className="faint">{Math.round(pct * 100)} %</span>}
      <span>{Math.round(l.session.xpPerHour).toLocaleString("fr-FR")} <span className="faint">XP/h</span></span>
      {l.toNext && <span className="faint">niveau suivant ≈ {dur(l.toNext)}</span>}
      <span>{money(Math.round(l.session.moneyPerHour + l.session.lootPerHour), true)}<span className="faint">/h</span></span>
      {l.log.open === false
        ? <span className="warn" title="WoW n'a pas de journal de combat ouvert : l'addon l'allume à chaque connexion">journal de combat fermé : /reload ou /fc live</span>
        : !l.log.active ? <span className="warn" title="WoW écrit le journal de combat toutes les 5 min : rien depuis 10 min, c'est une pause ou le journal s'est fermé">journal muet depuis 10 min : /reload en jeu</span>
        : <FlushCountdown l={l} />}
      <Link href="/direct" className="link" style={{ marginLeft: "auto" }}>Détails →</Link>
    </div>
  );
}
