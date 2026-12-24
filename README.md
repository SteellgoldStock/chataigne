# Cheval

Bot qui rejoint en boucle les salons vocaux `Obstacle #1` a `Obstacle #8` du serveur, y reste quelques secondes, puis passe au suivant.

La cible est en dur dans `src/targets.js` : la liste `TARGET_CHANNELS` contient les 8 noms exacts, et aucun autre salon vocal n'est visite.

## Statisques et cheval

- Chaque saut (connexion reussie dans un salon cible) incremente un compteur `jumps` dans `data/stats.json` (ou `STATS_FILE`).
- Commande slash `/stats` : renvoie le nombre total de sauts depuis le debut, plus le dernier gagnant applique.
- Le bot se renomme et prend l'avatar du dernier gagnant du [Tierce du Royaume](https://royaume-games.camilledugas.me/games/tierce) : course lue sur le site, portrait `.../portraits/<slug>.svg` rendu en PNG carre 512x512, puis `setAvatar` + `setUsername` uniquement quand le gagnant change.
- Le portrait source fait 32x20 (rectangle) : pour le carre, le cadrage garde l'image entiere avec 15% de marge, et les marges sont remplies avec la couleur du haut du portrait (le ciel) en haut et la couleur du bas (le sol) en bas, comme sur la maitresse Figma.

## Variables

- `DISCORD_TOKEN` (obligatoire) : token du bot.
- `GUILD_ID` (optionnel) : serveur cible, `1095123126746099834` par defaut (LE ROYAUME).
- `STAY_SECONDS` (optionnel, defaut `2`) : temps passe dans chaque salon.
- `GAP_SECONDS` (optionnel, defaut `1`) : pause entre deux salons.
- `STATS_FILE` (optionnel, defaut `data/stats.json`) : fichier d'etat (compteur de sauts + cheval applique).
- `HORSE_SYNC_MINUTES` (optionnel, defaut `10`) : intervalle de verification du dernier gagnant du Tierce, `0` pour desactiver.

Le systeme de fichiers de Railway est ephemere : monter un volume (ex: `/data`) et mettre `STATS_FILE=/data/stats.json` pour conserver le compteur entre les redeploiements.

## Lancer

```sh
npm install
npm test
DISCORD_TOKEN=... npm start
```
