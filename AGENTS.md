# AGENTS.md

Guidelines for agents working on this repository.

## Project

Cheval is a small Discord bot (Node.js, ESM, TypeScript) that joins the `Obstacle #1` to `Obstacle #8` voice channels in a loop, counts its jumps, exposes `/stats` and mirrors the latest Tierce du Royaume winner as its username and avatar. The README describes runtime behaviour and environment variables.

## Commands

- `npm install`: install dependencies.
- `npm test`: run the test suite (`node:test` via `tsx`, files `test/*.test.ts`).
- `npm run typecheck`: strict TypeScript check, no emit.
- `npm run build`: compile to `dist/`.
- `npm start`: run the compiled bot from `dist/` (requires `DISCORD_TOKEN` and a prior `npm run build`).

Always run `npm test` and `npm run typecheck` before pushing. `npm start` needs a real bot token, so use tests with stubbed inputs instead.

`start` never builds: Railway runs `npm run build` as its build step and may prune devDependencies (including `tsc`) from the runtime image, so a `prestart` build would crash at boot.

## Layout

- `src/index.ts`: Discord wiring only (client, voice loop, slash command, sync loop, obstacle setup/cleanup calls). Keep business logic out of it so it stays testable.
- `src/schedule.ts`: 09:00–00:00 Paris active window (pure date helpers, no side effects).
- `src/targets.ts`: target channel list, obstacle category ID (`OBSTACLE_CATEGORY_ID`) and channel selection.
- `src/obstacles.ts`: creates the missing `Obstacle #N` voice channels inside the obstacle category at 09:00 and deletes only the ones recorded as owned in the state file at midnight, again only while they sit in that category (pure planning helpers + thin guild interface, stubbed in tests). Cheval never creates, visits or deletes anything outside `OBSTACLE_CATEGORY_ID`.
- `src/tierce.ts`: fetching and parsing the Tierce website.
- `src/horse.ts`: SVG crop, PNG rendering, profile sync.
- `src/store.ts`: atomic JSON state file persistence.
- `test/*.test.ts`: one test file per source module.

## Conventions

- Repository files (code, comments, identifiers, logs, docs, tests) are written in English. User-facing Discord text (slash command names/descriptions, `/stats` replies) stays in French, since the server is French-speaking.
- TypeScript is strict. Avoid `any`; model the minimal shapes modules need (interfaces such as `ChannelLike`, `FetchImpl`, `HorseClient`) so tests can pass plain stubs without pulling discord.js mocks.
- ESM only: relative imports keep the `.js` extension even from `.ts` files (NodeNext resolution).
- Do not add a dependency unless it is clearly needed; prefer Node built-ins (`node:test`, `node:fs`, `fetch`).
- Never make network or Discord calls in tests: inject `fetchImpl`, stub the client and use temporary directories (`mkdtempSync(join(tmpdir(), ...))`).
- The state file must never crash the bot: missing or corrupted data falls back to an empty state.
- Avatar rendering must stay deterministic and fully opaque: `squareSvg` keeps the whole portrait and derives the sky/ground colors from the SVG itself, so every horse variant works without hard-coded colors. The rendered square must never contain a transparent pixel (Discord crops avatars as a circle); bump `AVATAR_VERSION` in `src/horse.ts` whenever the rendering changes so the bot re-uploads the avatar of the current winner once after a deploy.

## Working on changes

- Branch from `main` with a descriptive name (`feat/...`, `fix/...`, `chore/...`) and open a pull request, unless asked to push to `main`.
- Keep commits focused and write imperative messages (`feat: ...`, `fix: ...`).
- When behaviour changes, update `README.md` and the affected tests in the same pull request.
- Never commit `DISCORD_TOKEN`, the `data/` state files or the `dist/` build output.
