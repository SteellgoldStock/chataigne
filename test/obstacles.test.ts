import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType } from 'discord.js';
import { deleteObstacles, ensureObstacles, missingObstacles, ownedChannels } from '../src/obstacles.js';
import type { ObstacleChannel, ObstacleGuild } from '../src/obstacles.js';
import { OBSTACLE_CATEGORY_ID, TARGET_CHANNELS } from '../src/targets.js';

interface FakeChannel extends ObstacleChannel {
  parentId: string | null;
  deleted: boolean;
  deleteFails?: boolean;
  delete(reason?: string): Promise<unknown>;
}

function fakeChannel(
  id: string,
  name: string,
  type: ChannelType = ChannelType.GuildVoice,
  parentId: string | null = OBSTACLE_CATEGORY_ID,
): FakeChannel {
  const channel: FakeChannel = {
    id,
    name,
    type,
    parentId,
    deleted: false,
    async delete() {
      if (channel.deleteFails) throw new Error('missing permission');
      channel.deleted = true;
    },
  };
  return channel;
}

function fakeCategory(): FakeChannel {
  return fakeChannel(OBSTACLE_CATEGORY_ID, 'vocaux agents', ChannelType.GuildCategory, null);
}

function fakeGuild(
  initial: FakeChannel[],
  createFails: string[] = [],
  withCategory = true,
): ObstacleGuild & { channels: FakeChannel[]; created: string[]; createdParents: string[] } {
  const channels = [...initial];
  if (withCategory && !channels.some((c) => c.id === OBSTACLE_CATEGORY_ID)) channels.push(fakeCategory());
  const created: string[] = [];
  const createdParents: string[] = [];
  let nextId = 100;
  return {
    channels: Object.assign(channels, {
      async fetch() {
        return channels.slice();
      },
      async create(options: { name: string; type: ChannelType.GuildVoice; parent: string }) {
        created.push(options.name);
        createdParents.push(options.parent);
        if (createFails.includes(options.name)) throw new Error('missing permission');
        const channel = fakeChannel(String(nextId++), options.name, options.type, options.parent);
        channels.push(channel);
        return channel;
      },
    }),
    created,
    createdParents,
  } as ObstacleGuild & { channels: FakeChannel[]; created: string[]; createdParents: string[] };
}

test('missingObstacles lists nothing when the 8 voice channels exist', () => {
  const channels = TARGET_CHANNELS.map((name, i) => fakeChannel(String(i), name));
  assert.deepEqual(missingObstacles(channels), []);
});

test('missingObstacles ignores other voice channels and same-name text channels', () => {
  const channels = [
    fakeChannel('1', 'Obstacle #1'),
    fakeChannel('2', 'Obstacle #2', ChannelType.GuildText),
    fakeChannel('3', 'General'),
    fakeChannel('4', 'Obstacle #10'),
  ];
  assert.deepEqual(missingObstacles(channels), [
    'Obstacle #2', 'Obstacle #3', 'Obstacle #4', 'Obstacle #5', 'Obstacle #6', 'Obstacle #7', 'Obstacle #8',
  ]);
});

test('missingObstacles ignores obstacle channels sitting outside the category', () => {
  const channels = [
    fakeChannel('1', 'Obstacle #1', ChannelType.GuildVoice, '999'),
    fakeChannel('2', 'Obstacle #2', ChannelType.GuildVoice, null),
    fakeChannel('3', 'Obstacle #3'),
  ];
  const missing = missingObstacles(channels);
  assert.ok(missing.includes('Obstacle #1'));
  assert.ok(missing.includes('Obstacle #2'));
  assert.ok(!missing.includes('Obstacle #3'));
});

test('ensureObstacles creates the 6 missing channels inside the category and only owns what it created', async () => {
  const guild = fakeGuild([fakeChannel('1', 'Obstacle #1'), fakeChannel('2', 'Obstacle #2')]);
  const result = await ensureObstacles(guild, []);
  assert.deepEqual(result.created, ['Obstacle #3', 'Obstacle #4', 'Obstacle #5', 'Obstacle #6', 'Obstacle #7', 'Obstacle #8']);
  assert.deepEqual(result.failed, []);
  assert.equal(result.ownedIds.length, 6);
  assert.equal(guild.created.length, 6);
  assert.deepEqual(guild.createdParents, TARGET_CHANNELS.slice(2).map(() => OBSTACLE_CATEGORY_ID));
  // The two pre-existing channels are not adopted.
  assert.ok(!result.ownedIds.includes('1'));
  assert.ok(!result.ownedIds.includes('2'));
});

