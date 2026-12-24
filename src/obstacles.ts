import { ChannelType } from 'discord.js';
import { TARGET_CHANNELS, pickTargetChannels } from './targets.js';
import type { ChannelLike } from './targets.js';

const VOICE_TYPES = new Set<ChannelType>([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
const DELETE_REASON = 'Cheval: journee terminee, suppression des obstacles crees par le bot';

/** Minimal channel shape needed to manage the obstacle channels. */
export interface ObstacleChannel extends ChannelLike {
  id: string;
  delete(reason?: string): Promise<unknown>;
}

/** Minimal guild shape needed to create and list obstacle channels. */
export interface ObstacleGuild {
  channels: {
    fetch(): Promise<Iterable<ObstacleChannel | null | undefined>>;
    create(options: { name: string; type: ChannelType.GuildVoice }): Promise<ObstacleChannel>;
  };
}

/** Obstacle names that no voice channel provides yet, in Obstacle #1 to #8 order. */
export function missingObstacles(channels: Iterable<ChannelLike | null | undefined>): string[] {
  const present = new Set(pickTargetChannels([...channels]).map((channel) => channel.name));
  return TARGET_CHANNELS.filter((name) => !present.has(name));
}

/**
 * Channels that Cheval created itself and that still exist, in `channels` order.
 * Only IDs recorded in the state file are returned: a channel carrying an obstacle name
 * but absent from that list is never deleted.
 */
export function ownedChannels<T extends ObstacleChannel>(
  channels: Iterable<T | null | undefined>,
  ownedIds: readonly string[],
): T[] {
  const owned = new Set(ownedIds);
  const found: T[] = [];
  for (const channel of channels) {
    if (!channel || !owned.has(channel.id) || !VOICE_TYPES.has(channel.type)) continue;
    found.push(channel);
  }
  return found;
}

export interface EnsureResult {
  /** Owned IDs still alive, plus the IDs of the channels created just now. */
  ownedIds: string[];
  /** Names of the channels created. */
  created: string[];
  /** Names that could not be created. */
  failed: string[];
}

/**
 * Creates the obstacle voice channels that do not exist yet and returns the updated owned IDs.
 * Existing obstacle channels are reused and never adopted: only channels created here are owned.
 */
export async function ensureObstacles(guild: ObstacleGuild, ownedIds: readonly string[]): Promise<EnsureResult> {
  const channels = [...(await guild.channels.fetch())];
  const kept = ownedChannels(channels, ownedIds).map((channel) => channel.id);
  const created: string[] = [];
  const failed: string[] = [];
  for (const name of missingObstacles(channels)) {
    try {
      const channel = await guild.channels.create({ name, type: ChannelType.GuildVoice });
      kept.push(channel.id);
      created.push(channel.name ?? name);
    } catch (err) {
      console.error(`obstacle create failed (${name}): ${(err as Error).message}`);
      failed.push(name);
    }
  }
  return { ownedIds: kept, created, failed };
}

export interface DeleteResult {
  /** Owned IDs that could not be deleted and stay recorded for the next attempt. */
  ownedIds: string[];
  /** Names of the channels deleted. */
  deleted: string[];
}

/**
 * Deletes every obstacle channel owned by Cheval (and only those), e.g. when the day is over.
 * Channels that fail to delete stay in `ownedIds` so the next pass retries them.
 */
export async function deleteObstacles(guild: ObstacleGuild, ownedIds: readonly string[]): Promise<DeleteResult> {
  if (ownedIds.length === 0) return { ownedIds: [], deleted: [] };
  const channels = [...(await guild.channels.fetch())];
  const deleted: string[] = [];
  const remaining: string[] = [];
  for (const channel of ownedChannels(channels, ownedIds)) {
    try {
      await channel.delete(DELETE_REASON);
      deleted.push(channel.name);
    } catch (err) {
      console.error(`obstacle delete failed (${channel.name}): ${(err as Error).message}`);
      remaining.push(channel.id);
    }
  }
  return { ownedIds: remaining, deleted };
}
