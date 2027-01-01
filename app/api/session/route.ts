import { startNewSession } from "@/lib/live";

// « Nouvelle session » : la page En direct repart de maintenant (la session précédente reste dans l'historique)
export async function POST() {
  startNewSession();
  return Response.json({ ok: true });
}
