/**
 * Mellow Café - Discord Team & Leadership API Handler
 * Handles GET /api/team
 * 
 * Features:
 * - Anti-flood rate limiting: 60 requests/minute per client IP
 * - Server-side response caching (4-second TTL) to protect Discord REST API
 * - In-flight promise deduplication (single outbound request during traffic spikes)
 * - Security headers & zero credential leakage
 */

import {
  getClientIp,
  checkRateLimit,
  applySecurityHeaders,
  applyCorsHeaders
} from './security.js';

const BOT_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '1503443207244218408';

const TEAM_IDS = [
  '1508779403545542818', // Dexx (Ownz)
  '1282776755144360022', // Julius (Ownz)
  '1540719864665210924', // Darsh (Ownz)
  '1508395342805340229', // ReV (Ownz)
  '1508571843861413998', // Yuki (Ownz)
  '1506542771383701535', // Phuchka (Management)
  '1546844624017162259', // Vamp (Management)
  '1504520866535575622', // K4ISER (Staff)
  '1538478969924485232'  // Pyaari Biryani (Staff)
];

const DEFAULT_ROLES_MAP = {
  '1508779403545542818': [
    { name: "Founder & Lead", color: "#ff4d8d" },
    { name: "Server Owner", color: "#f43f5e" },
    { name: "Mellow Elite", color: "#5865f2" },
    { name: "Bot Developer", color: "#38bdf8" },
    { name: "Level 100", color: "#f59e0b" },
    { name: "Server Booster", color: "#f472b6" }
  ],
  '1282776755144360022': [
    { name: "Server Owner", color: "#ec4899" },
    { name: "Operations Lead", color: "#f97316" },
    { name: "Community Guard", color: "#10b981" },
    { name: "Server Booster", color: "#f472b6" },
    { name: "VIP Patron", color: "#a855f7" }
  ],
  '1540719864665210924': [
    { name: "Co-Founder & Owner", color: "#f43f5e" },
    { name: "Bot Architect", color: "#6366f1" },
    { name: "Security Lead", color: "#06b6d4" },
    { name: "Café VIP", color: "#eab308" },
    { name: "Server Booster", color: "#f472b6" }
  ],
  '1508395342805340229': [
    { name: "Server Owner", color: "#38bdf8" },
    { name: "24/7 Lo-Fi Host", color: "#a855f7" },
    { name: "Sound Architect", color: "#34d399" },
    { name: "Active Developer", color: "#60a5fa" },
    { name: "Server Booster", color: "#f472b6" }
  ],
  '1508571843861413998': [
    { name: "Supreme Owner", color: "#c084fc" },
    { name: "Trust & Safety", color: "#38bdf8" },
    { name: "High Staff", color: "#f43f5e" },
    { name: "VIP Patron", color: "#f472b6" },
    { name: "Server Booster", color: "#f472b6" }
  ]
};

// In-memory cache & single-flight lock
let cachedTeamData = null;
let lastTeamFetchTime = 0;
const CACHE_TTL_MS = 4000; // 4 seconds
let inFlightFetchPromise = null;

