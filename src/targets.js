import { ChannelType } from 'discord.js';

// Liste en dur : les 8 seuls salons que Cheval visite, dans cet ordre.
export const TARGET_CHANNELS = Object.freeze([
  'Obstacle #1',
  'Obstacle #2',
  'Obstacle #3',
  'Obstacle #4',
  'Obstacle #5',
  'Obstacle #6',
  'Obstacle #7',
  'Obstacle #8',
]);

const VOICE_TYPES = new Set([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);

/**
 * Retourne les salons cibles presents dans `channels`, dans l'ordre de TARGET_CHANNELS.
 * Tout le reste (autres vocaux, textuels, categories...) est ignore.
 */
export function pickTargetChannels(channels) {
  const byName = new Map();
  for (const channel of channels) {
    if (!channel || !VOICE_TYPES.has(channel.type)) continue;
    if (!TARGET_CHANNELS.includes(channel.name)) continue;
    byName.set(channel.name, channel);
  }
  return TARGET_CHANNELS.map((name) => byName.get(name)).filter(Boolean);
}
