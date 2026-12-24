# Cheval

Discord bot that loops through the voice channels `Obstacle #1` to `Obstacle #8` of the server, stays a few seconds in each one, then moves on to the next.

The targets are hard-coded in `src/targets.ts`: the `TARGET_CHANNELS` list holds the 8 exact names, and no other voice channel is visited.

Cheval only ever works inside one category, the obstacle category (`OBSTACLE_CATEGORY_ID` in `src/targets.ts`, `vocaux agents`, ID `1585568349780189214`), and never anywhere else:

- It only visits `Obstacle #N` channels whose parent is that category; a same-name channel in another category is ignored.
- It only creates channels inside that category (`parent: OBSTACLE_CATEGORY_ID`). If the category does not exist, nothing is created and the failure is logged.
- It only deletes owned channels whose parent is still that category; an owned channel that moved out of it is left untouched and forgotten.

The obstacle channels are managed by the bot itself (`src/obstacles.ts`):

- When the active window starts (09:00), any missing `Obstacle #1` to `Obstacle #8` voice channel is created in the obstacle category, and the IDs of the created channels are recorded in the state file (`ownedChannels`).
- When the window ends (midnight, or at boot while inactive), Cheval deletes those recorded channels and only those: the state file lists IDs of channels Cheval created, so an `Obstacle #N` created by hand or by another bot is reused but never deleted.
- Because ownership is stored in the state file, mount a volume and set `STATS_FILE` on Railway: a lost state file means the bot no longer knows which obstacle channels are its own (it will create nothing new while the channels exist, and delete nothing).

The bot is only active from **09:00 to 00:00 (Paris time)**; outside of that window it leaves voice, stops hopping and pauses the horse profile sync, then resumes on its own at 09:00. The window lives in `src/schedule.ts` (`ACTIVE_START_HOUR`, `ACTIVE_END_HOUR`).

## Stats and horse

- Every jump (successful connection to a target channel) increments a `jumps` counter in `data/stats.json` (or `STATS_FILE`).
- `/stats` slash command: returns the total number of jumps since the start, plus the last applied winner.
- The bot renames itself and takes the avatar of the latest winner of the [Tierce du Royaume](https://royaume-games.camilledugas.me/games/tierce): the race is read from the website, the portrait `.../portraits/<slug>.svg` is rendered as a 512x512 square PNG, then `setAvatar` + `setUsername` are only called when the winner changes or when `AVATAR_VERSION` (in `src/horse.ts`) is bumped so an avatar already uploaded gets rendered again.
- The source portrait is 32x20 (a rectangle): to get the square, the crop keeps the whole image with a 15% margin. The top margin is filled with the top color of the portrait (the sky), the bottom margin with the bottom color (the ground), and each row is stretched to the left and right borders, so the PNG has no transparent pixel at all.

## Environment variables

- `DISCORD_TOKEN` (required): bot token.
- `GUILD_ID` (optional): target guild, defaults to `1095123126746099834` (LE ROYAUME).
- `STAY_SECONDS` (optional, default `2`): time spent in each channel.
- `GAP_SECONDS` (optional, default `1`): pause between two channels.
- `STATS_FILE` (optional, default `data/stats.json`): state file (jump counter, applied horse, owned obstacle channel IDs).
- `HORSE_SYNC_MINUTES` (optional, default `10`): interval for checking the latest Tierce winner, `0` to disable.

The Railway filesystem is ephemeral: mount a volume (e.g. `/data`) and set `STATS_FILE=/data/stats.json` to keep the counter across redeployments.

## Project layout

- `src/index.ts`: Discord client, voice loop, `/stats` command, horse sync loop.
- `src/schedule.ts`: 09:00–00:00 (Paris) active window check and time until next activation.
- `src/targets.ts`: hard-coded target channel list and selection.
- `src/obstacles.ts`: creation and end-of-day deletion of the obstacle channels created by the bot.
- `src/tierce.ts`: scraping of the latest Tierce winner.
- `src/horse.ts`: avatar crop/render and bot profile update.
- `src/store.ts`: state file persistence.
- `test/`: `node:test` tests, one file per module.

## Run

```sh
npm install
npm test
npm run typecheck
npm run build
DISCORD_TOKEN=... npm start
```

`npm run build` compiles the TypeScript sources to `dist/` and `npm start` runs `dist/src/index.js`.

## Deploy on Railway

Zero configuration: Railway (Railpack) installs dependencies, runs `npm run build` because the script exists, then `npm start`. Leave the dashboard Start Command empty and keep only the environment variables above. `npm start` does not build on purpose, so the bot still boots if devDependencies (and `tsc`) are pruned from the runtime image.
