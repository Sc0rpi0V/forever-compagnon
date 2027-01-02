import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./paths";

// Personnage suivi : modifiable dans la page Réglages (enregistré dans DATA_DIR/config.json)
export type Config = {
  name: string;      // nom tel qu'affiché par l'armurerie ("Ddjok Scorp")
  region: string;    // eu | us
  server: string;    // slug armorywowforever : pvp, pve…
  wowDir: string;    // dossier _forever_ du jeu
};

export const DEFAULT_CONFIG: Config = {
  name: "Ddjok Scorp",
  region: "eu",
  server: "pvp",
  // Installation par défaut du jeu (Battle.net) selon le système
  wowDir: process.platform === "win32" ? "C:\\Program Files (x86)\\World of Warcraft\\_forever_" : "/Applications/World of Warcraft/_forever_",
};

const FILE = () => path.join(DATA_DIR, "config.json");

export function getConfig(): Config {
  try {
    return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(FILE(), "utf8")) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(c: Partial<Config>) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE(), JSON.stringify({ ...getConfig(), ...c }, null, 2));
}
