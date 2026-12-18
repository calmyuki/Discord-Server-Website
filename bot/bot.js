/**
 * ════════════════════════════════════════════════════════════════════════════
 *  MELLOW CAFÉ - REAL-TIME DISCORD GATEWAY & ACTIVITY BOT
 * ════════════════════════════════════════════════════════════════════════════
 *  Tracks real-time Member Presence, Top 10 Chat Activity, Top 10 VC Activity,
 *  and live Server Stats for Mellow Café website.
 * ════════════════════════════════════════════════════════════════════════════
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── LOAD ENVIRONMENT VARIABLES ───
function loadEnv() {
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

const BOT_TOKEN = process.env.DISCORD_TOKEN;
if (!BOT_TOKEN) {
  console.warn('[Bot Security] Warning: DISCORD_TOKEN is not defined in environment variables.');
}
const GUILD_ID = process.env.GUILD_ID || '1503443207244218408';
const PORT = parseInt(process.env.PORT || '2068', 10);
const SECURITY_LOG_CHANNEL_ID = process.env.SECURITY_LOG_CHANNEL_ID || '1555656183988363286';
const PERSONAL_GUILD_ID = process.env.PERSONAL_GUILD_ID || '1551164224296984606';

const ROLE_IDS = {
  OWNZ: '1559987191344791652',
  MANAGEMENT: '1559987193626370098',
  STAFFS: '1559987198579974304',
  BIRTHDAY: '1559987200551293091',
  WEBTIC_ACC: process.env.WEB_TIC_ACCESS_ROLE_ID || '1558570230391771156'
};

const LEADERSHIP_ROLE_IDS = [
  ROLE_IDS.OWNZ,
  ROLE_IDS.MANAGEMENT,
  ROLE_IDS.STAFFS,
  ROLE_IDS.BIRTHDAY
];

const DEFAULT_TRACKED_IDS = [
  '1508779403545542818', // Dexx (Founder & Ownz)
  '1282776755144360022', // Julius (Ownz)
  '1540719864665210924', // Darsh (Ownz)
  '1508395342805340229', // ReV (Ownz)
  '1508571843861413998', // Yuki (Ownz)
  '1506542771383701535', // Phuchka (Management)
  '1546844624017162259', // Vamp (Management)
  '1504520866535575622', // K4ISER (Staff)
  '1538478969924485232'  // Pyaari Biryani (Staff)
];

const trackedMemberIds = new Set(DEFAULT_TRACKED_IDS);

// Paths for syncing
const STATS_FILE = path.resolve(__dirname, 'activity-stats.json');
const EVENTS_FILE = path.resolve(__dirname, 'events.json');
const PUBLIC_EVENTS_FILE = path.resolve(__dirname, '../public/events.json');

// ─── LOAD & SAVE EVENTS ───
function loadEvents() {
  try {
    if (fs.existsSync(EVENTS_FILE)) {
      const data = JSON.parse(fs.readFileSync(EVENTS_FILE, 'utf8'));
      if (Array.isArray(data)) return data;
    }
    if (fs.existsSync(PUBLIC_EVENTS_FILE)) {
      const data = JSON.parse(fs.readFileSync(PUBLIC_EVENTS_FILE, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error('[Events] Error loading events:', err.message);
  }
  return [];
}

function saveEvents(events) {
  try {
    const jsonStr = JSON.stringify(events, null, 2);
    fs.writeFileSync(EVENTS_FILE, jsonStr, 'utf8');
    try {
      fs.writeFileSync(PUBLIC_EVENTS_FILE, jsonStr, 'utf8');
    } catch {}
    broadcastUpdate();
    return true;
  } catch (err) {
    console.error('[Events] Error saving events:', err.message);
    return false;
  }
}

// ─── IN-MEMORY STATE ───
const state = {
  guild: {
    id: GUILD_ID,
    name: 'Mellow Café',
    icon: null,
    banner: null,
    splash: null,
    memberCount: 0,
    onlineCount: 0,
    voiceCount: 0,
    boostTier: 0,
    boostCount: 0,
    description: 'Welcome to Mellow Café - 24/7 Lo-Fi & chill community'
  },
  channels: new Map(), // channelId -> channel info
  guildRoles: new Map(), // roleId -> { id, name, color, position }
  // Presence for team members: userId -> presence object
  teamPresences: {},
  userProfiles: {}, // userId -> cached Discord user object
  // Chat activity: userId -> { userId, username, displayName, avatar, messageCount, lastMessageAt }
  chatStats: {},
  // Voice activity: userId -> { userId, username, displayName, avatar, totalVoiceSeconds, lastActiveAt }
  vcStats: {},
  // Active voice sessions: userId -> { userId, channelId, channelName, joinedAt, selfMute, selfDeaf, streaming }
  activeVoiceUsers: {},
  lastUpdated: Date.now(),
  connectedClientsSSE: new Set()
};

// ─── LOAD PERSISTED STATS ───
function loadPersistedStats() {
  try {
    if (fs.existsSync(STATS_FILE)) {
      const data = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      if (data.chatStats) state.chatStats = data.chatStats;
      if (data.vcStats) state.vcStats = data.vcStats;
      console.log(`[Stats] Loaded ${Object.keys(state.chatStats).length} chat records, ${Object.keys(state.vcStats).length} VC records.`);
    }
  } catch (err) {
    console.error('[Stats] Error loading persisted stats:', err.message);
  }
}

// ─── SAVE STATS TO DISK & PUBLIC ───
function saveStats() {
  try {
    const data = {
      chatStats: state.chatStats,
      vcStats: state.vcStats,
      lastSaved: Date.now()
    };
    fs.writeFileSync(STATS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    // Ignore sync write errors
  }
}

// ─── TICK ACTIVE VOICE USERS ───
setInterval(() => {
  const now = Date.now();
  let changed = false;

  for (const [userId, session] of Object.entries(state.activeVoiceUsers)) {
    if (!state.vcStats[userId]) {
      const u = state.userProfiles[userId] || {};
      state.vcStats[userId] = {
        userId,
        username: u.username || 'Discord Member',
        displayName: u.displayName || u.username || 'Discord Member',
        avatar: u.avatar || null,
        totalVoiceSeconds: 0,
        lastActiveAt: now
      };
    }
    state.vcStats[userId].totalVoiceSeconds += 5;
    state.vcStats[userId].lastActiveAt = now;
    changed = true;
  }

  if (changed) {
    broadcastUpdate();
  }
}, 5000);

// Auto-save every 15s
setInterval(saveStats, 15000);

// ─── DISCORD REST API HELPERS ───
async function discordFetch(endpoint) {
  const res = await fetch(`https://discord.com/api/v10${endpoint}`, {
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      'Content-Type': 'application/json'
    }
  });
  if (res.status === 429) {
    const retryAfter = Math.max(1, parseFloat(res.headers.get('retry-after') || '1')) * 1000;
    await new Promise(r => setTimeout(r, retryAfter));
    return discordFetch(endpoint);
  }
  if (!res.ok) {
    throw new Error(`Discord REST ${res.status}: ${res.statusText}`);
  }
  return res.json();
}

// Fetch member profile with real guild roles, decoration, and banner
async function fetchMemberProfile(userId) {
  try {
    const [u, gm] = await Promise.all([
      discordFetch(`/users/${userId}`).catch(() => null),
      discordFetch(`/guilds/${GUILD_ID}/members/${userId}`).catch(() => null)
    ]);
    if (!u) return null;

    const avatarHash = gm?.avatar || u.avatar;
    const avatarUrl = avatarHash
      ? (gm?.avatar 
          ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${userId}/avatars/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`
          : `https://cdn.discordapp.com/avatars/${u.id}/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`)
      : null;

    const bannerHash = gm?.banner || u.banner;
    const bannerUrl = bannerHash
      ? (gm?.banner
          ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${userId}/banners/${bannerHash}.${bannerHash.startsWith('a_') ? 'gif' : 'png'}?size=1024`
          : `https://cdn.discordapp.com/banners/${u.id}/${bannerHash}.${bannerHash.startsWith('a_') ? 'gif' : 'png'}?size=1024`)
      : null;

    const decoUrl = u.avatar_decoration_data?.asset
      ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
      : null;

    const bannerColor = u.banner_color || (u.accent_color !== null && u.accent_color !== undefined ? `#${u.accent_color.toString(16).padStart(6, '0')}` : null);

    const rolesList = [];
    if (gm?.roles && Array.isArray(gm.roles) && state.guildRoles.size > 0) {
      for (const roleId of gm.roles) {
        const r = state.guildRoles.get(roleId);
        if (r) {
          rolesList.push(r);
        }
      }
      rolesList.sort((a, b) => b.position - a.position);
    }

    state.userProfiles[userId] = {
      id: u.id,
      username: u.username,
      displayName: gm?.nick || u.global_name || u.username,
      avatar: avatarUrl,
      banner: bannerUrl,
      bannerColor: bannerColor,
      decoration: decoUrl,
      clanTag: u.clan?.tag || null,
      roles: rolesList,
      roleIds: gm?.roles || []
    };
    return state.userProfiles[userId];
  } catch (err) {
    return null;
  }
}

// Initial seed of server info and channels
async function initGuildInfo() {
  try {
    const g = await discordFetch(`/guilds/${GUILD_ID}?with_counts=true`);
    state.guild = {
      id: g.id,
      name: g.name,
      icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${g.icon.startsWith('a_') ? 'gif' : 'png'}?size=256` : null,
      banner: g.banner ? `https://cdn.discordapp.com/banners/${g.id}/${g.banner}.${g.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024` : null,
      splash: g.splash ? `https://cdn.discordapp.com/splashes/${g.id}/${g.splash}.png?size=1024` : null,
      memberCount: g.approximate_member_count || g.member_count || 0,
      onlineCount: g.approximate_presence_count || 0,
      voiceCount: Object.keys(state.activeVoiceUsers).length,
      boostTier: g.premium_tier || 0,
      boostCount: g.premium_subscription_count || 0,
      description: g.description || 'Welcome to Mellow Café - 24/7 Lo-Fi & chill community'
    };

    // Fetch guild roles
    try {
      const roles = await discordFetch(`/guilds/${GUILD_ID}/roles`);
      for (const r of roles) {
        if (r.name !== '@everyone') {
          state.guildRoles.set(r.id, {
            id: r.id,
            name: r.name,
            color: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : '#94a3b8',
            position: r.position
          });
        }
      }
    } catch {}

    // Fetch channels
    const channels = await discordFetch(`/guilds/${GUILD_ID}/channels`);
    for (const c of channels) {
      state.channels.set(c.id, { id: c.id, name: c.name, type: c.type });
    }

    console.log(`[Guild] Synced "${state.guild.name}" | Members: ${state.guild.memberCount} | Roles: ${state.guildRoles.size} | Channels: ${state.channels.size}`);
  } catch (err) {
    console.warn('[Guild] Initial guild fetch warning:', err.message);
  }

  // Sync leadership members from guild roles
  await syncLeadershipMembers();

  // Preload team member profiles
  for (const id of trackedMemberIds) {
    await fetchMemberProfile(id);
  }

  saveStats();
}

// Cache guild member object directly from /guilds/members response
function cacheMemberFromGuildMember(gm) {
  if (!gm || !gm.user) return;
  const u = gm.user;
  const userId = u.id;

  const avatarHash = gm.avatar || u.avatar;
  const avatarUrl = avatarHash
    ? (gm.avatar 
        ? `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${userId}/avatars/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`
        : `https://cdn.discordapp.com/avatars/${u.id}/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`)
    : null;

  const decoUrl = u.avatar_decoration_data?.asset
    ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
    : null;

  const rolesList = [];
  if (gm.roles && Array.isArray(gm.roles) && state.guildRoles.size > 0) {
    for (const roleId of gm.roles) {
      const r = state.guildRoles.get(roleId);
      if (r) {
        rolesList.push(r);
      }
    }
    rolesList.sort((a, b) => b.position - a.position);
  }

  const existing = state.userProfiles[userId] || {};

  state.userProfiles[userId] = {
    id: u.id,
    username: u.username,
    displayName: gm.nick || u.global_name || u.username,
    avatar: avatarUrl || existing.avatar || null,
    banner: existing.banner || null,
    bannerColor: existing.bannerColor || null,
    decoration: decoUrl || existing.decoration || null,
    clanTag: u.clan?.tag || existing.clanTag || 'ᴍᴇʟᴡ',
    roles: rolesList,
    roleIds: gm.roles || []
  };
}

// ─── DYNAMIC ROLE MEMBERS SYNC ───
async function syncLeadershipMembers() {
  try {
    let after = "0";
    const foundIds = new Set();
    while (true) {
      const mems = await discordFetch(`/guilds/${GUILD_ID}/members?limit=1000&after=${after}`);
      if (!Array.isArray(mems) || mems.length === 0) break;
      for (const m of mems) {
        if (!m.user || m.user.bot) continue;
        const memberRoles = m.roles || [];
        const hasLeadership = memberRoles.some(r => LEADERSHIP_ROLE_IDS.includes(r));
        if (hasLeadership) {
          foundIds.add(m.user.id);
          cacheMemberFromGuildMember(m);
        }
      }
      after = mems[mems.length - 1].user.id;
      if (mems.length < 1000) break;
    }

    // Guard against partial/empty network failures - only update if foundIds is valid
    if (foundIds.size > 0) {
      let changed = false;
      // Remove anyone who no longer holds a leadership role
      for (const id of Array.from(trackedMemberIds)) {
        if (!foundIds.has(id)) {
          trackedMemberIds.delete(id);
          // Never delete state.teamPresences[id] to preserve real-time activities!
          changed = true;
        }
      }
      // Add anyone who newly holds a leadership role
      const newlyAdded = [];
      for (const id of foundIds) {
        if (!trackedMemberIds.has(id)) {
          trackedMemberIds.add(id);
          newlyAdded.push(id);
          changed = true;
        }
      }

      if (newlyAdded.length > 0) {
        requestGuildPresences(newlyAdded);
      }

      if (changed) {
        console.log(`[Leadership] Live role delta detected! Active leadership count: ${trackedMemberIds.size}`);
        saveStats();
        broadcastUpdate();
      }
    }

    for (const id of trackedMemberIds) {
      if (!state.userProfiles[id]?.banner) {
        await fetchMemberProfile(id);
        await new Promise(r => setTimeout(r, 150));
      }
    }
  } catch (err) {
    console.warn('[Leadership] Role sync skipped/warn:', err.message);
  }
}

// Re-sync leadership members every 30 seconds for background safety (WebSocket handles instant sub-second events)
setInterval(syncLeadershipMembers, 30000);

// Initial chat seeding from recent message history in public text channels
async function seedRecentChatActivity() {
  try {
    console.log('[Chat] Scanning recent messages to seed initial chat leaderboard...');
    let totalMessagesScanned = 0;

    for (const [channelId, channel] of state.channels.entries()) {
      // 0 = GuildText
      if (channel.type !== 0) continue;
      try {
        const messages = await discordFetch(`/channels/${channelId}/messages?limit=100`);
        if (Array.isArray(messages)) {
          for (const msg of messages) {
            if (!msg.author || msg.author.bot) continue;
            totalMessagesScanned++;
            const author = msg.author;
            const uid = author.id;
            const avatarUrl = author.avatar
              ? `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.${author.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`
              : null;

            if (!state.chatStats[uid]) {
              state.chatStats[uid] = {
                userId: uid,
                username: author.username,
                displayName: author.global_name || author.username,
                avatar: avatarUrl,
                messageCount: 0,
                lastMessageAt: new Date(msg.timestamp).getTime()
              };
            }
            state.chatStats[uid].messageCount += 1;
            const msgTime = new Date(msg.timestamp).getTime();
            if (msgTime > state.chatStats[uid].lastMessageAt) {
              state.chatStats[uid].lastMessageAt = msgTime;
            }
          }
        }
      } catch {
        // Channel may be restricted / lack permissions, ignore
      }
    }

    console.log(`[Chat] Scanned ${totalMessagesScanned} messages across channels! Unique chatters: ${Object.keys(state.chatStats).length}`);
    saveStats();
  } catch (err) {
    console.warn('[Chat] Seeding skipped:', err.message);
  }
}

// ─── EXTRACT SPOTIFY & RICH PRESENCE ACTIVITIES ───
function parseActivities(rawActivities = []) {
  let spotify = null;
  const gameActivities = [];

  for (const act of rawActivities) {
    // Custom status (type 4)
    if (act.type === 4) continue;

    // Spotify (type 2 or name 'Spotify')
    const isSpotify = act.type === 2 || (act.name || '').toLowerCase() === 'spotify';
    if (isSpotify && !spotify) {
      let albumArt = null;
      const asset = act.assets?.large_image;
      if (asset) {
        if (asset.startsWith('spotify:')) {
          albumArt = `https://i.scdn.co/image/${asset.replace('spotify:', '')}`;
        } else if (asset.startsWith('http://') || asset.startsWith('https://')) {
          albumArt = asset;
        } else if (asset.startsWith('mp:external/')) {
          albumArt = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`;
        }
      }
      spotify = {
        song: act.details || '',
        artist: act.state || '',
        album: act.assets?.large_text || '',
        album_art_url: albumArt,
        timestamps: act.timestamps || null
      };
      continue;
    }

    // Games and applications
    let icon = act.large_image_url || act.small_image_url || null;
    if (!icon && act.assets?.large_image) {
      const asset = act.assets.large_image;
      if (asset.startsWith('http://') || asset.startsWith('https://')) {
        icon = asset;
      } else if (asset.startsWith('spotify:')) {
        icon = `https://i.scdn.co/image/${asset.replace('spotify:', '')}`;
      } else if (asset.startsWith('mp:external/')) {
        icon = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`;
      } else if (act.application_id) {
        icon = `https://cdn.discordapp.com/app-assets/${act.application_id}/${asset}.png`;
      }
    }
    const nameLower = (act.name || '').toLowerCase();
    if (!icon && (nameLower.includes('code') || nameLower.includes('visual studio'))) {
      icon = 'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vscode/vscode-original.svg';
    }
    if (!icon && nameLower.includes('minecraft')) {
      icon = '/minecraft.png';
    }
    if (!icon && nameLower.includes('roblox')) {
      icon = 'https://cdn.simpleicons.org/roblox/E2231A';
    }

    gameActivities.push({
      ...act,
      large_image_url: icon,
      icon
    });
  }

  return { spotify, activities: gameActivities };
}

// ─── FORMAT HELPERS ───
function formatVoiceDuration(seconds) {
  if (!seconds || seconds <= 0) return '0m';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}m`;
}

// ─── RESPONSE DATA BUILDERS ───
function getTeamResponseData() {
  const result = {};

  for (const id of trackedMemberIds) {
    const p = state.teamPresences[id] || {};
    const u = state.userProfiles[id] || {};
    const status = p.status || 'offline';
    const clientStatus = p.client_status || {};
    const { spotify, activities } = parseActivities(p.activities || []);

    // Custom status
    let customStatus = null;
    const csAct = (p.activities || []).find(a => a.type === 4);
    if (csAct) {
      customStatus = {
        text: csAct.state || csAct.details || '',
        emoji: csAct.emoji?.name || null,
        emojiUrl: csAct.emoji?.id 
          ? `https://cdn.discordapp.com/emojis/${csAct.emoji.id}.${csAct.emoji.animated ? 'gif' : 'png'}`
          : null
      };
    }

    result[id] = {
      id,
      username: u.username || 'Member',
      displayName: u.displayName || u.username || 'Member',
      avatar: u.avatar || null,
      banner: u.banner || null,
      bannerColor: u.bannerColor || null,
      decoration: u.decoration || null,
      clanTag: u.clanTag || 'ᴍᴇʟᴡ',
      status,
      desktop: clientStatus.desktop || 'offline',
      mobile: clientStatus.mobile || 'offline',
      web: clientStatus.web || 'offline',
      roles: u.roles || [],
      roleIds: u.roleIds || [],
      customStatus,
      spotify: status === 'offline' ? null : spotify,
      activities: status === 'offline' ? [] : activities,
      lastUpdated: Date.now()
    };
  }

  return result;
}

function getActivityResponseData() {
  // Sort Chat Top 10
  const topChat = Object.values(state.chatStats)
    .sort((a, b) => b.messageCount - a.messageCount)
    .slice(0, 10)
    .map((c, idx) => ({
      rank: idx + 1,
      userId: c.userId,
      username: c.username,
      displayName: c.displayName || c.username,
      avatar: c.avatar,
      messageCount: c.messageCount,
      lastMessageAt: c.lastMessageAt
    }));

  // Sort VC Top 10
  const topVoice = Object.values(state.vcStats)
    .sort((a, b) => b.totalVoiceSeconds - a.totalVoiceSeconds)
    .slice(0, 10)
    .map((v, idx) => {
      const activeSession = state.activeVoiceUsers[v.userId];
      return {
        rank: idx + 1,
        userId: v.userId,
        username: v.username,
        displayName: v.displayName || v.username,
        avatar: v.avatar,
        totalVoiceSeconds: v.totalVoiceSeconds,
        totalVoiceFormatted: formatVoiceDuration(v.totalVoiceSeconds),
        isCurrentlyInVc: Boolean(activeSession),
        currentChannel: activeSession ? activeSession.channelName : null,
        lastActiveAt: v.lastActiveAt
      };
    });

  // Group active voice channels
  const activeChannelsMap = {};
  for (const session of Object.values(state.activeVoiceUsers)) {
    if (!activeChannelsMap[session.channelId]) {
      activeChannelsMap[session.channelId] = {
        channelId: session.channelId,
        channelName: session.channelName,
        members: []
      };
    }
    const u = state.userProfiles[session.userId] || {};
    activeChannelsMap[session.channelId].members.push({
      userId: session.userId,
      username: u.username || 'Member',
      displayName: u.displayName || u.username || 'Member',
      avatar: u.avatar || null,
      selfMute: session.selfMute,
      selfDeaf: session.selfDeaf,
      streaming: session.streaming
    });
  }

  const activeVoiceChannels = Object.values(activeChannelsMap);

  // Top Owners real activity bundle (filtered by Ownz role)
  const team = getTeamResponseData();
  const owners = Array.from(trackedMemberIds)
    .map(id => team[id])
    .filter(m => m && (m.roleIds?.includes(ROLE_IDS.OWNZ) || m.roles?.some(r => r.id === ROLE_IDS.OWNZ)));

  return {
    server: {
      ...state.guild,
      voiceCount: Object.keys(state.activeVoiceUsers).length
    },
    owners,
    team,
    topChat,
    topVoice,
    activeVoiceChannels,
    events: loadEvents(),
    isBotConnected: true,
    lastUpdated: Date.now()
  };
}

// ─── BROADCAST REAL-TIME UPDATE VIA SSE ───
function broadcastUpdate() {
  if (state.connectedClientsSSE.size === 0) return;
  const payload = `data: ${JSON.stringify(getActivityResponseData())}\n\n`;
  for (const res of state.connectedClientsSSE) {
    try {
      res.write(payload);
    } catch {
      state.connectedClientsSSE.delete(res);
    }
  }
}

// ─── DISCORD GATEWAY CONNECTION ───
let gatewayWs = null;
let heartbeatInterval = null;
let reconnectTimer = null;

// Request member presences via Gateway Opcode 8 (instant push of Spotify, Games, and Client Status)
function requestGuildPresences(userIds) {
  if (!gatewayWs || gatewayWs.readyState !== 1) return;
  const ids = (Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean);
  if (ids.length === 0) return;
  try {
    gatewayWs.send(JSON.stringify({
      op: 8,
      d: {
        guild_id: GUILD_ID,
        user_ids: ids,
        presences: true
      }
    }));
  } catch (err) {
    console.warn('[Gateway] Failed to send Opcode 8 requestGuildPresences:', err.message);
  }
}

// ─── STAFF APPLICATION INTERACTION & TICKET HANDLER ───
const activeStaffTickets = new Map();
const CREATED_TICKETS_FILE = path.resolve(__dirname, 'created-tickets.json');

function loadCreatedTickets() {
  try {
    if (fs.existsSync(CREATED_TICKETS_FILE)) {
      return JSON.parse(fs.readFileSync(CREATED_TICKETS_FILE, 'utf8'));
    }
  } catch {}
  return {};
}

function saveCreatedTickets(data) {
  try {
    fs.writeFileSync(CREATED_TICKETS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[Bot] Failed to save created-tickets.json:', err.message);
  }
}

async function sendInteractionResponse(interactionId, interactionToken, data) {
  try {
    await fetch(`https://discord.com/api/v10/interactions/${interactionId}/${interactionToken}/callback`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    });
  } catch (err) {
    console.error('[Interaction] Callback error:', err.message);
  }
}

function canManageStaffApplications(member) {
  if (!member) return false;
  const roles = member.roles || [];
  if (roles.includes(ROLE_IDS.WEBTIC_ACC)) {
    return true;
  }
  const permissions = BigInt(member.permissions || '0');
  if ((permissions & 0x8n) === 0x8n) {
    return true;
  }
  return false;
}

const EVENT_AUTHORIZED_USER_ID = '1508571843861413998';

function canManageEvents(member, authorId) {
  const uid = authorId || member?.user?.id || member?.id;
  return uid === EVENT_AUTHORIZED_USER_ID;
}

async function registerEventSlashCommands() {
  try {
    const APP_ID = '1509955369106014228';
    const eventCmd = {
      name: 'event',
      description: 'Manage Mellow Café community events live on the website',
      options: [
        {
          type: 1,
          name: 'add',
          description: 'Add a new live event to the website',
          options: [
            {
              type: 3,
              name: 'name',
              description: 'Event name (e.g. Anime Night, Valorant Tournament)',
              required: true
            },
            {
              type: 3,
              name: 'prize',
              description: 'Prize for the winner (e.g. 100, Nitro, ₹500, Custom Role)',
              required: true
            },
            {
              type: 3,
              name: 'timing',
              description: 'Timing & date (e.g. Every Friday • 8:00 PM EST, Tonight 9 PM)',
              required: true
            },
            {
              type: 3,
              name: 'description',
              description: 'Description & details of the event',
              required: true
            }
          ]
        },
        {
          type: 1,
          name: 'dlt',
          description: 'Delete an event from the website',
          options: [
            {
              type: 3,
              name: 'event_id',
              description: 'Event ID or number to delete (e.g. evt_1, 1, or title)',
              required: true
            }
          ]
        },
        {
          type: 1,
          name: 'list',
          description: 'List all active events currently shown on the website'
        }
      ]
    };

    const res = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/guilds/${GUILD_ID}/commands`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(eventCmd)
    });
    if (res.ok) {
      console.log('[Slash Commands] /event command successfully registered with Discord.');
    }
  } catch (err) {
    console.warn('[Slash Commands] Failed to auto-register /event command:', err.message);
  }
}

async function handleEventSlashCommand(d) {
  const member = d.member || { user: d.user, roles: [] };
  const authorId = member.user?.id || d.user?.id;
  const authorName = member.nick || member.user?.global_name || member.user?.username || 'Staff';

  if (!canManageEvents(member, authorId)) {
    return sendInteractionResponse(d.id, d.token, {
      type: 4,
      data: {
        content: '❌ **Access Denied**: Only <@1508571843861413998> is authorized to use `/event` commands.',
        flags: 64
      }
    });
  }

  const subcmdObj = (d.data?.options || []).find(o => o.type === 1);
  const subcmd = subcmdObj ? subcmdObj.name.toLowerCase() : '';
  const subOptions = subcmdObj?.options || [];

  const getOpt = (name) => {
    const opt = subOptions.find(o => o.name.toLowerCase() === name.toLowerCase());
    return opt ? opt.value : null;
  };

  // 1. ADD / CREATE EVENT
  if (subcmd === 'add' || subcmd === 'create') {

    const name = (getOpt('name') || '').trim();
    const prize = (getOpt('prize') || getOpt('price') || 'Winner Glory').trim();
    const timing = (getOpt('timing') || getOpt('time') || 'TBA').trim();
    const description = (getOpt('description') || getOpt('desc') || '').trim();

    if (!name) {
      return sendInteractionResponse(d.id, d.token, {
        type: 4,
        data: {
          content: '❌ **Missing Name**: Please provide an Event Name.',
          flags: 64
        }
      });
    }

    const events = loadEvents();
    const newId = `evt_${Date.now().toString(36).slice(-5)}`;
    const eventColors = ['#ff4d8d', '#a855f7', '#38bdf8', '#fbbf24', '#34d399', '#f43f5e', '#ec4899'];
    const chosenColor = eventColors[Math.floor(Math.random() * eventColors.length)];

    const newEvent = {
      id: newId,
      title: name,
      prize: prize,
      price: prize, // fallback compatibility
      time: timing,
      desc: description,
      tag: 'Community Event',
      location: '☕ Mellow Cafe Discord',
      badge: `Prize: ${prize}`,
      color: chosenColor,
      createdAt: new Date().toISOString()
    };

    events.push(newEvent);
    saveEvents(events);

    return sendInteractionResponse(d.id, d.token, {
      type: 4,
      data: {
        embeds: [
          {
            title: `✨ Event Added: ${newEvent.title}`,
            description: `This event is now **live** on the [Mellow Café Website](https://mellowcafe.site/#event)!`,
            color: parseInt(chosenColor.replace('#', ''), 16) || 0xff4d8d,
            fields: [
              { name: '🏆 Winner Prize', value: `\`${newEvent.prize}\``, inline: true },
              { name: '⏰ Timing', value: `\`${newEvent.time}\``, inline: true },
              { name: '🆔 Event ID', value: `\`${newEvent.id}\``, inline: true },
              { name: '📝 Description', value: newEvent.desc || '*No description provided.*', inline: false }
            ],
            footer: { text: `Added by ${authorName} • Mellow Cafe Live Events` },
            timestamp: new Date().toISOString()
          }
        ]
      }
    });
  }

  // 2. DELETE / REMOVE EVENT
  if (subcmd === 'dlt' || subcmd === 'delete' || subcmd === 'end' || subcmd === 'remove') {
    const target = (getOpt('event_id') || '').trim();
    if (!target) {
      return sendInteractionResponse(d.id, d.token, {
        type: 4,
        data: {
          content: '❌ Please specify the `event_id` of the event you wish to delete. Use `/event list` to view IDs.',
          flags: 64
        }
      });
    }

    const events = loadEvents();
    let indexToDelete = -1;

    // Check exact id match
    indexToDelete = events.findIndex(e => (e.id || '').toLowerCase() === target.toLowerCase());

    // Check 1-based index (e.g. "1" or "2")
    if (indexToDelete === -1 && /^\d+$/.test(target)) {
      const numIdx = parseInt(target, 10) - 1;
      if (numIdx >= 0 && numIdx < events.length) {
        indexToDelete = numIdx;
      }
    }

    // Check partial title match
    if (indexToDelete === -1) {
      indexToDelete = events.findIndex(e => (e.title || '').toLowerCase().includes(target.toLowerCase()));
    }

    if (indexToDelete === -1) {
      return sendInteractionResponse(d.id, d.token, {
        type: 4,
        data: {
          content: `❌ Could not find event matching \`${target}\`.\nUse \`/event list\` to see all active events and their IDs.`,
          flags: 64
        }
      });
    }

    const [deleted] = events.splice(indexToDelete, 1);
    saveEvents(events);

    return sendInteractionResponse(d.id, d.token, {
      type: 4,
      data: {
        embeds: [
          {
            title: `🗑️ Event Deleted: ${deleted.title}`,
            description: `Successfully removed event \`${deleted.id}\` from the website.`,
            color: 0xef4444,
            fields: [
              { name: '⏰ Timing', value: deleted.time || 'N/A', inline: true },
              { name: '🎟️ Price', value: deleted.price || 'N/A', inline: true }
            ],
            footer: { text: `Deleted by ${authorName} • Remaining events: ${events.length}` },
            timestamp: new Date().toISOString()
          }
        ]
      }
    });
  }

  // 3. LIST ACTIVE EVENTS
  if (subcmd === 'list') {
    const events = loadEvents();
    if (events.length === 0) {
      return sendInteractionResponse(d.id, d.token, {
        type: 4,
        data: {
          embeds: [
            {
              title: '📅 Mellow Café Events Calendar',
              description: 'There are currently no active events scheduled on the website.\nUse `/event add` to create one!',
              color: 0xff4d8d,
              footer: { text: 'Mellow Cafe Live Events' },
              timestamp: new Date().toISOString()
            }
          ]
        }
      });
    }

    const fields = events.map((ev, i) => ({
      name: `${i + 1}. ${ev.title} — \`${ev.id}\``,
      value: `• **Prize**: ${ev.prize || ev.price || 'Winner Glory'}\n• **Timing**: ${ev.time || 'TBA'}\n• **Description**: ${ev.desc ? (ev.desc.length > 90 ? ev.desc.slice(0, 87) + '...' : ev.desc) : '*None*'}`,
      inline: false
    }));

    return sendInteractionResponse(d.id, d.token, {
      type: 4,
      data: {
        embeds: [
          {
            title: `📅 Active Events on Website (${events.length})`,
            description: `These events are currently live at [mellowcafe.site/#event](https://mellowcafe.site/#event).\nTo delete an event, use \`/event dlt <id>\`.`,
            color: 0xff4d8d,
            fields: fields.slice(0, 25),
            footer: { text: `Requested by ${authorName} • Mellow Cafe Live Events` },
            timestamp: new Date().toISOString()
          }
        ]
      }
    });
  }

  // Unknown subcommand fallback
  return sendInteractionResponse(d.id, d.token, {
    type: 4,
    data: {
      content: '❓ Unknown subcommand. Available: `/event add`, `/event dlt`, `/event list`',
      flags: 64
    }
  });
}

async function handleEventTextCommand(d) {
  const parts = d.content.trim().split(/\s+/);
  const subcmd = (parts[1] || '').toLowerCase();
  const authorId = d.author?.id || d.member?.user?.id;
  const authorName = d.member?.nick || d.author?.global_name || d.author?.username || 'Member';
  const member = d.member || { user: d.author, roles: [] };

  const sendChanMsg = async (payload) => {
    try {
      await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
    } catch {}
  };

  if (!canManageEvents(member, authorId)) {
    return sendChanMsg({ content: '❌ **Access Denied**: Only <@1508571843861413998> is authorized to use `!event` commands.' });
  }

  if (subcmd === 'add' || subcmd === 'create') {
    const rest = d.content.slice(d.content.indexOf(parts[1]) + parts[1].length).trim();
    const pipeParts = rest.split('|').map(s => s.trim());
    if (pipeParts.length < 1 || !pipeParts[0]) {
      return sendChanMsg({
        content: '⚠️ **Usage**: `!event add <Name> | <Prize> | <Timing> | <Description>`\n*Example*: `!event add Anime Night | ₹500 | Tonight 9 PM | Fun watch party with staff`'
      });
    }

    const name = pipeParts[0];
    const prize = pipeParts[1] || 'Winner Glory';
    const timing = pipeParts[2] || 'TBA';
    const description = pipeParts[3] || '';

    const events = loadEvents();
    const newId = `evt_${Date.now().toString(36).slice(-5)}`;
    const eventColors = ['#ff4d8d', '#a855f7', '#38bdf8', '#fbbf24', '#34d399', '#f43f5e', '#ec4899'];
    const chosenColor = eventColors[Math.floor(Math.random() * eventColors.length)];

    const newEvent = {
      id: newId,
      title: name,
      prize: prize,
      price: prize, // fallback compatibility
      time: timing,
      desc: description,
      tag: 'Community Event',
      location: '☕ Mellow Cafe Discord',
      badge: `Prize: ${prize}`,
      color: chosenColor,
      createdAt: new Date().toISOString()
    };

    events.push(newEvent);
    saveEvents(events);

    return sendChanMsg({
      embeds: [
        {
          title: `✨ Event Added: ${newEvent.title}`,
          description: `This event is now **live** on the [Mellow Café Website](https://mellowcafe.site/#event)!`,
          color: parseInt(chosenColor.replace('#', ''), 16) || 0xff4d8d,
          fields: [
            { name: '🏆 Winner Prize', value: `\`${newEvent.prize}\``, inline: true },
            { name: '⏰ Timing', value: `\`${newEvent.time}\``, inline: true },
            { name: '🆔 Event ID', value: `\`${newEvent.id}\``, inline: true },
            { name: '📝 Description', value: newEvent.desc || '*No description provided.*', inline: false }
          ],
          footer: { text: `Added by ${authorName} • Mellow Cafe Live Events` },
          timestamp: new Date().toISOString()
        }
      ]
    });
  }

  if (subcmd === 'dlt' || subcmd === 'delete' || subcmd === 'remove') {
    const target = parts.slice(2).join(' ').trim();
    if (!target) {
      return sendChanMsg({ content: '⚠️ **Usage**: `!event dlt <event_id>` (Use `!event list` to check IDs)' });
    }

    const events = loadEvents();
    let indexToDelete = events.findIndex(e => (e.id || '').toLowerCase() === target.toLowerCase());
    if (indexToDelete === -1 && /^\d+$/.test(target)) {
      const numIdx = parseInt(target, 10) - 1;
      if (numIdx >= 0 && numIdx < events.length) indexToDelete = numIdx;
    }
    if (indexToDelete === -1) {
      indexToDelete = events.findIndex(e => (e.title || '').toLowerCase().includes(target.toLowerCase()));
    }

    if (indexToDelete === -1) {
      return sendChanMsg({ content: `❌ Could not find event matching \`${target}\`. Use \`!event list\` to check IDs.` });
    }

    const [deleted] = events.splice(indexToDelete, 1);
    saveEvents(events);

    return sendChanMsg({
      embeds: [
        {
          title: `🗑️ Event Deleted: ${deleted.title}`,
          description: `Successfully removed event \`${deleted.id}\` from the website.`,
          color: 0xef4444,
          fields: [
            { name: '⏰ Timing', value: deleted.time || 'N/A', inline: true },
            { name: '🏆 Prize', value: deleted.prize || deleted.price || 'N/A', inline: true }
          ],
          footer: { text: `Deleted by ${authorName} • Remaining events: ${events.length}` },
          timestamp: new Date().toISOString()
        }
      ]
    });
  }

  if (subcmd === 'list') {
    const events = loadEvents();
    if (events.length === 0) {
      return sendChanMsg({
        embeds: [{
          title: '📅 Mellow Café Events Calendar',
          description: 'There are currently no active events scheduled on the website.\nUse `!event add` or `/event add` to create one!',
          color: 0xff4d8d
        }]
      });
    }

    const fields = events.map((ev, i) => ({
      name: `${i + 1}. ${ev.title} — \`${ev.id}\``,
      value: `• **Prize**: ${ev.prize || ev.price || 'Winner Glory'}\n• **Timing**: ${ev.time || 'TBA'}\n• **Description**: ${ev.desc ? (ev.desc.length > 90 ? ev.desc.slice(0, 87) + '...' : ev.desc) : '*None*'}`,
      inline: false
    }));

    return sendChanMsg({
      embeds: [{
        title: `📅 Active Events on Website (${events.length})`,
        description: `These events are currently live at [mellowcafe.site/#event](https://mellowcafe.site/#event).\nTo delete an event, use \`!event dlt <id>\`.`,
        color: 0xff4d8d,
        fields: fields.slice(0, 25),
        footer: { text: `Requested by ${authorName} • Mellow Cafe Live Events` },
        timestamp: new Date().toISOString()
      }]
    });
  }

  return sendChanMsg({
    content: '📋 **Event Commands**:\n• `/event add` or `!event add <Name> | <Prize> | <Timing> | <Description>`\n• `/event dlt` or `!event dlt <id>`\n• `/event list` or `!event list`'
  });
}

async function handleInteraction(d) {
  try {
    // ─── 0. SLASH COMMANDS (type: 2) ───
    if (d.type === 2) {
      const cmdName = (d.data?.name || '').toLowerCase();
      if (cmdName === 'event') {
        return handleEventSlashCommand(d);
      }
      return;
    }

    // Only component interactions (buttons: type 3)
    if (d.type !== 3) return;

    const customId = d.data?.custom_id || '';
    const member = d.member || { user: d.user, roles: [] };
    const authorId = member.user?.id || d.user?.id;
    const authorName = member.nick || member.user?.global_name || member.user?.username || 'Staff';

    // Verify it's a staff application or ticket button
    if (
      !customId.startsWith('staff_ticket_') &&
      !customId.startsWith('staff_approve_') &&
      !customId.startsWith('staff_reject_') &&
      !customId.startsWith('staff_accept_') &&
      !customId.startsWith('ticket_close_')
    ) {
      return;
    }

    // Permission check
    if (!canManageStaffApplications(member)) {
      return sendInteractionResponse(d.id, d.token, {
        type: 4,
        data: {
          content: '❌ **Access Denied**: Only Mellow Café Management and Staff can perform this action.',
          flags: 64
        }
      });
    }

    // ─────────────────────────────────────────────────────────────
    // 1. CREATE PERSONALIZED TICKET (where managers can talk & ask questions)
    // ─────────────────────────────────────────────────────────────
    if (customId.startsWith('staff_ticket_')) {
      const candidateId = customId.replace('staff_ticket_', '');

      // ─── 1 ID = 1 TICKET STRICT PERSISTENT ENFORCEMENT ───
      const createdTickets = loadCreatedTickets();
      if (createdTickets[candidateId]) {
        return sendInteractionResponse(d.id, d.token, {
          type: 4,
          data: {
            content: `⛔ **1 ID = 1 Ticket Only**: A ticket has already been created for <@${candidateId}> (Channel: <#${createdTickets[candidateId].channelId || 'previous'}>). Tickets are strictly 1-time only.`,
            flags: 64
          }
        });
      }

      // Check active channels in Discord category 1539575858098868254
      const ticketCatId = '1539575858098868254'; // ˚⊹ଓ﹕TicXx‧₊˚⤾
      try {
        const chansRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/channels`, {
          headers: { Authorization: `Bot ${BOT_TOKEN}` }
        });
        if (chansRes.ok) {
          const allChans = await chansRes.json();
          const existingTicket = allChans.find(c => 
            c.parent_id === ticketCatId && 
            (c.topic?.includes(candidateId) || c.permission_overwrites?.some(o => o.id === candidateId))
          );
          if (existingTicket) {
            createdTickets[candidateId] = { channelId: existingTicket.id, createdAt: new Date().toISOString() };
            saveCreatedTickets(createdTickets);
            return sendInteractionResponse(d.id, d.token, {
              type: 4,
              data: {
                content: `⛔ **1 ID = 1 Ticket Only**: A ticket is currently open for <@${candidateId}>: <#${existingTicket.id}>. You cannot create another ticket.`,
                flags: 64
              }
            });
          }
        }
      } catch (catErr) {
        console.warn('[Ticket Audit Error]:', catErr.message);
      }

      // Check in-memory active tickets
      if (activeStaffTickets.has(candidateId)) {
        const existingChanId = activeStaffTickets.get(candidateId);
        return sendInteractionResponse(d.id, d.token, {
          type: 4,
          data: {
            content: `⛔ **1 ID = 1 Ticket Only**: A personalized ticket is already open for <@${candidateId}>: <#${existingChanId}>.`,
            flags: 64
          }
        });
      }

      // Acknowledge interaction (type 6: DEFERRED_UPDATE_MESSAGE)
      await sendInteractionResponse(d.id, d.token, { type: 6 });

      // Fetch candidate info for channel name
      let candidateName = 'applicant';
      try {
        const uRes = await fetch(`https://discord.com/api/v10/users/${candidateId}`, {
          headers: { Authorization: `Bot ${BOT_TOKEN}` }
        });
        if (uRes.ok) {
          const uData = await uRes.json();
          candidateName = (uData.username || 'applicant').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 15);
        }
      } catch {}

      const channelName = `ticket-${candidateName || candidateId.slice(-4)}`;

      // Create channel with private permission overwrites
      const createChanRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/channels`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: channelName,
          type: 0, // Guild Text Channel
          parent_id: ticketCatId,
          topic: `Personalized Staff Interview Ticket for @${candidateName} (${candidateId}) • Opened by @${authorName}`,
          permission_overwrites: [
            // Deny @everyone
            {
              id: GUILD_ID,
              type: 0,
              deny: '1024', // VIEW_CHANNEL
              allow: '0'
            },
            // Allow Candidate
            {
              id: candidateId,
              type: 1,
              allow: '68608', // VIEW_CHANNEL (1024) | SEND_MESSAGES (2048) | READ_MESSAGE_HISTORY (65536)
              deny: '0'
            },
            // ONLY Allow webtic.acc Role (Ticket Access)
            {
              id: ROLE_IDS.WEBTIC_ACC,
              type: 0,
              allow: '68608', // VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY
              deny: '0'
            },
            // Allow Bot
            {
              id: '1509955369106014228',
              type: 1,
              allow: '68624', // VIEW_CHANNEL | SEND_MESSAGES | READ_MESSAGE_HISTORY | MANAGE_CHANNELS (16)
              deny: '0'
            }
          ]
        })
      });

      if (!createChanRes.ok) {
        const errText = await createChanRes.text().catch(() => '');
        console.error('[Ticket Create Error]:', createChanRes.status, errText);
        return;
      }

      const newChan = await createChanRes.json();
      activeStaffTickets.set(candidateId, newChan.id);

      // Permanently register in created tickets store (1 ID = 1 Ticket)
      createdTickets[candidateId] = {
        channelId: newChan.id,
        candidateName,
        openedBy: authorId,
        createdAt: new Date().toISOString()
      };
      saveCreatedTickets(createdTickets);

      // Post welcome message inside the newly created ticket channel
      await fetch(`https://discord.com/api/v10/channels/${newChan.id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: `👋 <@${candidateId}> <@&${ROLE_IDS.WEBTIC_ACC}>`,
          embeds: [
            {
              title: '☕ Mellow Café — Personalized Staff Interview',
              description: `Welcome <@${candidateId}>!\n\nThis is your private staff interview channel created by <@${authorId}>. Server managers can talk with you and ask any additional questions here regarding your staff application.\n\n**Instructions:**\n• Please take your time answering any questions asked by management\n• Be respectful and follow server etiquette\n• Once the interview is complete, management can Approve or Reject below.`,
              color: 0xff4d8d,
              fields: [
                {
                  name: '👤 Candidate',
                  value: `<@${candidateId}>`,
                  inline: true
                },
                {
                  name: '🛡️ Interviewer',
                  value: `<@${authorId}>`,
                  inline: true
                }
              ],
              footer: {
                text: 'Mellow Café Staff Recruitment Desk • 1 ID = 1 Ticket'
              },
              timestamp: new Date().toISOString()
            }
          ],
          components: [
            {
              type: 1,
              components: [
                {
                  type: 2,
                  style: 3,
                  label: 'Approve',
                  custom_id: `staff_approve_${candidateId}`,
                  emoji: { name: '✅' }
                },
                {
                  type: 2,
                  style: 4,
                  label: 'Reject',
                  custom_id: `staff_reject_${candidateId}`,
                  emoji: { name: '❌' }
                },
                {
                  type: 2,
                  style: 2,
                  label: 'Close Ticket',
                  custom_id: `ticket_close_${newChan.id}`,
                  emoji: { name: '🔒' }
                }
              ]
            }
          ]
        })
      });

      // Post notification in review channel (#web-tickets)
      await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: `🎫 **Personalized Ticket Created:** <#${newChan.id}> for <@${candidateId}> (opened by <@${authorId}>)`
        })
      });

      // Disable the "Create Ticket" button on the application message in #web-tickets
      if (d.message?.id && d.channel_id) {
        try {
          const oldComponents = d.message.components || [];
          const updatedComponents = oldComponents.map(row => ({
            ...row,
            components: (row.components || []).map(btn => {
              if (btn.custom_id && btn.custom_id.startsWith(`staff_ticket_${candidateId}`)) {
                return {
                  type: 2,
                  style: 2, // Secondary
                  label: 'Ticket Created (1 ID = 1 Ticket)',
                  custom_id: `staff_ticket_done_${candidateId}`,
                  disabled: true,
                  emoji: { name: '🔒' }
                };
              }
              return btn;
            })
          }));

          await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages/${d.message.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ components: updatedComponents })
          });
        } catch (patchErr) {
          console.warn('[Ticket Button Disable Error]:', patchErr.message);
        }
      }

      return;
    }

    // ─────────────────────────────────────────────────────────────
    // 2. APPROVE APPLICANT
    // ─────────────────────────────────────────────────────────────
    if (customId.startsWith('staff_approve_') || customId.startsWith('staff_accept_')) {
      const candidateId = customId.replace('staff_approve_', '').replace('staff_accept_', '');

      // Acknowledge interaction (type 6: DEFERRED_UPDATE_MESSAGE)
      await sendInteractionResponse(d.id, d.token, { type: 6 });

      // Assign Staff Role to candidate
      try {
        await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${candidateId}/roles/${ROLE_IDS.STAFFS}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bot ${BOT_TOKEN}`,
            'X-Audit-Log-Reason': encodeURIComponent(`Staff Application Approved by ${authorName} (${authorId})`).slice(0, 500)
          }
        });
      } catch (err) {
        console.error('[Approve Error] Role assignment failed:', err.message);
      }

      // Update the original message buttons to show Approved
      if (d.message?.id) {
        try {
          const oldEmbeds = d.message.embeds || [];
          const updatedEmbeds = oldEmbeds.map(emb => ({
            ...emb,
            color: 0x22c55e, // Green
            fields: [
              ...(emb.fields || []),
              {
                name: '🎉 Decision Status',
                value: `✅ **APPROVED** by <@${authorId}> on <t:${Math.floor(Date.now() / 1000)}:R>`,
                inline: false
              }
            ]
          }));

          await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages/${d.message.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              embeds: updatedEmbeds,
              components: [
                {
                  type: 1,
                  components: [
                    {
                      type: 2,
                      style: 3,
                      label: `Approved by ${authorName.slice(0, 30)}`,
                      custom_id: `staff_done_approved`,
                      disabled: true,
                      emoji: { name: '✅' }
                    }
                  ]
                }
              ]
            })
          });
        } catch (msgErr) {
          console.error('[Approve Error] Failed to patch message:', msgErr.message);
        }
      }

      // Announce approval in channel
      await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: `🎉 **Staff Application Approved!** <@${candidateId}> has been approved by <@${authorId}> and received the <@&${ROLE_IDS.STAFFS}> role!`
        })
      });

      // Try sending a DM to candidate
      try {
        const dmChanRes = await fetch(`https://discord.com/api/v10/users/@me/channels`, {
          method: 'POST',
          headers: {
            Authorization: `Bot ${BOT_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ recipient_id: candidateId })
        });
        if (dmChanRes.ok) {
          const dmChan = await dmChanRes.json();
          await fetch(`https://discord.com/api/v10/channels/${dmChan.id}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              content: `🎉 **Congratulations!** Your staff application for **Mellow Café** has been **APPROVED** by <@${authorId}>!\n\nYour Staff role has been assigned in the server. Welcome to the team! Check out the staff channels on Discord.`
            })
          });
        }
      } catch {}

      // ─── AUTOMATICALLY CLOSE TICKET UPON APPROVAL ───
      let ticketChannelId = activeStaffTickets.get(candidateId) || null;
      if (!ticketChannelId) {
        // If approve button was clicked directly inside the ticket channel
        if (d.channel_id && d.channel_id !== '1555654401425670214') {
          ticketChannelId = d.channel_id;
        } else {
          // Search if an open ticket channel exists for this candidate under the ticket category
          try {
            const guildChannelsRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/channels`, {
              headers: { Authorization: `Bot ${BOT_TOKEN}` }
            });
            if (guildChannelsRes.ok) {
              const allChannels = await guildChannelsRes.json();
              const ticketCatId = '1539575858098868254';
              const match = allChannels.find(c => 
                c.parent_id === ticketCatId && 
                c.type === 0 && 
                (c.permission_overwrites || []).some(po => po.id === candidateId)
              );
              if (match) {
                ticketChannelId = match.id;
              }
            }
          } catch {}
        }
      }

      if (ticketChannelId) {
        try {
          await fetch(`https://discord.com/api/v10/channels/${ticketChannelId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              content: `🎉 **Candidate Approved!** <@${candidateId}> has been approved by <@${authorId}> and granted the <@&${ROLE_IDS.STAFFS}> role!\n\n🔒 **Closing Ticket:** This interview channel has served its purpose and will automatically close and delete in 5 seconds...`
            })
          });
        } catch {}

        setTimeout(async () => {
          try {
            await fetch(`https://discord.com/api/v10/channels/${ticketChannelId}`, {
              method: 'DELETE',
              headers: { Authorization: `Bot ${BOT_TOKEN}` }
            });
            console.log(`[Ticket Auto-Close] Successfully deleted ticket channel ${ticketChannelId} after approval`);
          } catch (delErr) {
            console.error('[Ticket Auto-Close Error]:', delErr.message);
          } finally {
            activeStaffTickets.delete(candidateId);
          }
        }, 5000);
      }

      return;
    }

    // ─────────────────────────────────────────────────────────────
    // 3. REJECT APPLICANT
    // ─────────────────────────────────────────────────────────────
    if (customId.startsWith('staff_reject_')) {
      const candidateId = customId.replace('staff_reject_', '');

      // Acknowledge interaction (type 6: DEFERRED_UPDATE_MESSAGE)
      await sendInteractionResponse(d.id, d.token, { type: 6 });

      // Update original message
      if (d.message?.id) {
        try {
          const oldEmbeds = d.message.embeds || [];
          const updatedEmbeds = oldEmbeds.map(emb => ({
            ...emb,
            color: 0xef4444, // Red
            fields: [
              ...(emb.fields || []),
              {
                name: '📋 Decision Status',
                value: `❌ **REJECTED** by <@${authorId}> on <t:${Math.floor(Date.now() / 1000)}:R>`,
                inline: false
              }
            ]
          }));

          await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages/${d.message.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              embeds: updatedEmbeds,
              components: [
                {
                  type: 1,
                  components: [
                    {
                      type: 2,
                      style: 4,
                      label: `Rejected by ${authorName.slice(0, 30)}`,
                      custom_id: `staff_done_rejected`,
                      disabled: true,
                      emoji: { name: '❌' }
                    }
                  ]
                }
              ]
            })
          });
        } catch (msgErr) {
          console.error('[Reject Error] Failed to patch message:', msgErr.message);
        }
      }

      // Announce rejection in channel
      await fetch(`https://discord.com/api/v10/channels/${d.channel_id}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: `❌ **Staff Application Declined:** <@${candidateId}>'s application has been declined by <@${authorId}>.`
        })
      });

      // Try sending polite DM to candidate
      try {
        const dmChanRes = await fetch(`https://discord.com/api/v10/users/@me/channels`, {
          method: 'POST',
          headers: {
            Authorization: `Bot ${BOT_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ recipient_id: candidateId })
        });
        if (dmChanRes.ok) {
          const dmChan = await dmChanRes.json();
          await fetch(`https://discord.com/api/v10/channels/${dmChan.id}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              content: `Hello, thank you for your interest in joining the **Mellow Café** staff team. After reviewing your application, management has decided not to proceed at this time.\n\nYou are welcome to stay active and re-apply in future recruitment waves!`
            })
          });
        }
      } catch {}

      return;
    }

    // ─────────────────────────────────────────────────────────────
    // 4. CLOSE TICKET
    // ─────────────────────────────────────────────────────────────
    if (customId.startsWith('ticket_close_')) {
      const channelId = customId.replace('ticket_close_', '');

      // Acknowledge interaction (type 6)
      await sendInteractionResponse(d.id, d.token, { type: 6 });

      // Post countdown
      await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          content: `🔒 **Ticket closed by <@${authorId}>.** Deleting this channel in 5 seconds...`
        })
      });

      setTimeout(async () => {
        try {
          await fetch(`https://discord.com/api/v10/channels/${channelId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bot ${BOT_TOKEN}` }
          });
          console.log(`[Ticket] Successfully deleted ticket channel ${channelId}`);
        } catch (delErr) {
          console.error('[Ticket Delete Error]:', delErr.message);
        }
      }, 5000);

      return;
    }

  } catch (err) {
    console.error('[Handle Interaction Error]:', err);
  }
}

function connectGateway() {
  if (gatewayWs) {
    try { gatewayWs.close(); } catch {}
    gatewayWs = null;
  }
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }

  console.log('[Gateway] Connecting to wss://gateway.discord.gg/?v=10&encoding=json...');

  try {
    // Native WebSocket available globally in Node 18+
    gatewayWs = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');

    gatewayWs.onopen = () => {
      console.log('[Gateway] Connected to Discord Gateway WebSocket!');
    };

    gatewayWs.onmessage = async (event) => {
      try {
        const raw = typeof event.data === 'string' ? event.data : event.data.toString();
        const msg = JSON.parse(raw);

        // Opcode 10: Hello -> Begin heartbeat and identify
        if (msg.op === 10) {
          const intervalMs = msg.d.heartbeat_interval;
          heartbeatInterval = setInterval(() => {
            if (gatewayWs && gatewayWs.readyState === 1) {
              gatewayWs.send(JSON.stringify({ op: 1, d: null }));
            }
          }, intervalMs);

          // Identify with Intents:
          // GUILDS (1) | GUILD_MEMBERS (2) | GUILD_VOICE_STATES (128) | GUILD_PRESENCES (256) | GUILD_MESSAGES (512) | MESSAGE_CONTENT (32768)
          // = 33667
          const intents = 1 | 2 | 128 | 256 | 512 | 32768;

          gatewayWs.send(JSON.stringify({
            op: 2,
            d: {
              token: BOT_TOKEN,
              intents: intents,
              properties: {
                os: 'windows',
                browser: 'mellow-bot',
                device: 'mellow-bot'
              }
            }
          }));
        }

        // Opcode 11: Heartbeat ACK
        if (msg.op === 11) {
          // Healthy heartbeat
        }

        // Event Dispatch: op 0
        if (msg.op === 0) {
          const t = msg.t;
          const d = msg.d;

          if (t === 'READY') {
            console.log(`[Gateway] Ready! Logged in as ${d.user.username}#${d.user.discriminator} (${d.user.id})`);
            await initGuildInfo();
            await seedRecentChatActivity();
            requestGuildPresences(Array.from(trackedMemberIds));
            broadcastUpdate();
          }

          // GUILD_MEMBERS_CHUNK: Response from Opcode 8 or chunking (contains live presences & activities)
          if (t === 'GUILD_MEMBERS_CHUNK') {
            if (Array.isArray(d.members)) {
              for (const m of d.members) {
                if (m.user?.id) {
                  cacheMemberFromGuildMember(m);
                }
              }
            }
            if (Array.isArray(d.presences)) {
              for (const p of d.presences) {
                if (p.user?.id) {
                  state.teamPresences[p.user.id] = {
                    status: p.status,
                    client_status: p.client_status,
                    activities: p.activities
                  };
                }
              }
            }
            saveStats();
            broadcastUpdate();
          }

          // Initial Presences & Voice States from GUILD_CREATE
          if (t === 'GUILD_CREATE') {
            if (d.id === GUILD_ID) {
              state.guild.memberCount = d.member_count || state.guild.memberCount;
              state.guild.name = d.name || state.guild.name;

              // Voice states already in guild
              if (Array.isArray(d.voice_states)) {
                for (const vs of d.voice_states) {
                  if (vs.channel_id && vs.user_id) {
                    const ch = state.channels.get(vs.channel_id);
                    state.activeVoiceUsers[vs.user_id] = {
                      userId: vs.user_id,
                      channelId: vs.channel_id,
                      channelName: ch ? ch.name : 'Voice Channel',
                      joinedAt: Date.now(),
                      selfMute: Boolean(vs.self_mute),
                      selfDeaf: Boolean(vs.self_deaf),
                      streaming: Boolean(vs.self_stream)
                    };
                    fetchMemberProfile(vs.user_id);
                  }
                }
              }

              // Presences already in guild
              if (Array.isArray(d.presences)) {
                for (const p of d.presences) {
                  if (p.user?.id) {
                    state.teamPresences[p.user.id] = {
                      status: p.status,
                      client_status: p.client_status,
                      activities: p.activities
                    };
                  }
                }
              }

              requestGuildPresences(Array.from(trackedMemberIds));
              saveStats();
              broadcastUpdate();
            }
          }

          // Real-time PRESENCE_UPDATE (instant sub-second activity updates, zero rate limits)
          if (t === 'PRESENCE_UPDATE') {
            const uid = d.user?.id;
            if (uid) {
              state.teamPresences[uid] = {
                status: d.status,
                client_status: d.client_status,
                activities: d.activities
              };
              // Update user profile fields if sent in PRESENCE_UPDATE (e.g. global avatar/name update)
              if (state.userProfiles[uid] && d.user) {
                if (d.user.avatar) {
                  state.userProfiles[uid].avatar = `https://cdn.discordapp.com/avatars/${uid}/${d.user.avatar}.${d.user.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`;
                }
                if (d.user.username) {
                  state.userProfiles[uid].username = d.user.username;
                }
                if (d.user.global_name) {
                  state.userProfiles[uid].displayName = d.user.global_name;
                }
              }
              if (trackedMemberIds.has(uid)) {
                broadcastUpdate();
              }
            }
          }

          // Real-time USER_UPDATE (Global avatar, banner, or username changed)
          if (t === 'USER_UPDATE') {
            const uid = d.id;
            if (uid && state.userProfiles[uid]) {
              const existing = state.userProfiles[uid];
              const avatarHash = d.avatar;
              const avatarUrl = avatarHash
                ? `https://cdn.discordapp.com/avatars/${uid}/${avatarHash}.${avatarHash.startsWith('a_') ? 'gif' : 'png'}?size=256`
                : existing.avatar;
              const decoUrl = d.avatar_decoration_data?.asset
                ? `https://cdn.discordapp.com/avatar-decoration-presets/${d.avatar_decoration_data.asset}.png?size=240&passthrough=true`
                : existing.decoration;
              
              state.userProfiles[uid] = {
                ...existing,
                username: d.username || existing.username,
                displayName: existing.displayName || d.global_name || d.username,
                avatar: avatarUrl,
                decoration: decoUrl
              };
              broadcastUpdate();
            }
          }

          // Real-time GUILD_MEMBER_UPDATE (Role added, changed, or removed)
          if (t === 'GUILD_MEMBER_UPDATE') {
            const uid = d.user?.id;
            if (uid) {
              const roles = d.roles || [];
              const hasLeadership = roles.some(r => LEADERSHIP_ROLE_IDS.includes(r));
              if (hasLeadership) {
                const isNew = !trackedMemberIds.has(uid);
                trackedMemberIds.add(uid);
                cacheMemberFromGuildMember(d);

                // Request live presence immediately if newly added or missing presence
                if (isNew || !state.teamPresences[uid]) {
                  requestGuildPresences([uid]);
                }

                // Non-blocking banner fetch in background
                if (!state.userProfiles[uid]?.banner) {
                  fetchMemberProfile(uid).then(() => {
                    broadcastUpdate();
                  }).catch(() => {});
                }

                saveStats();
                broadcastUpdate();
              } else if (trackedMemberIds.has(uid)) {
                // Member removed from all leadership roles
                trackedMemberIds.delete(uid);
                // DO NOT delete state.teamPresences[uid] or state.userProfiles[uid]
                // Preserving presence in cache prevents glitches if role is reassigned
                saveStats();
                broadcastUpdate();
              }
            }
          }

          // Real-time GUILD_MEMBER_REMOVE (Member left or removed from server)
          if (t === 'GUILD_MEMBER_REMOVE') {
            const uid = d.user?.id;
            if (uid && trackedMemberIds.has(uid)) {
              trackedMemberIds.delete(uid);
              saveStats();
              broadcastUpdate();
            }
          }

          // Real-time MESSAGE_CREATE (Chat Activity & Commands)
          if (t === 'MESSAGE_CREATE') {
            if (d.guild_id === GUILD_ID && d.author && !d.author.bot) {
              const msgContent = (d.content || '').trim();
              if (
                msgContent.startsWith('!event') ||
                msgContent.startsWith('.event') ||
                msgContent.startsWith('/event')
              ) {
                handleEventTextCommand(d);
              }

              const author = d.author;
              const uid = author.id;
              const avatarUrl = author.avatar
                ? `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.${author.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`
                : null;

              if (!state.chatStats[uid]) {
                state.chatStats[uid] = {
                  userId: uid,
                  username: author.username,
                  displayName: author.global_name || author.username,
                  avatar: avatarUrl,
                  messageCount: 0,
                  lastMessageAt: Date.now()
                };
              }
              state.chatStats[uid].messageCount += 1;
              state.chatStats[uid].lastMessageAt = Date.now();
              state.chatStats[uid].displayName = author.global_name || author.username;
              state.chatStats[uid].avatar = avatarUrl;

              broadcastUpdate();
            }
          }

          // Real-time VOICE_STATE_UPDATE (VC Activity)
          if (t === 'VOICE_STATE_UPDATE') {
            if (d.guild_id === GUILD_ID && d.user_id) {
              const uid = d.user_id;
              const now = Date.now();

              // User disconnected from VC
              if (!d.channel_id) {
                if (state.activeVoiceUsers[uid]) {
                  const session = state.activeVoiceUsers[uid];
                  const sessionSeconds = Math.max(1, Math.floor((now - session.joinedAt) / 1000));
                  if (!state.vcStats[uid]) {
                    const u = state.userProfiles[uid] || {};
                    state.vcStats[uid] = {
                      userId: uid,
                      username: u.username || 'Member',
                      displayName: u.displayName || u.username || 'Member',
                      avatar: u.avatar || null,
                      totalVoiceSeconds: 0,
                      lastActiveAt: now
                    };
                  }
                  state.vcStats[uid].totalVoiceSeconds += sessionSeconds;
                  state.vcStats[uid].lastActiveAt = now;
                  delete state.activeVoiceUsers[uid];
                }
              } else {
                // User joined or moved channel
                const ch = state.channels.get(d.channel_id);
                const prev = state.activeVoiceUsers[uid];
                state.activeVoiceUsers[uid] = {
                  userId: uid,
                  channelId: d.channel_id,
                  channelName: ch ? ch.name : (d.channel_id ? 'Voice Channel' : ''),
                  joinedAt: prev ? prev.joinedAt : now,
                  selfMute: Boolean(d.self_mute),
                  selfDeaf: Boolean(d.self_deaf),
                  streaming: Boolean(d.self_stream)
                };
                fetchMemberProfile(uid);
              }

              broadcastUpdate();
            }
          }

          // Real-time INTERACTION_CREATE (Buttons: Create Ticket, Approve, Reject, Close Ticket)
          if (t === 'INTERACTION_CREATE') {
            handleInteraction(d);
          }
        }
      } catch (err) {
        console.error('[Gateway] Message handling error:', err.message);
      }
    };

    gatewayWs.onclose = (event) => {
      let reason = '';
      if (event.code === 4004) reason = ' (Authentication failed - Invalid DISCORD_TOKEN)';
      if (event.code === 4014) reason = ' (Disallowed Intents - Enable Presence, Server Members, and Message Content intents in Discord Developer Portal)';
      console.warn(`[Gateway] Closed with code ${event.code}${reason}. Reconnecting in 5s...`);
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(connectGateway, 5000);
    };

    gatewayWs.onerror = (err) => {
      console.error('[Gateway] WebSocket error:', err.message || err);
    };
  } catch (err) {
    console.error('[Gateway] Connection initialization failed:', err.message);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectGateway, 5000);
  }
}

// ─── HTTP REST & SSE SERVER ───
const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap for POST payloads
const MAX_SSE_CLIENTS = 100;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  const allowedOrigins = ['https://mellowcafe.site', 'https://www.mellowcafe.site', 'https://mellow-cafe-zeta.vercel.app'];
  if (allowedOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

function readJsonBodyWithLimit(req, res, onParsed) {
  let bodyBytes = 0;
  let aborted = false;
  const chunks = [];

  req.on('data', (chunk) => {
    if (aborted) return;
    bodyBytes += chunk.length;
    if (bodyBytes > MAX_BODY_BYTES) {
      aborted = true;
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Payload too large' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    const bodyStr = Buffer.concat(chunks).toString('utf8');
    let parsed = {};
    try {
      parsed = JSON.parse(bodyStr || '{}');
    } catch {
      parsed = {};
    }
    onParsed(parsed);
  });
}

const server = http.createServer((req, res) => {
  let urlObj;
  try {
    urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid request URL' }));
    return;
  }
  const pathname = urlObj.pathname;

  // Security & CORS headers
  const reqOrigin = req.headers.origin || '';
  const resolvedOrigin = isAllowedOrigin(reqOrigin) ? reqOrigin : 'https://mellowcafe.site';

  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Access-Control-Allow-Origin', resolvedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // SSE Stream endpoint
  if (pathname === '/api/stream') {
    if (state.connectedClientsSSE.size >= MAX_SSE_CLIENTS) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Too many active stream connections' }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': resolvedOrigin
    });

    res.write(`data: ${JSON.stringify(getActivityResponseData())}\n\n`);
    state.connectedClientsSSE.add(res);

    req.on('close', () => {
      state.connectedClientsSSE.delete(res);
    });
    return;
  }

  // /api/events endpoint (serves live events for website)
  if (pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': resolvedOrigin
    });
    res.end(JSON.stringify(loadEvents()));
    return;
  }

  // /api/team endpoint (exact schema for discordPresenceService.js)
  if (pathname === '/api/team') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache'
    });
    res.end(JSON.stringify(getTeamResponseData()));
    return;
  }

  // /api/apply endpoint (creates staff channel & embed in Discord)
  if (pathname === '/api/apply') {
    if (req.method === 'POST') {
      readJsonBodyWithLimit(req, res, async (body) => {
        req.body = body;

        // Direct server-side member verification using bot token
        if (body.action === 'check_membership_direct') {
          const userId = String(body.userId || '').trim();
          if (userId && /^\d{17,20}$/.test(userId) && BOT_TOKEN) {
            try {
              const memberRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, {
                headers: { Authorization: `Bot ${BOT_TOKEN}` },
                signal: AbortSignal.timeout(5000)
              });
              if (memberRes.status === 200) {
                const memberData = await memberRes.json();
                res.writeHead(200, {
                  'Content-Type': 'application/json',
                  'Access-Control-Allow-Origin': resolvedOrigin
                });
                res.end(JSON.stringify({
                  success: true,
                  isMember: true,
                  member: {
                    userId: memberData.user?.id || userId,
                    username: memberData.user?.username || '',
                    nick: memberData.nick || null,
                    joinedAt: memberData.joined_at,
                    roles: memberData.roles || []
                  }
                }));
                return;
              } else if (memberRes.status === 404) {
                res.writeHead(200, {
                  'Content-Type': 'application/json',
                  'Access-Control-Allow-Origin': resolvedOrigin
                });
                res.end(JSON.stringify({
                  success: true,
                  isMember: false,
                  message: 'You are not a member of the Mellow Café Discord server.'
                }));
                return;
              }
            } catch (err) {
              console.warn('[Bot Server] check_membership_direct error:', err.message);
            }
          }
        }

        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (data) => {
          res.writeHead(res.statusCode || 200, {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': resolvedOrigin
          });
          res.end(JSON.stringify(data));
          return res;
        };
        try {
          const { default: applyHandler } = await import('../api/apply.js');
          return applyHandler(req, res);
        } catch (applyErr) {
          console.error('[Bot Server] /api/apply error:', applyErr);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal server error' }));
          return;
        }
      });
      return;
    }
  }

  // /api/visit endpoint (logs visitor telemetry)
  if (pathname === '/api/visit') {
    readJsonBodyWithLimit(req, res, async (body) => {
      req.body = body;
      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (data) => {
        res.writeHead(res.statusCode || 200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': resolvedOrigin
        });
        res.end(JSON.stringify(data));
        return res;
      };
      try {
        const { default: visitHandler } = await import('../api/visit.js');
        return visitHandler(req, res);
      } catch (visitErr) {
        console.error('[Bot Server] /api/visit error:', visitErr);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
        return;
      }
    });
    return;
  }

  // /api/activity endpoint (complete live server, chat & vc activity)
  if (pathname === '/api/activity' || pathname === '/api/server') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache'
    });
    res.end(JSON.stringify(getActivityResponseData()));
    return;
  }

  // /health check
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      bot: 'Mellow Cafe Real-time Bot',
      uptime: process.uptime(),
      connectedClients: state.connectedClientsSSE.size,
      activeVoiceUsers: Object.keys(state.activeVoiceUsers).length,
      trackedChatters: Object.keys(state.chatStats).length
    }));
    return;
  }

  // Bot Status Dashboard HTML
  if (pathname === '/') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';"
    });
    const activity = getActivityResponseData();
    const safeGuildName = escapeHtml(activity.server?.name || 'Mellow Café');
    const safeMemberCount = Number(activity.server?.memberCount) || 0;
    const safeVoiceCount = Number(activity.server?.voiceCount) || 0;
    const safeTopChatCount = Array.isArray(activity.topChat) ? activity.topChat.length : 0;
    res.end(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Mellow Café Discord Bot API</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { background: #0c0d12; color: #f2f3f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 30px; margin: 0; }
          .container { max-width: 800px; margin: 0 auto; background: #14161f; border-radius: 14px; padding: 24px; border: 1px solid rgba(255,255,255,0.08); box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
          h1 { color: #ff4d8d; font-size: 24px; display: flex; align-items: center; gap: 10px; }
          .badge { display: inline-block; padding: 4px 10px; background: rgba(35, 165, 90, 0.2); border: 1px solid #23a55a; border-radius: 20px; font-size: 12px; color: #23a55a; font-weight: bold; }
          .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 20px 0; }
          .stat-box { background: rgba(255,255,255,0.03); padding: 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.05); }
          .stat-val { font-size: 20px; font-weight: bold; color: #38bdf8; }
          .stat-lbl { font-size: 12px; color: #94a3b8; text-transform: uppercase; margin-top: 4px; }
          a { color: #ff4d8d; text-decoration: none; font-weight: 500; }
          code { background: rgba(255,255,255,0.08); padding: 2px 6px; border-radius: 4px; font-size: 13px; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>
            <span>Mellow Café Bot Gateway</span>
            <span class="badge">● ONLINE &amp; SYNCING</span>
          </h1>
          <p>Real-time presence and activity tracking server is operating smoothly on port ${Number(PORT)}.</p>
          <div class="grid">
            <div class="stat-box">
              <div class="stat-val">${safeGuildName}</div>
              <div class="stat-lbl">Guild Name</div>
            </div>
            <div class="stat-box">
              <div class="stat-val">${safeMemberCount}</div>
              <div class="stat-lbl">Total Members</div>
            </div>
            <div class="stat-box">
              <div class="stat-val">${safeVoiceCount}</div>
              <div class="stat-lbl">Active in Voice</div>
            </div>
            <div class="stat-box">
              <div class="stat-val">${safeTopChatCount}</div>
              <div class="stat-lbl">Top Chatters Ranked</div>
            </div>
          </div>
          <h3>API Endpoints</h3>
          <ul>
            <li><a href="/api/activity"><code>/api/activity</code></a> - Complete Server Activity, Top 10 Chat & Top 10 VC</li>
            <li><a href="/api/team"><code>/api/team</code></a> - Team & Owner Live Presences</li>
            <li><a href="/api/stream"><code>/api/stream</code></a> - Server-Sent Events (SSE) Live Push Stream</li>
            <li><a href="/health"><code>/health</code></a> - Health status</li>
          </ul>
        </div>
      </body>
      </html>
    `);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

// ─── START BOT & SERVER ───
loadPersistedStats();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ══════════════════════════════════════════════════════
   🎵 MELLOW CAFÉ REAL-TIME DISCORD BOT IS RUNNING!
   📡 API Server listening on: http://0.0.0.0:${PORT} (Port ${PORT})
   👥 Tracked Leadership IDs: ${Array.from(trackedMemberIds).join(', ')}
   👑 Role IDs: ${Object.entries(ROLE_IDS).map(([k, v]) => `${k}:${v}`).join(', ')}
   🏰 Guild Target ID: ${GUILD_ID}
  ══════════════════════════════════════════════════════
  `);
  connectGateway();
  registerEventSlashCommands();
});
