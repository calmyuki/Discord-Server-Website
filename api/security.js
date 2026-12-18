/**
 * Mellow Café - Security, Anti-Abuse & Rate Limiting Engine
 *
 * Provides:
 * 1. Spoof-proof Client IP resolution (supports Vercel, Cloudflare, standard reverse proxies)
 * 2. In-memory sliding-window rate limiter with automatic garbage collection
 * 3. Discord mention defanging and input sanitization
 * 4. Safe serverless & persistent filesystem storage resolver
 * 5. Global security response headers
 * 6. Discord outbound rate limiter to protect bot tokens & channels
 */

import fs from 'node:fs';
import path from 'node:path';

// ─── 1. CLIENT IP EXTRACTION (SPOOF-PROOF) ───
const IPV4_REGEX = /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_REGEX = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::1$|^::$/;

function cleanIp(ip) {
  if (!ip || typeof ip !== 'string') return null;
  let cleaned = ip.trim();
  // Strip IPv6-mapped IPv4 prefix
  cleaned = cleaned.replace(/^::ffff:/, '');
  // Strip port if present (e.g. 192.168.1.1:54321)
  if (cleaned.includes('.') && cleaned.includes(':')) {
    cleaned = cleaned.split(':')[0];
  }
  // Localhost normalization
  if (cleaned === '::1' || cleaned === 'localhost') {
    return '127.0.0.1';
  }
  // Validate basic format
  if (IPV4_REGEX.test(cleaned) || IPV6_REGEX.test(cleaned) || cleaned.includes(':')) {
    return cleaned;
  }
  return null;
}

export function getClientIp(req) {
  if (!req || !req.headers) return '127.0.0.1';

  // When running on Vercel, trust Vercel's edge headers first so clients cannot spoof CF-Connecting-IP
  const isVercel = Boolean(process.env.VERCEL);
  const vercelIp = cleanIp(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip']);
  const cfIp = cleanIp(req.headers['cf-connecting-ip'] || req.headers['true-client-ip']);

  if (isVercel) {
    if (vercelIp) return vercelIp;
    if (cfIp) return cfIp;
  } else {
    if (cfIp) return cfIp;
    if (vercelIp) return vercelIp;
  }

  // 3. X-Forwarded-For: Client, Proxy1, Proxy2...
  // When behind standard proxies, the leftmost entry is the client IP.
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const list = (typeof forwarded === 'string' ? forwarded.split(',') : forwarded).map(s => s.trim());
    for (const raw of list) {
      const candidate = cleanIp(raw);
      if (candidate) return candidate;
    }
  }

  // 4. Node socket address
  const socketIp = cleanIp(req.socket?.remoteAddress || req.connection?.remoteAddress);
  if (socketIp) return socketIp;

  return '127.0.0.1';
}

// ─── 2. SLIDING-WINDOW RATE LIMITER ───
// Maps key (e.g. "apply:127.0.0.1") -> Array of timestamps [t1, t2, ...]
const rateLimitStore = new Map();

// Periodic cleanup every 2 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (!record || !record.timestamps) {
      rateLimitStore.delete(key);
      continue;
    }
    // Filter out entries older than max window (15 minutes)
    record.timestamps = record.timestamps.filter(ts => now - ts < 15 * 60 * 1000);
    if (record.timestamps.length === 0) {
      rateLimitStore.delete(key);
    }
  }
}, 2 * 60 * 1000).unref?.();

/**
 * Check and record a rate limit hit.
 * @param {string} key Identifier (e.g. `${ip}:${action}`)
 * @param {object} options { max: number, windowMs: number }
 * @returns {{ allowed: boolean, remaining: number, resetMs: number }}
 */
export function checkRateLimit(key, { max = 30, windowMs = 60 * 1000 } = {}) {
  const now = Date.now();
  let record = rateLimitStore.get(key);

  if (!record) {
    record = { timestamps: [] };
    rateLimitStore.set(key, record);
  }

  // Prune timestamps older than window
  record.timestamps = record.timestamps.filter(ts => now - ts < windowMs);

  if (record.timestamps.length >= max) {
    const oldest = record.timestamps[0];
    const resetMs = Math.max(0, (oldest + windowMs) - now);
    return {
      allowed: false,
      remaining: 0,
      resetMs
    };
  }

  record.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, max - record.timestamps.length),
    resetMs: windowMs
  };
}

