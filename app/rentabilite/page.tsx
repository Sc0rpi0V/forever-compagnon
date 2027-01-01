import Link from "next/link";
import { CraftRanking } from "@/components/CraftRanking";
import { ProfitCalc } from "@/components/ProfitCalc";
import { ago } from "@/components/ui";
import { craftData } from "@/lib/craftrank";
import { profitData } from "@/lib/profit";

export const dynamic = "force-dynamic";

// Deux vues, une par classeur : le classement des crafts (Calculateur_craft_WoW.xlsx)
// et « vendre ou transformer mon cuir » (calculateur_rentabilite_wow_forever.xlsx)
export default async function Rentabilite({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const vue = (await searchParams).vue === "cuir" ? "cuir" : "crafts";
  const [c, d] = vue === "crafts" ? [await craftData(), null] : [null, await profitData()];
  const pricesAt = c?.pricesAt ?? d?.pricesAt ?? null;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Rentabilité</h1>
          <p>{vue === "crafts"
            ? "Quels crafts rapportent le plus ? Tes recettes classées avec les prix de l'HV du jour, comme dans ton classeur de craft."
            : "Vendre ton cuir tel quel ou le transformer ? Ton calculateur Excel, prérempli avec ton stock, les prix de l'HV et les recettes."}</p>
        </div>
        <span className="faint">
          Prix HV Forever (Europe, Alliance) {ago(pricesAt)}{d?.game ? ` · recettes du client ${d.game.build}` : ""}
          {c && !c.recipesRead.length ? " · ouvre ton métier en jeu pour lire tes recettes" : ""}
        </span>
      </div>
      <div className="segmented" style={{ marginBottom: 16 }}>
        <Link href="/rentabilite" className={vue === "crafts" ? "on" : ""}>Classement des crafts</Link>
        <Link href="/rentabilite?vue=cuir" className={vue === "cuir" ? "on" : ""}>Vendre ou transformer mon cuir</Link>
      </div>
      {c && <CraftRanking rows={c.rows} saved={c.saved} />}
      {d && <ProfitCalc materials={d.materials} saved={d.saved} hasAddon={d.addon === "addon"} />}
    </>
  );
}
