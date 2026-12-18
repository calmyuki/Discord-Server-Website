import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import './RansomLoader.css';

/* =========================================================
   Lyric Cues — Lil Tecca "Ransom" 0-13s
   ========================================================= */
const LYRIC_STEPS = [
  { id: 'intro',  time: 0.00, label: 'Mellow Intro', bg: 'intro' },
  { id: 'black',  time: 0.60, label: 'Screen Black',  bg: 'black' },
  { id: 'white',  time: 1.85, label: 'Screen White',  bg: 'white' },
  {
    id: 'want', time: 2.50, animType: 'anim-photo-reveal', bg: 'crimson',
    rank: 'FOUNDER',
    rankIndex: '01',
    label: 'Founder',
    photoUrl: '/Founder.png?v=2',
  },
  {
    id: 'ghost', time: 3.65, animType: 'anim-photo-slide', bg: 'phantom',
    rank: 'SUPREME',
    rankIndex: '02',
    label: 'Supreme',
    photoUrl: '/owner2.png?v=3',
  },
  {
    id: 'blow', time: 5.95, animType: 'anim-photo-zoom', bg: 'amber',
    rank: 'OWNER',
    rankIndex: '03',
    label: 'Owner',
    photoUrl: '/Owner.png',
  },
  {
    id: 'ransom', time: 8.65, animType: 'anim-photo-flip', bg: 'purple',
    rank: 'CO-FOUNDER',
    rankIndex: '04',
    label: 'Co-Founder',
    photoUrl: '/Co-Founder.png?v=2',
  },
  {
    id: 'gone', time: 11.20, animType: 'anim-photo-warp', bg: 'cosmic',
    rank: 'CO-OWNER',
    rankIndex: '05',
    label: 'Co-Owner',
    photoUrl: '/Co-Owner.png?v=3',
  },
];

/* =========================================================
   Main RansomLoader Component
   ========================================================= */
