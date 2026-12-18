import React from 'react';
import './MellowCafeHero.css';

export default function MellowCafeHero() {
  return (
    <div id="about" className="mellow-hero-stage" aria-label="Mellow Cafe">
      {/* ─── Hero-Exclusive Background Video with Twilight Grading ─── */}
      <div className="hero-video-background">
        <video 
          className="hero-bg-video" 
          autoPlay 
          loop 
          muted 
          playsInline
        >
          <source src="/background.mp4" type="video/mp4" />
        </video>
        
        {/* Color Grading Dark Overlays */}
        <div className="hero-grading-dark-tint"></div>
        <div className="hero-grading-vignette"></div>
        <div className="hero-grading-pink-atmosphere"></div>
        
        {/* Seamless bottom fade into pure OLED dark background */}
        <div className="hero-bottom-fade"></div>
      </div>

      {/* Subtle ambient lighting spotlights */}
      <div className="hero-atmosphere">
        <div className="ambient-spotlight spotlight-pink"></div>
        <div className="ambient-spotlight spotlight-rose"></div>
      </div>

      <div className="hero-center-content">
        <div className="brand-showcase-container">
          <h1 className="mellow-cafe-brand-title" aria-label="Mellow Cafe">
            <span className="sr-only">Mellow Cafe</span>
            {/* WORD 1: MELLOW (Centerpiece with Floating Angel Halo over 'll') */}
            <span className="brand-word-wrapper mellow-word-wrapper" aria-hidden="true">
              {/* THE CELESTIAL FLOATING ANGEL HALO */}
              <span className="angel-floating-halo-wrapper">
                {/* Outer Radiant Glow Aura */}
                <span className="halo-radiance-aura"></span>

                {/* Primary Glowing Halo Torus Ring */}
                <span className="halo-ring-torus">
                  <span className="halo-ring-inner"></span>
                </span>

                {/* Subtle Ethereal Sparkles */}
                <span className="halo-sparkle sparkle-left">✦</span>
                <span className="halo-sparkle sparkle-right">✧</span>
              </span>

              <span className="word-brand word-mellow">
                {['M', 'e', 'l', 'l', 'o', 'w'].map((char, index) => (
                  <span
                    key={`mellow-${index}`}
                    className="hero-wave-letter"
                    style={{ '--letter-index': index }}
                  >
                    {char}
                  </span>
                ))}
              </span>
            </span>

            {/* WORD 2: CAFE (Placed beneath Mellow, smaller & proportionally balanced) */}
            <span className="brand-word-wrapper cafe-word-wrapper" aria-hidden="true">
              <span className="word-brand word-cafe">
                {['C', 'a', 'f', 'e'].map((char, index) => (
                  <span
                    key={`cafe-${index}`}
                    className="hero-wave-letter"
                    style={{ '--letter-index': index + 6 }}
                  >
                    {char}
                  </span>
                ))}
              </span>
            </span>
          </h1>

          {/* ─── ACTION BUTTON: JOIN NOW ─── */}
          <div className="hero-action-container">
            <a
              href="https://discord.gg/mellowcafe"
              target="_blank"
              rel="noopener noreferrer"
              className="hero-join-now-btn"
              aria-label="Join Mellow Cafe Discord"
            >
              <svg
                className="join-btn-discord-icon"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25a.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106a13.107 13.107 0 0 1-1.872-.892a.077.077 0 0 1-.008-.128a10.2 10.2 0 0 0 .372-.292a.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127a12.299 12.299 0 0 1-1.873.894a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028a19.839 19.839 0 0 0 6.002-3.03a.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.956-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419c0-1.333.955-2.419 2.157-2.419c1.21 0 2.176 1.096 2.157 2.42c0 1.333-.946 2.418-2.157 2.418z" />
              </svg>
              <span className="join-btn-text">Join Now</span>
              <span className="join-btn-arrow">➔</span>
              <div className="join-btn-shimmer" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

