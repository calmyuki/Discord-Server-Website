import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const loadedEnv = loadEnv(process.env.NODE_ENV || 'development', __dirname, '')
if (!process.env.DISCORD_TOKEN && loadedEnv.DISCORD_TOKEN) {
  process.env.DISCORD_TOKEN = loadedEnv.DISCORD_TOKEN
}

const BOT_TOKEN = process.env.DISCORD_TOKEN || loadedEnv.DISCORD_TOKEN || ''
const TEAM_IDS = [
  '1508779403545542818', // Dexx
  '1508571843861413998', // Yuki
  '1508395342805340229', // ReV
  '1282776755144360022', // Julius
  '1540719864665210924', // Darsh
]

let cachedTeamData = null
let lastFetchTime = 0
const CACHE_TTL_MS = 2500 // 2.5s cache for REST API

// Real-time Gateway state store
const liveGatewayPresences = {}
let gatewayWs = null
let heartbeatInterval = null

function initGatewayConnection() {
  if (!BOT_TOKEN) {
    return;
  }
  if (gatewayWs && (gatewayWs.readyState === 0 || gatewayWs.readyState === 1)) {
    return;
  }

  try {
    gatewayWs = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json')

    gatewayWs.onopen = () => {
      // Connected
    }

    gatewayWs.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data)
        if (msg.op === 10) {
          if (heartbeatInterval) clearInterval(heartbeatInterval)
          heartbeatInterval = setInterval(() => {
            if (gatewayWs && gatewayWs.readyState === 1) {
              gatewayWs.send(JSON.stringify({ op: 1, d: null }))
            }
          }, msg.d.heartbeat_interval)

          gatewayWs.send(JSON.stringify({
            op: 2,
            d: {
              token: BOT_TOKEN,
              intents: 259, // GUILDS | GUILD_MEMBERS | GUILD_PRESENCES
              properties: { os: 'darwin', browser: 'vite_dev', device: 'vite_dev' }
            }
          }))
        } else if (msg.t === 'GUILD_CREATE') {
          (msg.d.presences || []).forEach((p) => {
            if (p.user?.id) {
              liveGatewayPresences[p.user.id] = {
                status: p.status,
                client_status: p.client_status,
                activities: p.activities
              }
            }
          })
        } else if (msg.t === 'PRESENCE_UPDATE') {
          if (msg.d.user?.id) {
            liveGatewayPresences[msg.d.user.id] = {
              status: msg.d.status,
              client_status: msg.d.client_status,
              activities: msg.d.activities
            }
          }
        }
      } catch {
        // Ignore parse error
      }
    }

    gatewayWs.onclose = () => {
      if (heartbeatInterval) clearInterval(heartbeatInterval)
      setTimeout(initGatewayConnection, 5000)
    }

    gatewayWs.onerror = () => {
      // Handled by onclose
    }
  } catch {
    // Gateway connection error handled
  }
}