export default function RansomLoader({
  isLoading = true,
  onLoaded,
  audioSrc = '/ransom_10s.mp3',
  logoSrc = '/logo.png',
  customCues = null,
  isMuted = false,
}) {
  const cues = customCues || LYRIC_STEPS;

  const [hasStarted,   setHasStarted]   = useState(false);
  const [currentEvent, setCurrentEvent] = useState('intro');
  const [isCompleted,  setIsCompleted]  = useState(false);

  const wrapperRef      = useRef(null);
  const stageRef        = useRef(null);
  const audioRef        = useRef(null);
  const animFrameRef    = useRef(null);
  const finishTimeoutRef= useRef(null);
  const hasSwitchedRef  = useRef(false);
  const startTimeRef    = useRef(null);

  /* ─── Ultra-Smooth 120 FPS Direct GPU Parallax Tilt ─── */
  useEffect(() => {
    if (!hasStarted || isCompleted) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let isMoving = false;
    let rafId = null;

    const handleMove = (e) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
      if (!isMoving) {
        isMoving = true;
        rafId = requestAnimationFrame(updateTilt);
      }
    };

    const updateTilt = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.08;
      currentY += dy * 0.08;

      if (stageRef.current) {
        const rx = (-currentY * 12).toFixed(2);
        const ry = (currentX * 15).toFixed(2);
        stageRef.current.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateZ(0)`;
      }

      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        isMoving = false;
      } else {
        rafId = requestAnimationFrame(updateTilt);
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [hasStarted, isCompleted]);

  /* ─── Direct DOM Beat Pulse (Scoped to 3D stage, zero root document invalidations) ─── */
  useEffect(() => {
    if (!isLoading || isCompleted || !hasStarted) return;
    const BPM = 130;
    const interval = setInterval(() => {
      const el = stageRef.current;
      if (!el) return;
      el.classList.add('beat-pulse');
      setTimeout(() => {
        if (el) el.classList.remove('beat-pulse');
      }, 80);
    }, (60 / BPM) * 1000);

    return () => clearInterval(interval);
  }, [isLoading, isCompleted, hasStarted]);

  /* ─── normalize cues ─── */
  const normalizedCues = useMemo(() => {
    return cues.map((step) => {
      let mainWords = step.mainWords;
      let subWords  = step.subWords;
      if (!mainWords && step.main) {
        const ws = step.main.split(' ');
        mainWords = ws.map((w, i) => ({ text: w, time: step.time + i * 0.25 }));
      }
      if (!subWords && step.sub) {
        const ws = step.sub.split(' ');
        subWords = ws.map((w, i) => ({ text: w, time: step.time + (mainWords?.length || 0) * 0.25 + i * 0.25 }));
      }
      return { ...step, mainWords: mainWords || [], subWords: subWords || [] };
    });
  }, [cues]);

  /* ─── auto-switch time ─── */
  const { autoSwitchTime } = useMemo(() => {
    const last = normalizedCues[normalizedCues.length - 1];
    if (!last) return { autoSwitchTime: 13.30 };
    return { autoSwitchTime: last.time + 2.0 };
  }, [normalizedCues]);

  /* ─── complete loader ─── */
  const completeLoader = useCallback(() => {
    setIsCompleted(true);
    if (animFrameRef.current)     cancelAnimationFrame(animFrameRef.current);
    if (finishTimeoutRef.current) clearTimeout(finishTimeoutRef.current);
    if (audioRef.current) {
      const audio = audioRef.current;
      let vol = audio.volume;
      const fi = setInterval(() => {
        vol = Math.max(0, vol - 0.1);
        if (audio) audio.volume = vol;
        if (vol <= 0.05) { clearInterval(fi); audio.pause(); }
      }, 70);
    }
    setTimeout(() => onLoaded?.(), 1000);
  }, [onLoaded]);

  /* ─── sync loop (Runs automatically on performance clock, synced to audio when playing) ─── */
  const startSyncLoop = useCallback(() => {
    if (startTimeRef.current === null) {
      startTimeRef.current = performance.now();
    }
    let lastEvt = '';
    const tick = () => {
      const audio = audioRef.current;
      let t = 0;
      if (audio && !audio.paused && audio.currentTime > 0) {
        t = audio.currentTime;
      } else if (startTimeRef.current !== null) {
        t = (performance.now() - startTimeRef.current) / 1000;
      }

      if (t >= autoSwitchTime && !hasSwitchedRef.current) {
        hasSwitchedRef.current = true;
        completeLoader();
        return;
      }

      let activeCue = normalizedCues[0];
      for (let i = normalizedCues.length - 1; i >= 0; i--) {
        if (t >= normalizedCues[i].time) { activeCue = normalizedCues[i]; break; }
      }

      if (activeCue && activeCue.id !== lastEvt) {
        lastEvt = activeCue.id;
        setCurrentEvent(activeCue.id);

        if (activeCue.id === 'complete' && !hasSwitchedRef.current) {
          hasSwitchedRef.current = true;
          completeLoader();
          return;
        }
      }

      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
  }, [normalizedCues, autoSwitchTime, completeLoader]);

  /* ─── Sync mute state with audio element ─── */
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  /* ─── Trigger loading screen & music on user clicking ENTER ─── */
  const handleEnter = useCallback(() => {
    setHasStarted(true);
    startTimeRef.current = performance.now();
    const audio = audioRef.current;
    if (audio) {
      audio.muted = isMuted;
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
    startSyncLoop();
  }, [startSyncLoop, isMuted]);

  /* ─── Instant Skip Loading Screen ─── */
  const handleSkip = useCallback((e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (hasSwitchedRef.current) return;
    hasSwitchedRef.current = true;
    setIsCompleted(true);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (finishTimeoutRef.current) clearTimeout(finishTimeoutRef.current);
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
    }
    onLoaded?.();
  }, [onLoaded]);

  /* ─── Global 'Escape' Key to Skip Loader Instantly ─── */
  useEffect(() => {
    if (!isLoading || isCompleted) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLoading, isCompleted, handleSkip]);

  /* ─── Keyboard Enter / Space support for quick start ─── */
  useEffect(() => {
    if (hasStarted || !isLoading) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasStarted, isLoading, handleEnter]);

  useEffect(() => {
    const audio = audioRef.current;
    const animFrame = animFrameRef;
    const finishTimeout = finishTimeoutRef;
    return () => {
      if (animFrame.current) cancelAnimationFrame(animFrame.current);
      if (finishTimeout.current) clearTimeout(finishTimeout.current);
      if (audio) { audio.pause(); audio.currentTime = 0; }
    };
  }, []);

  /* ─── unified profile photo renderer ─── */
  const renderPhoto = (step, isActive) => {
    if (!step.photoUrl) return null;

    return (
      <div className={`lyric-photo-container photo-${step.animType}`}>
        <div className={`lyric-photo-wrapper ${isActive ? 'is-active-card' : ''}`}>
          {/* ── Profile Photo (Permanent Dark-Pinkish Border Glow) ── */}
          <div className="photo-media-container">
            <img src={step.photoUrl} alt={step.label} className="lyric-photo" loading="eager" />
          </div>
        </div>
      </div>
    );
  };

  if (!isLoading) return null;

  return (
    <div
      ref={wrapperRef}
      className={`
        ransom-loader-wrapper
        ${hasStarted ? `stage-${currentEvent}` : 'stage-entry-gate'}
        ${isCompleted ? 'loader-complete' : ''}
        ${hasStarted && currentEvent === 'black' ? 'screen-black-mode' : ''}
        ${hasStarted && currentEvent === 'white' ? 'screen-white-mode' : ''}
      `.trim().replace(/\s+/g, ' ')}
    >
      <audio ref={audioRef} src={audioSrc} preload="auto" playsInline muted={isMuted} />

      {/* ── Editorial Luxury Floating Skip Button (Available during Entry Gate & Playback) ── */}
      <button
        type="button"
        onClick={handleSkip}
        className="ransom-skip-btn"
        aria-label="Skip Loading Screen"
        title="Skip Intro (Esc)"
      >
        <span className="skip-btn-label">SKIP INTRO</span>
        <span className="skip-btn-kbd">ESC</span>
        <span className="skip-btn-arrow">→</span>
      </button>

      {!hasStarted ? (
        /* ── Clean Luxury Entry Gate: Centered Brand Emblem + Glowing ENTER Button ── */
        <div className="ransom-entry-gate">
          {logoSrc && (
            <div className="entry-gate-logo-wrapper">
              <img src={logoSrc} alt="Mellow Cafe" className="entry-gate-logo" width="120" height="120" />
            </div>
          )}
          <button
            onClick={handleEnter}
            className="ransom-enter-btn"
            autoFocus
            aria-label="Enter Mellow Cafe"
          >
            <span>ENTER</span>
          </button>
        </div>
      ) : (
        <>
          {/* ── Fullscreen Black & White Lyric Impact ── */}
          {currentEvent === 'black' && (
            <div className="mv-fullscreen-bw-title title-black">
              <span className="bw-title-sub">I GOT</span>
              <span className="bw-title-main">BLACK</span>
            </div>
          )}
          {currentEvent === 'white' && (
            <div className="mv-fullscreen-bw-title title-white">
              <span className="bw-title-sub">I GOT</span>
              <span className="bw-title-main">WHITE</span>
            </div>
          )}

          {/* ── 3D Lyric / Profile Stage with High-Performance Direct Parallax & Camera Rig ── */}
          <div className={`mv-camera-rig stage-${currentEvent}`}>
            <div ref={stageRef} className="lyrics-stage-3d">
              {normalizedCues.map((step) => {
                const hasPhoto = !!step.photoUrl;
                if (!hasPhoto) return null;

                const ownerIdx = ['want', 'ghost', 'blow', 'ransom', 'gone'].indexOf(step.id) + 1;
                const isActive = step.id === currentEvent;

                return (
                  <div
                    key={step.id}
                    className={`lyric-card-3d profile-card-${ownerIdx} step-state-${currentEvent} ${
                      isActive ? 'is-active' : ''
                    }`}
                    style={{
                      '--idx': ownerIdx,
                    }}
                  >
                    {renderPhoto(step, isActive)}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
