/**
 * Mellow Café - Visitor Telemetry & Security Intelligence API Handler
 * Handles POST /api/visit
 * 
 * Logs security alerts to Discord Security Channel: 1555656183988363286
 * Features:
 * - Anti-flood rate limiting per client IP
 * - Global Discord outbound rate limiter (protects Discord API & avoids bot rate limits)
 * - Mention defanging & strict payload validation
 * - Spoof-proof IP extraction
 * - Geolocation and device analytics
 */

import {
  getClientIp,
  checkRateLimit,
  sanitizeText,
  canDispatchToDiscord,
  applySecurityHeaders,
  applyCorsHeaders
} from './security.js';

export { getClientIp };

const BOT_TOKEN = process.env.DISCORD_TOKEN;
const SECURITY_LOG_CHANNEL_ID = process.env.SECURITY_LOG_CHANNEL_ID || '1555656183988363286';

// Cache to prevent duplicate visit alerts from the same IP within 30 seconds
const recentVisits = new Map();
const COOLDOWN_MS = 30 * 1000; // 30 seconds cooldown per IP

/**
 * Parse User-Agent into clean device, OS, and browser labels
 */
export function parseUserAgent(ua = '') {
  const cleanUa = typeof ua === 'string' ? ua.slice(0, 500) : '';
  let os = 'Unknown OS';
  if (/windows phone/i.test(cleanUa)) os = 'Windows Phone';
  else if (/win(dows|98|me|nt|xp|7|8|10|11)/i.test(cleanUa)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(cleanUa)) os = 'iOS';
  else if (/macintosh|mac os x/i.test(cleanUa)) os = 'macOS';
  else if (/android/i.test(cleanUa)) os = 'Android';
  else if (/linux/i.test(cleanUa)) os = 'Linux';

  let browser = 'Unknown Browser';
  if (/discord/i.test(cleanUa)) browser = 'Discord In-App';
  else if (/edg/i.test(cleanUa)) browser = 'Edge';
  else if (/opr|opera/i.test(cleanUa)) browser = 'Opera';
  else if (/chrome|crios/i.test(cleanUa)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(cleanUa)) browser = 'Firefox';
  else if (/safari/i.test(cleanUa)) browser = 'Safari';

  let device = 'Desktop';
  if (/mobile/i.test(cleanUa) || /iphone|android/i.test(cleanUa)) device = 'Mobile';
  else if (/tablet|ipad/i.test(cleanUa)) device = 'Tablet';

  return `${device} • ${browser} (${os})`;
}

/**
 * Fetch IP Geolocation details safely with strict timeouts & fallbacks
 */
