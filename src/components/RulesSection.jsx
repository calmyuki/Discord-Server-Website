import React, { useState, useEffect, useRef } from 'react';
import './RulesSection.css';

const RULES = [
  {
    num: '01',
    title: 'Be Respectful',
    desc: 'Treat everyone with respect. No unnecessary toxicity, harassment, racism, or personal attacks.',
  },
  {
    num: '02',
    title: 'No Cheating',
    desc: 'Hacks, hacked clients, unfair mods, autoclickers, or anything that gives you an unfair advantage are not allowed.',
  },
  {
    num: '03',
    title: 'No Exploiting Bugs',
    desc: 'Found a bug? Report it to the staff. Using bugs to gain items, money, ranks, or other advantages can result in punishment.',
  },
  {
    num: '04',
    title: 'No Spamming',
    desc: "Don't flood the chat with repeated messages, commands, or advertisements.",
  },
  {
    num: '05',
    title: 'No Advertising',
    desc: 'Advertising other servers, Discord servers, websites, or services without permission is not allowed.',
  },
  {
    num: '06',
    title: 'Keep Chat Clean',
    desc: 'Avoid excessive swearing, inappropriate content, or messages that make the server uncomfortable for others.',
  },
  {
    num: '07',
    title: 'No Scamming',
    desc: "Don't trick players out of their items, money, or trades. If a deal sounds too good to be true, be careful.",
  },
  {
    num: '08',
    title: "Don't Impersonate Staff",
    desc: 'Pretending to be an owner, admin, moderator, or other staff member is not allowed.',
  },
  {
    num: '09',
    title: 'Respect Builds',
    desc: "Don't grief, steal, or destroy another player's builds unless the server's gameplay specifically allows it.",
  },
  {
    num: '10',
    title: 'Listen to Staff',
    desc: 'Staff decisions should be respected. If you disagree with a punishment, use the proper appeal or support system instead of causing drama in chat.',
  },
  {
    num: '11',
    title: 'No Ban Evasion',
    desc: 'Using another account to bypass a punishment is not allowed.',
  },
  {
    num: '12',
    title: 'Use Common Sense',
    desc: "Not everything needs a rule. If you're doing something clearly unfair, harmful, or disruptive, staff may take action.",
  },
];

export default function RulesSection() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section id="rules" className="rules-page" ref={sectionRef}>
      <div className={`rules-inner ${isVisible ? 'is-visible' : ''}`}>

        {/* ─── HEADER ─── */}
        <header className="rules-top-header">
          <span className="rules-eyebrow">Guidelines</span>
          <h2 className="rules-main-title">Server Rules</h2>
          <p className="rules-intro-text">
            To keep our community safe, cozy, and fair for everyone, please review and abide by our core rules.
          </p>
        </header>

        {/* ─── RULES LIST (MINIMALIST EDITORIAL) ─── */}
        <div className="rules-list-container">
          {RULES.map((rule, idx) => (
            <div
              key={rule.num}
              className="rule-row-item"
              style={{ animationDelay: `${0.08 * (idx + 1)}s` }}
            >
              <div className="rule-number-col">
                <span className="rule-num-text">{rule.num}</span>
              </div>
              <div className="rule-content-col">
                <h3 className="rule-heading-text">{rule.title}</h3>
                <p className="rule-desc-text">{rule.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ─── FINAL NOTE ─── */}
        <div className="rules-final-note">
          <h3 className="final-note-title">Final Note</h3>
          <p className="final-note-desc">
            These rules are here to keep the server fun and fair for everyone.
            Staff may take action against behavior that seriously harms the community,
            even if it isn't specifically listed above.
          </p>
        </div>

      </div>
    </section>
  );
}
