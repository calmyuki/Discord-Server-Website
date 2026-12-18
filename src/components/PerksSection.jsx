import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowUpRight } from 'lucide-react';
import './PerksSection.css';

/* ── Intersection Observer hook ── */
function useInView(threshold = 0.15) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setInView(true); obs.disconnect(); } },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return [ref, inView];
}

/* ── Counting number animation ── */
function AnimatedNumber({ target, duration = 1400, delay = 0, suffix = '' }) {
  const [value, setValue] = useState(0);
  const [started, setStarted] = useState(false);
  const [done, setDone] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setStarted(true); obs.disconnect(); } },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => {
      const start = performance.now();
      const step = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
        const nextVal = Math.round(eased * target);
        setValue(nextVal);
        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          setDone(true);
        }
      };
      requestAnimationFrame(step);
    }, delay);
    return () => clearTimeout(timer);
  }, [started, target, duration, delay]);

  return <span ref={ref}>{value}{(done || value >= target) ? suffix : ''}</span>;
}

/* ── Typing text animation ── */
function TypeWriter({ text, delay = 0, speed = 28 }) {
  const [displayed, setDisplayed] = useState('');
  const [started, setStarted] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setStarted(true); obs.disconnect(); } },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => {
      let i = 0;
      const interval = setInterval(() => {
        setDisplayed(text.slice(0, i + 1));
        i++;
        if (i >= text.length) clearInterval(interval);
      }, speed);
      return () => clearInterval(interval);
    }, delay);
    return () => clearTimeout(timer);
  }, [started, text, delay, speed]);

  return (
    <span ref={ref} className="typewriter-text">
      {displayed}
      <span className={`typewriter-cursor ${displayed.length === text.length ? 'cursor-done' : ''}`}>|</span>
    </span>
  );
}

