import React, { useState, useEffect, useRef } from 'react';
import StatusIndicator from './StatusIndicator';

/**
 * ActivityAvatar Component
 * Circular profile avatar with luminous border, attached status indicator,
 * and delicate drifting ambient sparkles/particles.
 */
function ActivityAvatar({
  src,
  alt = 'User Avatar',
  decorationSrc = null,
  status = 'online',
  statusPulse = true,
  showStatusIndicator = true,
  size = 56,
  showParticles = true,
  fallbackSrc = '/logo.png',
  className = '',
}) {
  const [imgError, setImgError] = useState(false);
  const [isFlipping, setIsFlipping] = useState(false);
  const prevSrcRef = useRef(src);

  useEffect(() => {
    if (prevSrcRef.current && prevSrcRef.current !== src) {
      // Trigger flip animation when avatar URL changes
      setIsFlipping(true);
      setImgError(false);
      const t = setTimeout(() => setIsFlipping(false), 700);
      return () => clearTimeout(t);
    }
    prevSrcRef.current = src;
  }, [src]);

  return (
    <div
      className={`activity-avatar-anchor ${className}`}
      style={{
        '--avatar-size': `${size}px`,
      }}
    >
      {/* ── Ambient Floating Sparkles / Particles ── */}
      {showParticles && (
        <div className="avatar-sparkles-field" aria-hidden="true">
          <span className="sparkle-particle p1">✦</span>
          <span className="sparkle-particle p2">✧</span>
          <span className="sparkle-particle p3">·</span>
          <span className="sparkle-particle p4">✦</span>
          <span className="sparkle-particle p5">·</span>
        </div>
      )}

      {/* ── Circular Avatar Frame ── */}
      <div className={`avatar-frame ${isFlipping ? 'avatar-flip-anim' : ''}`}>
        <div className="avatar-image-mask">
          <img
            src={imgError ? fallbackSrc : (src || fallbackSrc)}
            alt={alt}
            className="avatar-img"
            loading="eager"
            decoding="async"
            onError={() => setImgError(true)}
          />
        </div>

        {/* Optional Avatar Decoration Overlay (APNG/PNG) */}
        {decorationSrc && (
          <img
            src={decorationSrc}
            alt=""
            className="avatar-decoration-overlay"
            loading="eager"
            decoding="async"
            aria-hidden="true"
          />
        )}

        {/* Thin Luminous Inner Aura Ring */}
        <div className="avatar-luminous-ring" aria-hidden="true" />
      </div>

      {/* ── Physically Attached Status Indicator ── */}
      {showStatusIndicator && Boolean(status) && (
        <StatusIndicator
          status={status}
          pulse={statusPulse}
          size={Math.max(16, Math.round(size * 0.28))}
          className="avatar-status-badge"
        />
      )}
    </div>
  );
}

export default React.memo(ActivityAvatar);
