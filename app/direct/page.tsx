import { LiveDetails } from "@/components/LiveDetails";
import { pickView, VIEWS } from "@/lib/views";

export default async function Direct({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const view = pickView(VIEWS["/direct"], (await searchParams).vue);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>En direct · {view.label}</h1>
          <p>Ta session de jeu : XP, or, butin et métiers, mis à jour toutes les 3 s pendant que WoW Forever tourne.</p>
        </div>
      </div>
      <LiveDetails />
    </>
  );
}
