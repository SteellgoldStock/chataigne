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

/** Persisted state: voice channel jump counter, applied horse profile, owned obstacle channels. */
export interface Stats {
  jumps: number;
  horse: Horse | null;
  /** IDs of the obstacle channels Cheval created itself: the only channels it deletes. */
  ownedChannels: string[];
}

/**
 * Reads the state file (jump counter + applied horse).
 * Missing or unreadable file: empty state, the bot must never crash for that.
 */
export function readStats(file: string): Stats {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as
      | { jumps?: unknown; horse?: unknown; ownedChannels?: unknown }
      | null;
    const jumps = typeof raw?.jumps === 'number' && Number.isFinite(raw.jumps) ? Math.max(0, Math.trunc(raw.jumps)) : 0;
    const horse = raw?.horse && typeof raw.horse === 'object' ? (raw.horse as Horse) : null;
    const ownedChannels = Array.isArray(raw?.ownedChannels)
      ? raw.ownedChannels.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    return { jumps, horse, ownedChannels };
  } catch (err) {
    const error = err as NodeJS.ErrnoException;
    if (error.code !== 'ENOENT') console.warn(`unreadable stats (${file}): ${error.message}`);
    return { jumps: 0, horse: null, ownedChannels: [] };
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

/** Replaces the owned obstacle channel IDs; skips the write when nothing changed. */
export function setOwnedChannels(file: string, ids: readonly string[]): Stats {
  const stats = readStats(file);
  const next = [...new Set(ids)];
  if (stats.ownedChannels.length === next.length && stats.ownedChannels.every((id, i) => id === next[i])) {
    return stats;
  }
  stats.ownedChannels = next;
  return writeStats(file, stats);
}

export function setHorse(file: string, horse: Horse): Stats {
  const stats = readStats(file);
  stats.horse = horse;
  return writeStats(file, stats);
}
