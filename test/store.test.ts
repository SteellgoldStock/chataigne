import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { readStats, writeStats, bumpJumps, setHorse, setOwnedChannels } from '../src/store.js';

const tmpFile = (): string => join(mkdtempSync(join(tmpdir(), 'cheval-')), 'nested', 'stats.json');

test('empty state when the file does not exist yet', () => {
  assert.deepEqual(readStats(tmpFile()), { jumps: 0, horse: null, ownedChannels: [] });
});

test('bumpJumps increments and persists to disk', () => {
  const file = tmpFile();
  bumpJumps(file);
  const stats = bumpJumps(file);
  assert.equal(stats.jumps, 2);
  assert.equal(readStats(file).jumps, 2);
});

test('setHorse keeps the jump counter', () => {
  const file = tmpFile();
  bumpJumps(file, 5);
  setHorse(file, { slug: 'sesame', name: 'Sésame', raceNumber: 4 });
  const stats = readStats(file);
  assert.equal(stats.jumps, 5);
  assert.deepEqual(stats.horse, { slug: 'sesame', name: 'Sésame', raceNumber: 4 });
});

test('corrupted file: falls back to an empty state', () => {
  const file = tmpFile();
  writeStats(file, { jumps: 1, horse: null, ownedChannels: [] });
  writeFileSync(file, '{oops');
  assert.deepEqual(readStats(file), { jumps: 0, horse: null, ownedChannels: [] });
});

test('setOwnedChannels persists the IDs and keeps the rest of the state', () => {
  const file = tmpFile();
  bumpJumps(file, 2);
  setHorse(file, { slug: 'sesame', name: 'Sésame', raceNumber: 4 });
  setOwnedChannels(file, ['10', '11', '10']);
  const stats = readStats(file);
  assert.equal(stats.jumps, 2);
  assert.deepEqual(stats.ownedChannels, ['10', '11']);
  assert.equal(stats.horse?.slug, 'sesame');
  setOwnedChannels(file, []);
  assert.deepEqual(readStats(file).ownedChannels, []);
});

test('ownedChannels defaults to an empty list when absent from an older state file', () => {
  const file = tmpFile();
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ jumps: 4, horse: null }));
  assert.deepEqual(readStats(file), { jumps: 4, horse: null, ownedChannels: [] });
});
