/**
 * Mellow Café - Discord Authentication & Membership Service
 *
 * Implements Discord OAuth2 Implicit Grant Flow:
 * - Direct connection with Discord API
 * - Local token storage with automatic session recovery
 * - Popup & full-page authorization fallback
 * - Bot Guild Membership verification
 */

export const DISCORD_CLIENT_ID = '1509955369106014228';
export const DISCORD_GUILD_ID = '1503443207244218408';
export const DISCORD_INVITE_URL = 'https://discord.gg/mellowcafe';

const STORAGE_KEY = 'mellow_linked_discord_user';
const TOKEN_KEY = 'mellow_linked_discord_token';
const MEMBERSHIP_KEY = 'mellow_discord_membership';
const OAUTH_STATE_KEY = 'mellow_oauth_state';

function createOAuthState() {
  let nonce = 'apply';
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    nonce = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(OAUTH_STATE_KEY, nonce);
    }
  } catch {}
  return nonce;
}

function consumeExpectedOAuthState() {
  try {
    if (typeof window !== 'undefined') {
      const val = window.sessionStorage.getItem(OAUTH_STATE_KEY);
      if (val) window.sessionStorage.removeItem(OAUTH_STATE_KEY);
      return val;
    }
  } catch {}
  return null;
}

/**
 * Returns the Discord OAuth authorization URL
 */
export function getDiscordAuthUrl(customRedirectUri) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  let redirectUri = customRedirectUri || (import.meta.env && import.meta.env.VITE_DISCORD_REDIRECT_URI) || `${origin}/`;
  if (!redirectUri.endsWith('/')) {
    redirectUri += '/';
  }

  const clientId = (import.meta.env && import.meta.env.VITE_DISCORD_CLIENT_ID) || DISCORD_CLIENT_ID;
  const state = createOAuthState();

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'token',
    scope: 'identify',
    redirect_uri: redirectUri,
    state
  });

  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

/**
 * Formats a Discord user avatar URL
 */
export function getDiscordAvatarUrl(user) {
  if (!user || !user.id) {
    return 'https://cdn.discordapp.com/embed/avatars/0.png';
  }
  if (user.avatar) {
    const isAnimated = user.avatar.startsWith('a_');
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${isAnimated ? 'gif' : 'png'}?size=256`;
  }
  try {
    const disc = Number(user.discriminator || '0');
    const index = disc > 0 ? disc % 5 : Number(BigInt(user.id) >> 22n) % 6;
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  } catch {
    return 'https://cdn.discordapp.com/embed/avatars/0.png';
  }
}

/**
 * Extracts and removes the Discord OAuth access_token from window.location.hash
 */
export function extractHashToken() {
  if (typeof window === 'undefined' || !window.location.hash) {
    return null;
  }

  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;

  if (!rawHash.includes('access_token=')) {
    return null;
  }

  // If running inside popup window, message opener and close popup
  if (window.opener && window.opener !== window) {
    try {
      window.opener.postMessage(
        { type: 'MELLOW_DISCORD_AUTH_HASH', hash: window.location.hash },
        window.location.origin
      );
      window.close();
      return null;
    } catch {}
  }

  const params = new URLSearchParams(rawHash);
  const accessToken = params.get('access_token');
  const tokenType = params.get('token_type') || 'Bearer';
  const expiresIn = params.get('expires_in');
  const state = params.get('state');
  const expectedState = consumeExpectedOAuthState();

  // Clean the URL hash without reloading the page
  try {
    const cleanUrl = window.location.pathname + window.location.search + '#apply';
    window.history.replaceState(null, '', cleanUrl);
  } catch {}

  if (!accessToken || (expectedState && state !== expectedState)) return null;

  return {
    accessToken,
    tokenType,
    expiresIn: expiresIn ? parseInt(expiresIn, 10) : 604800,
    state
  };
}

/**
 * Fetches the authenticated Discord user profile from Discord API
 */
export async function fetchDiscordUserProfile(accessToken, tokenType = 'Bearer') {
  const res = await fetch('https://discord.com/api/v10/users/@me', {
    headers: {
      Authorization: `${tokenType} ${accessToken}`
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Discord user profile: HTTP ${res.status}`);
  }

  const data = await res.json();
  const profile = {
    id: data.id,
    username: data.username,
    globalName: data.global_name || data.username,
    avatar: data.avatar,
    avatarUrl: getDiscordAvatarUrl(data),
    discriminator: data.discriminator,
    linkedAt: new Date().toISOString()
  };

  saveStoredDiscordUser(profile);
  if (accessToken) {
    saveStoredDiscordToken(accessToken);
  }
  return profile;
}

/**
 * Checks server membership via the bot backend
 */
