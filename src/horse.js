import { Resvg } from '@resvg/resvg-js';
import { TIERCE_BASE_URL, fetchLastWinner, fetchText, portraitUrl } from './tierce.js';
import { readStats, setHorse } from './store.js';

export const AVATAR_SIZE = 512;

function setAttr(tag, name, value) {
  const re = new RegExp(`\\s${name}="[^"]*"`);
  if (re.test(tag)) return tag.replace(re, ` ${name}="${value}"`);
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${value}"${end}`);
}

/** Couleurs des pixels du haut (ciel) et du bas (sol) du portrait, lues dans les paths du SVG. */
export function edgeColors(svg) {
  const runs = [];
  for (const [, attrs] of String(svg).matchAll(/<path\b([^>]*)\/?>/g)) {
    const fill = /fill="([^"]+)"/.exec(attrs)?.[1];
    const d = /d="([^"]+)"/.exec(attrs)?.[1];
    if (!fill || !d) continue;
    for (const run of d.matchAll(/M(\d+) (\d+)h\d+v1h-\d+z/g)) {
      runs.push({ fill, x: Number(run[1]), y: Number(run[2]) });
    }
  }
  if (runs.length === 0) return { sky: null, ground: null };
  const leftmost = (row) => runs.filter((r) => r.y === row).sort((a, b) => a.x - b.x)[0]?.fill ?? null;
  return { sky: leftmost(0), ground: leftmost(Math.max(...runs.map((r) => r.y))) };
}

/** Recadre le portrait SVG (32x20) en carre : le ciel prolonge le haut, le sol prolonge le bas. */
export function squareSvg(svg, size = AVATAR_SIZE) {
  const text = String(svg);
  const open = /<svg\b[^>]*>/.exec(text)?.[0];
  if (!open) throw new Error('SVG invalide');
  let x = 0;
  let y = 0;
  let w = size;
  let h = size;
  const viewBox = /viewBox="([^"]+)"/.exec(open)?.[1];
  if (viewBox) {
    [x, y, w, h] = viewBox.trim().split(/[\s,]+/).map(Number);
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

  // Comme le cadrage Figma : couleur du haut etendue jusqu'au bord haut, celle du bas jusqu'au bord bas.
  const { sky, ground } = edgeColors(text);
  let backdrop = '';
  if (sky) backdrop += `<rect x="${sx}" y="${sy}" width="${side}" height="${y - sy}" fill="${sky}"/>`;
  if (ground) backdrop += `<rect x="${sx}" y="${y + h}" width="${side}" height="${sy + side - (y + h)}" fill="${ground}"/>`;

  return text.replace(open, next + backdrop);
}

export function renderAvatarPng(svg, size = AVATAR_SIZE) {
  const drawn = new Resvg(squareSvg(svg, size), { fitTo: { mode: 'width', value: size } }).render();
  return Buffer.from(drawn.asPng());
}

/**
 * Aligne le pseudo et l'avatar du bot sur le dernier gagnant du Tierce.
 * N'appelle Discord que si le cheval change vraiment.
 */
export async function syncHorseProfile({ client, statsFile, base = TIERCE_BASE_URL, fetchImpl = globalThis.fetch, log = console } = {}) {
  const winner = await fetchLastWinner({ base, fetchImpl, log });
  const applied = readStats(statsFile).horse;
  const upToDate = applied?.slug === winner.slug && applied?.name === winner.name && client.user?.username === winner.name;
  if (upToDate) return { ...winner, changed: false };

  const svg = await fetchText(portraitUrl(base, winner.slug), fetchImpl);
  const png = renderAvatarPng(svg);

  let avatarOk = false;
  let nameOk = false;
  try {
    await client.user.setAvatar(png);
    avatarOk = true;
  } catch (err) {
    log.warn(`avatar ${winner.slug} refuse: ${err.message}`);
  }
  try {
    await client.user.setUsername(winner.name);
    nameOk = true;
  } catch (err) {
    log.warn(`pseudo ${winner.name} refuse: ${err.message}`);
  }
  if (avatarOk && nameOk) {
    setHorse(statsFile, { slug: winner.slug, name: winner.name, raceNumber: winner.raceNumber });
    return { ...winner, changed: true };
  }
  return { ...winner, changed: avatarOk || nameOk };
}
