// Données de guide figées (reprises du dashboard Forever de MerciClaude, complétées avec Wowhead Forever et RankedBoost).
// Chasseur elfe de la nuit, Alliance, dépeçage + travail du cuir.

export const PROFILE = { classe: "Chasseur", race: "Elfe de la nuit", metiers: "Dépeçage + Travail du cuir" };

export const LEVEL_ZONES = [
  { from: 1, to: 12, zone: "Teldrassil", note: "Quêtes + dépeçage dès que possible" },
  { from: 12, to: 20, zone: "Sombrivage", note: "Quêtes en chaîne, bon XP" },
  { from: 20, to: 30, zone: "Orneval", note: "Quêtes + Profondeurs de Brassenoire" },
  { from: 30, to: 40, zone: "Désolace / Mille pointes", note: "Maraudon via quêtes, bon cuir" },
  { from: 40, to: 48, zone: "Féralas / Tanaris", note: "Zul'Farrak, cuir épais" },
  { from: 48, to: 55, zone: "Cratère d'Un'Goro", note: "Quêtes + farm de Diablosaures" },
  { from: 55, to: 60, zone: "Berceau-de-l'Hiver / Gangrebois", note: "Hache-Tripes, farm de cuir" },
];

// Dépeçage : zones Alliance par tranche de compétence (RankedBoost, estimations non confirmées dans Forever)
export const SKIN_ZONES = [
  { from: 1, to: 50, mobs: "1-15", zone: "Teldrassil / Sombrivage", leather: "Cuir léger", train: null },
  { from: 50, to: 100, mobs: "15-20", zone: "Loch Modan / Sombrivage", leather: "Cuir léger / moyen", train: "Compagnon à 75" },
  { from: 100, to: 150, mobs: "20-30", zone: "Les Paluns", leather: "Cuir moyen", train: null },
  { from: 150, to: 200, mobs: "30-40", zone: "Hautes-terres d'Arathi", leather: "Cuir lourd", train: "Expert à 150" },
  { from: 200, to: 250, mobs: "40-50", zone: "Féralas", leather: "Cuir épais", train: "Artisan à 225 (Maris Granger, Hurlevent)" },
  { from: 250, to: 300, mobs: "50-60", zone: "Cratère d'Un'Goro", leather: "Cuir robuste", train: null },
];

// Niveau max de bête dépeçable pour une compétence (règle RankedBoost : ≤10 → 1, 11-20 → +10/niveau, >20 → 5×niveau)
export function maxSkinnableLevel(skill: number) {
  if (skill >= 100) return Math.floor(skill / 5);
  return Math.max(10, 10 + Math.floor(skill / 10));
}

export const TRAINER_CAPS = [
  { max: 75, next: "Compagnon", upTo: 150, level: 10 },
  { max: 150, next: "Expert", upTo: 225, level: 20 },
  { max: 225, next: "Artisan", upTo: 300, level: 35 },
];

// Or : méthodes par tranche de niveau (RankedBoost, prix HV du 27/12/2026, estimations)
export const GOLD_BY_LEVEL = [
  { from: 1, to: 30, how: "Dépecer tout et vendre le cuir léger / moyen à l'hôtel des ventes", where: "Zones de quêtes", note: "Garder de quoi payer les rangs de métier" },
  { from: 30, to: 41, how: "Cuir lourd + objets verts liés quand équipés à l'HV", where: "Hautes-terres d'Arathi, Désolace", note: "Les bleus à l'HV, le reste au marchand" },
  { from: 41, to: 51, how: "Dépeçage du cuir épais (bêtes 44-50)", where: "Féralas (aussi Hinterlands, Tanaris)", note: "Cuir épais ≈ 3 pa, verts moyens ≈ 89 pa, bleus ≈ 1,9 po" },
  { from: 46, to: 56, how: "Planeurs des vagues (Surf Gliders) sur la côte sud", where: "Tanaris", note: "Farm brut d'or recommandé autour du 50" },
  { from: 50, to: 60, how: "Cuir robuste + cuir de diablosaure", where: "Cratère d'Un'Goro", note: "Cuir robuste ≈ 13 pa pièce" },
  { from: 60, to: 61, how: "Tribut de Hache-Tripes Nord en solo chasseur", where: "Hache-Tripes", note: "≈ 83 po/h, la meilleure farm solo du jeu d'après RankedBoost" },
  { from: 60, to: 61, how: "Farm de zone (AoE) à Uldaman", where: "Uldaman", note: "≈ 40-50 po/h avec Œil de la bête + pièges" },
];

