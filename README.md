# Cheval

Discord bot that loops through the voice channels `Obstacle #1` to `Obstacle #8` of the server, stays a few seconds in each one, then moves on to the next.

The targets are hard-coded in `src/targets.ts`: the `TARGET_CHANNELS` list holds the 8 exact names, and no other voice channel is visited.

The bot is only active from **09:00 to 00:00 (Paris time)**; outside of that window it leaves voice, stops hopping and pauses the horse profile sync, then resumes on its own at 09:00. The window lives in `src/schedule.ts` (`ACTIVE_START_HOUR`, `ACTIVE_END_HOUR`).

## Stats and horse

- Every jump (successful connection to a target channel) increments a `jumps` counter in the state file (`stats.json` in the mounted volume, or `STATS_FILE`).
- `/stats` slash command: returns the total number of jumps since the start, plus the last applied winner.
- The counter starts from `JUMPS_SEED` (26 085 by default) instead of 0 when the state file is missing, so the total includes the jumps made before the counter was persisted. The default comes from the first run (28 h 59 min, from 23/12 17:29 UTC) at the loop cadence: `STAY_SECONDS + GAP_SECONDS + 1 s` of connection per jump, i.e. 4 s per jump in `src/jumps.ts`.
- The bot renames itself and takes the avatar of the latest winner of the [Tierce du Royaume](https://royaume-games.camilledugas.me/games/tierce): the race is read from the website, the portrait `.../portraits/<slug>.svg` is rendered as a 512x512 square PNG, then `setAvatar` + `setUsername` are only called when the winner changes or when `AVATAR_VERSION` (in `src/horse.ts`) is bumped so an avatar already uploaded gets rendered again.
- The source portrait is 32x20 (a rectangle): to get the square, the crop keeps the whole image with a 15% margin. The top margin is filled with the top color of the portrait (the sky), the bottom margin with the bottom color (the ground), and each row is stretched to the left and right borders, so the PNG has no transparent pixel at all.

## Environment variables

- `DISCORD_TOKEN` (required): bot token.
- `GUILD_ID` (optional): target guild, defaults to `1095123126746099834` (LE ROYAUME).
- `STAY_SECONDS` (optional, default `2`): time spent in each channel.
- `GAP_SECONDS` (optional, default `1`): pause between two channels.
- `STATS_FILE` (optional): state file (jump counter + applied horse). When unset, the bot uses `stats.json` inside the mounted volume if the host exposes `RAILWAY_VOLUME_MOUNT_PATH`, otherwise `data/stats.json`.
- `JUMPS_SEED` (optional, default `26085`): starting value of the jump counter when the state file is created, `0` to start from zero. Ignored once the state file exists.
- `HORSE_SYNC_MINUTES` (optional, default `10`): interval for checking the latest Tierce winner, `0` to disable.

The Railway filesystem is ephemeral: mount a volume (e.g. `/data`) to keep the counter across redeployments. Railway sets `RAILWAY_VOLUME_MOUNT_PATH` to the mount path of the attached volume, so the bot picks `/data/stats.json` on its own and `STATS_FILE` is only needed to point at another file. The startup log prints the state file in use and whether it sits on a volume. Without a volume, stats restart from zero on every deploy.

## Project layout

- `src/index.ts`: Discord client, voice loop, `/stats` command, horse sync loop.
- `src/schedule.ts`: 09:00–00:00 (Paris) active window check and time until next activation.
- `src/jumps.ts`: jump cadence and starting value of the counter (`JUMPS_SEED`).
- `src/targets.ts`: hard-coded target channel list and selection.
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
