import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readStats, writeStats, bumpJumps, setHorse } from '../src/store.js';

const tmpFile = (): string => join(mkdtempSync(join(tmpdir(), 'cheval-')), 'nested', 'stats.json');

test('empty state when the file does not exist yet', () => {
  assert.deepEqual(readStats(tmpFile()), { jumps: 0, horse: null });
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
  writeStats(file, { jumps: 1, horse: null });
  writeFileSync(file, '{oops');
  assert.deepEqual(readStats(file), { jumps: 0, horse: null });
});
