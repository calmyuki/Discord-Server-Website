import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MANAGEMENT_MEMBERS,
  fetchDiscordTeamPresence,
  normalizeMemberPresence
} from '../services/discordPresenceService';

// Module-level global memory cache for instant zero-latency hydration across components & navigations
let globalTeamPresenceCache = null;
try {
  if (typeof window !== 'undefined') {
    const cached = localStorage.getItem('mellow_team_presence_cache');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
        globalTeamPresenceCache = parsed;
      }
    }
  }
} catch {}

/**
 * Custom React hook for live real-time Discord presence tracking
 * Real-time SSE push connection from Discord Bot + high-speed background poll
 */
export function useDiscordTeam(customMembers = null) {
  const membersConfig = customMembers || MANAGEMENT_MEMBERS;
  
  // Persistent local cache to eliminate cold-start empty states and 404 flicker
  const [teamPresence, setTeamPresence] = useState(() => globalTeamPresenceCache);

  const teamPresenceRef = useRef(teamPresence);
  const consecutiveFailuresRef = useRef(0);
  const [isLive, setIsLive] = useState(() => Boolean(teamPresence && Object.keys(teamPresence).length > 0));
  const [isLoading, setIsLoading] = useState(() => !teamPresence);
  const [isError, setIsError] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(() => Date.now());

  // Sync ref with latest presence state
  useEffect(() => {
    teamPresenceRef.current = teamPresence;
  }, [teamPresence]);

  // Update presence helper with atomic cache sync
  const applyPresenceUpdate = useCallback((newPresence) => {
    if (!newPresence || typeof newPresence !== 'object' || Object.keys(newPresence).length === 0) return;
    
    // Fast comparison to skip re-renders only if data is strictly 100% identical
    const prevStr = JSON.stringify(teamPresenceRef.current);
    const nextStr = JSON.stringify(newPresence);
    if (prevStr === nextStr) return;

    setTeamPresence(newPresence);
    teamPresenceRef.current = newPresence;
    globalTeamPresenceCache = newPresence;
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('mellow_team_presence_cache', nextStr);
      }
    } catch {}
    setIsLive(true);
    setIsError(false);
    setErrorMessage(null);
    setIsLoading(false);
    setLastUpdated(Date.now());
    consecutiveFailuresRef.current = 0;
  }, []);

  // Fetch logic with Stale-While-Revalidate protection
  const fetchPresence = useCallback(async () => {
    try {
      const result = await fetchDiscordTeamPresence();
      if (result && result.data && typeof result.data === 'object' && Object.keys(result.data).length > 0) {
        applyPresenceUpdate(result.data);
      } else {
        consecutiveFailuresRef.current += 1;
        if (!teamPresenceRef.current && consecutiveFailuresRef.current >= 4) {
          setIsLive(false);
          setIsError(true);
          setErrorMessage(result?.errorMessage || 'Connecting to Mellow Bot API...');
        }
      }
    } catch (err) {
      consecutiveFailuresRef.current += 1;
      if (!teamPresenceRef.current && consecutiveFailuresRef.current >= 4) {
        setIsLive(false);
        setIsError(true);
        setErrorMessage(err?.message || 'Connection error');
      }
    } finally {
      setIsLoading(false);
    }
  }, [applyPresenceUpdate]);

  // Real-time Server-Sent Events (SSE) push connection from Discord Bot
  useEffect(() => {
    let es = null;
    let reconnectTimeout = null;
    let isCancelled = false;

    const connectSSE = () => {
      if (isCancelled) return;
      try {
        const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
        const botBase = typeof import.meta !== 'undefined' && import.meta.env?.VITE_BOT_API_URL
          ? import.meta.env.VITE_BOT_API_URL.replace(/\/$/, '')
          : 'http://ger.visionhost.cloud:2068';

        // Skip direct insecure HTTP EventSource when served over HTTPS (browsers enforce mixed content block)
        if (isHttps && botBase.startsWith('http://')) {
          return;
        }

        const streamUrl = `${botBase}/api/stream`;
        es = new EventSource(streamUrl);

        es.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data && data.team && typeof data.team === 'object' && Object.keys(data.team).length > 0) {
              applyPresenceUpdate(data.team);
            }
          } catch {}
        };

        es.onerror = () => {
          if (es) {
            es.close();
            es = null;
          }
          if (!isCancelled) {
            reconnectTimeout = setTimeout(connectSSE, 2000);
          }
        };
      } catch {
        // Fallback to fast polling
      }
    };

    connectSSE();

    return () => {
      isCancelled = true;
      if (es) es.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [applyPresenceUpdate]);

  // Fast polling cycle every 1.5 seconds for instant fallback updates
  useEffect(() => {
    let isMounted = true;

    const runPoll = async () => {
      if (!isMounted) return;
      await fetchPresence();
    };

    runPoll();
    const interval = setInterval(runPoll, 1500);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [fetchPresence]);

  // Derived normalized member list
  // Retains existing members smoothly even during profile updates
  const members = useMemo(() => {
    const hasLivePresence = Boolean(teamPresence && typeof teamPresence === 'object');

    if (hasLivePresence) {
      let rawList = [];
      if (Array.isArray(teamPresence.team) && teamPresence.team.length > 0) {
        rawList = teamPresence.team;
      } else {
        const snowflakeRegex = /^\d{17,20}$/;
        rawList = Object.entries(teamPresence)
          .filter(([key, val]) => snowflakeRegex.test(key) && val && typeof val === 'object')
          .map(([id, val]) => ({ id, ...val }));
      }

      if (rawList.length > 0) {
        const fallbackMap = new Map((membersConfig || []).map(m => [m.id, m]));
        return rawList.map((liveData) => {
          const fallback = fallbackMap.get(liveData.id) || {
            id: liveData.id,
            name: liveData.displayName || liveData.username || 'Member',
            fallbackUsername: liveData.username,
            fallbackDisplayName: liveData.displayName,
            avatar: liveData.avatar,
            roleIds: liveData.roleIds || (Array.isArray(liveData.roles) ? liveData.roles.map(r => typeof r === 'string' ? r : r.id) : []),
            roles: liveData.roles || []
          };
          return normalizeMemberPresence(fallback, teamPresence);
        });
      }
    }

    // Fallback smoothly to static members config
    return (membersConfig || []).map(m => normalizeMemberPresence(m, null));
  }, [membersConfig, teamPresence]);

  return {
    members,
    rawPresence: teamPresence,
    isLive,
    isLoading,
    isError,
    errorMessage,
    lastUpdated,
    refresh: fetchPresence
  };
}

export default useDiscordTeam;
