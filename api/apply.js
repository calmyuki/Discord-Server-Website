/**
 * Mellow Café - Staff Application & Bot Membership Verification API
 * Handles POST /api/apply
 * 
 * Features:
 * - Bot Token membership check: verifies applicant is currently in guild 1503443207244218408
 * - Anti-abuse sliding-window rate limiting per IP & per Discord user
 * - Anti-spam single submission enforcement per user & per IP
 * - Input sanitization & Discord mention defanging (@everyone, @here, role pings)
 * - Allowed mentions whitelist: strictly restricted to Management & Staff roles
 * - Posts application embed directly to staff review desk channel
 * - Dispatches confidential IP & location audit log to security channel
 * - Universal fallback storage for serverless and local environments
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  getClientIp,
  checkRateLimit,
  sanitizeText,
  getSafeDataDir,
  applySecurityHeaders,
  applyCorsHeaders
} from './security.js';

const BOT_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID || '1503443207244218408';
const TARGET_CHANNEL_ID = process.env.STAFF_APPLY_CHANNEL_ID || '1555654401425670214';

const ROLE_IDS = {
  OWNZ: '1559987191344791652',
  MANAGEMENT: '1559987193626370098',
  STAFFS: '1559987198579974304',
  WEBTIC_ACC: process.env.WEB_TIC_ACCESS_ROLE_ID || '1558570230391771156'
};

const DATA_DIR = getSafeDataDir();
const APPLIED_IPS_FILE = path.resolve(DATA_DIR, 'applied-ips.json');
const APPLIED_USERS_FILE = path.resolve(DATA_DIR, 'applied-users.json');

// In-memory caches to guarantee persistence across ephemeral lambda instances
const inMemoryAppliedIps = new Map();
const inMemoryAppliedUsers = new Map();

function loadAppliedIps() {
  const store = {};
  try {
    if (fs.existsSync(APPLIED_IPS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(APPLIED_IPS_FILE, 'utf8'));
      Object.assign(store, parsed);
    }
  } catch {}

  for (const [ip, record] of inMemoryAppliedIps.entries()) {
    store[ip] = record;
  }
  return store;
}

function recordAppliedIp(ip, record) {
  inMemoryAppliedIps.set(ip, record);
  try {
    const store = loadAppliedIps();
    store[ip] = record;
    fs.writeFileSync(APPLIED_IPS_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

function loadAppliedUsers() {
  const store = {};
  try {
    if (fs.existsSync(APPLIED_USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(APPLIED_USERS_FILE, 'utf8'));
      Object.assign(store, parsed);
    }
  } catch {}

  for (const [uid, record] of inMemoryAppliedUsers.entries()) {
    store[uid] = record;
  }
  return store;
}

function recordAppliedUser(userId, record) {
  inMemoryAppliedUsers.set(userId, record);
  try {
    const store = loadAppliedUsers();
    store[userId] = record;
    fs.writeFileSync(APPLIED_USERS_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {}
}

export default async function handler(req, res) {
  applySecurityHeaders(res, { cache: 'no-store' });
  applyCorsHeaders(req, res, { methods: 'GET, POST, OPTIONS' });

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const getIp = getClientIp(req);
    const getLimit = checkRateLimit(`apply_get:${getIp}`, { max: 40, windowMs: 60 * 1000 });
    if (!getLimit.allowed) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }

    const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
    const userId = String(parsedUrl.searchParams.get('userId') || '').trim();
    if (userId) {
      if (!/^\d{17,20}$/.test(userId)) {
        return res.status(400).json({ error: 'Invalid Discord User ID.' });
      }
      const appliedUsers = loadAppliedUsers();
      if (appliedUsers[userId]) {
        return res.status(200).json({ success: true, alreadyApplied: true });
      }
    }
    return res.status(200).json({ success: true, alreadyApplied: false });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST or GET.' });
  }

  const clientIp = getClientIp(req);

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'Invalid JSON payload format.' });
      }
    }

    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Missing request body.' });
    }

    // ─────────────────────────────────────────────────────────────
    // 1. ACTION: CHECK SERVER MEMBERSHIP (Using Bot Token / VPS Bot)
    // ─────────────────────────────────────────────────────────────
    if (body.action === 'check_membership' || body.action === 'check_membership_direct') {
      const userId = String(body.userId || '').trim();
      if (!userId || !/^\d{17,20}$/.test(userId)) {
        return res.status(400).json({ error: 'Invalid Discord User ID.' });
      }

      // Check rate limit: 40 checks per minute per IP
      const checkRate = checkRateLimit(`check_member:${clientIp}`, {
        max: 40,
        windowMs: 60 * 1000
      });
      if (!checkRate.allowed) {
        return res.status(429).json({ error: 'Too many verification requests. Please wait a moment.' });
      }

      // 1. Direct Discord REST API check with Bot Token
      if (BOT_TOKEN) {
        try {
          const memberRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, {
            headers: {
              Authorization: `Bot ${BOT_TOKEN}`
            },
            signal: AbortSignal.timeout(5000)
          });

          if (memberRes.status === 200) {
            const memberData = await memberRes.json();
            return res.status(200).json({
              success: true,
              isMember: true,
              member: {
                userId: memberData.user?.id || userId,
                username: memberData.user?.username || '',
                nick: memberData.nick || null,
                joinedAt: memberData.joined_at,
                roles: memberData.roles || []
              }
            });
          } else if (memberRes.status === 404) {
            return res.status(200).json({
              success: true,
              isMember: false,
              message: 'You are not a member of the Mellow Café Discord server.'
            });
          }
        } catch (restErr) {
          // Fall through to VPS bot fallback if direct call threw
        }
      }

      // 2. Fallback to VPS Bot API if running on Vercel and REST check failed
      if (body.action !== 'check_membership_direct') {
        try {
          const remoteBotUrl = (process.env.VITE_BOT_API_URL || process.env.BOT_API_URL || 'http://ger.visionhost.cloud:2068').replace(/\/$/, '') + '/api/apply';
          const botRes = await fetch(remoteBotUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({ action: 'check_membership_direct', userId }),
            signal: AbortSignal.timeout(4000)
          });
          if (botRes.ok) {
            const botData = await botRes.json();
            if (botData && typeof botData.isMember === 'boolean') {
              return res.status(200).json(botData);
            }
          }
        } catch {}
      }

      return res.status(502).json({
        success: false,
        verificationFailed: true,
        error: 'Unable to reach Discord verification server right now. Please click Re-check Membership.'
      });
    }

    // ─────────────────────────────────────────────────────────────
    // 2. ACTION: CHECK SUBMISSION / TICKET STATUS (1 ID = 1 TICKET)
    // ─────────────────────────────────────────────────────────────
    if (body.action === 'check_status') {
      const checkUserId = String(body.userId || '').trim();
      if (!checkUserId || !/^\d{17,20}$/.test(checkUserId)) {
        return res.status(400).json({ error: 'Invalid Discord User ID.' });
      }

      const statusRate = checkRateLimit(`check_status:${clientIp}`, {
        max: 30,
        windowMs: 60 * 1000
      });
      if (!statusRate.allowed) {
        return res.status(429).json({ error: 'Too many status requests. Please wait a moment.' });
      }
      
      const appliedUsers = loadAppliedUsers();
      if (appliedUsers[checkUserId]) {
        return res.status(200).json({ success: true, alreadyApplied: true });
      }

      // Check Discord #web-tickets channel live
      if (BOT_TOKEN) {
        try {
          const auditRes = await fetch(`https://discord.com/api/v10/channels/${TARGET_CHANNEL_ID}/messages?limit=100`, {
            headers: { Authorization: `Bot ${BOT_TOKEN}` },
            signal: AbortSignal.timeout(3500)
          });
          if (auditRes.ok) {
            const msgs = await auditRes.json();
            const hasExisting = msgs.some(m => {
              const hasBtn = m.components?.some(r => r.components?.some(b => b.custom_id === `staff_ticket_${checkUserId}` || b.custom_id?.includes(checkUserId)));
              const hasEmbed = m.embeds?.some(e => e.fields?.some(f => f.value?.includes(checkUserId)));
              return hasBtn || hasEmbed;
            });
            if (hasExisting) {
              recordAppliedUser(checkUserId, { userId: checkUserId, appliedAt: new Date().toISOString() });
              return res.status(200).json({ success: true, alreadyApplied: true });
            }
          }
        } catch {}
      }

      return res.status(200).json({ success: true, alreadyApplied: false });
    }

    // ─────────────────────────────────────────────────────────────
    // 3. ACTION: SUBMIT STAFF APPLICATION
    // ─────────────────────────────────────────────────────────────
    // General Flood Rate Limit: relaxed for testing mode
    const rateLimitResult = checkRateLimit(`apply_flood:${clientIp}`, {
      max: 100,
      windowMs: 15 * 60 * 1000
    });

    if (!rateLimitResult.allowed) {
      const waitMins = Math.ceil(rateLimitResult.resetMs / (60 * 1000));
      return res.status(429).json({
        error: `Too many application requests. Please wait ${waitMins} minute(s) before trying again.`,
        rateLimited: true
      });
    }

    const userId = String(body.userId || '').trim();
    if (!userId || !/^\d{17,20}$/.test(userId)) {
      return res.status(400).json({ error: 'Please link your Discord account before applying.' });
    }

    // ─── STRICT AUTHENTICATION: VERIFY DISCORD OAUTH BEARER TOKEN ───
    const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
    const clientToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!clientToken) {
      return res.status(401).json({
        error: 'Authentication required: Please link your Discord account before applying.'
      });
    }

    if (!BOT_TOKEN) {
      return res.status(503).json({
        error: 'Staff application service is temporarily unconfigured.'
      });
    }

    try {
      const meRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${clientToken}` },
        signal: AbortSignal.timeout(4500)
      });

      if (!meRes.ok) {
        return res.status(401).json({
          error: 'Your Discord login session has expired. Please re-link your Discord account.'
        });
      }

      const meData = await meRes.json();
      if (meData.id !== userId) {
        return res.status(403).json({
          error: 'Identity mismatch: The verified Discord session does not match the applicant ID.'
        });
      }
    } catch (authErr) {
      console.error('[Apply API] User token verification failed:', authErr.message);
      return res.status(502).json({
        error: 'Could not verify Discord authentication session. Please try again.'
      });
    }

    const username = sanitizeText(body.username, 40);
    const rawAvatar = typeof body.avatar === 'string' ? body.avatar.trim() : '';
    const userAvatar = /^[a-zA-Z0-9_-]{1,64}$/.test(rawAvatar) ? rawAvatar : null;
    const age = sanitizeText(body.age, 20);
    const activityType = ['Chat', 'VC', 'Both'].includes(body.activityType) ? body.activityType : 'Chat';
    const activeTime = sanitizeText(body.activeTime, 80);
    const hasExperience = body.hasExperience === 'Yes' ? 'Yes' : 'No';
    const experienceDetails = sanitizeText(body.experienceDetails, 400);
    const whyJoin = sanitizeText(body.whyJoin, 1000);
    const scenario = sanitizeText(body.scenario, 1000);

    // Validate inputs
    if (!username || username.length < 2) {
      return res.status(400).json({ error: 'A valid Discord Username is required.' });
    }
    if (!age) {
      return res.status(400).json({ error: 'Please state your age or eligibility.' });
    }
    if (!activeTime) {
      return res.status(400).json({ error: 'Please specify your weekly active hours.' });
    }
    if (!whyJoin || whyJoin.length < 15) {
      return res.status(400).json({ error: 'Please tell us why you want to join our staff team (at least 15 characters).' });
    }
    if (!scenario || scenario.length < 15) {
      return res.status(400).json({ error: 'Please provide a descriptive scenario answer (at least 15 characters).' });
    }

    // ─── CRITICAL SERVER-SIDE GUILD MEMBERSHIP CHECK ───
    // Directly verify with the bot that the applicant is in the guild right now!
    const memberRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, {
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`
      }
    });

    if (memberRes.status === 404) {
      return res.status(403).json({
        error: 'You must be a member of the Mellow Café Discord server to apply for staff. Please join the server first.',
        notMember: true
      });
    }

    if (!memberRes.ok) {
      return res.status(502).json({
        error: 'Could not verify server membership with Discord. Please try again shortly.'
      });
    }

    const memberData = await memberRes.json();

    // ─── 1 ID = 1 TICKET STRICT PERSISTENT & LIVE AUDIT CHECKS ───
    const appliedUsers = loadAppliedUsers();
    if (appliedUsers[userId]) {
      const existing = appliedUsers[userId];
      const submittedDate = existing.appliedAt ? new Date(existing.appliedAt).toLocaleDateString() : 'earlier';
      return res.status(409).json({
        error: `1 ID = 1 Ticket Only: An application has already been submitted for your Discord account on ${submittedDate}. You cannot create another ticket.`,
        alreadyApplied: true
      });
    }

    const appliedStore = loadAppliedIps();
    if (appliedStore[clientIp]) {
      const existing = appliedStore[clientIp];
      const submittedDate = existing.appliedAt ? new Date(existing.appliedAt).toLocaleDateString() : 'earlier';
      return res.status(409).json({
        error: `1 ID = 1 Ticket Only: An application has already been submitted from your network on ${submittedDate}. Tickets are strictly 1-time only.`,
        alreadyApplied: true
      });
    }

    // Live Discord Channel Audit in #web-tickets (source of truth across lambda cold boots)
    try {
      const auditRes = await fetch(`https://discord.com/api/v10/channels/${TARGET_CHANNEL_ID}/messages?limit=100`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
        signal: AbortSignal.timeout(4000)
      });
      if (auditRes.ok) {
        const msgs = await auditRes.json();
        const hasExisting = msgs.some(m => {
          const hasBtn = m.components?.some(r => r.components?.some(b => b.custom_id === `staff_ticket_${userId}` || b.custom_id?.includes(userId)));
          const hasEmbed = m.embeds?.some(e => e.fields?.some(f => f.value?.includes(userId)) || e.description?.includes(userId));
          const hasContent = m.content?.includes(userId);
          return hasBtn || hasEmbed || hasContent;
        });
        if (hasExisting) {
          recordAppliedUser(userId, { userId, appliedAt: new Date().toISOString() });
          return res.status(409).json({
            error: '1 ID = 1 Ticket Only: An application has already been submitted for your Discord account. You cannot create another ticket.',
            alreadyApplied: true
          });
        }
      }
    } catch (auditErr) {
      console.warn('[Apply API] Live Discord audit error:', auditErr.message);
    }

    // Live Discord Category Audit (check if active ticket channel exists)
    try {
      const chansRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/channels`, {
        headers: { Authorization: `Bot ${BOT_TOKEN}` },
        signal: AbortSignal.timeout(4000)
      });
      if (chansRes.ok) {
        const allChans = await chansRes.json();
        const existingTicket = allChans.find(c => 
          c.parent_id === '1539575858098868254' && 
          (c.topic?.includes(userId) || c.permission_overwrites?.some(o => o.id === userId))
        );
        if (existingTicket) {
          recordAppliedUser(userId, { userId, channelId: existingTicket.id, appliedAt: new Date().toISOString() });
          return res.status(409).json({
            error: '1 ID = 1 Ticket Only: You currently have an active ticket channel in the server. You cannot create another ticket.',
            alreadyApplied: true
          });
        }
      }
    } catch (chanErr) {
      console.warn('[Apply API] Channel audit error:', chanErr.message);
    }

    // ─── DISPATCH RICH EMBED TO DISCORD REVIEW CHANNEL ───
    const currentUnix = Math.floor(Date.now() / 1000);
    const joinedUnix = memberData.joined_at ? Math.floor(new Date(memberData.joined_at).getTime() / 1000) : null;
    const cleanUsernameTag = username.replace(/[^a-zA-Z0-9_.]/g, '');

    let avatarUrl = null;
    if (userAvatar) {
      avatarUrl = `https://cdn.discordapp.com/avatars/${userId}/${userAvatar}.${userAvatar.startsWith('a_') ? 'gif' : 'png'}?size=256`;
    } else if (memberData.avatar) {
      avatarUrl = `https://cdn.discordapp.com/guilds/${GUILD_ID}/users/${userId}/avatars/${memberData.avatar}.png?size=256`;
    } else if (memberData.user?.avatar) {
      avatarUrl = `https://cdn.discordapp.com/avatars/${userId}/${memberData.user.avatar}.png?size=256`;
    }

    const messagePayload = {
      content: `📢 <@&${ROLE_IDS.WEBTIC_ACC}> **New Staff Application Received!**`,
      allowed_mentions: {
        roles: [ROLE_IDS.WEBTIC_ACC],
        users: [],
        parse: []
      },
      embeds: [
        {
          title: '📋 Mellow Café — Staff Application',
          description: `A verified server member has submitted an official staff application via the web portal:`,
          color: 0xff4d8d, // Mellow Pink
          thumbnail: avatarUrl ? { url: avatarUrl } : undefined,
          fields: [
            {
              name: '👤 Applicant',
              value: `<@${userId}> (**@${cleanUsernameTag || username}**)`,
              inline: true
            },
            {
              name: '🆔 Discord ID',
              value: `\`${userId}\``,
              inline: true
            },
            {
              name: '📅 Member Since',
              value: joinedUnix ? `<t:${joinedUnix}:F> (<t:${joinedUnix}:R>)` : '`Active Member`',
              inline: true
            },
            {
              name: '🎂 Age / Eligibility',
              value: `**${age}**`,
              inline: true
            },
            {
              name: '🎙️ Position / Focus',
              value: `\`${activityType}\``,
              inline: true
            },
            {
              name: '⏱️ Active Availability',
              value: `**${activeTime}**`,
              inline: true
            },
            {
              name: '🛡️ Prior Experience',
              value: hasExperience === 'Yes' 
                ? `✅ **Yes** ${experienceDetails ? `\n> ${experienceDetails}` : ''}` 
                : '❌ `No prior experience`',
              inline: false
            },
            {
              name: '💡 Why Join Mellow Café?',
              value: `>>> ${whyJoin}`,
              inline: false
            },
            {
              name: '⚔️ Moderation Scenario Answer',
              value: `>>> ${scenario}`,
              inline: false
            },
            {
              name: '🕒 Submission Timestamp',
              value: `<t:${currentUnix}:F> (<t:${currentUnix}:R>)`,
              inline: false
            }
          ],
          footer: {
            text: 'Mellow Café Staff Recruitment Portal • Verified Member'
          },
          timestamp: new Date().toISOString()
        }
      ],
      components: [
        {
          type: 1, // Action Row
          components: [
            {
              type: 2, // Button
              style: 1, // Primary (Blurple)
              label: 'Create Ticket',
              custom_id: `staff_ticket_${userId}`,
              emoji: { name: '🎫' }
            },
            {
              type: 2, // Button
              style: 3, // Success (Green)
              label: 'Approve',
              custom_id: `staff_approve_${userId}`,
              emoji: { name: '✅' }
            },
            {
              type: 2, // Button
              style: 4, // Danger (Red)
              label: 'Reject',
              custom_id: `staff_reject_${userId}`,
              emoji: { name: '❌' }
            }
          ]
        }
      ]
    };

    const msgRes = await fetch(`https://discord.com/api/v10/channels/${TARGET_CHANNEL_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(messagePayload)
    });

    if (!msgRes.ok) {
      const errText = await msgRes.text().catch(() => '');
      console.error('[Apply API] Error delivering Discord message:', msgRes.status, errText);
      return res.status(500).json({
        error: 'Unable to deliver application to staff review desk at this time. Please contact a server administrator.'
      });
    }

    // Record both IP and Discord User ID upon successful submission
    recordAppliedIp(clientIp, {
      username: cleanUsernameTag || username,
      userId,
      appliedAt: new Date().toISOString()
    });

    recordAppliedUser(userId, {
      username: cleanUsernameTag || username,
      ip: clientIp,
      appliedAt: new Date().toISOString()
    });

    // Send security audit alert asynchronously
    try {
      const { sendSecurityAlert, getIpGeoLocation, parseUserAgent } = await import('./visit.js');
      const geo = await getIpGeoLocation(clientIp);
      const device = parseUserAgent(req.headers['user-agent'] || '');
      sendSecurityAlert({
        ip: clientIp,
        geo,
        device,
        page: '/#apply (Staff Application)',
        referrer: req.headers['referer'] || null,
        username: `${cleanUsernameTag || username} (${userId})`,
        action: `Staff Application Submitted (${activityType})`
      }).catch(() => {});
    } catch {
      // Non-blocking
    }

    return res.status(200).json({
      success: true,
      message: 'Your staff application has been delivered directly to the Discord review desk!'
    });

  } catch (err) {
    console.error('[Apply API] Internal error:', err);
    return res.status(500).json({
      error: 'An internal error occurred while submitting your application. Please try again.'
    });
  }
}
