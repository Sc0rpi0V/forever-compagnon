import { getState } from "@/lib/state";

export async function POST() {
  const s = await getState(true);
  return Response.json({ ok: true, updated: s.updated });
}
