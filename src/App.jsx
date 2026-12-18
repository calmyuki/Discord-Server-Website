import React, { useState, useEffect, useRef, useCallback } from 'react';
import RansomLoader from './components/RansomLoader';
import Navbar from './components/Navbar';
import MellowCafeHero from './components/MellowCafeHero';
import ManagementSection from './components/ManagementSection';
import PerksSection from './components/PerksSection';
import RulesSection from './components/RulesSection';
import StaffApplySection from './components/StaffApplySection';
import EventSection from './components/EventSection';
import Footer from './components/Footer';
import ComingSoonToast from './components/ComingSoonToast';
import SoundToggleButton from './components/SoundToggleButton';
import { fetchDiscordTeamPresence, preloadStaticManagementImages } from './services/discordPresenceService';
import { usePageSEO } from './hooks/usePageSEO';

const COMING_SOON_PAGES = [];
const VALID_TABS = ['management', 'about', 'perks', 'rules', 'apply', 'event'];

const ROUTE_ALIASES = {
  events: 'event',
  home: 'about',
  team: 'management',
  staff: 'apply',
  'staff-apply': 'apply',
  rule: 'rules',
  perk: 'perks'
};

const resolveInitialRoute = () => {
  if (typeof window === 'undefined') return { tab: 'about', comingSoon: null };
  const rawHash = window.location.hash.replace(/^#\/?/, '').toLowerCase().trim();
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase().trim().split('/')[0];

  // Retrieve any redirect path saved by 404 fallback handler if present
  let storedRedirect = '';
  try {
    storedRedirect = sessionStorage.getItem('mellow_redirect_path') || '';
    if (storedRedirect) {
      sessionStorage.removeItem('mellow_redirect_path');
      storedRedirect = storedRedirect.replace(/^\/+|\/+$/g, '').toLowerCase().trim().split('/')[0];
    }
  } catch {}

  if (rawHash.includes('access_token=') || rawHash === 'apply' || rawHash.startsWith('apply/')) {
    return { tab: 'apply', comingSoon: null };
  }

  // Filter out file names like index.html, 404.html, or 404
  const normalizedPath = (rawPath === 'index.html' || rawPath === '404' || rawPath === '404.html') ? '' : rawPath;
  let target = normalizedPath || rawHash || storedRedirect || 'about';
  if (ROUTE_ALIASES[target]) {
    target = ROUTE_ALIASES[target];
  }

  if (COMING_SOON_PAGES.includes(target)) {
    return { tab: 'about', comingSoon: target };
  }
  if (VALID_TABS.includes(target)) {
    return { tab: target, comingSoon: null };
  }
  return { tab: 'about', comingSoon: null };
};

export default function App() {
  const [isLoading, setIsLoading] = useState(() => {
    if (typeof window !== 'undefined' && (
      window.location.hash.includes('access_token=') ||
      window.location.search.includes('skip_loader=1')
    )) {
      return false;
    }
    return true;
  });
  const [isMuted, setIsMuted] = useState(() => {
    try {
      const saved = localStorage.getItem('mellow_audio_muted');
      return saved !== null ? saved === 'true' : false;
    } catch {
      return false;
    }
  });
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  const initialRoute = resolveInitialRoute();
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [toastNotification, setToastNotification] = useState(() => {
    return initialRoute.comingSoon ? { id: Date.now(), feature: initialRoute.comingSoon } : null;
  });

  // Dynamic SEO metadata synchronization (Title, description, canonical link, Open Graph)
  usePageSEO(toastNotification ? toastNotification.feature : activeTab);

  // Sync with browser back/forward, popstate, and hash changes
  useEffect(() => {
    const onLocationChange = () => {
      const route = resolveInitialRoute();
      if (route.comingSoon) {
        setToastNotification({ id: Date.now(), feature: route.comingSoon });
      } else {
        setToastNotification(null);
        setActiveTab(route.tab);
      }
    };

    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  // Automatic visitor telemetry & security analytics logger
  useEffect(() => {
    try {
      const lastVisitTs = sessionStorage.getItem('mellow_visit_last_ts');
      const now = Date.now();
      // Allow logging on initial visit, or after 30s cooldown in the same session
      if (!lastVisitTs || (now - Number(lastVisitTs)) > 30 * 1000) {
        sessionStorage.setItem('mellow_visit_last_ts', String(now));
        
        const payload = {
          page: window.location.pathname + window.location.hash || '/',
          referrer: document.referrer || null,
          lang: navigator.language || 'en'
        };

        // 1. Dispatch to /api/visit (Vercel Serverless & Local Dev)
        fetch('/api/visit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true'
          },
          body: JSON.stringify(payload)
        }).catch(() => {});

        // 2. Dual-dispatch directly to VPS bot daemon if configured or reachable
        const vpsBotUrl = (import.meta.env && import.meta.env.VITE_BOT_API_URL) || 'http://ger.visionhost.cloud:2068';
        if (vpsBotUrl) {
          fetch(`${vpsBotUrl.replace(/\/$/, '')}/api/visit`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify(payload)
          }).catch(() => {});
        }
      }
    } catch {
      // Ignore session storage errors
    }
  }, []);

  // Background prefetch Discord team profiles & preload management images immediately on launch
  useEffect(() => {
    preloadStaticManagementImages();
    fetchDiscordTeamPresence().catch(() => {});
  }, []);

  const handleNavigate = (pageId) => {
    if (COMING_SOON_PAGES.includes(pageId)) {
      setToastNotification({ id: Date.now(), feature: pageId });
      const nextUrl = `/${pageId}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ pageId }, '', nextUrl);
      }
    } else {
      setToastNotification(null);
      setActiveTab(pageId);
      const nextUrl = pageId === 'about' ? '/' : `/${pageId}`;
      if (window.location.pathname !== nextUrl) {
        window.history.pushState({ pageId }, '', nextUrl);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const entranceAudioRef = useRef(null);
  const isMutedRef = useRef(isMuted);

  // Sync mute state to storage and any active audio elements
  useEffect(() => {
    isMutedRef.current = isMuted;
    try {
      localStorage.setItem('mellow_audio_muted', String(isMuted));
    } catch {}
    if (entranceAudioRef.current) {
      entranceAudioRef.current.muted = isMuted;
    }
    try {
      document.querySelectorAll('audio').forEach((el) => {
        el.muted = isMuted;
      });
    } catch {}
  }, [isMuted]);

  // Preload sound to play seamlessly after loading screen completes
  useEffect(() => {
    try {
      const audio = new Audio('/website sound.mp3?v=2');
      audio.preload = 'auto';
      audio.volume = 0.85;
      audio.loop = true;
      audio.muted = isMutedRef.current;

      const onPlay = () => setIsAudioPlaying(true);
      const onPause = () => setIsAudioPlaying(false);
      audio.addEventListener('play', onPlay);
      audio.addEventListener('pause', onPause);

      entranceAudioRef.current = audio;

      return () => {
        audio.removeEventListener('play', onPlay);
        audio.removeEventListener('pause', onPause);
        audio.pause();
      };
    } catch {
      // Ignore audio preload errors
    }
  }, []);

  const handleToggleSound = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      if (entranceAudioRef.current) {
        entranceAudioRef.current.muted = nextMuted;
        if (!nextMuted && !isLoading && entranceAudioRef.current.paused) {
          entranceAudioRef.current.play()
            .then(() => setIsAudioPlaying(true))
            .catch(() => {});
        }
      }
      return nextMuted;
    });
  }, [isLoading]);

  // Global hotkey 'M' to mute / unmute audio
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeEl = document.activeElement;
      const isInput = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.isContentEditable
      );
      if (isInput) return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleSound]);

  const handleLoadingComplete = () => {
    setIsLoading(false);
    try {
      if (entranceAudioRef.current) {
        entranceAudioRef.current.muted = isMuted;
        entranceAudioRef.current.currentTime = 0;
        entranceAudioRef.current.play()
          .then(() => setIsAudioPlaying(true))
          .catch(() => {});
      } else {
        const audio = new Audio('/website sound.mp3?v=2');
        audio.volume = 0.85;
        audio.loop = true;
        audio.muted = isMuted;
        audio.play()
          .then(() => setIsAudioPlaying(true))
          .catch(() => {});
        entranceAudioRef.current = audio;
      }
    } catch {}
  };

  const handleDismissToast = () => {
    setToastNotification(null);
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.replace(/^\//, '').toLowerCase();
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (COMING_SOON_PAGES.includes(path) || COMING_SOON_PAGES.includes(hash)) {
        window.history.replaceState(null, '', activeTab === 'about' ? '/' : `/${activeTab}`);
      }
    }
  };

  return (
    <div className="app-container" style={{ minHeight: '100vh', position: 'relative' }}>
      {/* Cinematic Lyric-Synced Ransom Loading Screen */}
      {isLoading && (
        <RansomLoader
          isLoading={isLoading}
          onLoaded={handleLoadingComplete}
          audioSrc="/ransom_10s.mp3"
          logoSrc="/logo.png"
          isMuted={isMuted}
        />
      )}

      {/* Dynamic Island Floating Navbar */}
      <Navbar 
        activeTab={activeTab} 
        setActiveTab={handleNavigate} 
        activeModalTab={toastNotification ? toastNotification.feature : null} 
      />

      {/* Main Page Viewport */}
      <main className="page-viewport">
        {activeTab === 'about' && (
          <div className="page-view page-about">
            <MellowCafeHero />
          </div>
        )}
        {activeTab === 'management' && (
          <div className="page-view page-management">
            <ManagementSection />
            <Footer onScrollToSection={handleNavigate} />
          </div>
        )}
        {activeTab === 'perks' && (
          <div className="page-view page-perks">
            <PerksSection />
            <Footer onScrollToSection={handleNavigate} />
          </div>
        )}
        {activeTab === 'apply' && (
          <div className="page-view page-apply">
            <StaffApplySection />
            <Footer onScrollToSection={handleNavigate} />
          </div>
        )}
        {activeTab === 'event' && (
          <div className="page-view page-event">
            <EventSection />
            <Footer onScrollToSection={handleNavigate} />
          </div>
        )}
        {activeTab === 'rules' && (
          <div className="page-view page-rules">
            <RulesSection />
            <Footer onScrollToSection={handleNavigate} />
          </div>
        )}
      </main>

      {/* Small Sleek Coming Soon Notification Toast */}
      <ComingSoonToast
        key={toastNotification ? toastNotification.id : 'none'}
        notification={toastNotification}
        onDismiss={handleDismissToast}
      />

      {/* Luxury Floating Sound Mute / Unmute Controller (Bottom-Right) */}
      <SoundToggleButton
        isMuted={isMuted}
        isPlaying={isAudioPlaying}
        onToggle={handleToggleSound}
      />
    </div>
  );
}
