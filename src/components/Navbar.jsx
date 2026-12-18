import React, { useState, useEffect, useRef } from 'react';
import { Menu, X } from 'lucide-react';
import lottie from 'lottie-web/build/player/lottie_light';
import catAnimationData from '../assets/cat-hiding.json';
import './Navbar.css';

const NAV_LINKS = [
  { id: 'about',      label: 'Home',          isComingSoon: false },
  { id: 'management', label: 'Management',    isComingSoon: false },
  { id: 'perks',      label: 'Perks',         isComingSoon: false },
  { id: 'apply',      label: 'Staff Apply',   isComingSoon: false },
  { id: 'event',      label: 'Event',         isComingSoon: false },
  { id: 'rules',      label: 'Rules',         isComingSoon: false },
];

export default function Navbar({ activeTab = 'about', setActiveTab, activeModalTab = null }) {
  const catRef = useRef(null);
  const animRef = useRef(null);
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);

  /* ─── Load cat Lottie (Plays on hover, shows starting point when not hovered) ─── */
  useEffect(() => {
    if (!catRef.current) return;
    try {
      const anim = lottie.loadAnimation({
        container: catRef.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData: catAnimationData,
      });
      animRef.current = anim;

      const setStartingFrame = () => {
        anim.goToAndStop(0, true);
      };

      if (anim.isLoaded) {
        setStartingFrame();
      } else {
        anim.addEventListener('DOMLoaded', setStartingFrame);
      }

      anim.addEventListener('complete', () => {
        anim.pause();
        anim.goToAndStop(anim.totalFrames - 1, true);
      });

      anim.addEventListener('loopComplete', () => {
        anim.pause();
        anim.goToAndStop(anim.totalFrames - 1, true);
      });
    } catch {}

    return () => {
      try {
        animRef.current?.destroy();
      } catch {
        // cleanup
      }
    };
  }, []);

  // Handle side menu body scroll lock, Escape key, and desktop resize
  useEffect(() => {
    if (isSideMenuOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          setIsSideMenuOpen(false);
        }
      };

      const handleResize = () => {
        if (window.innerWidth > 768) {
          setIsSideMenuOpen(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('resize', handleResize);

      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('resize', handleResize);
      };
    }
  }, [isSideMenuOpen]);

  const handleCatMouseEnter = () => {
    if (animRef.current) {
      animRef.current.goToAndPlay(0, true);
    }
  };

  const handleCatMouseLeave = () => {
    if (animRef.current) {
      animRef.current.goToAndStop(0, true);
    }
  };

  const handleBrandClick = () => {
    if (animRef.current) {
      animRef.current.goToAndPlay(0, true);
    }
    setIsSideMenuOpen(false);
    setActiveTab?.('about');
  };

  const handleNavClick = (id) => {
    setActiveTab?.(id);
  };

  const handleSideNavClick = (id) => {
    setIsSideMenuOpen(false);
    setActiveTab?.(id);
  };

  return (
    <>
      {/* ─── Top Minimalist Floating Navbar ─── */}
      <header className="dynamic-header">
        <div className="navbar-container-shell">
          <nav className="normal-navbar" aria-label="Main Navigation">
            {/* Brand Logo & Animated Cat Avatar */}
            <button 
              type="button"
              className="navbar-brand-btn"
              onClick={handleBrandClick}
              onMouseEnter={handleCatMouseEnter}
              onMouseLeave={handleCatMouseLeave}
              title="Mellow Cat"
              aria-label="Mellow Cat"
            >
              <div className="dynamic-catAvatar">
                <div ref={catRef} className="dynamic-catLottie" />
              </div>
              <span className="navbar-brand-name-mobile">Mellow Cafe</span>
            </button>

            {/* Desktop Hairline Divider */}
            <div className="dynamic-divider desktop-only" />

            {/* Desktop Navigation Links */}
            <ul className="dynamic-links desktop-only">
              {NAV_LINKS.map((item) => {
                const isActive = activeModalTab ? (activeModalTab === item.id) : (activeTab === item.id);
                return (
                  <li key={item.id} className="dynamic-link-item">
                    <button
                      type="button"
                      className={`dynamic-link ${isActive ? 'active' : ''}`}
                      onClick={() => handleNavClick(item.id)}
                    >
                      <span className="dynamic-link-text">{item.label}</span>
                      {item.isComingSoon && <span className="dynamic-soon-badge">soon</span>}
                      {isActive && <span className="dynamic-activeDot" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Mobile Minimalist Menu Trigger */}
            <button
              type="button"
              className="mobile-slide-trigger-btn"
              onClick={() => setIsSideMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={isSideMenuOpen}
            >
              <Menu size={18} strokeWidth={1.8} />
            </button>
          </nav>
        </div>
      </header>

      {/* ─── Minimalist Side Slide Drawer ─── */}
      <div 
        className={`mobile-side-overlay ${isSideMenuOpen ? 'is-visible' : ''}`}
        onClick={() => setIsSideMenuOpen(false)}
        aria-hidden="true"
      />

      <aside 
        className={`mobile-side-drawer ${isSideMenuOpen ? 'is-open' : ''}`}
        aria-label="Mobile Navigation"
      >
        {/* Drawer Header */}
        <div className="drawer-header">
          <span className="drawer-brand-title">Mellow Cafe</span>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={() => setIsSideMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>

        {/* Minimalist Navigation Links */}
        <nav className="drawer-nav-list">
          {NAV_LINKS.map((item, idx) => {
            const isActive = activeModalTab ? (activeModalTab === item.id) : (activeTab === item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`drawer-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => handleSideNavClick(item.id)}
                style={{ '--delay': `${idx * 0.04}s` }}
              >
                <span className="drawer-nav-label">{item.label}</span>
                {item.isComingSoon ? (
                  <span className="drawer-soon-tag">soon</span>
                ) : (
                  isActive && <span className="drawer-active-indicator" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Drawer Minimal Footer */}
        <div className="drawer-footer">
          <a
            href="https://discord.gg/mellowcafe"
            target="_blank"
            rel="noopener noreferrer"
            className="drawer-discord-link"
            onClick={() => setIsSideMenuOpen(false)}
          >
            <span>Discord Community</span>
            <span className="drawer-arrow">↗</span>
          </a>
        </div>
      </aside>
    </>
  );
}