test('ensureObstacles creates nothing when every obstacle already exists', async () => {
  const guild = fakeGuild(TARGET_CHANNELS.map((name, i) => fakeChannel(String(i + 1), name)));
  const result = await ensureObstacles(guild, ['2']);
  assert.deepEqual(result.created, []);
  assert.deepEqual(result.ownedIds, ['2']);
});

test('ensureObstacles keeps the owned IDs alive and drops the vanished ones', async () => {
  const guild = fakeGuild(
    TARGET_CHANNELS.map((name, i) => fakeChannel(String(i + 1), name)),
  );
  const result = await ensureObstacles(guild, ['3', '999']);
  assert.deepEqual(result.ownedIds, ['3']);
});

test('ensureObstacles drops owned IDs that left the category without creating duplicates', async () => {
  const outside = fakeChannel('1', 'Obstacle #1', ChannelType.GuildVoice, '999');
  const guild = fakeGuild([outside]);
  const result = await ensureObstacles(guild, ['1']);
  // The external channel is neither adopted nor deleted, and a fresh one is created in the category.
  assert.ok(!result.ownedIds.includes('1'));
  assert.equal(result.ownedIds.length, 8);
  assert.equal(outside.deleted, false);
});

test('ensureObstacles creates nothing when the obstacle category is missing', async () => {
  const guild = fakeGuild([], [], false);
  const result = await ensureObstacles(guild, []);
  assert.deepEqual(result.created, []);
  assert.deepEqual(result.failed, [...TARGET_CHANNELS]);
  assert.equal(guild.created.length, 0);
});

test('ensureObstacles continues after a failed creation and reports it', async () => {
  const guild = fakeGuild([], ['Obstacle #4']);
  const result = await ensureObstacles(guild, []);
  assert.deepEqual(result.failed, ['Obstacle #4']);
  assert.equal(result.created.length, 7);
  assert.equal(guild.created.length, 8);
});

test('ownedChannels returns only recorded IDs among existing voice channels inside the category', () => {
  const channels = [
    fakeChannel('1', 'Obstacle #1'),
    fakeChannel('2', 'Obstacle #2', ChannelType.GuildVoice, '999'),
    fakeChannel('3', 'Obstacle #3', ChannelType.GuildText),
  ];
  assert.deepEqual(ownedChannels(channels, ['1', '2', '3', '42']).map((c) => c.id), ['1']);
});

test('deleteObstacles deletes only the channels Cheval created and keeps the others', async () => {
  const mine = fakeChannel('10', 'Obstacle #1');
  const mineToo = fakeChannel('11', 'Obstacle #2');
  const notMine = fakeChannel('1', 'Obstacle #3');
  const guild = fakeGuild([mine, mineToo, notMine]);
  const result = await deleteObstacles(guild, ['10', '11']);
  assert.deepEqual(result.deleted, ['Obstacle #1', 'Obstacle #2']);
  assert.deepEqual(result.ownedIds, []);
  assert.equal(mine.deleted, true);
  assert.equal(mineToo.deleted, true);
  assert.equal(notMine.deleted, false);
});

test('deleteObstacles never deletes an owned channel that sits outside the category', async () => {
  const outside = fakeChannel('10', 'Obstacle #1', ChannelType.GuildVoice, '999');
  const uncategorized = fakeChannel('11', 'Obstacle #2', ChannelType.GuildVoice, null);
  const mine = fakeChannel('12', 'Obstacle #3');
  const guild = fakeGuild([outside, uncategorized, mine]);
  const result = await deleteObstacles(guild, ['10', '11', '12']);
  assert.deepEqual(result.deleted, ['Obstacle #3']);
  assert.deepEqual(result.ownedIds, []);
  assert.equal(outside.deleted, false);
  assert.equal(uncategorized.deleted, false);
  assert.equal(mine.deleted, true);
});

test('deleteObstacles forgets IDs that no longer exist and retries failed ones', async () => {
  const failing = fakeChannel('10', 'Obstacle #1');
  failing.deleteFails = true;
  const guild = fakeGuild([failing]);
  const result = await deleteObstacles(guild, ['10', 'gone']);
  assert.deepEqual(result.deleted, []);
  assert.deepEqual(result.ownedIds, ['10']);
});

test('deleteObstacles does nothing (no fetch) when nothing is owned', async () => {
  let fetched = false;
  const guild = {
    channels: {
      async fetch() {
        fetched = true;
        return [];
      },
      async create() {
        throw new Error('unused');
      },
    },
  };
  const result = await deleteObstacles(guild, []);
  assert.deepEqual(result, { ownedIds: [], deleted: [] });
  assert.equal(fetched, false);
});
