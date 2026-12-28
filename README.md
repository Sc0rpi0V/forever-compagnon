# Forever Compagnon

App Mac perso pour WoW Forever, centrée sur **Ddjok Scorp** (chasseur elfe de la nuit, dépeçage + travail du cuir).
Reprend l'esprit du dashboard « Forever » de MerciClaude, en application autonome (même stack qu'Albion Meta).

- **Accueil** : prochaines étapes (métier bloqué, étape de craft, zone, palier d'équipement, sacs pleins, or…), niveau / XP / repos, or, rythme et date estimée du 60.
- **Progression** : courbes niveau, or et métiers, niveaux gagnés, réputations.
- **Équipement** : porté, crafts de travail du cuir qui améliorent, paliers de 5 niveaux JcE (Timesaver) / JcJ (foreverwow.gg), fin de jeu.
- **Métiers** : rang réel, étape du guide Wowhead 1-300 en cours, matières manquantes (sacs + banque), recettes orange/jaunes/vertes, zone de dépeçage selon ta compétence.
- **Farm & or** : or par tranche de niveau, leveling, lieux du palier, quêtes en cours.
- **Héritage**, **Mises à jour** (flux Blizzard), **Guides**, **Réglages** (perso suivi, dossier du jeu, addon).

## Données du personnage

| Source | Contenu | Fraîcheur |
|---|---|---|
| Addon `ForeverCompagnon` (dans `addon/`) | niveau, XP, repos, or, zone, métiers, recettes, sacs, banque, quêtes, réputations, historique | à chaque `/reload` ou déconnexion (WoW n'écrit les SavedVariables qu'à ce moment), relu en 5 s |
| `armorywowforever.com` | équipement, stats, talents | à la déconnexion, souvent avec du retard |
| NaowhForever (SavedVariables) | niveau + or | repli tant que l'addon n'a rien écrit |

L'addon ne fait que lire le personnage. En jeu : `/fc`. Ouvrir une fois le travail du cuir (recettes) et la banque (contenu).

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
