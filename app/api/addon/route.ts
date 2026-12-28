import path from "node:path";
import { getConfig } from "@/lib/config";
import { installAddon } from "@/lib/savedvars";
import { invalidateState } from "@/lib/state";

// L'app Mac fournit ADDON_DIR (Resources/addon) ; en dev, le dossier addon/ du projet
export async function POST() {
  const r = installAddon(process.env.ADDON_DIR ?? path.join(process.cwd(), "addon"), getConfig().wowDir);
  invalidateState();
  return Response.json(r);
}
