import React, { useEffect, useState } from 'react';
import { Shield, Sparkles, Calendar, Scroll, X } from 'lucide-react';
import './ComingSoonToast.css';

const NOTIFICATION_MAP = {
  management: {
    label: 'Management',
    icon: Shield,
  },
  perks: {
    label: 'Perks',
    icon: Sparkles,
  },
  apply: {
    label: 'Staff Apply',
    icon: Shield,
  },
  event: {
    label: 'Events',
    icon: Calendar,
  },
  rules: {
    label: 'Rules',
    icon: Scroll,
  },
};

const DEFAULT_NOTIFICATION = {
  label: 'Feature',
  icon: Sparkles,
};

export default function ComingSoonToast({ notification, onDismiss }) {
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (!notification) return;

    // Auto-dismiss after 3.2 seconds
    const timer = setTimeout(() => {
      setIsExiting(true);
      setTimeout(() => {
        onDismiss?.();
      }, 220); // wait for fade out
    }, 3200);

    return () => clearTimeout(timer);
  }, [notification, onDismiss]);

  if (!notification) return null;

  const config = NOTIFICATION_MAP[notification.feature] || DEFAULT_NOTIFICATION;
  const IconComponent = config.icon;

  const handleClose = (e) => {
    e.stopPropagation();
    setIsExiting(true);
    setTimeout(() => {
      onDismiss?.();
    }, 200);
  };

  return (
    <aside 
      className={`coming-soon-toast ${isExiting ? 'toast-exit' : ''}`}
      role="status"
      aria-live="polite"
      onClick={handleClose}
      title="Click to dismiss"
    >
      <div className="toast-glow" />
      
      <div className="toast-icon-wrap">
        <IconComponent size={14} className="toast-icon" />
      </div>

      <div className="toast-content">
        <span className="toast-label">{config.label}</span>
        <span className="toast-dot" aria-hidden="true">•</span>
        <span className="toast-badge">Coming Soon</span>
      </div>

      <button 
        type="button" 
        className="toast-close-btn" 
        onClick={handleClose}
        aria-label="Dismiss notification"
      >
        <X size={14} />
      </button>
    </aside>
  );
}
