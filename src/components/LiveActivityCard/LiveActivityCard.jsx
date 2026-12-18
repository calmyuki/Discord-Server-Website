import React, { useState, useEffect } from 'react';
import { Gamepad2, Code2, Radio, Sparkles } from 'lucide-react';
import ActivityAvatar from './ActivityAvatar';
import ActivityContent from './ActivityContent';
import './LiveActivityCard.css';

/**
 * LiveActivityCard Component
 * A premium Discord Live Activity / Rich Presence-inspired profile card.
 */
function renderRpcIcon(type) {
  const t = (type || '').toLowerCase();
  if (t === 'spotify' || t === 'music') {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="#1DB954" aria-hidden="true">
        <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
      </svg>
    );
  }
  if (t === 'game' || t === 'minecraft') {
    return <Gamepad2 size={16} style={{ color: '#a855f7' }} aria-hidden="true" />;
  }
  if (t === 'code') {
    return <Code2 size={16} style={{ color: '#38bdf8' }} aria-hidden="true" />;
  }
  if (t === 'stream' || t === 'live') {
    return <Radio size={16} style={{ color: '#f43f5e' }} aria-hidden="true" />;
  }
  return <Sparkles size={16} style={{ color: '#c084fc' }} aria-hidden="true" />;
}

function LiveActivityCard({
  profile = null,
  displayName = 'Member',
  username = 'member',
  avatar = null,
  bannerImage = null,
  bannerColor = null,
  fallbackBanner = null,
  decoration = null,
  status = 'offline',
  statusPulse = true,
  showStatusIndicator = true,
  verified = true,
  clanTag = null,
  roleBadge = null,
  activity = null,
  rpcActivity = null,
  href = null,
  onClick = null,
  expandable = false,
  showParticles = true,
  className = '',
  style = {},
}) {
  const p = profile || {};
  const finalDisplayName = p.displayName ?? displayName;
  const finalUsername = p.username ?? username;
  const finalAvatar = p.avatar ?? avatar;
  const finalBanner = p.bannerImage ?? bannerImage;
  const finalBannerColor = p.bannerColor ?? bannerColor;
  const finalDecoration = p.decoration ?? decoration;
  const finalStatus = p.status ?? status;
  const finalShowStatusIndicator = p.showStatusIndicator ?? showStatusIndicator;
  const finalVerified = p.verified ?? verified;
  const finalClanTag = p.clanTag ?? clanTag;
  const finalRoleBadge = p.roleBadge ?? roleBadge;
  const finalActivity = p.activity !== undefined ? p.activity : activity;
  const finalRpcActivity = p.rpcActivity ?? rpcActivity;
  const finalHref = p.href ?? href;

  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [currentBanner, setCurrentBanner] = useState(finalBanner);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [bannerGlinting, setBannerGlinting] = useState(false);
  const prevBannerRef = React.useRef(finalBanner);

  useEffect(() => {
    if (prevBannerRef.current !== null && prevBannerRef.current !== finalBanner) {
      setBannerGlinting(true);
      const t = setTimeout(() => setBannerGlinting(false), 900);
      prevBannerRef.current = finalBanner;
      setCurrentBanner(finalBanner);
      setBannerFailed(false);
      return () => clearTimeout(t);
    }
    prevBannerRef.current = finalBanner;
    setCurrentBanner(finalBanner);
    setBannerFailed(false);
  }, [finalBanner]);

  const handleBannerError = () => {
    if (fallbackBanner && currentBanner !== fallbackBanner) {
      setCurrentBanner(fallbackBanner);
    } else {
      setBannerFailed(true);
    }
  };

  const handleClick = (e) => {
    if (expandable) setIsExpanded((prev) => !prev);
    if (onClick) onClick(e);
  };

  const CardWrapper = finalHref ? 'a' : 'div';
  const linkProps = finalHref
    ? { href: finalHref, target: '_blank', rel: 'noopener noreferrer' }
    : {};

  return (
    <CardWrapper
      {...linkProps}
      onClick={handleClick}
      className={`live-activity-card ${expandable ? 'is-expandable' : ''} ${isExpanded ? 'is-expanded' : ''} ${className}`}
      style={style}
      role="article"
      aria-label={`${finalDisplayName}'s Activity Card`}
    >
        {/* ── 1. BACKGROUND ACTIVITY IMAGE & BANNER LAYER ── */}
        <div
          className="activity-banner-container"
          style={{ backgroundColor: finalBannerColor || undefined }}
          aria-hidden="true"
        >
          {currentBanner && !bannerFailed ? (
            <img
              src={currentBanner}
              alt=""
              className="activity-banner-img"
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
              onError={handleBannerError}
            />
          ) : finalBannerColor ? (
            <div
              className="activity-banner-color-fill"
              style={{
                background: `linear-gradient(135deg, ${finalBannerColor} 0%, rgba(12, 13, 18, 0.95) 100%)`,
              }}
            />
          ) : (
            <div className="activity-banner-placeholder" />
          )}

          <div className="activity-banner-gradient-left" />
          <div className="activity-banner-gradient-bottom" />
          <div className="activity-banner-vignette" />
          {bannerGlinting && <div className="activity-banner-glint" aria-hidden="true" />}
        </div>

        {/* ── 2. CARD CONTENT COMPOSITION ── */}
        <div className="activity-card-body">
          <ActivityAvatar
            src={finalAvatar}
            alt={finalDisplayName}
            decorationSrc={finalDecoration}
            status={finalStatus}
            statusPulse={statusPulse}
            showStatusIndicator={finalShowStatusIndicator}
            showParticles={showParticles}
            size={56}
            className="activity-card-avatar"
          />

          <ActivityContent
            displayName={finalDisplayName}
            username={finalUsername}
            verified={finalVerified}
            clanTag={finalClanTag}
            roleBadge={finalRoleBadge}
            activity={finalActivity}
            className="activity-card-info"
          />
        </div>

        {/* ── 3. OPTIONAL EXPANDABLE DRAWER ── */}
        {expandable && isExpanded && (
          <div className="activity-card-drawer">
            <div className="drawer-inner">
              <span className="drawer-label">LIVE SESSION DETAILS</span>
              <p className="drawer-text">
                Active in voice channel &amp; listening to community lofi radio broadcast.
              </p>
            </div>
          </div>
        )}

        <div className="activity-card-sheen" aria-hidden="true" />

        {/* ── 5. RPC CIRCLE — inside the card, bottom-right corner ── */}
        {finalRpcActivity && (
        <div
          className="activity-rpc-anchor"
          onClick={(e) => {
            e.stopPropagation();
            setTooltipOpen((prev) => !prev);
          }}
        >
          <div
            className="activity-rpc-cutout"
            style={{
              '--rpc-color': finalRpcActivity.accentColor || '#5865f2',
              '--rpc-glow': finalRpcActivity.glowColor || 'rgba(88, 101, 242, 0.45)',
            }}
            title={`${finalRpcActivity.category || 'Activity'}: ${finalRpcActivity.title}`}
          >
            {finalRpcActivity.image ? (
              <img
                src={finalRpcActivity.image}
                alt={finalRpcActivity.title || 'Activity'}
                className="activity-rpc-cutout-img"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="activity-rpc-fallback-icon">
                {renderRpcIcon(finalRpcActivity.type)}
              </div>
            )}

            <span className={`activity-rpc-mini-badge badge-${finalRpcActivity.type || 'game'}`}>
              {finalRpcActivity.isSpotify ? (
                <span className="mini-spotify-dot" />
              ) : (
                <span
                  className="mini-activity-dot"
                  style={{ backgroundColor: finalRpcActivity.accentColor || '#a855f7' }}
                />
              )}
            </span>
          </div>

          {/* Tooltip — appears to the LEFT of the circle, inside the card area */}
          <div
            className={`activity-rpc-tooltip ${tooltipOpen ? 'is-active' : ''}`}
            role="tooltip"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="activity-rpc-tt-top">
              <div
                className="activity-rpc-tt-badge"
                style={{ color: finalRpcActivity.accentColor || '#5865f2' }}
              >
                {finalRpcActivity.isSpotify ? (
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor">
                    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
                  </svg>
                ) : null}
                <span>{finalRpcActivity.badge || finalRpcActivity.category || 'PLAYING'}</span>
              </div>

              {finalRpcActivity.isSpotify && (
                <span className="activity-rpc-wave" aria-hidden="true">
                  <span className="wave-bar bar-1" />
                  <span className="wave-bar bar-2" />
                  <span className="wave-bar bar-3" />
                </span>
              )}
            </div>

            <div className="activity-rpc-tt-body">
              <span className="activity-rpc-tt-title">{finalRpcActivity.title}</span>
              {finalRpcActivity.details && (
                <span className="activity-rpc-tt-subtitle">{finalRpcActivity.details}</span>
              )}
            </div>

            {finalRpcActivity.isSpotify && finalRpcActivity.progress && (
              <div className="activity-rpc-progress-box">
                <div className="activity-rpc-progress-track">
                  <div
                    className="activity-rpc-progress-bar"
                    style={{ width: `${finalRpcActivity.progress.pct || 0}%` }}
                  />
                </div>
                <div className="activity-rpc-progress-labels">
                  <span>{finalRpcActivity.progress.currentText || '0:00'}</span>
                  <span>{finalRpcActivity.progress.totalText || '0:00'}</span>
                </div>
              </div>
            )}

            {finalRpcActivity.elapsedText && !finalRpcActivity.isSpotify && (
              <div className="activity-rpc-tt-footer">
                <span className="activity-rpc-elapsed">{finalRpcActivity.elapsedText}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </CardWrapper>
  );
}

export default React.memo(LiveActivityCard);