export async function getIpGeoLocation(ip) {
  if (
    !ip ||
    ip === '127.0.0.1' ||
    ip === 'localhost' ||
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    ip.startsWith('172.16.')
  ) {
    return {
      isLocal: true,
      country: 'Local Network',
      countryCode: 'LAN',
      region: 'Internal',
      city: 'Localhost',
      isp: 'Private Loopback / LAN',
      org: 'Local Environment',
      timezone: 'Local System',
      mapsUrl: null
    };
  }

  // 1. Primary secure provider: freeipapi.com (HTTPS)
  try {
    const fRes = await fetch(`https://freeipapi.com/api/json/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1800)
    });
    if (fRes.ok) {
      const data = await fRes.json();
      const lat = typeof data.latitude === 'number' && Number.isFinite(data.latitude) && Math.abs(data.latitude) <= 90 ? data.latitude : null;
      const lon = typeof data.longitude === 'number' && Number.isFinite(data.longitude) && Math.abs(data.longitude) <= 180 ? data.longitude : null;
      return {
        isLocal: false,
        country: sanitizeText(data.countryName || 'Unknown', 50),
        countryCode: sanitizeText(data.countryCode || '', 10),
        region: sanitizeText(data.regionName || '', 50),
        city: sanitizeText(data.cityName || 'Unknown', 50),
        zip: sanitizeText(data.zipCode || '', 20),
        timezone: sanitizeText(data.timeZone || 'UTC', 40),
        isp: sanitizeText(data.asnOrganization || 'Unknown ISP', 60),
        org: 'Unknown',
        lat,
        lon,
        mapsUrl: (lat !== null && lon !== null) ? `https://www.google.com/maps?q=${lat},${lon}` : null
      };
    }
  } catch {}

  // 2. Secondary fallback provider: ipwho.is (HTTPS)
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1800)
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success !== false) {
        const lat = typeof data.latitude === 'number' && Number.isFinite(data.latitude) && Math.abs(data.latitude) <= 90 ? data.latitude : null;
        const lon = typeof data.longitude === 'number' && Number.isFinite(data.longitude) && Math.abs(data.longitude) <= 180 ? data.longitude : null;
        return {
          isLocal: false,
          country: sanitizeText(data.country || 'Unknown', 50),
          countryCode: sanitizeText(data.country_code || '', 10),
          region: sanitizeText(data.region || '', 50),
          city: sanitizeText(data.city || 'Unknown', 50),
          zip: sanitizeText(data.postal || '', 20),
          timezone: sanitizeText(data.timezone?.id || 'UTC', 40),
          isp: sanitizeText(data.connection?.isp || 'Unknown ISP', 60),
          org: sanitizeText(data.connection?.org || 'Unknown Org', 60),
          lat,
          lon,
          mapsUrl: (lat !== null && lon !== null) ? `https://www.google.com/maps?q=${lat},${lon}` : null
        };
      }
    }
  } catch {}

  return {
    isLocal: false,
    country: 'Unknown',
    countryCode: '',
    region: '',
    city: 'Unknown',
    isp: 'Unknown ISP',
    org: 'Unknown',
    timezone: 'UTC',
    mapsUrl: null
  };
}

/**
 * Post security alert embed to Discord Security Channel
 */
export async function sendSecurityAlert(details) {
  if (!BOT_TOKEN || !SECURITY_LOG_CHANNEL_ID) {
    console.error('[Visit Logger] Missing BOT_TOKEN or SECURITY_LOG_CHANNEL_ID');
    return false;
  }

  if (!canDispatchToDiscord()) {
    console.warn('[Visit Logger] Discord outbound rate limit reached; skipping alert.');
    return false;
  }

  const currentUnix = Math.floor(Date.now() / 1000);

  const locationText = details.geo?.isLocal 
    ? '🏠 Localhost / LAN Network'
    : `${details.geo?.city || 'Unknown'}, ${details.geo?.region || ''} ${details.geo?.country || ''}`.replace(/,\s*,/g, ',').trim();

  const embedFields = [
    {
      name: '🌐 IP Address',
      value: `\`${sanitizeText(details.ip, 45)}\``,
      inline: true
    },
    {
      name: '📍 Location',
      value: locationText || 'Unknown',
      inline: true
    },
    {
      name: '🏢 Network / ISP',
      value: sanitizeText(details.geo?.isp || 'Unknown', 50) || 'Unknown',
      inline: true
    },
    {
      name: '📱 Device & Browser',
      value: sanitizeText(details.device || 'Unknown', 80),
      inline: true
    },
    {
      name: '📄 Page Visited',
      value: `\`${sanitizeText(details.page || '/', 100)}\``,
      inline: true
    },
    {
      name: '🧭 Referrer',
      value: details.referrer ? `\`${sanitizeText(details.referrer, 80)}\`` : 'Direct Visit',
      inline: true
    }
  ];

  if (details.username) {
    embedFields.unshift({
      name: '👤 User Action',
      value: `**@${sanitizeText(details.username, 40)}** (${sanitizeText(details.action || 'Applied for Staff', 60)})`,
      inline: false
    });
  }

  if (details.geo?.mapsUrl) {
    embedFields.push({
      name: '🗺️ Map Coordinates',
      value: `[Open in Google Maps (${details.geo.lat}, ${details.geo.lon})](${details.geo.mapsUrl})`,
      inline: false
    });
  }

  embedFields.push({
    name: '🕒 Timestamp',
    value: `<t:${currentUnix}:F> (<t:${currentUnix}:R>)`,
    inline: false
  });

  const isApplication = Boolean(details.username);
  const embedColor = isApplication ? 0xff4d8d : 0x38bdf8;
  const embedTitle = isApplication 
    ? '🚨 Staff Application Submitted — IP & Location Recorded' 
    : '🌐 Website Visitor Detected';

  const payload = {
    allowed_mentions: { parse: [] }, // Never allow rogue mentions from telemetry
    embeds: [
      {
        title: embedTitle,
        color: embedColor,
        fields: embedFields,
        footer: {
          text: 'Mellow Café Security Intelligence • Personal Server'
        },
        timestamp: new Date().toISOString()
      }
    ]
  };

  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${SECURITY_LOG_CHANNEL_ID}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[Visit Logger] Discord API error:', res.status, errText);
    }
    return res.ok;
  } catch (err) {
    console.error('[Visit Logger] Network error dispatching to Discord:', err.message);
    return false;
  }
}

