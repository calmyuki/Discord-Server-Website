import React from 'react';
import { CheckCircle2, Gamepad2, Code2, Sparkles, Radio } from 'lucide-react';

/**
 * ActivityContent Component
 * Renders the typography hierarchy:
 * - Line 1: Display Name + Verification Icon + Optional Clan/Badge Tag
 * - Line 2: Username in muted tone
 * - Line 3: Rich Activity Details (Game, Spotify, Custom Status, Coding, etc.)
 */
function ActivityContent({
  displayName = 'Space',
  username = '.8v5y',
  verified = true,
  clanTag = null,
  roleBadge = null,
  activity = null,
  className = '',
}) {
  // Activity icon resolver helper
  const renderActivityIcon = (type) => {
    const t = (type || '').toLowerCase();
    if (t === 'spotify' || t === 'music') {
      return (
        <svg viewBox="0 0 24 24" width="12" height="12" fill="#1DB954" className="activity-icon-svg" aria-hidden="true">
          <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
        </svg>
      );
    }
    if (t === 'game' || t === 'minecraft') {
      return <Gamepad2 size={12} className="activity-icon-svg" style={{ color: '#a855f7' }} aria-hidden="true" />;
    }
    if (t === 'code') {
      return <Code2 size={12} className="activity-icon-svg" style={{ color: '#38bdf8' }} aria-hidden="true" />;
    }
    if (t === 'stream' || t === 'live') {
      return <Radio size={12} className="activity-icon-svg" style={{ color: '#f43f5e' }} aria-hidden="true" />;
    }
    return <Sparkles size={12} className="activity-icon-svg" style={{ color: '#ff79c6' }} aria-hidden="true" />;
  };

  return (
    <div className={`activity-content-column ${className}`}>
      {/* ── Line 1: Display Name + Verification + Clan Tag ── */}
      <div className="activity-primary-line">
        <h3 className="activity-display-name">
          {displayName}
        </h3>

        {verified && (
          <span className="activity-verified-wrapper" title="Verified Member">
            <CheckCircle2 size={14} className="activity-verified-icon" />
          </span>
        )}

        {clanTag && (
          <span className="activity-clan-badge" title="Clan">
            {clanTag}
          </span>
        )}

        {roleBadge && (
          <span className="activity-role-badge">
            {roleBadge}
          </span>
        )}
      </div>

      {/* ── Line 2: Muted Username Handle ── */}
      <div className="activity-secondary-line">
        <span className="activity-username">
          {username?.startsWith('@') ? username : `@${username}`}
        </span>
      </div>

      {/* ── Line 3: Optional Rich Activity or Status Pill ── */}
      {activity && (
        <div className="activity-tertiary-line">
          <div className="activity-pill">
            <span className="activity-pill-icon">
              {activity.icon ? (
                typeof activity.icon === 'string' ? (
                  <img src={activity.icon} alt="" className="activity-custom-icon-img" />
                ) : (
                  activity.icon
                )
              ) : (
                renderActivityIcon(activity.type)
              )}
            </span>

            <div className="activity-pill-text-wrap">
              <span className="activity-pill-title">
                {activity.title || activity.name}
              </span>
              {activity.details && (
                <>
                  <span className="activity-pill-sep">·</span>
                  <span className="activity-pill-sub">
                    {activity.details}
                  </span>
                </>
              )}
            </div>

            {activity.time && (
              <span className="activity-pill-time">
                {activity.time}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default React.memo(ActivityContent);
