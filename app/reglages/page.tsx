import { ConfigForm, InstallAddonButton } from "@/components/Actions";
import { PageHead } from "@/components/Status";
import { ago, Badge } from "@/components/ui";
import { getState } from "@/lib/state";

export default async function Reglages() {
  const s = await getState();
  const a = s.addon;
  return (
    <>
      <PageHead s={s} title="Réglages" sub="Personnage suivi, dossier du jeu et addon." />
      <div className="grid" style={{ ["--min" as string]: "420px" }}>
        <div className="card"><h3>Personnage</h3><ConfigForm cfg={s.config} /></div>
        <div className="card">
          <h3>Addon Forever Compagnon</h3>
          <table className="t"><tbody>
            <tr><td className="muted">Installé</td><td>{a.installed ? <Badge tone="ok">oui</Badge> : <Badge tone="warn">non</Badge>}</td></tr>
            <tr><td className="muted">Dernière sauvegarde</td><td>{a.source === "addon" ? ago(a.at) : "jamais"}</td></tr>
            <tr><td className="muted">Banque lue</td><td>{a.bankAt ? ago(a.bankAt) : "jamais (ouvre-la en jeu)"}</td></tr>
            {a.error && <tr><td className="muted">Erreur</td><td className="warn">{a.error}</td></tr>}
          </tbody></table>
          <p className="note" style={{ marginTop: 12 }}>
            L&apos;addon lit ton personnage (niveau, XP, or, métiers, recettes, sacs, banque, quêtes, réputations) et l&apos;écrit dans ses SavedVariables.
            WoW n&apos;écrit ce fichier qu&apos;à la déconnexion ou après <code>/reload</code> : l&apos;app le relit tout de suite après. Commande en jeu : <code>/fc</code>.
          </p>
          <InstallAddonButton label={a.installed ? "Réinstaller / mettre à jour l'addon" : "Installer l'addon dans WoW"} />
        </div>
      </div>
    </>
  );
}