async function executeTeamFetch() {
  // 1. Try bot tracking endpoint first
  let remoteBotData = {};
  try {
    const remoteUrl = (process.env.VITE_BOT_API_URL || process.env.BOT_API_URL || 'http://ger.visionhost.cloud:2068').replace(/\/$/, '') + '/api/team';
    const rRes = await fetch(remoteUrl, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
      signal: AbortSignal.timeout(3000)
    });
    if (rRes.ok) {
      const data = await rRes.json();
      if (data && typeof data === 'object' && Object.keys(data).length > 0) {
        cachedTeamData = data;
        lastTeamFetchTime = Date.now();
        return data;
      }
    }
  } catch {}

  // 2. Fetch Guild Roles
  const guildRolesMap = new Map();
  if (BOT_TOKEN) {
    try {
      const rolesRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/roles`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
        signal: AbortSignal.timeout(3000)
      });
      if (rolesRes.ok) {
        const rolesJson = await rolesRes.json();
        for (const r of rolesJson) {
          if (r.name !== '@everyone') {
            guildRolesMap.set(r.id, {
              id: r.id,
              name: r.name,
              color: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : '#94a3b8',
              position: r.position
            });
          }
        }
      }
    } catch {}
  }

  const teamData = {};

  // 3. Query profiles from Discord REST
  if (BOT_TOKEN) {
    await Promise.all(TEAM_IDS.map(async (id) => {
      try {
        const [uRes, gmRes] = await Promise.all([
          fetch(`https://discord.com/api/v10/users/${id}`, {
            headers: { Authorization: `Bot ${BOT_TOKEN}` },
            signal: AbortSignal.timeout(3000)
          }),
          fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${id}`, {
            headers: { Authorization: `Bot ${BOT_TOKEN}` },
            signal: AbortSignal.timeout(3000)
          }).catch(() => null)
        ]);

        if (uRes.ok) {
          const u = await uRes.json();
          const gm = gmRes && gmRes.ok ? await gmRes.json() : null;
          const rBot = remoteBotData[id];

          let avatarUrl = null;
          if (gm?.avatar) {
            avatarUrl = `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${id}/avatars/${gm.avatar}.${gm.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`;
          } else if (u.avatar) {
            avatarUrl = `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`;
          } else {
            avatarUrl = rBot?.avatar || null;
          }

          let bannerUrl = null;
          if (gm?.banner) {
            bannerUrl = `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${id}/banners/${gm.banner}.${gm.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024`;
          } else if (u.banner) {
            bannerUrl = `https://cdn.discordapp.com/banners/${u.id}/${u.banner}.${u.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024`;
          } else {
            bannerUrl = rBot?.banner || null;
          }

          const decoUrl = u.avatar_decoration_data?.asset
            ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
            : (rBot?.decoration || null);

          const bannerColor = u.banner_color || (u.accent_color !== null && u.accent_color !== undefined ? `#${u.accent_color.toString(16).padStart(6, '0')}` : null);

          let resolvedRoles = [];
          if (gm?.roles && Array.isArray(gm.roles) && guildRolesMap.size > 0) {
            for (const rid of gm.roles) {
              const roleObj = guildRolesMap.get(rid);
              if (roleObj) resolvedRoles.push(roleObj);
            }
            resolvedRoles.sort((a, b) => b.position - a.position);
          }
          if (resolvedRoles.length === 0) {
            resolvedRoles = DEFAULT_ROLES_MAP[id] || [];
          }

          const status = rBot?.status || 'online';
          const desktop = rBot?.desktop || 'online';
          const mobile = rBot?.mobile || 'offline';
          const web = rBot?.web || 'offline';
          const customStatus = rBot?.customStatus || null;
          const rawActivities = rBot?.activities || [];

          let spotify = rBot?.spotify || null;
          if (!spotify) {
            const spAct = rawActivities.find(a => a.type === 2 || (a.name || '').toLowerCase() === 'spotify');
            if (spAct) {
              let albumArt = null;
              const asset = spAct.assets?.large_image;
              if (asset) {
                if (asset.startsWith('spotify:')) albumArt = `https://i.scdn.co/image/${asset.replace('spotify:', '')}`;
                else if (asset.startsWith('http://') || asset.startsWith('https://')) albumArt = asset;
                else if (asset.startsWith('mp:external/')) albumArt = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`;
              }
              spotify = {
                song: spAct.details || '',
                artist: spAct.state || '',
                album: spAct.assets?.large_text || '',
                album_art_url: albumArt,
                timestamps: spAct.timestamps || null
              };
            }
          }

          const gameActivities = rawActivities.filter(a => a.type !== 4 && a.type !== 2 && (a.name || '').toLowerCase() !== 'spotify');
          const isOffline = status === 'offline';

          teamData[id] = {
            id: u.id,
            username: u.username,
            displayName: gm?.nick || u.global_name || u.username,
            avatar: avatarUrl,
            banner: bannerUrl,
            bannerColor,
            decoration: decoUrl,
            clanTag: u.clan?.tag || null,
            roles: resolvedRoles,
            roleIds: gm?.roles || [],
            status,
            desktop,
            mobile,
            web,
            customStatus,
            spotify: isOffline ? null : spotify,
            activities: isOffline ? [] : gameActivities,
            lastUpdated: Date.now()
          };
        }
      } catch {}
    }));
  }

  if (Object.keys(teamData).length > 0) {
    cachedTeamData = teamData;
    lastTeamFetchTime = Date.now();
  }

  return cachedTeamData || {};
}

export default async function handler(req, res) {
  applySecurityHeaders(res, { cache: 'public, max-age=3, s-maxage=3, stale-while-revalidate=5' });
  applyCorsHeaders(req, res, { methods: 'GET, OPTIONS' });
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  // ─── RATE LIMIT (MAX 60 REQ/MIN PER IP) ───
  const clientIp = getClientIp(req);
  const rateLimitResult = checkRateLimit(`team:${clientIp}`, { max: 60, windowMs: 60 * 1000 });
  if (!rateLimitResult.allowed) {
    return res.status(429).json({ error: 'Rate limit exceeded for team status updates.' });
  }

  const now = Date.now();
  if (cachedTeamData && (now - lastTeamFetchTime < CACHE_TTL_MS)) {
    return res.status(200).json(cachedTeamData);
  }

  // Deduplicate concurrent incoming requests
  if (!inFlightFetchPromise) {
    inFlightFetchPromise = executeTeamFetch().finally(() => {
      inFlightFetchPromise = null;
    });
  }

  try {
    const data = await inFlightFetchPromise;
    return res.status(200).json(data);
  } catch {
    return res.status(200).json(cachedTeamData || {});
  }
}
