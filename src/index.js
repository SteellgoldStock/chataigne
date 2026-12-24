import { Client, Events, GatewayIntentBits, SlashCommandBuilder } from 'discord.js';
import { getVoiceConnection, joinVoiceChannel } from '@discordjs/voice';
import { TARGET_CHANNELS, pickTargetChannels } from './targets.js';
import { bumpJumps, readStats } from './store.js';
import { syncHorseProfile } from './horse.js';

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '1095123126746099834';
const STAY_MS = Math.max(500, Number(process.env.STAY_SECONDS ?? 2) * 1000);
const GAP_MS = Math.max(500, Number(process.env.GAP_SECONDS ?? 1) * 1000);
const JOIN_TIMEOUT_MS = 20_000;
const STATS_FILE = process.env.STATS_FILE || 'data/stats.json';
const HORSE_SYNC_MINUTES = Math.max(0, Number(process.env.HORSE_SYNC_MINUTES ?? 10));

if (!TOKEN) {
  console.error('DISCORD_TOKEN manquant');
  process.exit(1);
}

const STATS_COMMAND = new SlashCommandBuilder()
  .setName('stats')
  .setDescription('Nombre total de sauts de salon du cheval depuis le debut')
  .toJSON();

let stopping = false;

const sleep = (ms) => new Promise((resolve) => {
  const timer = setTimeout(resolve, ms);
  if (stopping) clearTimeout(timer);
});

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

async function waitForReady(connection, timeoutMs) {
  if (connection.state.status === 'ready') return true;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      connection.off('stateChange', onChange);
      resolve(false);
    }, timeoutMs);
    function onChange(oldState, newState) {
      if (newState.status === 'ready') {
        clearTimeout(timer);
        connection.off('stateChange', onChange);
        resolve(true);
      } else if (newState.status === 'destroyed') {
        clearTimeout(timer);
        connection.off('stateChange', onChange);
        resolve(false);
      }
    }
    connection.on('stateChange', onChange);
  });
}

async function visit(channel) {
  console.log(`-> ${channel.name}`);
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: true,
  });
  connection.on('error', (err) => console.error(`! ${channel.name}: ${err.message}`));

  const ready = await waitForReady(connection, JOIN_TIMEOUT_MS);
  if (ready) {
    const stats = bumpJumps(STATS_FILE);
    console.log(`   connecte a ${channel.name} (saut n°${stats.jumps})`);
  } else {
    console.warn(`   echec de connexion a ${channel.name}`);
  }

  await sleep(STAY_MS);

  const current = getVoiceConnection(channel.guild.id);
  (current ?? connection).destroy();
  console.log(`<- ${channel.name}`);
}

async function round() {
  const guild = await client.guilds.fetch(GUILD_ID);
  const channels = await guild.channels.fetch();
  const targets = pickTargetChannels(channels.values());

  const found = new Set(targets.map((c) => c.name));
  const missing = TARGET_CHANNELS.filter((name) => !found.has(name));
  console.log(`tour: ${targets.length}/${TARGET_CHANNELS.length} salons${missing.length ? ` (absents: ${missing.join(', ')})` : ''}`);

  for (const channel of targets) {
    if (stopping) return;
    await visit(channel);
    if (stopping) return;
    await sleep(GAP_MS);
  }
}

async function registerCommands() {
  const guild = await client.guilds.fetch(GUILD_ID);
  await guild.commands.set([STATS_COMMAND]);
  console.log('commande /stats enregistree');
}

async function syncHorseLoop() {
  while (!stopping) {
    try {
      const result = await syncHorseProfile({ client, statsFile: STATS_FILE });
      if (result.changed) console.log(`profil cheval: ${result.name} (${result.slug}, course n°${result.raceNumber})`);
    } catch (err) {
      console.error(`sync cheval: ${err.message}`);
    }
    if (stopping) return;
    await sleep(HORSE_SYNC_MINUTES * 60_000);
  }
}

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`arret (${signal})`);
  for (const guild of client.guilds.cache.values()) {
    getVoiceConnection(guild.id)?.destroy();
  }
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'stats') return;
  const stats = readStats(STATS_FILE);
  const lines = [`**${stats.jumps.toLocaleString('fr-FR')}** sauts de salon depuis le debut.`];
  if (stats.horse?.name) lines.push(`Cheval actuel : **${stats.horse.name}** (dernier gagnant, course n°${stats.horse.raceNumber}).`);
  try {
    await interaction.reply({ content: lines.join('\n') });
  } catch (err) {
    console.error(`reponse /stats impossible: ${err.message}`);
  }
});

client.once('clientReady', async () => {
  console.log(`connecte en tant que ${client.user.tag}, ${TARGET_CHANNELS.length} salons cibles`);
  try {
    await registerCommands();
  } catch (err) {
    console.error(`enregistrement /stats impossible: ${err.message}`);
  }
  if (HORSE_SYNC_MINUTES > 0) void syncHorseLoop();
  while (!stopping) {
    try {
      await round();
    } catch (err) {
      console.error(`erreur de tour: ${err.message}`);
      await sleep(Math.max(GAP_MS, 3000));
    }
  }
});

client.on('error', (err) => console.error(`erreur client: ${err.message}`));

await client.login(TOKEN).catch((err) => {
  console.error(`login impossible: ${err.message}`);
  process.exit(1);
});
