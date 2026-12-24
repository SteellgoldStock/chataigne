import { Resvg } from '@resvg/resvg-js';
import { TIERCE_BASE_URL, fetchLastWinner, fetchText, portraitUrl } from './tierce.js';
import type { FetchImpl, Logger, Winner } from './tierce.js';
import { readStats, setHorse } from './store.js';

export const AVATAR_SIZE = 512;

/** Minimal client shape used to update the bot profile (easy to stub in tests). */
export interface HorseClient {
  user: {
    username?: string | null;
    setAvatar(avatar: Buffer): Promise<unknown>;
    setUsername(username: string): Promise<unknown>;
  } | null;
}

export interface EdgeColors {
  sky: string | null;
  ground: string | null;
}

export interface SyncHorseProfileOptions {
  client: HorseClient;
  statsFile: string;
  base?: string;
  fetchImpl?: FetchImpl;
  log?: Logger;
}

export interface SyncHorseProfileResult extends Winner {
  changed: boolean;
}

function setAttr(tag: string, name: string, value: string): string {
  const re = new RegExp(`\\s${name}="[^"]*"`);
  if (re.test(tag)) return tag.replace(re, ` ${name}="${value}"`);
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${value}"${end}`);
}

/** Colors of the top (sky) and bottom (ground) pixels of the portrait, read from the SVG paths. */
export function edgeColors(svg: string): EdgeColors {
  const runs: { fill: string; x: number; y: number }[] = [];
  for (const [, attrs] of String(svg).matchAll(/<path\b([^>]*)\/?>/g)) {
    const fill = /fill="([^"]+)"/.exec(attrs)?.[1];
    const d = /d="([^"]+)"/.exec(attrs)?.[1];
    if (!fill || !d) continue;
    for (const run of d.matchAll(/M(\d+) (\d+)h\d+v1h-\d+z/g)) {
      runs.push({ fill, x: Number(run[1]), y: Number(run[2]) });
    }
  }
  if (runs.length === 0) return { sky: null, ground: null };
  const leftmost = (row: number): string | null => runs.filter((r) => r.y === row).sort((a, b) => a.x - b.x)[0]?.fill ?? null;
  return { sky: leftmost(0), ground: leftmost(Math.max(...runs.map((r) => r.y))) };
}

/** Crops the SVG portrait (32x20) into a square: sky extends the top, ground extends the bottom. */
export function squareSvg(svg: string, size = AVATAR_SIZE): string {
  const text = String(svg);
  const open = /<svg\b[^>]*>/.exec(text)?.[0];
  if (!open) throw new Error('invalid SVG');
  let x = 0;
  let y = 0;
  let w = size;
  let h = size;
  const viewBox = /viewBox="([^"]+)"/.exec(open)?.[1];
  if (viewBox) {
    [x, y, w, h] = viewBox.trim().split(/[\s,]+/).map(Number) as [number, number, number, number];
  } else {
    w = Number(/\swidth="([\d.]+)"/.exec(open)?.[1] ?? size);
    h = Number(/\sheight="([\d.]+)"/.exec(open)?.[1] ?? size);
  }
  const side = Math.ceil(Math.max(w, h) * 1.15);
  const sx = x + (w - side) / 2;
  const sy = y + (h - side) / 2;
  let next = setAttr(open, 'viewBox', `${sx} ${sy} ${side} ${side}`);
  next = setAttr(next, 'width', String(size));
  next = setAttr(next, 'height', String(size));

  // Like the Figma frame: top color stretched to the top edge, bottom color stretched to the bottom edge.
  const { sky, ground } = edgeColors(text);
  let backdrop = '';
  if (sky) backdrop += `<rect x="${sx}" y="${sy}" width="${side}" height="${y - sy}" fill="${sky}"/>`;
  if (ground) backdrop += `<rect x="${sx}" y="${y + h}" width="${side}" height="${sy + side - (y + h)}" fill="${ground}"/>`;

  return text.replace(open, next + backdrop);
}

export function renderAvatarPng(svg: string, size = AVATAR_SIZE): Buffer {
  const drawn = new Resvg(squareSvg(svg, size), { fitTo: { mode: 'width', value: size } }).render();
  return Buffer.from(drawn.asPng());
}

/**
 * Aligns the bot username and avatar with the latest Tierce winner.
 * Only calls Discord when the horse actually changes.
 */
export async function syncHorseProfile({
  client,
  statsFile,
  base = TIERCE_BASE_URL,
  fetchImpl = globalThis.fetch,
  log = console,
}: SyncHorseProfileOptions): Promise<SyncHorseProfileResult> {
  const winner = await fetchLastWinner({ base, fetchImpl, log });
  const applied = readStats(statsFile).horse;
  const upToDate = applied?.slug === winner.slug && applied?.name === winner.name && client.user?.username === winner.name;
  if (upToDate) return { ...winner, changed: false };

  const user = client.user;
  if (!user) throw new Error('client user is not ready');

  const svg = await fetchText(portraitUrl(base, winner.slug), fetchImpl);
  const png = renderAvatarPng(svg);

  let avatarOk = false;
  let nameOk = false;
  try {
    await user.setAvatar(png);
    avatarOk = true;
  } catch (err) {
    log.warn(`avatar ${winner.slug} rejected: ${(err as Error).message}`);
  }
  try {
    await user.setUsername(winner.name);
    nameOk = true;
  } catch (err) {
    log.warn(`username ${winner.name} rejected: ${(err as Error).message}`);
  }
  if (avatarOk && nameOk) {
    setHorse(statsFile, { slug: winner.slug, name: winner.name, raceNumber: winner.raceNumber });
    return { ...winner, changed: true };
  }
  return { ...winner, changed: avatarOk || nameOk };
}
