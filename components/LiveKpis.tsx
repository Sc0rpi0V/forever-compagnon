"use client";
// Indicateurs de l'accueil en temps réel : valeurs du serveur au chargement, puis celles du suivi en direct
// (dernière sauvegarde de l'addon + journal de discussion) toutes les 3 s pendant que WoW tourne.
import { useLive } from "./LiveBar";
import { Bar, fmtInt, Kpi, money } from "./ui";

export type KpiInit = {
  level: number; xp: number | null; xpMax: number | null; lvlFloat: number; rested: number | null; money: number | null;
  ilvl: number | null; weak: number; perDay: number | null;
  prof: { name: string; rank: number; max: number; capped: string | null } | null;   // métier principal
  second: { name: string; rank: number; max: number } | null;                         // second métier
};

export function LiveKpis({ init }: { init: KpiInit }) {
  const l = useLive();
  const c = l?.live;
  const live = !!(l?.running && c);
  const level = c?.level ?? init.level;
  const xpMax = c?.xpMax || init.xpMax || 0;
  const xp = c ? c.xp : init.xp ?? 0;
  const pct = xpMax ? xp / xpMax : init.lvlFloat - init.level;
  const gold = c?.money ?? init.money;
  const rank = (p: KpiInit["prof"] | KpiInit["second"]) => (p ? c?.profs[p.name] ?? { rank: p.rank, max: p.max } : null);
  const prof = init.prof ? { ...init.prof, ...rank(init.prof)! } : null;
  const second = init.second ? { ...init.second, ...rank(init.second)! } : null;
  const capped = prof && prof.rank >= prof.max && prof.max < 300 ? init.prof?.capped ?? "rang suivant" : null;
  const lvlFloat = level + (xpMax ? xp / xpMax : 0);
  const eta = init.perDay && init.perDay > 0.05 && level < 60 ? Math.ceil((60 - lvlFloat) / init.perDay) : null;
  const tag = live ? <span className="live-tag" title="Mis à jour en direct pendant que WoW tourne">● direct</span> : null;
  return (
    <div className="kpis">
      <Kpi label={<>Niveau {tag}</>} value={level} sub={
        <>
          <Bar value={pct} tone="xp" title={xpMax ? `${fmtInt(xp)} / ${fmtInt(xpMax)} XP` : undefined} />
          <span>{level < 60 ? `${Math.round(pct * 100)} % · ${60 - level} niveau${60 - level > 1 ? "x" : ""} avant 60` : "niveau max"}{init.rested ? ` · repos ${fmtInt(init.rested)} XP` : ""}</span>
        </>
      } />
      <Kpi label={<>Or {tag}</>} value={money(gold, true)} sub={gold != null ? `${money(gold)}${live && c?.moneyApprox ? " (+ or ramassé depuis la sauvegarde)" : ""}` : "addon requis"} />
      <Kpi label="Niveau d'objet moyen" value={fmtInt(init.ilvl)} sub={`${init.weak} emplacement(s) à améliorer`} tone={init.weak > 4 ? "warn" : undefined} />
      <Kpi label={<>{prof?.name ?? "Métier"} {prof ? tag : null}</>} value={prof ? `${prof.rank}/${prof.max}` : "?"}
        sub={capped ? `bloqué : ${capped} à apprendre` : second ? `${second.name} ${second.rank}/${second.max}` : prof ? "" : "addon requis"} tone={capped ? "warn" : undefined} />
      <Kpi label="Rythme" value={init.perDay != null ? `${init.perDay.toFixed(1).replace(".", ",")} niv./j` : "–"} sub={eta ? `60 dans ≈ ${eta} jours à ce rythme` : "calculé sur 7 jours d'historique"} />
    </div>
  );
}
