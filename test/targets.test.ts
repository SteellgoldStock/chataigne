import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType } from 'discord.js';
import { OBSTACLE_CATEGORY_ID, TARGET_CHANNELS, pickTargetChannels } from '../src/targets.js';
import type { ChannelLike } from '../src/targets.js';

const voice = (name: string, parentId: string | null = OBSTACLE_CATEGORY_ID): ChannelLike => ({
  name,
  type: ChannelType.GuildVoice,
  parentId,
});

test('the hard-coded list contains exactly Obstacle #1 to #8', () => {
  assert.deepEqual(TARGET_CHANNELS, [
    'Obstacle #1', 'Obstacle #2', 'Obstacle #3', 'Obstacle #4',
    'Obstacle #5', 'Obstacle #6', 'Obstacle #7', 'Obstacle #8',
  ]);
});

test('keeps the 8 target channels and ignores every other voice channel', () => {
  const channels: ChannelLike[] = [
    voice('Obstacle #8'),
    voice('b9n4xq7vt3'),
    voice('Obstacle #2'),
    voice('General'),
    voice('Obstacle #10'),
    voice('Obstacle #0'),
  ];
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), ['Obstacle #2', 'Obstacle #8']);
});

test('sorts in order 1 to 8 whatever order Discord returns', () => {
  const channels = TARGET_CHANNELS.slice().reverse().map((name) => voice(name));
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), [...TARGET_CHANNELS]);
});

test('ignores text channels carrying the same name', () => {
  const channels: ChannelLike[] = [
    { name: 'Obstacle #1', type: ChannelType.GuildText, parentId: OBSTACLE_CATEGORY_ID },
    { name: 'Obstacle #2', type: ChannelType.GuildVoice, parentId: OBSTACLE_CATEGORY_ID },
  ];
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), ['Obstacle #2']);
});

test('accepts stage channels and tolerates duplicates', () => {
  const channels: ChannelLike[] = [
    { name: 'Obstacle #3', type: ChannelType.GuildStageVoice, parentId: OBSTACLE_CATEGORY_ID },
    voice('Obstacle #3'),
  ];
  assert.equal(pickTargetChannels(channels).length, 1);
});

test('ignores obstacle channels outside the obstacle category', () => {
  const channels: ChannelLike[] = [
    voice('Obstacle #1', '999'),
    voice('Obstacle #2', null),
    voice('Obstacle #3'),
    { name: 'Obstacle #4', type: ChannelType.GuildVoice },
  ];
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), ['Obstacle #3']);
});

test('returns an empty list when no channel matches', () => {
  assert.deepEqual(pickTargetChannels([voice('FLjZAZsr8TIph')]), []);
});
