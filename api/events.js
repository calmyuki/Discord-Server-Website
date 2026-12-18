/**
 * Mellow Café - Live Discord Events API Handler
 * Handles GET /api/events
 * 
 * Production architecture for Vercel + VPS:
 * 1. Queries real-time events from VPS Bot API (http://ger.visionhost.cloud:2068/api/events)
 * 2. If VPS bot is unreachable, queries Discord Scheduled Events API directly via Bot Token
 * 3. Falls back to committed events data
 */

import fs from 'node:fs';
import path from 'node:path';
import { applySecurityHeaders, applyCorsHeaders, getClientIp, checkRateLimit } from './security.js';

const BOT_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '1503443207244218408';

const COLOR_PALETTE = [
  '#ff3366', // Rose Pink
  '#a855f7', // Electric Purple
  '#00d2ff', // Sky Cyan
  '#f59e0b', // Amber Gold
  '#10b981', // Emerald Green
  '#ec4899', // Hot Pink
];

export default async function handler(req, res) {
  applySecurityHeaders(res, { cache: 'no-store, no-cache, must-revalidate' });
  applyCorsHeaders(req, res, { methods: 'GET, OPTIONS' });
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use GET.' });
  }

  // Rate limiting (120 req/min per IP)
  const clientIp = getClientIp(req);
  const rateLimitResult = checkRateLimit(`events:${clientIp}`, { max: 120, windowMs: 60 * 1000 });
  if (!rateLimitResult.allowed) {
    return res.status(429).json({ error: 'Rate limit exceeded for events.' });
  }

  // 1. Try VPS Bot API first (server-to-server HTTP request from Vercel to VPS)
  try {
    const remoteBotUrl = (process.env.VITE_BOT_API_URL || process.env.BOT_API_URL || 'http://ger.visionhost.cloud:2068').replace(/\/$/, '') + '/api/events';
    const botRes = await fetch(remoteBotUrl, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
      signal: AbortSignal.timeout(3500)
    });

    if (botRes.ok) {
      const botData = await botRes.json();
      if (Array.isArray(botData)) {
        return res.status(200).json(botData);
      }
    }
  } catch (err) {
    // VPS bot unreachable, proceed to Discord REST fallback
  }

  // 2. Try official Discord Scheduled Events REST API
  if (BOT_TOKEN && GUILD_ID) {
    try {
      const discordEventsRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/scheduled-events`, {
        headers: {
          Authorization: `Bot ${BOT_TOKEN}`
        },
        signal: AbortSignal.timeout(3500)
      });

      if (discordEventsRes.ok) {
        const scheduledEvents = await discordEventsRes.json();
        if (Array.isArray(scheduledEvents) && scheduledEvents.length > 0) {
          const formatted = scheduledEvents.map((ev, idx) => {
            const startTime = ev.scheduled_start_time ? new Date(ev.scheduled_start_time) : null;
            const timeStr = startTime ? startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Scheduled';
            return {
              id: ev.id,
              title: ev.name || 'Discord Event',
              desc: ev.description || '',
              time: timeStr,
              location: ev.entity_metadata?.location || '☕ Mellow Cafe Discord',
              prize: 'Winner Glory',
              price: 'Winner Glory',
              badge: 'Discord Event',
              tag: 'Official Event',
              color: COLOR_PALETTE[idx % COLOR_PALETTE.length],
              createdAt: ev.scheduled_start_time
            };
          });
          return res.status(200).json(formatted);
        }
      }
    } catch (err) {
      // Fallback
    }
  }

  // 3. Fallback to local files if available (in repository build)
  try {
    const botEventsPath = path.resolve(process.cwd(), 'bot/events.json');
    if (fs.existsSync(botEventsPath)) {
      const data = JSON.parse(fs.readFileSync(botEventsPath, 'utf8'));
      if (Array.isArray(data)) return res.status(200).json(data);
    }
    const publicEventsPath = path.resolve(process.cwd(), 'public/events.json');
    if (fs.existsSync(publicEventsPath)) {
      const data = JSON.parse(fs.readFileSync(publicEventsPath, 'utf8'));
      if (Array.isArray(data)) return res.status(200).json(data);
    }
  } catch {}

  return res.status(200).json([]);
}
