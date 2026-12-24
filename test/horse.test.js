import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stringify } from 'devalue';
import { renderAvatarPng, squareSvg, syncHorseProfile } from '../src/horse.js';
import { readStats } from '../src/store.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 20" width="32" height="20" shape-rendering="crispEdges"><path fill="#8A4314" d="M0 0h32v1h-32z"/></svg>';

test('squareSvg recadre le portrait en carre', () => {
  const out = squareSvg(SVG, 512);
  assert.match(out, /viewBox="-2.5 -8.5 37 37"/);
  assert.match(out, /width="512"/);
  assert.match(out, /height="512"/);
  assert.match(out, /d="M0 0h32v1h-32z"/);
  assert.throws(() => squareSvg('pas un svg'), /SVG invalide/);
});

test('renderAvatarPng produit un PNG carre', () => {
  const png = renderAvatarPng(SVG, 64);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 64);
  assert.equal(png.readUInt32BE(20), 64);
});

test('syncHorseProfile met pseudo et avatar puis memorise le cheval', async () => {
  const statsFile = join(mkdtempSync(join(tmpdir(), 'cheval-')), 'stats.json');
  const base = 'https://example.test';
  const calls = [];
  const client = {
    user: {
      username: 'Cheval',
      async setAvatar(buf) { calls.push(['avatar', buf.length]); },
      async setUsername(name) { this.username = name; calls.push(['username', name]); },
    },
  };
  const race = { finished: true, number: 4, runners: [{ name: 'Sésame', slug: 'sesame', place: 1 }] };
  const fetchImpl = async (url) => {
    const body = url.endsWith('/games/tierce')
      ? '<a href="../games/tierce/races/4">x</a>'
      : url.endsWith('/races/4')
        ? '{q:{"abc1234/getRace/tok":{v:{}}}'
        : url.includes('/_app/remote/')
          ? JSON.stringify({ type: 'result', data: stringify({ _: race, q: {} }) })
          : SVG;
    return { ok: true, status: 200, text: async () => body };
  };

  const first = await syncHorseProfile({ client, statsFile, base, fetchImpl, log: { warn() {} } });
  assert.equal(first.changed, true);
  assert.equal(calls[0][0], 'avatar');
  assert.deepEqual(calls[1], ['username', 'Sésame']);
  assert.deepEqual(readStats(statsFile).horse, { slug: 'sesame', name: 'Sésame', raceNumber: 4 });

  calls.length = 0;
  const second = await syncHorseProfile({ client, statsFile, base, fetchImpl, log: { warn() {} } });
  assert.equal(second.changed, false);
  assert.equal(calls.length, 0);
});
