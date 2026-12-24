import { Resvg } from '@resvg/resvg-js';
import { TIERCE_BASE_URL, fetchLastWinner, fetchText, portraitUrl } from './tierce.js';
import type { FetchImpl, Logger, Winner } from './tierce.js';
import { readStats, setHorse } from './store.js';

export const AVATAR_SIZE = 512;
/** Bumped whenever the rendered avatar changes, so the bot uploads it again after a deploy. */
export const AVATAR_VERSION = 2;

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

interface RowEdge {
  left: number;
  leftFill: string;
  right: number;
  rightFill: string;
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

/** Leftmost and rightmost drawn pixel of each row of the portrait, read from the SVG paths. */
function rowEdges(svg: string): Map<number, RowEdge> {
  const rows = new Map<number, RowEdge>();
  for (const [, attrs] of String(svg).matchAll(/<path\b([^>]*)\/?>/g)) {
    const fill = /fill="([^"]+)"/.exec(attrs)?.[1];
    const d = /d="([^"]+)"/.exec(attrs)?.[1];
    if (!fill || !d) continue;
    for (const run of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      const px = Number(run[1]);
      const py = Number(run[2]);
      const end = px + Number(run[3]);
      const row = rows.get(py);
      if (!row) {
        rows.set(py, { left: px, leftFill: fill, right: end, rightFill: fill });
        continue;
      }
      if (px < row.left) {
        row.left = px;
        row.leftFill = fill;
      }
      if (end > row.right) {
        row.right = end;
        row.rightFill = fill;
      }
    }
  }
  return rows;
}

/** Colors of the top (sky) and bottom (ground) pixels of the portrait, read from the SVG paths. */
export function edgeColors(svg: string): EdgeColors {
  const rows = rowEdges(svg);
  if (rows.size === 0) return { sky: null, ground: null };
  const ys = [...rows.keys()].sort((a, b) => a - b);
  const sky = rows.get(ys[0])?.leftFill ?? null;
  const ground = rows.get(ys[ys.length - 1])?.leftFill ?? null;
  return { sky, ground };
}

/**
 * Crops the SVG portrait (32x20) into a square: the sky extends the top, the ground extends
 * the bottom, and every row is stretched to the side borders so the PNG has no transparent pixel.
 */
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

  // Like the Figma frame: the whole square is filled, so the Discord avatar is never transparent.
  const { sky, ground } = edgeColors(text);
  const rect = (rx: number, ry: number, rw: number, rh: number, fill: string): string => (
    rw > 0 && rh > 0 ? `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${fill}"/>` : ''
  );
  let backdrop = '';
  if (sky) backdrop += rect(sx, sy, side, side, sky);
  if (sky) backdrop += rect(sx, sy, side, y - sy, sky);
  if (ground) backdrop += rect(sx, y + h, side, sy + side - (y + h), ground);

  // Side margins: extend every row's edge pixels out to the square borders.
  const sorted = [...rowEdges(text).entries()].sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < sorted.length; ) {
    const [firstRow, edge] = sorted[i];
    let end = i + 1;
    while (end < sorted.length) {
      const [rowY, nextEdge] = sorted[end];
      if (rowY !== sorted[end - 1][0] + 1
        || nextEdge.left !== edge.left || nextEdge.leftFill !== edge.leftFill
        || nextEdge.right !== edge.right || nextEdge.rightFill !== edge.rightFill) break;
      end += 1;
    }
    const height = end - i;
    backdrop += rect(sx, firstRow, edge.left - sx, height, edge.leftFill);
    backdrop += rect(edge.right, firstRow, sx + side - edge.right, height, edge.rightFill);
    i = end;
  }

  return text.replace(open, next + backdrop);
}

export function renderAvatarPng(svg: string, size = AVATAR_SIZE): Buffer {
  const drawn = new Resvg(squareSvg(svg, size), { fitTo: { mode: 'width', value: size } }).render();
  return Buffer.from(drawn.asPng());
}

/**
 * Aligns the bot username and avatar with the latest Tierce winner.
 * Only calls Discord when the horse or the avatar rendering changed.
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
  const upToDate = applied?.slug === winner.slug
    && applied?.name === winner.name
    && applied?.avatarVersion === AVATAR_VERSION
    && client.user?.username === winner.name;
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
    setHorse(statsFile, { slug: winner.slug, name: winner.name, raceNumber: winner.raceNumber, avatarVersion: AVATAR_VERSION });
    return { ...winner, changed: true };
  }
  return { ...winner, changed: avatarOk || nameOk };
}
