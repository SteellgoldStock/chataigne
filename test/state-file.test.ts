import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeStats } from '../src/store.js';
import { DEFAULT_STATS_FILE, ensureStats, isPersistentStatsFile, readStats, resolveStatsFile } from '../src/store.js';

test('resolveStatsFile: falls back to the default file when nothing is set', () => {
  assert.equal(resolveStatsFile({}), DEFAULT_STATS_FILE);
});

test('resolveStatsFile: uses stats.json inside the mounted Railway volume', () => {
  assert.equal(resolveStatsFile({ RAILWAY_VOLUME_MOUNT_PATH: '/data' }), '/data/stats.json');
});

test('resolveStatsFile: STATS_FILE wins over the volume mount path', () => {
  assert.equal(
    resolveStatsFile({ RAILWAY_VOLUME_MOUNT_PATH: '/data', STATS_FILE: '/data/state.json' }),
    '/data/state.json',
  );
  assert.equal(resolveStatsFile({ RAILWAY_VOLUME_MOUNT_PATH: '/data', STATS_FILE: 'data/stats.json' }), 'data/stats.json');
});

test('resolveStatsFile: blank values are ignored', () => {
  assert.equal(resolveStatsFile({ STATS_FILE: '  ', RAILWAY_VOLUME_MOUNT_PATH: ' ' }), DEFAULT_STATS_FILE);
});

test('isPersistentStatsFile: true only inside the mounted volume', () => {
  const env = { RAILWAY_VOLUME_MOUNT_PATH: '/data' };
  assert.equal(isPersistentStatsFile('/data/stats.json', env), true);
  assert.equal(isPersistentStatsFile('/data/nested/stats.json', env), true);
  assert.equal(isPersistentStatsFile('data/stats.json', env), false);
  assert.equal(isPersistentStatsFile('/database/stats.json', env), false);
});

test('isPersistentStatsFile: false without a mounted volume', () => {
  assert.equal(isPersistentStatsFile('/data/stats.json', {}), false);
  assert.equal(isPersistentStatsFile(DEFAULT_STATS_FILE, {}), false);
});

test('ensureStats: creates the state file with the seed when it is missing', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  assert.equal(ensureStats(file, 26085).jumps, 26085);
  assert.equal(readStats(file).jumps, 26085);
});

test('ensureStats: never reseeds an existing counter', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  ensureStats(file, 26085);
  writeStats(file, { jumps: 26100, horse: null });
  assert.equal(ensureStats(file, 26085).jumps, 26100);
  assert.equal(readStats(file).jumps, 26100);
});

test('ensureStats: ignores a negative or invalid seed', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  assert.equal(ensureStats(file, -10).jumps, 0);
});
