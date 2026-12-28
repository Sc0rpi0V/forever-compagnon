// Next ne copie pas les assets statiques dans .next/standalone : on le fait ici
import fs from "node:fs";

fs.cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (fs.existsSync("public")) fs.cpSync("public", ".next/standalone/public", { recursive: true });
// La base locale de dev ne doit pas finir dans l'app
fs.rmSync(".next/standalone/data", { recursive: true, force: true });
console.log("standalone prêt");
