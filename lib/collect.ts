// Tâche de fond : reconstruit l'état toutes les 10 min (les caches gèrent la fraîcheur de chaque source)
// et dès que WoW réécrit les SavedVariables (déconnexion ou /reload).
import fs from "node:fs";
import { getConfig } from "./config";
import { savedVarsFiles } from "./savedvars";
import { getState, invalidateState } from "./state";

const g = globalThis as { __foreverCollector?: boolean };

export function startCollector() {
  if (g.__foreverCollector) return;
  g.__foreverCollector = true;
  const refresh = () => { invalidateState(); getState().catch((e) => console.error("[forever] état :", e)); };
  setTimeout(refresh, 1000);
  setInterval(refresh, 10 * 60_000);
  const watched = new Set<string>();
  const watch = () => {
    for (const f of savedVarsFiles(getConfig().wowDir)) {
      if (watched.has(f)) continue;
      watched.add(f);
      fs.watchFile(f, { interval: 5000 }, (cur, prev) => { if (cur.mtimeMs !== prev.mtimeMs) refresh(); });
    }
  };
  watch();
  setInterval(watch, 60_000); // le fichier de l'addon n'existe qu'après la première déconnexion
}
