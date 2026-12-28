// Démarre la collecte (armurerie, guides, SavedVariables) au lancement du serveur Next
export async function register() {
  // La condition doit entourer l'import : sinon Next tente d'empaqueter node:fs pour le runtime edge
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startCollector } = await import("./lib/collect");
    startCollector();
  }
}
