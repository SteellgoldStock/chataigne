import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify } from 'devalue';
import { Resvg } from '@resvg/resvg-js';
import { AVATAR_VERSION, edgeColors, renderAvatarPng, squareSvg, syncHorseProfile } from '../src/horse.js';
import type { HorseClient } from '../src/horse.js';
import type { FetchImpl } from '../src/tierce.js';
import { readStats, writeStats } from '../src/store.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 20" width="32" height="20" shape-rendering="crispEdges"><path fill="#8A4314" d="M0 0h32v1h-32z"/></svg>';

const SCENE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 20" width="32" height="20" shape-rendering="crispEdges">'
  + '<path fill="#24507F" d="M0 0h32v1h-32zM0 1h32v1h-32zM19 8h1v1h-1z"/>'
  + '<path fill="#8A4314" d="M10 9h4v1h-4z"/>'
  + '<path fill="#2E7A3B" d="M0 19h13v1h-13zM17 19h15v1h-15z"/>'
  + '<path fill="#4FB35F" d="M13 19h4v1h-4z"/>'
  + '</svg>';

test('edgeColors reads the top color and the bottom color', () => {
  assert.deepEqual(edgeColors(SCENE), { sky: '#24507F', ground: '#2E7A3B' });
  assert.deepEqual(edgeColors('<svg></svg>'), { sky: null, ground: null });
});

test('squareSvg crops the portrait into a square', () => {
  const out = squareSvg(SVG, 512);
  assert.match(out, /viewBox="-2.5 -8.5 37 37"/);
  assert.match(out, /width="512"/);
  assert.match(out, /height="512"/);
  assert.match(out, /d="M0 0h32v1h-32z"/);
  assert.throws(() => squareSvg('not an svg'), /invalid SVG/);
});

test('squareSvg stretches the sky on top and the ground at the bottom up to the edges', () => {
  const out = squareSvg(SCENE, 512);
  assert.match(out, /<rect x="-2.5" y="-8.5" width="37" height="8.5" fill="#24507F"\/>/);
  assert.match(out, /<rect x="-2.5" y="20" width="37" height="8.5" fill="#2E7A3B"\/>/);
  // both backdrops are placed before the drawing, so behind the horse
  assert.ok(out.indexOf('fill="#24507F"/>') < out.indexOf('<path'));
});

test('squareSvg stretches every row to the side borders so nothing stays transparent', () => {
  const out = squareSvg(SCENE, 512);
  // row 8 only has a sky pixel at x=19, row 9 only a horse pixel from x=10 to x=14
  assert.match(out, /<rect x="-2.5" y="8" width="21.5" height="1" fill="#24507F"\/>/);
  assert.match(out, /<rect x="20" y="8" width="14.5" height="1" fill="#24507F"\/>/);
  assert.match(out, /<rect x="-2.5" y="9" width="12.5" height="1" fill="#8A4314"\/>/);
  assert.match(out, /<rect x="14" y="9" width="20.5" height="1" fill="#8A4314"\/>/);

  const drawn = new Resvg(squareSvg(SCENE, 64), { fitTo: { mode: 'width', value: 64 } }).render();
  const pixels: Buffer = drawn.pixels;
  assert.equal(pixels.length, 64 * 64 * 4);
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255);
});

test('renderAvatarPng produces a full square PNG', () => {
  const png = renderAvatarPng(SCENE, 64);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 64);
  assert.equal(png.readUInt32BE(20), 64);
});

test('syncHorseProfile sets username and avatar then remembers the horse', async () => {
  const statsFile = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  const base = 'https://example.test';
  const calls: [string, number | string][] = [];
  const client: HorseClient = {
    user: {
      username: 'Cheval',
      async setAvatar(buf: Buffer) { calls.push(['avatar', buf.length]); return undefined; },
      async setUsername(name: string) { if (client.user) client.user.username = name; calls.push(['username', name]); return undefined; },
    },
  };
  const race = { finished: true, number: 4, runners: [{ name: 'Sésame', slug: 'sesame', place: 1 }] };
  const fetchImpl: FetchImpl = async (input) => {
    const url = String(input);
    const body = url.endsWith('/games/tierce')
      ? '<a href="../games/tierce/races/4">x</a>'
      : url.endsWith('/races/4')
        ? '{q:{"abc1234/getRace/tok":{v:{}}}'
        : url.includes('/_app/remote/')
          ? JSON.stringify({ type: 'result', data: stringify({ _: race, q: {} }) })
          : SCENE;
    return { ok: true, status: 200, text: async () => body };
  };

  const first = await syncHorseProfile({ client, statsFile, base, fetchImpl, log: { warn() {} } });
  assert.equal(first.changed, true);
  assert.equal(calls[0][0], 'avatar');
  assert.deepEqual(calls[1], ['username', 'Sésame']);
  assert.deepEqual(readStats(statsFile).horse, { slug: 'sesame', name: 'Sésame', raceNumber: 4, avatarVersion: AVATAR_VERSION });

  calls.length = 0;
  const second = await syncHorseProfile({ client, statsFile, base, fetchImpl, log: { warn() {} } });
  assert.equal(second.changed, false);
  assert.equal(calls.length, 0);
});

test('syncHorseProfile uploads the avatar again when the renderer version changed', async () => {
  const statsFile = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  // state written before avatarVersion existed: same winner, but an old transparent avatar
  writeStats(statsFile, { jumps: 3, horse: { slug: 'sesame', name: 'Sésame', raceNumber: 4 }, ownedChannels: [] });
  const base = 'https://example.test';
  const calls: string[] = [];
  const client: HorseClient = {
    user: {
      username: 'Sésame',
      async setAvatar() { calls.push('avatar'); return undefined; },
      async setUsername() { calls.push('username'); return undefined; },
    },
  };
  const race = { finished: true, number: 4, runners: [{ name: 'Sésame', slug: 'sesame', place: 1 }] };
  const fetchImpl: FetchImpl = async (input) => {
    const url = String(input);
    const body = url.endsWith('/games/tierce')
      ? '<a href="../games/tierce/races/4">x</a>'
      : url.endsWith('/races/4')
        ? '{q:{"abc1234/getRace/tok":{v:{}}}'
        : url.includes('/_app/remote/')
          ? JSON.stringify({ type: 'result', data: stringify({ _: race, q: {} }) })
          : SCENE;
    return { ok: true, status: 200, text: async () => body };
  };

  const result = await syncHorseProfile({ client, statsFile, base, fetchImpl, log: { warn() {} } });
  assert.equal(result.changed, true);
  assert.deepEqual(calls, ['avatar', 'username']);
  assert.equal(readStats(statsFile).horse?.avatarVersion, AVATAR_VERSION);
  assert.equal(readStats(statsFile).jumps, 3);
});