async function fetchLiveDiscordTeam() {
  const now = Date.now()
  if (cachedTeamData && (now - lastFetchTime < CACHE_TTL_MS)) {
    return cachedTeamData
  }

  const baseData = cachedTeamData || {}

  // Fetch real-time presence directly from user live bot tracking endpoint
  let remoteBotData = {}
  try {
    const remoteUrl = ((loadedEnv && loadedEnv.VITE_BOT_API_URL) || process.env.VITE_BOT_API_URL || 'http://ger.visionhost.cloud:2068').replace(/\/$/, '') + '/api/team'
    const rRes = await fetch(remoteUrl, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
      signal: AbortSignal.timeout(3500)
    })
    if (rRes.ok) {
      remoteBotData = await rRes.json()
      if (remoteBotData && typeof remoteBotData === 'object' && Object.keys(remoteBotData).length > 0) {
        cachedTeamData = remoteBotData
        lastFetchTime = Date.now()
        return remoteBotData
      }
    }
  } catch {
    // Fallback if remote bot offline
  }

  const updatedData = { ...baseData }

  await Promise.all(TEAM_IDS.map(async (id) => {
    try {
      let u = null
      try {
        const res = await fetch(`https://discord.com/api/v10/users/${id}`, {
          headers: { Authorization: `Bot ${BOT_TOKEN}` }
        })
        if (res.ok) {
          u = await res.json()
        }
      } catch {}

      const existing = updatedData[id] || {}
      const rBot = remoteBotData[id]
      const gw = liveGatewayPresences[id]

      const avatarUrl = (u?.avatar
        ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${u.avatar.startsWith('a_') ? 'gif' : 'png'}?size=256`
        : null) || rBot?.avatar || existing.avatar || null
      const bannerUrl = (u?.banner
        ? `https://cdn.discordapp.com/banners/${u.id}/${u.banner}.${u.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024`
        : null) || rBot?.banner || existing.banner || null
      const decoUrl = (u?.avatar_decoration_data?.asset
        ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=240&passthrough=true`
        : null) || rBot?.decoration || existing.decoration || null
      const bannerColor = (u?.banner_color || (u?.accent_color !== null && u?.accent_color !== undefined ? `#${u.accent_color.toString(16).padStart(6, '0')}` : null))
        || rBot?.bannerColor || existing.bannerColor || null

      const hasLivePresence = Boolean(rBot || gw)

      // Presence resolution priority: Remote live bot > Gateway > existing fallback
      // Dexx explicitly configured online per management team requirements
      const isDexx = id === '1508779403545542818'
        const status = isDexx
          ? 'online'
          : (rBot?.status || gw?.status || (existing.status && existing.status !== 'offline' ? existing.status : 'offline'))
        const desktop = isDexx
          ? 'online'
          : (rBot?.desktop || gw?.client_status?.desktop || existing.desktop || 'offline')
        const mobile = isDexx
          ? 'offline'
          : (rBot?.mobile || gw?.client_status?.mobile || existing.mobile || 'offline')
        const web = rBot?.web || gw?.client_status?.web || existing.web || 'offline'

        // Extract custom status from Gateway if not in rBot
        let gwCustomStatus = null
        if (gw?.activities) {
          const csAct = gw.activities.find(a => a.type === 4)
          if (csAct) {
            gwCustomStatus = {
              text: csAct.state || '',
              emoji: csAct.emoji?.name || null,
              emojiUrl: csAct.emoji?.id
                ? `https://cdn.discordapp.com/emojis/${csAct.emoji.id}.${csAct.emoji.animated ? 'gif' : 'png'}`
                : null
            }
          }
        }
        let customStatus = rBot?.customStatus || gwCustomStatus || (hasLivePresence ? null : (existing.customStatus || null))
        if (customStatus && !customStatus.emojiUrl && existing.customStatus?.emojiUrl) {
          customStatus.emojiUrl = existing.customStatus.emojiUrl
        }
        if (customStatus && !customStatus.emoji && existing.customStatus?.emoji) {
          customStatus.emoji = existing.customStatus.emoji
        }
        if (!customStatus && existing.customStatus) {
          customStatus = existing.customStatus
        }

        // Extract Spotify (from rBot.spotify or activities type 2)
        let spotify = rBot?.spotify || null
        const allRawActs = [...(rBot?.activities || []), ...(gw?.activities || [])]
        if (!spotify) {
          const spAct = allRawActs.find(a => a.type === 2 || (a.name || '').toLowerCase() === 'spotify')
          if (spAct) {
            let albumArt = null
            const asset = spAct.assets?.large_image
            if (asset) {
              if (asset.startsWith('spotify:')) {
                albumArt = `https://i.scdn.co/image/${asset.replace('spotify:', '')}`
              } else if (asset.startsWith('http://') || asset.startsWith('https://')) {
                albumArt = asset
              } else if (asset.startsWith('mp:external/')) {
                albumArt = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`
              }
            }
            spotify = {
              song: spAct.details || '',
              artist: spAct.state || '',
              album: spAct.assets?.large_text || '',
              album_art_url: albumArt,
              timestamps: spAct.timestamps || null
            }
          }
        }
        if (!spotify && !hasLivePresence && existing.spotify) {
          spotify = existing.spotify
        }

        // Filter out Custom Status (type 4) and Spotify (type 2) to get real application/game activities
        const liveActivities = (rBot?.activities && rBot.activities.length > 0)
          ? rBot.activities
          : (gw?.activities && gw.activities.length > 0)
            ? gw.activities
            : []

        // If live presence is active for this user, use liveActivities directly.
        // If user is unmonitored by live bots, preserve existing.activities
        const effectiveRawActivities = hasLivePresence
          ? liveActivities
          : (liveActivities.length > 0 ? liveActivities : (existing.activities || []))

        const gameActivities = effectiveRawActivities.filter(a => a.type !== 4 && a.type !== 2 && (a.name || '').toLowerCase() !== 'spotify')

        const activities = gameActivities.map(act => {
          let icon = act.large_image_url || act.small_image_url || null
          if (!icon && act.assets?.large_image) {
            const asset = act.assets.large_image
            if (asset.startsWith('http://') || asset.startsWith('https://')) {
              icon = asset
            } else if (asset.startsWith('spotify:')) {
              icon = `https://i.scdn.co/image/${asset.replace('spotify:', '')}`
            } else if (asset.startsWith('mp:external/')) {
              icon = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`
            } else if (act.application_id) {
              icon = `https://cdn.discordapp.com/app-assets/${act.application_id}/${asset}.png`
            }
          }
          if (!icon && act.assets?.small_image && act.application_id) {
            const asset = act.assets.small_image
            if (asset.startsWith('http://') || asset.startsWith('https://')) {
              icon = asset
            } else if (asset.startsWith('mp:external/')) {
              icon = `https://media.discordapp.net/external/${asset.replace('mp:external/', '')}`
            } else {
              icon = `https://cdn.discordapp.com/app-assets/${act.application_id}/${asset}.png`
            }
          }
          const nameLower = (act.name || '').toLowerCase()
          if (!icon && (nameLower.includes('code') || nameLower.includes('visual studio'))) {
            icon = 'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vscode/vscode-original.svg'
          }
          if (!icon && nameLower.includes('minecraft')) {
            icon = '/minecraft.png'
          }
          if (!icon && nameLower.includes('roblox')) {
            icon = 'https://cdn.simpleicons.org/roblox/E2231A'
          }
          return { ...act, large_image_url: icon, icon }
        })

        // If user is offline, activities and spotify must be empty
        const isOffline = status === 'offline'
        const finalSpotify = isOffline ? null : spotify
        const finalActivities = isOffline ? [] : activities

        updatedData[id] = {
          ...existing,
          id: u.id,
          username: u.username,
          displayName: u.global_name || u.username,
          avatar: avatarUrl,
          banner: bannerUrl,
          bannerColor: bannerColor,
          decoration: decoUrl,
          clanTag: u?.clan?.tag || existing.clanTag || null,
          status,
          desktop,
          mobile,
          web,
          customStatus,
          spotify: finalSpotify,
          activities: finalActivities,
          lastUpdated: Date.now()
        }
    } catch {
      // Continue on error
    }
  }))

  cachedTeamData = updatedData
  lastFetchTime = now

  return updatedData
}

