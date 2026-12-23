# Cheval

Bot qui rejoint en boucle les salons vocaux `Obstacle #1` a `Obstacle #8` du serveur, y reste quelques secondes, puis passe au suivant.

La cible est en dur dans `src/targets.js` : la liste `TARGET_CHANNELS` contient les 8 noms exacts, et aucun autre salon vocal n'est visite.

## Variables

- `DISCORD_TOKEN` (obligatoire) : token du bot.
- `GUILD_ID` (optionnel) : serveur cible, `1095123126746099834` par defaut (LE ROYAUME).
- `STAY_SECONDS` (optionnel, defaut `2`) : temps passe dans chaque salon.
- `GAP_SECONDS` (optionnel, defaut `1`) : pause entre deux salons.

## Lancer

```sh
npm install
npm test
DISCORD_TOKEN=... npm start
```
