import React from 'react';

/**
 * StatusIndicator Component
 * A Discord Rich Presence-inspired status badge with a dark outer knockout ring
 * and a subtle, non-distracting organic pulse animation.
 *
 * Supported statuses: 'online', 'idle', 'dnd' (Do Not Disturb), 'streaming', 'offline'
 */
function StatusIndicator({
  status = 'online',
  size = 22,
  pulse = true,
  className = '',
  title,
}) {
  const normStatus = (status || 'online').toLowerCase().trim();

  // Status color mappings matching premium dark palette
  const statusColors = {
    online: '#23a55a',
    idle: '#f0b232',
    dnd: '#f23f43',
    streaming: '#9b59b6',
    offline: '#747f8d',
  };

  const statusColor = statusColors[normStatus] || statusColors.offline;
  const statusLabel = title || `Status: ${normStatus.toUpperCase()}`;

  return (
    <div
      className={`activity-status-indicator status-${normStatus} ${pulse ? 'has-pulse' : ''} ${className}`}
      style={{
        '--indicator-size': `${size}px`,
        '--status-color': statusColor,
      }}
      title={statusLabel}
      aria-label={statusLabel}
    >
      {/* Outer subtle breathing aura for active states */}
      {pulse && normStatus !== 'offline' && (
        <span className="status-pulse-ring" aria-hidden="true" />
      )}

      {/* Main Status Pill/Badge */}
      <span className="status-badge-core">
        {normStatus === 'dnd' && (
          <svg className="status-symbol-icon" viewBox="0 0 10 10" aria-hidden="true">
            <rect x="2" y="4.25" width="6" height="1.5" rx="0.75" fill="#0d0e12" />
          </svg>
        )}
        {normStatus === 'idle' && (
          <svg className="status-symbol-icon" viewBox="0 0 10 10" aria-hidden="true">
            <circle cx="3" cy="3" r="2.5" fill="#0d0e12" />
          </svg>
        )}
        {normStatus === 'streaming' && (
          <svg className="status-symbol-icon" viewBox="0 0 10 10" aria-hidden="true">
            <polygon points="3.5,2 7.5,5 3.5,8" fill="#ffffff" />
          </svg>
        )}
      </span>
    </div>
  );
}

export default React.memo(StatusIndicator);