export default async function handler(req, res) {
  applySecurityHeaders(res, { cache: 'no-store' });
  applyCorsHeaders(req, res, { methods: 'POST, GET, OPTIONS' });

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed. Use POST or GET.' });
  }

  try {
    let body = {};
    if (req.method === 'POST') {
      if (typeof req.body === 'string') {
        try { body = JSON.parse(req.body); } catch {}
      } else if (typeof req.body === 'object' && req.body !== null) {
        body = req.body;
      }
    } else if (req.method === 'GET') {
      const parsedUrl = new URL(req.url, `http://${req.headers?.host || 'localhost'}`);
      body = {
        page: parsedUrl.searchParams.get('page') || '/',
        referrer: parsedUrl.searchParams.get('referrer') || null
      };
    }

    const ip = getClientIp(req);
    const now = Date.now();

    // ─── 1. RATE LIMITING ───
    const isSpecialAction = Boolean(body.action || body.force);

    // Limit special actions to max 3 per 10 minutes per IP
    if (isSpecialAction) {
      const specialLimit = checkRateLimit(`visit_action:${ip}`, { max: 3, windowMs: 10 * 60 * 1000 });
      if (!specialLimit.allowed) {
        return res.status(429).json({ error: 'Too many actions recorded.', rateLimited: true });
      }
    } else {
      // General visit throttle: max 1 per 30 seconds per IP
      const lastVisit = recentVisits.get(ip);
      if (lastVisit && (now - lastVisit < COOLDOWN_MS)) {
        return res.status(200).json({ success: true, throttled: true });
      }
      recentVisits.set(ip, now);
    }

    // Clean old cache entries
    if (recentVisits.size > 2000) {
      for (const [k, time] of recentVisits.entries()) {
        if (now - time > COOLDOWN_MS) recentVisits.delete(k);
      }
    }

    const ua = req.headers['user-agent'] || '';
    const device = parseUserAgent(ua);
    const geo = await getIpGeoLocation(ip);

    // CRITICAL: Await security alert dispatch so Vercel does not terminate Lambda before completion
    await sendSecurityAlert({
      ip,
      geo,
      device,
      page: sanitizeText(body.page || '/', 100),
      referrer: sanitizeText(body.referrer || req.headers['referer'] || '', 100) || null,
      username: body.username ? sanitizeText(body.username, 40) : null,
      action: body.action ? sanitizeText(body.action, 50) : null
    }).catch(err => {
      console.warn('[Visit Handler] Failed to dispatch security alert:', err?.message || err);
    });

    return res.status(200).json({ success: true, logged: true });
  } catch (err) {
    console.error('[Visit Handler] Internal telemetry error:', err);
    return res.status(500).json({ error: 'Internal telemetry error' });
  }
}
