import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const DEFAULT_STATS_FILE = 'data/stats.json';

/** File name used inside a mounted volume. */
const VOLUME_STATE_FILE = 'stats.json';

/** Minimal environment shape needed to locate the state file. */
export type StatsEnv = {
  STATS_FILE?: string;
  RAILWAY_VOLUME_MOUNT_PATH?: string;
};

/**
 * Picks the state file:
 * 1. STATS_FILE when set (explicit choice, always wins),
 * 2. stats.json inside the mounted volume when the host exposes RAILWAY_VOLUME_MOUNT_PATH (Railway does),
 * 3. DEFAULT_STATS_FILE otherwise, which lives in the ephemeral container filesystem.
 */
export function resolveStatsFile(env: StatsEnv = process.env): string {
  const explicit = env.STATS_FILE?.trim();
  if (explicit) return explicit;
  const mount = env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (mount) return join(mount, VOLUME_STATE_FILE);
  return DEFAULT_STATS_FILE;
}

/** True when the state file sits inside the mounted volume, so it survives a redeploy. */
export function isPersistentStatsFile(file: string, env: StatsEnv = process.env): boolean {
  const mount = env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (!mount) return false;
  const target = resolve(file);
  const root = resolve(mount);
  return target === root || target.startsWith(`${root}/`);
}

/** Horse profile applied to the bot account (last Tierce winner). */
export interface Horse {
  slug: string;
  name: string;
  raceNumber: number | null;
  /** Version of the avatar renderer used for the last upload (see AVATAR_VERSION). */
  avatarVersion?: number;
}

/** Persisted state: voice channel jump counter + applied horse profile. */
export interface Stats {
  jumps: number;
  horse: Horse | null;
}

/**
 * Reads the state file (jump counter + applied horse).
 * Missing or unreadable file: empty state, the bot must never crash for that.
 */
export function readStats(file: string): Stats {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { jumps?: unknown; horse?: unknown } | null;
    const jumps = typeof raw?.jumps === 'number' && Number.isFinite(raw.jumps) ? Math.max(0, Math.trunc(raw.jumps)) : 0;
    const horse = raw?.horse && typeof raw.horse === 'object' ? (raw.horse as Horse) : null;
    return { jumps, horse };
  } catch (err) {
    const error = err as NodeJS.ErrnoException;
    if (error.code !== 'ENOENT') console.warn(`unreadable stats (${file}): ${error.message}`);
    return { jumps: 0, horse: null };
  }
}

/** Atomic write (temp file + rename) so the state file is never left half-written. */
export function writeStats(file: string, stats: Stats): Stats {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(stats, null, 2)}\n`);
  renameSync(tmp, file);
  return stats;
}

/**
 * Creates the state file with `seed` jumps when it does not exist yet, so a fresh
 * deploy starts from the jumps that were never counted instead of zero.
 * Does nothing when the file is already there: the seed is applied only once.
 */
export function ensureStats(file: string, seed: number): Stats {
  if (existsSync(file)) return readStats(file);
  const jumps = Number.isFinite(seed) ? Math.max(0, Math.trunc(seed)) : 0;
  return writeStats(file, { jumps, horse: null });
}

/** Adds delta (default 1) to the voice channel jump counter. */
export function bumpJumps(file: string, delta = 1): Stats {
  const stats = readStats(file);
  stats.jumps += delta;
  return writeStats(file, stats);
}

export function setHorse(file: string, horse: Horse): Stats {
  const stats = readStats(file);
  stats.horse = horse;
  return writeStats(file, stats);
}