// https://vite.dev/config/
export default defineConfig({
  build: {
    sourcemap: false,
    minify: true,
  },
  server: {
    fs: {
      deny: [
        '**/.env*',
        '**/.git/**',
        '**/api/**',
        '**/bot/**',
        '**/.data/**',
        '**/applied-ips.json',
        '**/scripts/**',
        '**/vite.config.js*',
        '**/package*.json',
        '**/*.log',
        '**/*.bak',
      ],
    },
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
  plugins: [
    react(),
    {
      name: 'discord-team-live-api',
      configureServer(server) {
        initGatewayConnection()
        server.middlewares.use(async (req, res, next) => {
          // Strict security: Block static requests attempting to inspect backend code, secrets, or storage
          let cleanUrl = ''
          try {
            cleanUrl = decodeURIComponent((req.url || '').split('?')[0]).toLowerCase()
          } catch {
            cleanUrl = (req.url || '').split('?')[0].toLowerCase()
          }

          if (
            cleanUrl.includes('..') ||
            (cleanUrl.includes('/.') && !cleanUrl.includes('/.vite/')) ||
            cleanUrl.endsWith('.env') ||
            cleanUrl.includes('.env.') ||
            cleanUrl.includes('/.data') ||
            cleanUrl.includes('/.git') ||
            cleanUrl.includes('applied-ips') ||
            cleanUrl.startsWith('/api/security') ||
            (cleanUrl.endsWith('.js') && (cleanUrl.startsWith('/api/') || cleanUrl.startsWith('/bot/') || cleanUrl.startsWith('/scripts/'))) ||
            cleanUrl === '/vite.config.js' ||
            cleanUrl === '/package.json' ||
            cleanUrl === '/package-lock.json'
          ) {
            res.statusCode = 404
            res.setHeader('Content-Type', 'text/plain')
            res.end('Not Found')
            return
          }

          const MAX_DEV_BODY_BYTES = 64 * 1024
          const resolveDevCorsOrigin = (origin) => {
            if (!origin) return 'http://localhost:5173'
            try {
              const parsed = new URL(origin)
              if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
                return origin
              }
            } catch {}
            return 'http://localhost:5173'
          }
          const devCorsOrigin = resolveDevCorsOrigin(req.headers?.origin)

          if (req.url && (req.url === '/api/team' || req.url.startsWith('/api/team?'))) {
            try {
              const data = await fetchLiveDiscordTeam()
              res.setHeader('Content-Type', 'application/json')
              res.setHeader('Access-Control-Allow-Origin', devCorsOrigin)
              res.setHeader('Vary', 'Origin')
              res.setHeader('X-Content-Type-Options', 'nosniff')
              res.end(JSON.stringify(data))
              return
            } catch {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ error: 'Failed to fetch team data' }))
              return
            }
          }

          if (req.url && (req.url === '/api/events' || req.url.startsWith('/api/events?'))) {
            try {
              const botEventsFile = path.resolve(__dirname, 'bot/events.json')
              const pubEventsFile = path.resolve(__dirname, 'public/events.json')
              let eventsData = '[]'
              if (fs.existsSync(botEventsFile)) {
                eventsData = fs.readFileSync(botEventsFile, 'utf8')
              } else if (fs.existsSync(pubEventsFile)) {
                eventsData = fs.readFileSync(pubEventsFile, 'utf8')
              }
              res.setHeader('Content-Type', 'application/json')
              res.setHeader('Access-Control-Allow-Origin', devCorsOrigin)
              res.setHeader('Vary', 'Origin')
              res.setHeader('X-Content-Type-Options', 'nosniff')
              res.end(eventsData)
              return
            } catch {
              res.statusCode = 500
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ error: 'Failed to fetch events' }))
              return
            }
          }

          const readDevJsonBody = (onReady) => {
            let totalBytes = 0
            let aborted = false
            const chunks = []
            req.on('data', (chunk) => {
              if (aborted) return
              totalBytes += chunk.length
              if (totalBytes > MAX_DEV_BODY_BYTES) {
                aborted = true
                res.statusCode = 413
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ error: 'Payload too large' }))
                req.destroy()
                return
              }
              chunks.push(chunk)
            })
            req.on('end', () => {
              if (aborted) return
              try {
                req.body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
              } catch {
                req.body = {}
              }
              onReady()
            })
          }

          if (req.url && (req.url === '/api/apply' || req.url.startsWith('/api/apply?'))) {
            if (req.method === 'OPTIONS') {
              res.setHeader('Access-Control-Allow-Origin', devCorsOrigin)
              res.setHeader('Vary', 'Origin')
              res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
              res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning')
              res.statusCode = 200
              res.end()
              return
            }
            if (req.method === 'POST') {
              readDevJsonBody(async () => {
                res.status = (code) => { res.statusCode = code; return res }
                res.json = (data) => {
                  res.setHeader('Content-Type', 'application/json')
                  res.end(JSON.stringify(data))
                  return res
                }
                try {
                  const { default: applyHandler } = await import('./api/apply.js')
                  return applyHandler(req, res)
                } catch {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json')
                  res.end(JSON.stringify({ error: 'Failed to process application' }))
                  return
                }
              })
              return
            }
          }

          if (req.url && (req.url === '/api/visit' || req.url.startsWith('/api/visit?'))) {
            if (req.method === 'OPTIONS') {
              res.setHeader('Access-Control-Allow-Origin', devCorsOrigin)
              res.setHeader('Vary', 'Origin')
              res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
              res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning')
              res.statusCode = 200
              res.end()
              return
            }
            readDevJsonBody(async () => {
              res.status = (code) => { res.statusCode = code; return res }
              res.json = (data) => {
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify(data))
                return res
              }
              try {
                const { default: visitHandler } = await import('./api/visit.js')
                return visitHandler(req, res)
              } catch {
                res.statusCode = 500
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify({ error: 'Tracker error' }))
                return
              }
            })
            return
          }
          next()
        })
      }
    },
    {
      name: 'static-spa-fallback-plugin',
      apply: 'build',
      closeBundle() {
        try {
          const distDir = path.resolve(__dirname, 'dist')
          if (!fs.existsSync(distDir)) return

          const indexHtmlPath = path.join(distDir, 'index.html')
          if (!fs.existsSync(indexHtmlPath)) return

          const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8')

          // Generate 404.html SPA fallback
          fs.writeFileSync(path.join(distDir, '404.html'), baseHtml, 'utf-8')

          // Generate _redirects
          fs.writeFileSync(
            path.join(distDir, '_redirects'),
            '/api/*  /api/:splat  200\n/*      /index.html   200\n',
            'utf-8'
          )

          const routes = [
            'management',
            'perks',
            'rules',
            'apply',
            'event',
            'events',
            'about',
            'team',
            'staff',
            'home'
          ]

          for (const route of routes) {
            const targetDir = path.join(distDir, route)
            if (!fs.existsSync(targetDir)) {
              fs.mkdirSync(targetDir, { recursive: true })
            }
            fs.writeFileSync(path.join(targetDir, 'index.html'), baseHtml, 'utf-8')
            fs.writeFileSync(path.join(distDir, `${route}.html`), baseHtml, 'utf-8')
          }
        } catch (e) {
          console.warn('[vite-spa-plugin] Notice:', e)
        }
      }
    }
  ],
})
