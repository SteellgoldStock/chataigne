import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const DEFAULT_STATS_FILE = 'data/stats.json';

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
