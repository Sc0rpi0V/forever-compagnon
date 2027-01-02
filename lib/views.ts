// Sous-parties de chaque page (sous-menus de la barre latérale, paramètre ?vue=).
// La première est la vue par défaut (sans paramètre). Les métiers ajoutent une entrée par métier appris (voir layout).
export type View = { vue: string; label: string };

export const VIEWS: Record<string, View[]> = {
  "/": [{ vue: "afaire", label: "À faire" }, { vue: "apercu", label: "Où tu en es" }],
  "/direct": [
    { vue: "session", label: "Session en cours" }, { vue: "butin", label: "Butin et mobs" },
    { vue: "activite", label: "Activité" }, { vue: "historique", label: "Historique des sessions" },
  ],
  "/progression": [{ vue: "niveau", label: "Niveau" }, { vue: "or", label: "Or et métiers" }, { vue: "reputations", label: "Niveaux et réputations" }],
  "/equipement": [
    { vue: "porte", label: "Équipement porté" }, { vue: "crafts", label: "Crafts de tes métiers" },
    { vue: "paliers", label: "Par palier de 5 niveaux" }, { vue: "fin", label: "Fin de jeu" },
  ],
  "/donjons": [{ vue: "donjons", label: "Donjons" }, { vue: "raids", label: "Raids" }],
  "/metiers": [{ vue: "stock", label: "Cuir et peaux en stock" }, { vue: "depecage", label: "Zones de dépeçage" }],
  "/farm": [{ vue: "or", label: "Gagner de l'or" }, { vue: "leveling", label: "Leveling" }, { vue: "palier", label: "Pour ton palier" }, { vue: "quetes", label: "Quêtes en cours" }],
  "/rentabilite": [{ vue: "crafts", label: "Classement des crafts" }, { vue: "cuir", label: "Vendre ou transformer" }],
  "/heritage": [{ vue: "plan", label: "Plan conseillé" }, { vue: "defis", label: "Défis" }, { vue: "talents", label: "Les 21 talents" }],
  "/actus": [{ vue: "version", label: "Version du jeu" }, { vue: "chasseur", label: "Changements chasseur" }, { vue: "messages", label: "Messages Blizzard" }],
  "/guides": [{ vue: "sources", label: "Sources" }, { vue: "stats", label: "Stats prioritaires" }],
};

// Vue demandée si elle existe, sinon la première de la liste
export function pickView(list: View[], asked?: string | null): View {
  return list.find((v) => v.vue === asked) ?? list[0];
}

// Clé de vue d'un métier (slug Wowhead si connu, sinon le nom encodé)
export const profView = (name: string, slug: string | null) => slug ?? encodeURIComponent(name.toLowerCase());