export const FARM_SPOTS = [
  { zone: "Cratère d'Un'Goro", target: "Cuir de diablosaure", note: "Chasser les diablosaures : cuirs très valorisés" },
  { zone: "Berceau-de-l'Hiver", target: "Sabres-de-givre / cuir robuste", note: "Cuirs + objets à vendre" },
  { zone: "Silithus", target: "Bêtes diverses", note: "Cuir de bêtes, renforts d'armure" },
  { zone: "Féralas", target: "Cuir épais / lourd", note: "Montée dépeçage + XP en parallèle" },
];

export const STATS = [
  { stat: "Agilité", note: "Priorité 1 : PA et critique à distance" },
  { stat: "Puissance d'attaque", note: "Priorité 2" },
  { stat: "Toucher", note: "Viser ~8 % de toucher sur l'arc" },
  { stat: "Endurance", note: "Pour survivre au leveling et en JcJ" },
  { stat: "Critique", note: "Après le toucher" },
  { stat: "Intellect", note: "Mana suffisante pour les tirs" },
];

export const ENDGAME_GEAR = [
  { id: 15063, slot: "Mains", source: "Travail du cuir (Diablosaure)", note: "Craft BiS pré-raid" },
  { id: 15062, slot: "Jambes", source: "Travail du cuir (Diablosaure)", note: "Craft BiS pré-raid" },
  { id: 15050, slot: "Torse", source: "Travail du cuir (écailles de dragon)", note: "Très bon torse mailles" },
  { id: 15564, slot: "Renfort d'armure", source: "Travail du cuir", note: "À poser sur chaque pièce" },
];

// Pièces craftables en travail du cuir, triées selon le niveau du perso
export const LW_GEAR = [2312, 2315, 2317, 5961, 4253, 4249, 2316, 5962, 5739, 4255, 4256, 5958, 4252, 7375, 7377, 7378, 7387, 7390,
  5782, 5783, 4260, 7280, 7283, 7284, 7285, 4264, 8345, 4251, 4254, 4257, 4259, 4247, 4248, 4250, 5964,
  8175, 8176, 8193, 8192, 8197, 8203, 8204, 8205, 8206, 8207, 8208, 8209, 8189, 8187, 8198, 8191, 8185,
  15076, 15077, 15078, 15079, 15080, 15081, 15082, 15083, 15084, 15085, 15086, 15087, 15088, 15062, 15063, 15050];
export const KEEP_NO_AGI = new Set([15062, 15063, 15050]); // bonus toucher / PA, utiles au chasseur

// ---------- Héritage ----------
// Annonce Blizzard, Method (9 oct. 2026), Timesaver (4 nov. 2026). 1 défi = 1 point, 65 au total, 16 dépensables par perso.
export const LEGACY_PLAN = [
  { ordre: "1–5", talent: "Thrill of Adventure", arbre: "Aventure", points: 5, pourquoi: "Rend 1 % de vie et mana par rang après chaque mob tué hors donjon : moins de pauses. 1er choix de tous les guides." },
  { ordre: "6–10", talent: "Working Overtime", arbre: "Métiers", points: 5, pourquoi: "Plus de chances de gagner un point de compétence : travail du cuir monté plus vite et moins de cuir dépensé." },
  { ordre: "11–15", talent: "Well Rested", arbre: "Aventure", points: 5, pourquoi: "Repos plus grand et plus rapide : plus d'XP. Ouvre Talented si tu veux tout miser sur le leveling." },
  { ordre: "16", talent: "Field Medicine", arbre: "Aventure", points: 1, pourquoi: "Bandages plus souvent (debuff plus court) : utile avec Premiers soins." },
];
export const LEGACY_ALT = [
  { build: "Leveling pur (Method)", repartition: "Thrill of Adventure 5 · Well Rested 5 · Talented 5 · Field Medicine 1", quand: "Monter 60 le plus vite possible : talents de classe 5 niveaux plus tôt." },
  { build: "Économie au niveau 60", repartition: "Bountiful Harvest · Bartering · Working Overtime · Dedicated Study", quand: "Une fois 60 : plus de matières rares au dépeçage, prix marchands plus bas. Réinitialisation chez un maître de classe." },
];
export const LEGACY_PERKS = [
  ["Métiers", "Working Overtime", "Plus de chances de gagner un point dans tous les métiers (crochetage inclus)"],
  ["Métiers", "Bountiful Harvest", "Plus de ressources rares au minage, herboristerie et dépeçage (jusqu'à +100 % selon Method)"],
  ["Métiers", "Bartering", "Prix des marchands plus bas"],
  ["Métiers", "Performance Bonus", "Parfois plus de Merchant's Favor auprès de l'Azeroth Commerce Authority"],
  ["Métiers", "Master Chef", "Chance de cuisiner des portions en plus"],
  ["Métiers", "Luremaster", "Chance de pêcher des poissons en plus"],
  ["Métiers", "Dedicated Study", "Recharge quotidienne pour accélérer les métiers, ou essences élémentaires à 300"],
  ["Aventure", "Thrill of Adventure", "Vie et mana rendus après chaque mob tué hors donjon (1 % par rang, 5 rangs)"],
  ["Aventure", "Well Rested", "Repos plus grand et accumulé plus vite"],
  ["Aventure", "High Alert", "Meilleure détection des personnages camouflés (hors champs de bataille)"],
  ["Aventure", "Field Guide", "Recharge plus courte pour poser un camp"],
  ["Aventure", "Field Medicine", "Debuff Recently Bandaged plus court (hors donjon)"],
  ["Aventure", "Talented", "Points de talent jusqu'à 5 niveaux plus tôt (5 pts dans Well Rested requis)"],
  ["Aventure", "Frequent Flier", "Vols moins chers et plus rapides"],
  ["Débrouille", "Gourmand", "Bonus de nourriture plus longs"],
  ["Débrouille", "The Quick and the Dead", "Retour au corps plus rapide, buffs offerts après résurrection"],
  ["Débrouille", "Reinforce", "Moins d'usure à la mort"],
  ["Débrouille", "For Great Honor", "Plus d'honneur en JcJ (jusqu'à +10 %)"],
  ["Débrouille", "Permanence", "Buffs de groupe, raid et camp plus longs"],
  ["Débrouille", "Diplomat", "Plus de réputation (jusqu'à +10 %, 5 pts dans l'arbre requis)"],
  ["Débrouille", "Reagent Economy", "Plus besoin de composants achetables pour les sorts de classe"],
].map(([arbre, talent, effet]) => ({ arbre, talent, effet }));