export async function checkGuildMembership(userId) {
  if (!userId) {
    return { isMember: false, error: 'No user ID provided.' };
  }

  try {
    const res = await fetch('/api/apply', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true'
      },
      body: JSON.stringify({
        action: 'check_membership',
        userId
      })
    });

    const data = await res.json().catch(() => ({}));

    if (res.ok && data.isMember === true) {
      saveStoredMembership({
        userId,
        isMember: true,
        member: data.member,
        checkedAt: Date.now()
      });
      return { isMember: true, member: data.member };
    } else if (res.ok && data.isMember === false) {
      clearStoredMembership();
      return {
        isMember: false,
        error: data.message || 'You are not a member of the Mellow Café Discord server.'
      };
    } else {
      return {
        isMember: null,
        error: data.error || 'Could not reach Discord verification gateway. Please click Re-check.'
      };
    }
  } catch (err) {
    return {
      isMember: null,
      error: 'Network error verifying server membership. Please click Re-check.'
    };
  }
}

/**
 * Stored Token Helpers
 */
export function getStoredDiscordToken() {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function saveStoredDiscordToken(token) {
  if (typeof window === 'undefined' || !token) return;
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {}
}

export function clearStoredDiscordToken() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

/**
 * Stored User Profile Helpers
 */
export function getStoredDiscordUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveStoredDiscordUser(user) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {}
}

export function clearStoredDiscordUser() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    clearStoredDiscordToken();
    clearStoredMembership();
  } catch {}
}

/**
 * Stored Membership Helpers
 */
export function getStoredMembership() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(MEMBERSHIP_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    // Cache valid for 30 minutes
    if (Date.now() - (data.checkedAt || 0) < 30 * 60 * 1000) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredMembership(data) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MEMBERSHIP_KEY, JSON.stringify(data));
  } catch {}
}

export function clearStoredMembership() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(MEMBERSHIP_KEY);
  } catch {}
}

/**
 * Opens Discord OAuth in a centered popup window
 * If popup is blocked by browser, falls back to full window navigation
 */
export function openDiscordOAuthPopup(onSuccess, onError) {
  if (typeof window === 'undefined') return;

  const authUrl = getDiscordAuthUrl();
  const width = 520;
  const height = 750;
  const left = window.screenX + (window.outerWidth - width) / 2;
  const top = window.screenY + (window.outerHeight - height) / 2;

  let messageReceived = false;

  const handleMessage = async (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type === 'MELLOW_DISCORD_AUTH_HASH') {
      messageReceived = true;
      window.removeEventListener('message', handleMessage);
      clearInterval(pollTimer);

      const rawHash = (event.data.hash || '').replace(/^#/, '');
      const params = new URLSearchParams(rawHash);
      const accessToken = params.get('access_token');
      const tokenType = params.get('token_type') || 'Bearer';
      const state = params.get('state');
      const expectedState = consumeExpectedOAuthState();

      if (expectedState && state !== expectedState) {
        onError?.(new Error('OAuth state verification failed.'));
        return;
      }

      if (accessToken) {
        try {
          const profile = await fetchDiscordUserProfile(accessToken, tokenType);
          onSuccess?.(profile);
        } catch (err) {
          onError?.(err);
        }
      }
    }
  };

  window.addEventListener('message', handleMessage);

  const popup = window.open(
    authUrl,
    'mellow_discord_auth',
    `width=${width},height=${height},left=${left},top=${top},status=0,toolbar=0,location=0,menubar=0`
  );

  if (!popup || popup.closed || typeof popup.closed === 'undefined') {
    // Popup was blocked by browser; redirect full window
    window.removeEventListener('message', handleMessage);
    window.location.href = authUrl;
    return;
  }

  // Fallback poll timer in case postMessage is delayed
  const pollTimer = setInterval(async () => {
    try {
      if (messageReceived) {
        clearInterval(pollTimer);
        return;
      }

      if (popup.closed) {
        clearInterval(pollTimer);
        window.removeEventListener('message', handleMessage);
        const stored = getStoredDiscordUser();
        if (stored) {
          onSuccess?.(stored);
        }
        return;
      }

      // Check if popup redirected back to our origin
      if (popup.location && popup.location.origin === window.location.origin) {
        const hash = popup.location.hash;
        if (hash && hash.includes('access_token=')) {
          messageReceived = true;
          clearInterval(pollTimer);
          window.removeEventListener('message', handleMessage);

          const params = new URLSearchParams(hash.replace(/^#/, ''));
          const accessToken = params.get('access_token');
          const tokenType = params.get('token_type') || 'Bearer';
          const state = params.get('state');
          const expectedState = consumeExpectedOAuthState();
          popup.close();

          if (expectedState && state !== expectedState) {
            onError?.(new Error('OAuth state verification failed.'));
            return;
          }

          if (accessToken) {
            try {
              const profile = await fetchDiscordUserProfile(accessToken, tokenType);
              onSuccess?.(profile);
            } catch (err) {
              onError?.(err);
            }
          }
        }
      }
    } catch {
      // Cross-origin restriction while on discord.com - expected until redirect
    }
  }, 400);
}