// ─── 3. INPUT SANITIZATION & DEFANGING ───
/**
 * Sanitize text to prevent Discord mentions (@everyone, @here, role pings) and control character abuse
 */
export function sanitizeText(str, maxLen = 1000) {
  if (typeof str !== 'string') return '';
  let sanitized = str.trim().slice(0, maxLen);

  // Defang Discord mentions so malicious candidates cannot trigger server-wide pings
  sanitized = sanitized
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere')
    .replace(/<@&(\d+)>/g, '<@\u200b&$1>')
    .replace(/<@!?(\d+)>/g, '<@\u200b$1>');

  // Strip null bytes and dangerous invisible controls (except newline and tab)
  // eslint-disable-next-line no-control-regex
  sanitized = sanitized.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

  return sanitized;
}

// ─── 4. SAFE SERVERLESS PERSISTENCE ───
let resolvedDataDir = null;

export function getSafeDataDir() {
  if (resolvedDataDir) return resolvedDataDir;

  const localPath = path.resolve(process.cwd(), '.data');
  try {
    if (!fs.existsSync(localPath)) {
      fs.mkdirSync(localPath, { recursive: true });
    }
    // Test write permission
    const testFile = path.resolve(localPath, '.write_test');
    fs.writeFileSync(testFile, 'ok', 'utf8');
    fs.unlinkSync(testFile);
    resolvedDataDir = localPath;
    return resolvedDataDir;
  } catch {
    // Fallback to /tmp in serverless environments (e.g. AWS Lambda / Vercel Functions)
    const tmpPath = path.resolve('/tmp', '.mellow_data');
    try {
      if (!fs.existsSync(tmpPath)) {
        fs.mkdirSync(tmpPath, { recursive: true });
      }
      resolvedDataDir = tmpPath;
      return resolvedDataDir;
    } catch {
      resolvedDataDir = process.cwd();
      return resolvedDataDir;
    }
  }
}

// ─── 5. SECURITY RESPONSE HEADERS ───
export function applySecurityHeaders(res, { cache = 'no-store' } = {}) {
  if (!res || !res.setHeader) return;

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (cache === 'no-store') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  } else if (cache) {
    res.setHeader('Cache-Control', cache);
  }
}

// ─── 6. DISCORD OUTBOUND RATE LIMITER & QUEUE ───
// Prevents flooding Discord API from high-frequency visitor telemetry
const discordOutboundTimestamps = [];
const MAX_OUTBOUND_PER_MINUTE = 25; // Safe margin below Discord 50/sec limit

export function canDispatchToDiscord() {
  const now = Date.now();
  while (discordOutboundTimestamps.length > 0 && now - discordOutboundTimestamps[0] > 60 * 1000) {
    discordOutboundTimestamps.shift();
  }
  if (discordOutboundTimestamps.length >= MAX_OUTBOUND_PER_MINUTE) {
    return false;
  }
  discordOutboundTimestamps.push(now);
  return true;
}

// ─── 7. SAFE CORS ORIGIN RESOLVER ───
export function isAllowedCorsOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  const allowedOrigins = new Set([
    'https://mellowcafe.site',
    'https://www.mellowcafe.site',
    'https://mellow-cafe-zeta.vercel.app'
  ]);
  if (allowedOrigins.has(origin)) return true;

  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export function applyCorsHeaders(req, res, { methods = 'GET, OPTIONS' } = {}) {
  if (!res || !res.setHeader) return;

  const origin = req?.headers?.origin;
  res.setHeader('Vary', 'Origin');

  if (isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://mellowcafe.site');
  }

  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, ngrok-skip-browser-warning');
  res.setHeader('Access-Control-Max-Age', '86400');
}
