# Forever Compagnon

App Mac perso pour WoW Forever, centrée sur **Ddjok Scorp** (chasseur elfe de la nuit, dépeçage + travail du cuir).
Reprend l'esprit du dashboard « Forever » de MerciClaude, en application autonome (même stack qu'Albion Meta).

- **Accueil** : prochaines étapes (métier bloqué, étape de craft, zone, palier d'équipement, sacs pleins, or…), niveau / XP / repos, or, rythme et date estimée du 60.
- **En direct** (+ barre en haut de chaque page) : quand WoW Forever tourne, XP/h, or et butin par heure (valorisé aux prix HV), mobs tués, quêtes, points de métier, niveau et XP en direct, temps avant le niveau suivant. Rafraîchi toutes les 3 s.
- **Rentabilité** : le classeur `calculateur_rentabilite_wow_forever.xlsx` en mieux. Mêmes formules (crafts possibles, cuirs restants, vente, fil, autres coûts, total après craft, écart vs vente directe), préremplies avec le stock (sacs + banque), les prix de l'HV Forever et les recettes (composants exacts lus par l'addon, sinon Wowhead). Tout est modifiable, enregistré dans `profit.json`.
- **Progression** : courbes niveau, or et métiers, niveaux gagnés, réputations.
- **Équipement** : porté, crafts de travail du cuir qui améliorent, paliers de 5 niveaux JcE (Timesaver) / JcJ (foreverwow.gg), fin de jeu.
- **Métiers** : plan de montée le moins cher jusqu'au plafond du rang (recettes apprises + celles du maître et des marchands, coût aux prix HV du jour, nombre de crafts espéré selon la chance de point), recettes qui font monter à ton rang avec leur couleur calculée (règle vérifiée 67/67 sur les couleurs lues en jeu), rang réel, étape du guide Wowhead 1-300 en cours, matières manquantes (sacs + banque), recettes orange/jaunes/vertes, zone de dépeçage selon ta compétence.
- **Farm & or** : or par tranche de niveau, leveling, lieux du palier, quêtes en cours.
- **Héritage**, **Mises à jour** (flux Blizzard), **Guides**, **Réglages** (perso suivi, dossier du jeu, addon).

## Données du personnage

| Source | Contenu | Fraîcheur |
|---|---|---|
| Addon `ForeverCompagnon` (dans `addon/`) | niveau, XP, repos, or, zone, métiers, recettes, sacs, banque, quêtes, réputations, historique | à chaque `/reload` ou déconnexion (WoW n'écrit les SavedVariables qu'à ce moment), relu en 5 s |
| `armorywowforever.com` | équipement, stats, talents | à la déconnexion, souvent avec du retard |
| NaowhForever (SavedVariables) | niveau + or | repli tant que l'addon n'a rien écrit |
| `Logs/WoWChatLog.txt` (activé par l'addon) | XP, butin, or ramassé, points de métier, quêtes, crafts | **en direct**, écrit par WoW au fil de l'eau |
| Processus `World of Warcraft` (`ps`) | jeu lancé ou non, début de session | en direct |
| [wago.tools](https://wago.tools/) (tables DB2 du client `wowf`, frFR) | 19 470 objets (nom, niveau, qualité, prix d'achat et de vente marchand), 2 513 recettes (seuils de couleur, composants, objet créé) | téléchargées une fois par build (`DATA_DIR/wago/<build>.json`), vérifié le 01/01/2027 sur le build 1.60.1.71619 |
| `NaowhForever_AuctionData/Prices.lua` + scans `ahPrices` | prix HV Forever (plus bas, médiane, nb d'annonces) | mis à jour chaque soir par NaowhForever, ou à ton scan |

L'addon ne fait que lire le personnage. En jeu : `/fc`, `/fc live on|off` (journal de discussion). Ouvrir une fois le travail du cuir (recettes) et la banque (contenu).

Direct : WoW n'écrit les SavedVariables qu'au `/reload` / à la déconnexion. L'app part donc de la dernière sauvegarde et y ajoute les événements du journal de discussion, analysés avec les textes localisés que l'addon exporte (repli FR/EN intégré). Achats, ventes, équipement et sacs ne passent pas par le journal : ils se mettent à jour au prochain `/reload`. Le journal contient aussi les conversations ; l'app n'en lit que les messages de jeu et n'enregistre rien.

Sources de guide : Wowhead Forever FR (infobulles, guide de métier), Timesaver, foreverwow.gg, RankedBoost (dépeçage, or), classicwowforever.com (messages Blizzard). Tout est mis en cache dans SQLite : l'app reste utilisable hors ligne.

## Lancer

```bash
npm install
npm run dev        # version web, http://localhost:3007
npm run app        # version Mac sans empaqueter
npm run app:build  # app Mac -> dist/mac-arm64/Forever Compagnon.app + dist/*.dmg
ditto "dist/mac-arm64/Forever Compagnon.app" "/Applications/Forever Compagnon.app"
```

Données de l'app Mac : `~/Library/Application Support/Forever Compagnon/` (`forever.db`, `config.json`). En web : `data/`.
Au lancement, l'app met à jour l'addon s'il est déjà installé dans `Interface/AddOns`.
Icône : `build/icon.html`, rendue avec `npm run icon`.
