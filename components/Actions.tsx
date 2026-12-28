"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// Bouton "Actualiser" : recharge toutes les sources (armurerie, guides, SavedVariables)
export function RefreshButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  return (
    <button className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await fetch("/api/refresh", { method: "POST" }); } finally { setBusy(false); start(() => router.refresh()); }
    }}>{busy ? "Actualisation…" : "↻ Actualiser"}</button>
  );
}

export function InstallAddonButton({ label = "Installer l'addon dans WoW" }: { label?: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn primary" onClick={async () => {
        const r = await fetch("/api/addon", { method: "POST" }).then((r) => r.json()).catch(() => ({ message: "Erreur" }));
        setMsg(r.message);
        router.refresh();
      }}>{label}</button>
      {msg && <span className="muted">{msg}</span>}
    </span>
  );
}

export function ConfigForm({ cfg }: { cfg: { name: string; region: string; server: string; wowDir: string } }) {
  const router = useRouter();
  const [v, setV] = useState(cfg);
  const [saved, setSaved] = useState(false);
  const f = (k: keyof typeof cfg, label: string, hint?: string) => (
    <label className="f">{label}
      <input className="input" value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setSaved(false); }} />
      {hint && <span className="faint">{hint}</span>}
    </label>
  );
  return (
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      await fetch("/api/config", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(v) });
      setSaved(true);
      router.refresh();
    }}>
      <div className="grid" style={{ ["--min" as string]: "220px" }}>
        {f("name", "Personnage", "Nom exact, espaces compris")}
        {f("region", "Région", "eu ou us")}
        {f("server", "Serveur (armurerie)", "pvp, pve… comme dans l'adresse armorywowforever.com")}
      </div>
      {f("wowDir", "Dossier du jeu", "Contient WTF et Interface/AddOns")}
      <div><button className="btn primary" type="submit">Enregistrer</button> {saved && <span className="good" style={{ marginLeft: 8 }}>Enregistré, données rechargées</span>}</div>
    </form>
  );
}
