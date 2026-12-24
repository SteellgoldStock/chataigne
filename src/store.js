import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const DEFAULT_STATS_FILE = 'data/stats.json';

/**
 * Lit le fichier d'etat (compteur de sauts + cheval applique).
 * Fichier absent ou illisible : etat vide, le bot ne doit jamais planter pour ca.
 */
export function readStats(file) {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const jumps = Number.isFinite(raw?.jumps) ? Math.max(0, Math.trunc(raw.jumps)) : 0;
    const horse = raw?.horse && typeof raw.horse === 'object' ? raw.horse : null;
    return { jumps, horse };
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`stats illisibles (${file}): ${err.message}`);
    return { jumps: 0, horse: null };
  }
}

/** Ecriture atomique (fichier temporaire + rename) pour ne pas corrompre l'etat. */
export function writeStats(file, stats) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(stats, null, 2)}\n`);
  renameSync(tmp, file);
  return stats;
}

/** +1 (ou delta) au compteur de sauts de salon. */
export function bumpJumps(file, delta = 1) {
  const stats = readStats(file);
  stats.jumps += delta;
  return writeStats(file, stats);
}

export function setHorse(file, horse) {
  const stats = readStats(file);
  stats.horse = horse;
  return writeStats(file, stats);
}