export const HUNTER_PATCH = {
  date: "2026-12-04",
  titre: "Hotfix du 4 décembre : baisse des dégâts du chasseur (toutes spés, JcJ compris)",
  url: "https://classicwowforever.com/blue-tracker/wow-forever-hotfixes-december-4-2026/",
  points: [
    ["Tir des arcanes", "Environ −30 % de dégâts à tous les rangs (rang 8 : 280 → 196)"],
    ["Marque du chasseur", "90 de puissance d'attaque à distance au rang max (au lieu de 143)"],
    ["Aura de précision", "90 de puissance d'attaque à distance au rang max (au lieu de 100)"],
    ["Loup solitaire", "+15 % de dégâts sans familier (au lieu de +20 %)"],
    ["Salve", "Recharge de 30 s"],
    ["Coup de pied (Strider Kick)", "Partage sa recharge avec Visée et Flèches multiples"],
    ["Invocation du faucon", "Environ −25 % de dégâts"],
  ],
};

export const GUIDES = [
  { label: "Wowhead WoW Forever", url: "https://www.wowhead.com/forever/fr/" },
  { label: "Données du client WoW Forever (wago.tools)", url: "https://wago.tools/db2?product=wowf" },
  { label: "Guide travail du cuir 1-300 (Wowhead)", url: "https://www.wowhead.com/forever/fr/profession-leveling-guides/leatherworking" },
  { label: "Guide dépeçage 1-300 (RankedBoost)", url: "https://rankedboost.com/world-of-warcraft/forever/professions/skinning-leveling/" },
  { label: "Farm d'or par niveau (RankedBoost)", url: "https://rankedboost.com/world-of-warcraft/forever/gold-farming/" },
  { label: "Tribut de Hache-Tripes chasseur (ConquestCapped)", url: "https://conquestcapped.com/guides/wow-forever/hunter-tribute-run/" },
  { label: "Chasseur leveling (Method)", url: "https://www.method.gg/wow-forever/wow-forever-hunter-leveling-guide-and-talents" },
  { label: "Équipement par niveau — Maîtrise des bêtes (Timesaver)", url: "https://timesaver.gg/tools/wow-forever/leveling-gear/hunter/beast-mastery" },
  { label: "Top 10 par emplacement (foreverwow.gg)", url: "https://foreverwow.gg/hunter/beastmastery/level-40/" },
  { label: "Héritage — annonce officielle Blizzard", url: "https://worldofwarcraft.blizzard.com/en-us/news/24307383" },
  { label: "Héritage — builds (Method)", url: "https://www.method.gg/wow-forever/the-best-way-to-spend-your-legacy-points-in-wow-forever-best-legacy-talent-builds" },
  { label: "Patch notes et messages Blizzard", url: "https://classicwowforever.com/blue-tracker/" },
  { label: "Travail du cuir (Warcraft Tavern)", url: "https://www.warcrafttavern.com/forever/guides/leatherworking-leveling/" },
];
