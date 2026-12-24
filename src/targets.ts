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

/**
 * Category holding the obstacle channels ("vocaux agents").
 * Cheval only ever creates, visits and deletes obstacle channels inside it: never anywhere else.
 */
export const OBSTACLE_CATEGORY_ID = '1585568349780189214';

const VOICE_TYPES = new Set<ChannelType>([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);

/** Minimal shape needed to select target channels. */
export interface ChannelLike {
  name: string;
  type: ChannelType;
  /** Parent category ID, `null` for channels that sit outside any category. */
  parentId?: string | null;
}

/** True when the channel sits inside the obstacle category. */
export function isInObstacleCategory(channel: ChannelLike): boolean {
  return channel.parentId === OBSTACLE_CATEGORY_ID;
}

/**
 * Returns the target channels present in `channels` inside the obstacle category, in TARGET_CHANNELS order.
 * Everything else (other voice channels, channels outside the category, text channels, categories...) is ignored.
 */
export function pickTargetChannels<T extends ChannelLike>(channels: Iterable<T | null | undefined>): T[] {
  const byName = new Map<string, T>();
  for (const channel of channels) {
    if (!channel || !VOICE_TYPES.has(channel.type)) continue;
    if (!isInObstacleCategory(channel)) continue;
    if (!TARGET_CHANNELS.includes(channel.name)) continue;
    byName.set(channel.name, channel);
  }
  return TARGET_CHANNELS.map((name) => byName.get(name)).filter((channel): channel is T => channel !== undefined);
}
