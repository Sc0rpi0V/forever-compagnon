import { saveProfit } from "@/lib/profit";

// Réglages du calculateur de rentabilité (matière, stock, prix, lignes modifiées)
export async function POST(req: Request) {
  saveProfit(await req.json());
  return Response.json({ ok: true });
}
