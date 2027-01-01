import { ProfitCalc } from "@/components/ProfitCalc";
import { ago } from "@/components/ui";
import { profitData } from "@/lib/profit";

export const dynamic = "force-dynamic";

export default async function Rentabilite() {
  const d = await profitData();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rentabilité</h1>
          <p>Vendre ton cuir tel quel ou le transformer ? Reprend ton calculateur Excel, prérempli avec ton stock, les prix de l&apos;HV et tes recettes.</p>
        </div>
        <span className="faint">
          {d.priceCount ? `Prix HV Forever (Europe, Alliance) : ${d.priceCount.toLocaleString("fr-FR")} objets, ${ago(d.pricesAt)}` : "Prix HV indisponibles (addon NaowhForever absent)"}
          {d.recipesKnown ? ` · ${d.recipesKnown} recettes apprises lues en jeu` : " · ouvre ton métier en jeu pour lire tes recettes"}
          {d.game ? ` · recettes et prix marchands du client ${d.game.build} (wago.tools)` : ""}
        </span>
      </div>
      <ProfitCalc materials={d.materials} saved={d.saved} hasAddon={d.addon === "addon"} />
    </>
  );
}
