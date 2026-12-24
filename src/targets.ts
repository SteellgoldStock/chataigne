import { ChannelType } from 'discord.js';

// Hard-coded list: the only 8 channels Cheval visits, in that order.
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

const VOICE_TYPES = new Set<ChannelType>([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);

/** Minimal shape needed to select target channels. */
export interface ChannelLike {
  name: string;
  type: ChannelType;
}

/**
 * Returns the target channels present in `channels`, in TARGET_CHANNELS order.
 * Everything else (other voice channels, text channels, categories...) is ignored.
 */
export function pickTargetChannels<T extends ChannelLike>(channels: Iterable<T | null | undefined>): T[] {
  const byName = new Map<string, T>();
  for (const channel of channels) {
    if (!channel || !VOICE_TYPES.has(channel.type)) continue;
    if (!TARGET_CHANNELS.includes(channel.name)) continue;
    byName.set(channel.name, channel);
  }
  return TARGET_CHANNELS.map((name) => byName.get(name)).filter((channel): channel is T => channel !== undefined);
}
