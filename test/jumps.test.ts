import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECT_OVERHEAD_SECONDS,
  DEFAULT_JUMPS_SEED,
  FIRST_RUN_SECONDS,
  estimateJumps,
  resolveJumpsSeed,
  secondsPerJump,
} from '../src/jumps.js';

test('secondsPerJump: stay + gap + connection estimate', () => {
  assert.equal(secondsPerJump(2, 1, 1), 4);
  assert.equal(secondsPerJump(), 2 + 1 + CONNECT_OVERHEAD_SECONDS);
  assert.equal(secondsPerJump(0, 0, 0), 4);
});

test('estimateJumps: one jump every 4 seconds over 28 h 59 min', () => {
  assert.equal(estimateJumps(FIRST_RUN_SECONDS), 26085);
  assert.equal(FIRST_RUN_SECONDS, 28 * 3600 + 59 * 60);
  assert.equal(DEFAULT_JUMPS_SEED, 26085);
});

test('estimateJumps: invalid spans count zero jumps', () => {
  assert.equal(estimateJumps(0), 0);
  assert.equal(estimateJumps(-60), 0);
  assert.equal(estimateJumps(Number.NaN), 0);
  assert.equal(estimateJumps(60, 0), 0);
});

test('resolveJumpsSeed: defaults to the unrecorded jumps, JUMPS_SEED wins', () => {
  assert.equal(resolveJumpsSeed({}), DEFAULT_JUMPS_SEED);
  assert.equal(resolveJumpsSeed({ JUMPS_SEED: '  ' }), DEFAULT_JUMPS_SEED);
  assert.equal(resolveJumpsSeed({ JUMPS_SEED: '12000' }), 12000);
  assert.equal(resolveJumpsSeed({ JUMPS_SEED: '0' }), 0);
  assert.equal(resolveJumpsSeed({ JUMPS_SEED: 'abc' }), DEFAULT_JUMPS_SEED);
  assert.equal(resolveJumpsSeed({ JUMPS_SEED: '-5' }), DEFAULT_JUMPS_SEED);
});
