import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE_END_HOUR, ACTIVE_START_HOUR, isActiveAt, msUntilActive } from '../src/schedule.js';

// Paris is UTC+1 in winter (December), so 09:00 Paris = 08:00 UTC.
const paris = (iso: string): Date => new Date(iso);

test('the active window runs from 09:00 to midnight', () => {
  assert.equal(ACTIVE_START_HOUR, 9);
  assert.equal(ACTIVE_END_HOUR, 24);
});

test('inactive just before 09:00 Paris', () => {
  assert.equal(isActiveAt(paris('2026-12-24T07:59:59Z')), false);
});

test('active at 09:00 Paris sharp', () => {
  assert.equal(isActiveAt(paris('2026-12-24T08:00:00Z')), true);
});

test('active all day and late in the evening', () => {
  assert.equal(isActiveAt(paris('2026-12-24T12:30:00Z')), true);
  assert.equal(isActiveAt(paris('2026-12-24T22:59:59Z')), true); // 23:59:59 Paris
});

test('inactive at midnight Paris sharp', () => {
  assert.equal(isActiveAt(paris('2026-12-24T23:00:00Z')), false);
  assert.equal(isActiveAt(paris('2026-12-24T23:30:00Z')), false);
});

test('active in summer time too (09:00 Paris = 07:00 UTC)', () => {
  assert.equal(isActiveAt(paris('2026-07-01T06:59:59Z')), false);
  assert.equal(isActiveAt(paris('2026-07-01T07:00:00Z')), true);
  assert.equal(isActiveAt(paris('2026-07-01T21:59:59Z')), true); // 23:59:59 Paris
  assert.equal(isActiveAt(paris('2026-07-01T22:00:00Z')), false);
});

test('msUntilActive is 0 while active', () => {
  assert.equal(msUntilActive(paris('2026-12-24T09:00:00Z')), 0);
});

test('msUntilActive counts down to the next 09:00 Paris', () => {
  assert.equal(msUntilActive(paris('2026-12-24T23:00:00Z')), 9 * 3600 * 1000); // midnight -> 09:00
  assert.equal(msUntilActive(paris('2026-12-24T07:59:00Z')), 60 * 1000);
  assert.equal(msUntilActive(paris('2026-12-24T07:59:59.500Z')), 500);
});
