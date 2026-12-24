import { parse } from 'devalue';

export const TIERCE_BASE_URL = 'https://royaume-games.camilledugas.me';
const TIERCE_PAGE = '/games/tierce';
const FETCH_TIMEOUT_MS = 15_000;

export function racePageUrl(base, number) {
  return `${base}${TIERCE_PAGE}/races/${number}`;
}

export function portraitUrl(base, slug) {
  return `${base}/images/tierce/horses/portraits/${slug}.svg`;
}

/** Numeros de course presents dans une page Tierce, du plus recent au plus ancien. */
export function extractRaceNumbers(html) {
  const numbers = new Set();
  for (const match of String(html).matchAll(/games\/tierce\/races\/(\d+)/g)) numbers.add(Number(match[1]));
  return [...numbers].sort((a, b) => b - a);
}

/** Cle de la fonction distante SvelteKit (ex: 1a2b3c4/getRace/WzRd) embarquee dans la page de course. */
export function extractRemoteQueryKey(html) {
  const match = /"([a-z0-9]+\/getRace\/[A-Za-z0-9_-]+)"/.exec(String(html));
  return match ? match[1] : null;
}

export function remoteQueryUrl(base, key) {
  const cut = key.lastIndexOf('/');
  return `${base}/_app/remote/${key.slice(0, cut)}?payload=${encodeURIComponent(key.slice(cut + 1))}`;
}

/** Decode la reponse { type: 'result', data } du site (format de transport de devalue). */
export function decodeRaceResponse(payload) {
  if (!payload || payload.type !== 'result') {
    throw new Error(`reponse distante inattendue: ${payload?.error?.message ?? payload?.type ?? 'vide'}`);
  }
  const decoded = parse(payload.data, {});
  return decoded && typeof decoded === 'object' && '_' in decoded ? decoded._ : decoded;
}

export function pickWinner(race) {
  if (!race || race.finished === false) return null;
  const winner = (race.runners ?? []).find((runner) => runner?.place === 1);
  if (!winner?.name || !winner?.slug) return null;
  return { raceNumber: race.number ?? null, name: String(winner.name), slug: String(winner.slug) };
}

/** Plan B : les partants sont aussi presents en clair dans le HTML rendu par le serveur. */
export function extractWinnerFromPageData(html) {
  const text = String(html);
  const state = /finished:(true|false),number:(\d+)/.exec(text);
  if (!state || state[1] !== 'true') return null;
  const found = /name:"([^"]+)",slug:"([^"]+)",owner:\{[^}]*\},stats:\{[^}]*\},[^{}]*?portraitURL:"[^"]*",place:1(?:[,}])/.exec(text);
  if (!found) return null;
  return { raceNumber: Number(state[2]), name: found[1], slug: found[2] };
}

export async function fetchText(url, fetchImpl = globalThis.fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Dernier gagnant du Tierce : { raceNumber, name, slug }. */
export async function fetchLastWinner({ base = TIERCE_BASE_URL, fetchImpl = globalThis.fetch, log = console } = {}) {
  const homeHtml = await fetchText(`${base}${TIERCE_PAGE}`, fetchImpl);
  const numbers = extractRaceNumbers(homeHtml);
  if (numbers.length === 0) throw new Error('aucune course trouvee sur la page Tierce');

  for (const number of numbers) {
    const html = await fetchText(racePageUrl(base, number), fetchImpl);
    let winner = null;
    const key = extractRemoteQueryKey(html);
    if (key) {
      try {
        const json = JSON.parse(await fetchText(remoteQueryUrl(base, key), fetchImpl));
        winner = pickWinner(decodeRaceResponse(json));
      } catch (err) {
        log.warn(`course ${number}: API distante indisponible (${err.message}), lecture du HTML`);
      }
    }
    winner ??= extractWinnerFromPageData(html);
    if (winner) return { ...winner, raceNumber: winner.raceNumber ?? number };
  }
  throw new Error('aucune course terminee trouvee');
}
