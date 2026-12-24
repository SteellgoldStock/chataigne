import { parse } from 'devalue';

export const TIERCE_BASE_URL = 'https://royaume-games.camilledugas.me';
const TIERCE_PAGE = '/games/tierce';
const FETCH_TIMEOUT_MS = 15_000;

/** Minimal response shape used by fetchText (easy to stub in tests). */
export interface FetchResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchImpl = (url: string, init?: { signal?: AbortSignal }) => Promise<FetchResponse>;

export interface Logger {
  warn(message: string): void;
}

/** Winner of a Tierce race, as shown on the bot profile. */
export interface Winner {
  raceNumber: number | null;
  name: string;
  slug: string;
}

export interface RaceRunner {
  name?: string;
  slug?: string;
  place?: number;
}

export interface Race {
  finished?: boolean;
  number?: number;
  runners?: RaceRunner[];
}

/** SvelteKit remote function payload returned by the Tierce site. */
interface RemotePayload {
  type?: string;
  data?: string;
  error?: { message?: string };
}

export function racePageUrl(base: string, number: number): string {
  return `${base}${TIERCE_PAGE}/races/${number}`;
}

export function portraitUrl(base: string, slug: string): string {
  return `${base}/images/tierce/horses/portraits/${slug}.svg`;
}

/** Race numbers found in a Tierce page, most recent first. */
export function extractRaceNumbers(html: string): number[] {
  const numbers = new Set<number>();
  for (const match of String(html).matchAll(/games\/tierce\/races\/(\d+)/g)) numbers.add(Number(match[1]));
  return [...numbers].sort((a, b) => b - a);
}

/** Key of the SvelteKit remote function (e.g. 1a2b3c4/getRace/WzRd) embedded in the race page. */
export function extractRemoteQueryKey(html: string): string | null {
  const match = /"([a-z0-9]+\/getRace\/[A-Za-z0-9_-]+)"/.exec(String(html));
  return match ? match[1] : null;
}

export function remoteQueryUrl(base: string, key: string): string {
  const cut = key.lastIndexOf('/');
  return `${base}/_app/remote/${key.slice(0, cut)}?payload=${encodeURIComponent(key.slice(cut + 1))}`;
}

/** Decodes the { type: 'result', data } response of the site (devalue transport format). */
export function decodeRaceResponse(payload: RemotePayload | null | undefined): Race {
  if (!payload || payload.type !== 'result') {
    throw new Error(`unexpected remote response: ${payload?.error?.message ?? payload?.type ?? 'empty'}`);
  }
  const decoded = parse(payload.data ?? '', {}) as Race & { _?: Race };
  return decoded && typeof decoded === 'object' && '_' in decoded && decoded._ ? decoded._ : decoded;
}

export function pickWinner(race: Race | null | undefined): Winner | null {
  if (!race || race.finished === false) return null;
  const winner = (race.runners ?? []).find((runner) => runner?.place === 1);
  if (!winner?.name || !winner?.slug) return null;
  return { raceNumber: race.number ?? null, name: String(winner.name), slug: String(winner.slug) };
}

/** Fallback: runners are also present as plain text in the server-rendered HTML. */
export function extractWinnerFromPageData(html: string): Winner | null {
  const text = String(html);
  const state = /finished:(true|false),number:(\d+)/.exec(text);
  if (!state || state[1] !== 'true') return null;
  const found = /name:"([^"]+)",slug:"([^"]+)",owner:\{[^}]*\},stats:\{[^}]*\},[^{}]*?portraitURL:"[^"]*",place:1(?:[,}])/.exec(text);
  if (!found) return null;
  return { raceNumber: Number(state[2]), name: found[1], slug: found[2] };
}

export async function fetchText(url: string, fetchImpl: FetchImpl = globalThis.fetch): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export interface FetchLastWinnerOptions {
  base?: string;
  fetchImpl?: FetchImpl;
  log?: Logger;
}

/** Latest Tierce winner: { raceNumber, name, slug }. */
export async function fetchLastWinner({
  base = TIERCE_BASE_URL,
  fetchImpl = globalThis.fetch,
  log = console,
}: FetchLastWinnerOptions = {}): Promise<Winner> {
  const homeHtml = await fetchText(`${base}${TIERCE_PAGE}`, fetchImpl);
  const numbers = extractRaceNumbers(homeHtml);
  if (numbers.length === 0) throw new Error('no race found on the Tierce page');

  for (const number of numbers) {
    const html = await fetchText(racePageUrl(base, number), fetchImpl);
    let winner: Winner | null = null;
    const key = extractRemoteQueryKey(html);
    if (key) {
      try {
        const json = JSON.parse(await fetchText(remoteQueryUrl(base, key), fetchImpl)) as RemotePayload;
        winner = pickWinner(decodeRaceResponse(json));
      } catch (err) {
        log.warn(`race ${number}: remote API unavailable (${(err as Error).message}), reading HTML`);
      }
    }
    winner ??= extractWinnerFromPageData(html);
    if (winner) return { ...winner, raceNumber: winner.raceNumber ?? number };
  }
  throw new Error('no finished race found');
}
