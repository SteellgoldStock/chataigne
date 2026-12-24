import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATS_FILE, isPersistentStatsFile, resolveStatsFile } from '../src/store.js';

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