export default function PerksSection() {
  const currentBoosts = 14;
  const maxGoal = 14;
  const [hoveredLevel, setHoveredLevel] = useState(null);
  const [lineVisible, setLineVisible] = useState(false);
  const [diamondsVisible, setDiamondsVisible] = useState([false, false, false]);

  const [sectionRef, sectionInView] = useInView();
  const [aboutRef, aboutInView] = useInView();
  const [vetloRef, vetloInView] = useInView();

  // Stagger the line draw + diamond reveals
  useEffect(() => {
    if (!sectionInView) return;
    const t1 = setTimeout(() => setLineVisible(true), 300);
    const t2 = setTimeout(() => setDiamondsVisible([true, false, false]), 900);
    const t3 = setTimeout(() => setDiamondsVisible([true, true, false]), 1200);
    const t4 = setTimeout(() => setDiamondsVisible([true, true, true]), 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, [sectionInView]);

  const gap = ((7 - 2) / maxGoal) * 100;
  const levels = [
    { num: 1, boosts: 2, pos: (2 / maxGoal) * 100 },
    { num: 2, boosts: 7, pos: (7 / maxGoal) * 100 },
    { num: 3, boosts: 14, pos: (7 / maxGoal) * 100 + gap },
  ];

  // Mouse parallax on the section - optimized with direct RAF on ref (Zero React re-renders)
  const glowRef = useRef(null);
  const rafRef = useRef(null);

  const handleMouse = useCallback((e) => {
    if (!glowRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${x * 60}px, ${y * 40}px, 0)`;
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <section
      id="perks"
      className="perks-page"
      onMouseMove={handleMouse}
      ref={sectionRef}
    >
      {/* Subtle ambient glow that follows cursor */}
      <div ref={glowRef} className="ambient-glow" />

      <div className={`perks-inner ${sectionInView ? 'is-visible' : ''}`}>
        <h2 className="sr-only">Community Perks and Server Features</h2>

        {/* ─── BOOST SECTION ─── */}
        <div className={`boost-section ${sectionInView ? 'anim-slide-up' : ''}`}>
          <div className="boost-topline">
            <span className="boost-heading">
              <TypeWriter text="Server Boost" delay={100} speed={50} />
            </span>
            <span className="boost-numbers">
              <AnimatedNumber target={currentBoosts} suffix="+" delay={400} />
              <span className="boost-dim"> / {maxGoal}</span>
            </span>
          </div>

          <div className="boost-track">
            <div className="track-rail" />
            <div className={`track-fill ${lineVisible ? 'is-drawn' : ''}`} />

            {/* Glow trail on the fill */}
            <div className={`track-glow ${lineVisible ? 'is-drawn' : ''}`} />

            {levels.map((lvl, i) => (
              <button
                key={lvl.num}
                type="button"
                className={`diamond-checkpoint ${hoveredLevel === lvl.num ? 'is-hovered' : ''} ${diamondsVisible[i] ? 'diamond-pop' : 'diamond-hidden'}`}
                style={{ left: `${lvl.pos}%` }}
                onMouseEnter={() => setHoveredLevel(lvl.num)}
                onMouseLeave={() => setHoveredLevel(null)}
                aria-label={`Level ${lvl.num} — ${lvl.boosts} Boosts`}
              >
                <span className="diamond" />
                <span className="diamond-ring" />
                <span className="diamond-tooltip">
                  <strong>Level {lvl.num}</strong>
                  <span>{lvl.boosts} Boosts</span>
                </span>
              </button>
            ))}
          </div>

          <div className="track-labels">
            {levels.map((lvl, i) => (
              <span
                key={lvl.num}
                className={`track-label ${i === 2 ? 'track-label-end' : ''} ${diamondsVisible[i] ? 'label-fade-in' : ''}`}
                style={{ left: `${lvl.pos}%`, animationDelay: `${i * 0.2}s` }}
              >
                Lvl {lvl.num}
              </span>
            ))}
          </div>
        </div>

        {/* ─── TWO-COLUMN INFO ─── */}
        <div className="info-grid">

          {/* LEFT: ABOUT US */}
          <div
            ref={aboutRef}
            className={`info-block about-block ${aboutInView ? 'anim-slide-up' : ''}`}
          >
            <h3 className="info-heading anim-text-reveal" style={{ animationDelay: '0.1s' }}>About us</h3>
            <p className="info-body anim-text-reveal" style={{ animationDelay: '0.2s' }}>
              <strong>Mellow Cafe</strong> is a cozy aesthetic Discord community
              built for lo-fi lovers, night owls, gamers, and creative souls
              from all around the world.
            </p>
            <p className="info-body anim-text-reveal" style={{ animationDelay: '0.35s' }}>
              We run 24/7 lossless 384kbps lo-fi voice channels where you
              can study, draw, code, or just vibe. Our weekly game nights,
              creative art sharing sessions, and friendly chats keep the
              cafe atmosphere alive day and night.
            </p>
            <p className="info-body anim-text-reveal" style={{ animationDelay: '0.5s' }}>
              Whether you're unwinding after a long day or meeting new
              friends over chill beats — Mellow Cafe is your home away
              from home. Come hang out.
            </p>
            <a
              href="https://discord.gg/mellowcafe"
              target="_blank"
              rel="noopener noreferrer"
              className="perk-btn anim-text-reveal"
              style={{ animationDelay: '0.65s' }}
            >
              <span className="perk-btn-shimmer" />
              <span className="perk-btn-text">Join Server</span>
              <ArrowUpRight size={14} className="perk-btn-arrow" />
            </a>
          </div>

          {/* RIGHT: SECURITY BY */}
          <div
            ref={vetloRef}
            className={`info-block vetlo-block ${vetloInView ? 'anim-slide-up' : ''}`}
          >
            <h3 className="info-heading anim-text-reveal" style={{ animationDelay: '0.15s' }}>Security by</h3>

            <div className={`vetlo-centered ${vetloInView ? 'logo-entrance' : ''}`}>
              <img
                src="/vetlo.png"
                alt="Vetlo Bot Security Partner"
                className="vetlo-logo-circle"
                width="72"
                height="72"
                loading="lazy"
                decoding="async"
              />
              <div className="logo-orbit" />
            </div>

            <div className="vetlo-info">
              <p className="info-body anim-text-reveal" style={{ animationDelay: '0.3s' }}>
                Protected by <strong>Vetlo Bot</strong> — our official safety partner.
                Vetlo secures the server with 21-module anti-nuke defense,
                automatic raid prevention, and 24/7 real-time moderation.
              </p>
              <div className="vetlo-stats">
                <div className="vetlo-stat anim-text-reveal" style={{ animationDelay: '0.4s' }}>
                  <span className="stat-label">Owner</span>
                  <span className="stat-value">Dexx</span>
                </div>
              </div>
              <a
                href="https://vetlobot.site"
                target="_blank"
                rel="noopener noreferrer"
                className="perk-btn perk-btn-outline anim-text-reveal"
                style={{ animationDelay: '0.8s' }}
              >
                <span className="perk-btn-shimmer" />
                <span className="perk-btn-text">Visit vetlobot.site</span>
                <ArrowUpRight size={14} className="perk-btn-arrow" />
              </a>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
