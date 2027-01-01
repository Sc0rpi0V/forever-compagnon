// Petits composants d'affichage (serveur et client)
import type { ReactNode } from "react";

export const fmtInt = (n: number | null | undefined) => (n == null ? "–" : Math.round(n).toLocaleString("fr-FR"));
export const fmtDate = (ms: number | string | null | undefined, time = true) =>
  ms == null ? "–" : new Date(ms).toLocaleString("fr-FR", { day: "numeric", month: "short", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}) });
export function ago(ms: number | null | undefined) {
  if (!ms) return "jamais";
  const s = (Date.now() - ms) / 1000;
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400 * 2) return `il y a ${Math.round(s / 3600)} h`;
  return `il y a ${Math.round(s / 86400)} j`;
}

// Or WoW : 3077710 cuivre -> "307 po 77 pa 10 pc"
export function money(c: number | null | undefined, short = false) {
  if (c == null) return "–";
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), cu = c % 100;
  if (short) return g ? `${g.toLocaleString("fr-FR")} po` : s ? `${s} pa` : `${cu} pc`;
  return [g && `${g.toLocaleString("fr-FR")} po`, s && `${s} pa`, (cu || (!g && !s)) && `${cu} pc`].filter(Boolean).join(" ");
}

export function Badge({ children, tone }: { children: ReactNode; tone?: "ok" | "warn" | "info" | "gold" | "" }) {
  return <span className={`badge ${tone ?? ""}`}>{children}</span>;
}

export function Bar({ value, tone, title }: { value: number; tone?: "good" | "info" | "xp"; title?: string }) {
  return <span className={`bar ${tone ?? ""}`} title={title}><span style={{ width: `${Math.max(1, Math.min(100, value * 100))}%` }} /></span>;
}

export function Kpi({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "ok" | "warn" }) {
  return (
    <div className={`kpi ${tone ?? ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub != null && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

export function Item({ name, url, icon, quality, big }: { name: string; url?: string | null; icon?: string | null; quality?: string; big?: boolean }) {
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {icon && <img src={icon} alt="" loading="lazy" />}
      <span className={quality ? `q-${quality}` : ""}>{name}</span>
    </>
  );
  return url ? <a className={`item ${big ? "big" : ""}`} href={url} target="_blank" rel="noopener">{inner}</a> : <span className={`item ${big ? "big" : ""}`}>{inner}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="faint" style={{ margin: 0 }}>{children}</p>;
}

// Barres simples en SVG (une par tranche) : [{label, value}]
export function BarChart({ bars, color = "#b583f0", height = 140, fmt = (v: number) => fmtInt(v) }: {
  bars: { label: string; value: number }[]; color?: string; height?: number; fmt?: (v: number) => string;
}) {
  if (!bars.length || bars.every((b) => !b.value)) return <Empty>Rien encore sur cette session.</Empty>;
  const W = 640, H = height, L = 44, B = 20, T = 8;
  const max = Math.max(...bars.map((b) => b.value)) || 1;
  const bw = (W - L) / bars.length;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
      <line className="axis" x1={L} x2={W} y1={H - B} y2={H - B} />
      <text x={L - 6} y={T + 8} textAnchor="end">{fmt(max)}</text>
      {bars.map((b, i) => {
        const h = ((H - B - T) * b.value) / max;
        return (
          <g key={i}>
            <rect x={L + i * bw + 2} y={H - B - h} width={Math.max(2, bw - 4)} height={h} rx={3} fill={color} opacity={0.85}><title>{`${b.label} : ${fmt(b.value)}`}</title></rect>
            {(bars.length <= 12 || i % Math.ceil(bars.length / 12) === 0) && <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle">{b.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

// Courbe simple en SVG : séries [{label, color, points:[t, v]}]
export function LineChart({ series, height = 170, fmt = (v: number) => fmtInt(v), yMin }: {
  series: { label: string; color: string; points: [number, number][] }[]; height?: number; fmt?: (v: number) => string; yMin?: number;
}) {
  const pts = series.flatMap((s) => s.points);
  if (pts.length < 2) return <Empty>Pas encore assez d&apos;historique : la courbe se remplit à chaque connexion.</Empty>;
  const W = 640, H = height, L = 44, R = 10, T = 10, B = 22;
  const t0 = Math.min(...pts.map((p) => p[0])), t1 = Math.max(...pts.map((p) => p[0]));
  let v0 = yMin ?? Math.min(...pts.map((p) => p[1])), v1 = Math.max(...pts.map((p) => p[1]));
  if (v1 === v0) { v1 += 1; v0 -= 1; }
  const x = (t: number) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - v0) / (v1 - v0)) * (H - T - B);
  const ticks = [v0, (v0 + v1) / 2, v1];
  const days = Math.max(1, Math.round((t1 - t0) / 86400_000));
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img">
        {ticks.map((v, i) => (
          <g key={i}>
            <line className="axis" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end">{fmt(v)}</text>
          </g>
        ))}
        <text x={L} y={H - 6}>{fmtDate(t0, false)}</text>
        <text x={W - R} y={H - 6} textAnchor="end">{fmtDate(t1, days < 2)}</text>
        {series.map((s) => (
          <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            points={s.points.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />
        ))}
        {series.map((s) => { const p = s.points[s.points.length - 1]; return p && <circle key={s.label} cx={x(p[0])} cy={y(p[1])} r={3.5} fill={s.color} />; })}
      </svg>
      {series.length > 1 && (
        <div className="legend">{series.map((s) => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>
      )}
    </div>
  );
}
