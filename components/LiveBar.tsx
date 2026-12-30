"use client";
// Barre « En direct » en haut de chaque page : interroge /api/live toutes les 3 s pendant que WoW tourne
// (toutes les 30 s sinon) et recharge la page dès que l'addon a écrit une nouvelle sauvegarde.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Live } from "@/lib/live";
import { Bar, money } from "./ui";

export function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  const router = useRouter();
  const lastSave = useRef<number | null>(null);
  useEffect(() => {
    let stop = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const l: Live = await fetch("/api/live", { cache: "no-store" }).then((r) => r.json());
        if (stop) return;
        setLive(l);
        const save = l.addon.fileMtime;
        if (lastSave.current != null && save != null && save !== lastSave.current) router.refresh();
        lastSave.current = save;
        timer = setTimeout(tick, l.running ? 3000 : 30000);
      } catch {
        timer = setTimeout(tick, 10000);
      }
    };
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [router]);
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
      {!l.log.active && <span className="warn">journal de discussion inactif : /fc live on en jeu</span>}
      <Link href="/direct" className="link" style={{ marginLeft: "auto" }}>Détails →</Link>
    </div>
  );
}
