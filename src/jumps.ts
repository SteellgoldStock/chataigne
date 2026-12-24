/**
 * Jump cadence helpers.
 *
 * A jump is one successful connection to an `Obstacle #N` channel: the bot joins,
 * stays `STAY_SECONDS`, leaves, then waits `GAP_SECONDS` before the next channel.
 * Connecting itself (gateway voice state update, voice handshake and the channel
 * fetch at the start of each round) adds a bit of time on top of those two values.
 */
export const DEFAULT_STAY_SECONDS = 2;
export const DEFAULT_GAP_SECONDS = 1;
/** Estimated time spent connecting to a channel, on top of the stay and the gap. */
export const CONNECT_OVERHEAD_SECONDS = 1;

/**
 * Duration of the first deployment of the horse, before the jump counter was kept
 * anywhere: 23/12/2026 17:29 UTC to 24/12/2026, 28 h 59 min.
 */
export const FIRST_RUN_SECONDS = 28 * 3600 + 59 * 60;

/** Estimated duration of a single jump, in seconds. */
export function secondsPerJump(
  staySeconds: number = DEFAULT_STAY_SECONDS,
  gapSeconds: number = DEFAULT_GAP_SECONDS,
  connectSeconds: number = CONNECT_OVERHEAD_SECONDS,
): number {
  const total = staySeconds + gapSeconds + connectSeconds;
  return Number.isFinite(total) && total > 0
    ? total
    : DEFAULT_STAY_SECONDS + DEFAULT_GAP_SECONDS + CONNECT_OVERHEAD_SECONDS;
}

/** Number of jumps covered by `spanSeconds` at the given cadence. */
export function estimateJumps(spanSeconds: number, perJumpSeconds: number = secondsPerJump()): number {
  if (!Number.isFinite(spanSeconds) || spanSeconds <= 0) return 0;
  if (!Number.isFinite(perJumpSeconds) || perJumpSeconds <= 0) return 0;
  return Math.round(spanSeconds / perJumpSeconds);
}

/**
 * Jumps the horse made before its counter was persisted, used as the starting value
 * of the state file so `/stats` shows the real total: 104 340 s / 4 s = 26 085 jumps
 * with STAY_SECONDS=2, GAP_SECONDS=1 and the 1 s connection estimate.
 */
export const DEFAULT_JUMPS_SEED = estimateJumps(FIRST_RUN_SECONDS);

/** Minimal environment shape needed to read the starting value. */
export type SeedEnv = {
  JUMPS_SEED?: string;
};

/** Starting value of the jump counter: `JUMPS_SEED` when set (0 disables it), else DEFAULT_JUMPS_SEED. */
export function resolveJumpsSeed(env: SeedEnv = process.env): number {
  const raw = env.JUMPS_SEED?.trim();
  if (!raw) return DEFAULT_JUMPS_SEED;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return DEFAULT_JUMPS_SEED;
  return Math.trunc(value);
}
