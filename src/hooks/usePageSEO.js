import { useEffect } from 'react';

const SEO_MAP = {
  about: {
    title: 'Mellow Cafe — A Cozy Digital Cafe',
    description: 'Welcome to Mellow Cafe, a cozy aesthetic digital cafe and Discord community. Chill to 24/7 lo-fi beats, meet friendly night owls, and share creative moments.',
    canonical: 'https://mellowcafe.site/',
  },
  management: {
    title: 'Management & Leadership Team — Mellow Cafe',
    description: 'Meet the leadership and administration behind Mellow Cafe: Dexx, Yuki, Darsh, and the dedicated team keeping our digital cafe safe and vibrant.',
    canonical: 'https://mellowcafe.site/management',
  },
  perks: {
    title: 'Community Perks & Server Boosts — Mellow Cafe',
    description: 'Explore Mellow Cafe community perks: Level 3 Discord server boosts, 24/7 lossless lo-fi voice channels, game nights, and Vetlo Bot security.',
    canonical: 'https://mellowcafe.site/perks',
  },
  rules: {
    title: 'Server Rules & Community Guidelines — Mellow Cafe',
    description: 'Official community guidelines and rules for Mellow Cafe to maintain a respectful, fair, and welcoming environment for all members.',
    canonical: 'https://mellowcafe.site/rules',
  },
  apply: {
    title: 'Staff Application & Recruitment — Mellow Cafe',
    description: 'Join the Mellow Cafe staff team. Announcements, requirements, and information regarding moderation and community host roles.',
    canonical: 'https://mellowcafe.site/apply',
  },
  event: {
    title: 'Community Events & Calendar — Mellow Cafe',
    description: 'Upcoming community events at Mellow Cafe: Friday lo-fi chill sessions, weekend anime screenings, and monthly Discord Nitro giveaways.',
    canonical: 'https://mellowcafe.site/event',
  },
};

/**
 * Custom hook to dynamically update document title, description, and canonical URL
 * during client-side tab navigation without requiring page reloads.
 */
export function usePageSEO(activeTab) {
  useEffect(() => {
    const meta = SEO_MAP[activeTab] || SEO_MAP.about;

    // 1. Update Title
    if (document.title !== meta.title) {
      document.title = meta.title;
    }

    // 2. Update Meta Description
    let descTag = document.querySelector('meta[name="description"]');
    if (descTag) {
      descTag.setAttribute('content', meta.description);
    }

    // 3. Update Canonical Link
    let canonicalTag = document.querySelector('link[rel="canonical"]');
    if (canonicalTag) {
      canonicalTag.setAttribute('href', meta.canonical);
    }

    // 4. Update Open Graph Tags
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', meta.title);

    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', meta.description);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', meta.canonical);

    // 5. Update Twitter Tags
    const twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', meta.title);

    const twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', meta.description);
  }, [activeTab]);
}
