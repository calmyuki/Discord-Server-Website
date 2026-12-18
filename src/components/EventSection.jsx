import React, { useState, useEffect } from 'react';
import { Clock, Radio, Trophy, Calendar, ArrowUpRight, Sparkles } from 'lucide-react';
import './EventSection.css';

const COLOR_PALETTE = [
  '#ff3366', // Rose Pink
  '#a855f7', // Electric Purple
  '#00d2ff', // Sky Cyan
  '#f59e0b', // Amber Gold
  '#10b981', // Emerald Green
  '#ec4899', // Hot Pink
];

// No dummy events — shows real events live from Discord / API, or clean empty state
const DEFAULT_EVENTS = [];

export default function EventSection() {
  const [events, setEvents] = useState(DEFAULT_EVENTS);

  const fetchEvents = async () => {
    // 1. Primary: Serverless /api/events (proxies to bot on VPS)
    try {
      const res = await fetch('/api/events', {
        headers: { 'ngrok-skip-browser-warning': 'true' },
        cache: 'no-cache'
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setEvents(data);
          return;
        }
      }
    } catch {}

    // 2. Direct Bot URL if set
    try {
      const remoteBot = (import.meta.env?.VITE_BOT_API_URL || 'http://localhost:2068').replace(/\/$/, '') + '/api/events';
      const res2 = await fetch(remoteBot, {
        headers: { 'ngrok-skip-browser-warning': 'true' },
        cache: 'no-cache'
      });
      if (res2.ok) {
        const data2 = await res2.json();
        if (Array.isArray(data2)) {
          setEvents(data2);
          return;
        }
      }
    } catch {}

    // 3. Fallback to public/events.json
    try {
      const res3 = await fetch('/events.json', { cache: 'no-cache' });
      if (res3.ok) {
        const data3 = await res3.json();
        if (Array.isArray(data3)) {
          setEvents(data3);
          return;
        }
      }
    } catch {}
    setEvents([]);
  };

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <section id="event" className="event-section-wrapper" aria-label="Cafe Events">
      <div className="event-container">
        {/* Editorial Minimalist Header */}
        <header className="event-editorial-header">
          <div className="event-eyebrow-row">
            <div className="event-eyebrow-brand">
              <span className="live-status-dot" />
              <span>COMMUNITY DIRECTORY</span>
            </div>
          </div>
          
          <div className="event-title-stack">
            <h1 className="event-section-title">Events &amp; Tournaments</h1>
            <p className="event-section-subtitle">
              Official community tournaments, chill sessions, and giveaways hosted on Discord. Compete, hang out, and claim winner prizes.
            </p>
          </div>
        </header>

        {events.length === 0 ? (
          <div className="event-empty-box">
            <div className="empty-indicator">
              <Calendar size={20} className="empty-cal-icon" />
            </div>
            <h3 className="empty-title">No event going on</h3>
            <p className="empty-desc">
              There are currently no events active. Join our Discord server to stay tuned for future community tournaments and giveaways!
            </p>
            <a
              href="https://discord.gg/mellowcafe"
              target="_blank"
              rel="noopener noreferrer"
              className="empty-discord-link"
            >
              <span>Join Mellow Café Discord</span>
              <ArrowUpRight size={14} />
            </a>
          </div>
        ) : (
          <div className="event-directory-container">
            {/* Table Directory Column Labels (Desktop) */}
            <div className="event-directory-meta-header" aria-hidden="true">
              <span className="dir-col-idx">#</span>
              <span className="dir-col-time">SCHEDULE</span>
              <span className="dir-col-details">EVENT &amp; DESCRIPTION</span>
              <span className="dir-col-prize">WINNER PRIZE</span>
              <span className="dir-col-action">ACCESS</span>
            </div>

            {/* Event Rows */}
            <div className="event-schedule-stack">
              {events.map((event, idx) => {
                const cardColor = event.color || COLOR_PALETTE[idx % COLOR_PALETTE.length];
                const prizeText = event.prize || event.price || 'Winner Glory';
                const timingText = event.time || event.timing || 'TBA';
                const descText = event.desc || event.description || '';
                const locationText = event.location || '☕ Mellow Cafe Discord';
                const tagText = event.tag || 'Community Event';
                const eventNum = idx < 9 ? `0${idx + 1}` : `${idx + 1}`;

                return (
                  <article
                    key={event.id || idx}
                    className="event-directory-row"
                  >
                    {/* Index Monospace Counter */}
                    <div className="event-col-idx">
                      <span className="event-idx-mono">{eventNum}</span>
                    </div>

                    {/* Column 1: Time & Location */}
                    <div className="event-col-schedule">
                      <div className="event-meta-time">
                        <Clock size={13} className="time-icon" style={{ color: cardColor }} />
                        <span>{timingText}</span>
                      </div>
                      <div className="event-meta-location">
                        <Radio size={12} className="location-icon" />
                        <span>{locationText}</span>
                      </div>
                    </div>

                    {/* Column 2: Details */}
                    <div className="event-col-details">
                      <div className="event-tag-wrap">
                        <span className="event-category-tag" style={{ color: cardColor }}>
                          {tagText}
                        </span>
                        <span className="event-live-dot-tag">● ACTIVE NOW</span>
                      </div>
                      <h2 className="event-schedule-title">{event.title || event.name}</h2>
                      {descText && (
                        <p className="event-schedule-desc">
                          {descText}
                        </p>
                      )}
                    </div>

                    {/* Column 3: Winner Prize Spotlight */}
                    <div className="event-col-prize">
                      <div className="prize-spotlight-pill">
                        <div className="prize-trophy-circle">
                          <Trophy size={14} />
                        </div>
                        <div className="prize-text-block">
                          <span className="prize-label">WINNER REWARD</span>
                          <span className="prize-val">{prizeText}</span>
                        </div>
                      </div>
                    </div>

                    {/* Column 4: RSVP Action */}
                    <div className="event-col-action">
                      <a
                        href="https://discord.gg/mellowcafe"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="event-action-link"
                      >
                        <span>Join Event</span>
                        <ArrowUpRight size={15} className="link-arrow-icon" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
