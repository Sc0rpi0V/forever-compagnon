import { saveConfig } from "@/lib/config";
import { getState } from "@/lib/state";

export async function POST(req: Request) {
  const b = await req.json();
  const pick = (k: string) => (typeof b[k] === "string" && b[k].trim() ? b[k].trim() : undefined);
  saveConfig(Object.fromEntries(["name", "region", "server", "wowDir"].map((k) => [k, pick(k)]).filter(([, v]) => v)));
  await getState(true);
  return Response.json({ ok: true });
}
