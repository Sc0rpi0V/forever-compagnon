import path from "node:path";

// Dans l'app Mac, Electron fournit DATA_DIR (~/Library/Application Support/Forever Compagnon)
export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
