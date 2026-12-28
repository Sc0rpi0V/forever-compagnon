import type { State } from "@/lib/state";
import { InstallAddonButton, RefreshButton } from "./Actions";
import { ago } from "./ui";

// En-tête de page commun : titre, fraîcheur des données, bouton Actualiser
export function PageHead({ title, sub, s }: { title: string; sub?: string; s: State }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span className="faint">Mis à jour {ago(s.updated)}</span>
        <RefreshButton />
      </div>
    </div>
  );
}

// Bandeau : addon pas installé ou pas encore lu
export function AddonBanner({ s }: { s: State }) {
  const a = s.addon;
  if (!a.installed)
    return (
      <div className="banner">
        <div style={{ flex: 1 }}>
          <b>Installe l&apos;addon Forever Compagnon pour un suivi en direct</b>
          Sans lui, l&apos;app ne voit que l&apos;armurerie (mise à jour à ta déconnexion, parfois avec plusieurs jours de retard) :
          pas de niveaux de métiers, d&apos;or, de sacs ni de recettes. Il ne fait que lire ton personnage.
        </div>
        <InstallAddonButton />
      </div>
    );
  if (a.source !== "addon")
    return (
      <div className="banner info">
        <div>
          <b>Addon installé, en attente de sa première sauvegarde</b>
          Lance le jeu, active « Forever Compagnon » dans la liste des addons, puis tape <code>/reload</code> (ou déconnecte-toi) : WoW écrit alors le fichier que l&apos;app lit.
          Ouvre une fois ton travail du cuir pour exporter tes recettes, et ta banque pour son contenu.
        </div>
      </div>
    );
  return null;
}

export function Freshness({ s }: { s: State }) {
  const a = s.addon, r = s.armory;
  return (
    <p className="faint" style={{ margin: "6px 0 0" }}>
      {a.source === "addon" ? <>Addon : sauvegarde {ago(a.at)}{a.fresh ? "" : " (l'armurerie est plus récente)"}</> : a.source === "naowh" ? <>Niveau et or lus dans NaowhForever ({ago(a.at)})</> : <>Addon : pas de données</>}
      {" · "}
      {r.ok ? <>Armurerie : dernière connexion {ago(r.lastLogin)}{r.stale ? " (hors ligne, cache)" : ""}</> : <>Armurerie indisponible{r.error ? ` : ${r.error}` : ""}</>}
    </p>
  );
}
