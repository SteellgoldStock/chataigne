import test from 'node:test';
import assert from 'node:assert/strict';
import { stringify } from 'devalue';
import {
  decodeRaceResponse, extractRaceNumbers, extractRemoteQueryKey, extractWinnerFromPageData,
  fetchLastWinner, pickWinner, portraitUrl, remoteQueryUrl,
} from '../src/tierce.js';
import type { FetchImpl, Race } from '../src/tierce.js';

const base = 'https://royaume-games.camilledugas.me';
const RACE: Race = {
  finished: true,
  number: 4,
  runners: [
    { name: 'Pirouette', slug: 'pirouette', place: 2 },
    { name: 'Sésame', slug: 'sesame', place: 1 },
  ],
};

test('extractRaceNumbers sorts from most recent to oldest', () => {
  const html = '<a href="../games/tierce/races/3">x</a><a href="../games/tierce/races/4">y</a><a href="../games/tierce/races/4">z</a>';
  assert.deepEqual(extractRaceNumbers(html), [4, 3]);
  assert.deepEqual(extractRaceNumbers('nothing'), []);
});

test('extractRemoteQueryKey and remoteQueryUrl', () => {
  const html = '{q:{"m8em7d/getRace/WzRd":{v:{finished:true}}}';
  assert.equal(extractRemoteQueryKey(html), 'm8em7d/getRace/WzRd');
  assert.equal(extractRemoteQueryKey('nothing'), null);
  assert.equal(remoteQueryUrl(base, 'm8em7d/getRace/WzRd'), `${base}/_app/remote/m8em7d/getRace?payload=WzRd`);
  assert.equal(portraitUrl(base, 'sesame'), `${base}/images/tierce/horses/portraits/sesame.svg`);
});

test('decodeRaceResponse reads the devalue transport format', () => {
  const payload = { type: 'result', data: stringify({ _: RACE, q: {} }) };
  assert.equal(decodeRaceResponse(payload).runners?.length, 2);
  assert.throws(() => decodeRaceResponse({ type: 'error', error: { message: 'boom' } }), /boom/);
  assert.throws(() => decodeRaceResponse(null), /unexpected remote response/);
});

test('pickWinner returns the winner, or null when the race is not finished', () => {
  assert.deepEqual(pickWinner(RACE), { raceNumber: 4, name: 'Sésame', slug: 'sesame' });
  assert.equal(pickWinner({ ...RACE, finished: false }), null);
  assert.equal(pickWinner({ finished: true, runners: [] }), null);
});

test('extractWinnerFromPageData reads the HTML when the remote API is unavailable', () => {
  const html = '{q:{"x/y/z":{v:{finished:true,number:4,runners:[{number:9,name:"Sésame",slug:"sesame",owner:{name:"Royaume",playerID:null,avatarURL:null},stats:{power:55},heightCM:177,coatColor:"#2B8CFF",portraitURL:"/images/tierce/horses/portraits/sesame.svg",place:1,finishTime:119.4}]}}}}';
  assert.deepEqual(extractWinnerFromPageData(html), { raceNumber: 4, name: 'Sésame', slug: 'sesame' });
  assert.equal(extractWinnerFromPageData('{finished:false,number:5}'), null);
});

const reply = (body: string, status = 200) => ({ ok: status < 400, status, text: async () => body });

function makeFetch(routes: [string, (url: string) => string][]): FetchImpl {
  return async (input) => {
    const url = String(input);
    for (const [needle, handler] of routes) if (url.includes(needle)) return reply(handler(url));
    return reply('not found', 404);
  };
}

test('fetchLastWinner chains Tierce page, race page then remote API', async () => {
  const fetchImpl = makeFetch([
    [`${base}/games/tierce/races/4`, () => '{q:{"m8em7d/getRace/WzRd":{v:{}}}}'],
    [`${base}/games/tierce`, () => '<a href="../games/tierce/races/4">Revoir la derniere course</a>'],
    ['/_app/remote/m8em7d/getRace?payload=WzRd', () => JSON.stringify({ type: 'result', data: stringify({ _: RACE, q: {} }) })],
  ]);
  assert.deepEqual(await fetchLastWinner({ base, fetchImpl, log: { warn() {} } }), { raceNumber: 4, name: 'Sésame', slug: 'sesame' });
});

test('fetchLastWinner skips an unfinished race and falls back to the HTML', async () => {
  const finishedHtml = '{q:{"x/getRace/t":{v:{finished:true,number:3,runners:[{number:5,name:"Majesté",slug:"majeste",owner:{name:"Royaume"},stats:{power:1},portraitURL:"/p.svg",place:1}]}}}}';
  const fetchImpl = makeFetch([
    [`${base}/games/tierce/races/5`, () => '{q:{"a/getRace/t":{v:{finished:false,number:5,runners:[]}}}'],
    [`${base}/games/tierce/races/3`, () => finishedHtml],
    [`${base}/games/tierce`, () => '<a href="../games/tierce/races/5">prochaine</a><a href="../games/tierce/races/3">derniere</a>'],
    ['/_app/remote/a/getRace?payload=t', () => JSON.stringify({ type: 'result', data: stringify({ _: { finished: false, number: 5, runners: [] }, q: {} }) })],
    ['/_app/remote/', () => JSON.stringify({ type: 'error', error: { message: 'boom' } })],
  ]);
  assert.deepEqual(await fetchLastWinner({ base, fetchImpl, log: { warn() {} } }), { raceNumber: 3, name: 'Majesté', slug: 'majeste' });
});

test('fetchLastWinner fails cleanly when there is no race', async () => {
  const fetchImpl = makeFetch([[`${base}/games/tierce`, () => 'No race scheduled']]);
  await assert.rejects(() => fetchLastWinner({ base, fetchImpl, log: { warn() {} } }), /no race found/);
});
