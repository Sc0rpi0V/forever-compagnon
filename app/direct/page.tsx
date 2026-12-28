import { LiveDetails } from "@/components/LiveDetails";

export default function Direct() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>En direct</h1>
          <p>Ta session de jeu en cours : XP, or, butin et métiers, mis à jour toutes les 3 s pendant que WoW Forever tourne.</p>
        </div>
      </div>
      <LiveDetails />
    </>
  );
}
