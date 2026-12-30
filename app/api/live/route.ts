import { getLive } from "@/lib/live";

export const dynamic = "force-dynamic";

// Suivi en direct : lu toutes les 3 s par la barre « En direct » de l'app
export async function GET() {
  return Response.json(await getLive());
}
