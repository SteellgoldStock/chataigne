import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelType } from 'discord.js';
import { TARGET_CHANNELS, pickTargetChannels } from '../src/targets.js';

const voice = (name) => ({ name, type: ChannelType.GuildVoice, id: name });

test('la liste en dur contient exactement Obstacle #1 a #8', () => {
  assert.deepEqual(TARGET_CHANNELS, [
    'Obstacle #1', 'Obstacle #2', 'Obstacle #3', 'Obstacle #4',
    'Obstacle #5', 'Obstacle #6', 'Obstacle #7', 'Obstacle #8',
  ]);
});

test('garde les 8 salons cibles et ignore tous les autres vocaux', () => {
  const channels = [
    voice('Obstacle #8'),
    voice('b9n4xq7vt3'),
    voice('Obstacle #2'),
    voice('General'),
    voice('Obstacle #10'),
    voice('Obstacle #0'),
  ];
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), ['Obstacle #2', 'Obstacle #8']);
});

test('trie dans l ordre 1 a 8 quel que soit l ordre retourne par Discord', () => {
  const channels = TARGET_CHANNELS.slice().reverse().map(voice);
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), [...TARGET_CHANNELS]);
});

test('ignore les salons textuels qui porteraient le meme nom', () => {
  const channels = [
    { name: 'Obstacle #1', type: ChannelType.GuildText },
    { name: 'Obstacle #2', type: ChannelType.GuildVoice },
  ];
  assert.deepEqual(pickTargetChannels(channels).map((c) => c.name), ['Obstacle #2']);
});

test('accepte les salons stage et tolere les doublons', () => {
  const channels = [
    { name: 'Obstacle #3', type: ChannelType.GuildStageVoice },
    voice('Obstacle #3'),
  ];
  assert.equal(pickTargetChannels(channels).length, 1);
});

test('retourne une liste vide si aucun salon ne correspond', () => {
  assert.deepEqual(pickTargetChannels([voice('FLjZAZsr8TIph')]), []);
});
