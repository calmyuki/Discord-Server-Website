import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');

if (!fs.existsSync(distDir)) {
  console.error('[SEO Pre-render] Error: dist directory does not exist. Run vite build first.');
  process.exit(1);
}

const baseHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');

const ROUTES = [
  {
    path: 'management',
    title: 'Management & Leadership Team — Mellow Cafe',
    description: 'Meet the leadership and administration behind Mellow Cafe: Dexx, Yuki, Darsh, and the dedicated team keeping our digital cafe safe and vibrant.',
    canonical: 'https://mellowcafe.site/management',
    content: `
      <main>
        <article>
          <h1>Management Team — Mellow Cafe</h1>
          <p>The dedicated team and leadership behind Mellow Cafe, curating a cozy, safe, and active aesthetic community.</p>
          <section>
            <h2>Leadership &amp; Owners</h2>
            <ul>
              <li><strong>Dexx</strong> — Founder &amp; Owner: Creator and visionary behind Mellow Cafe.</li>
              <li><strong>Yuki</strong> — Supreme Owner: Oversees community management, staff operations, and Discord integrations.</li>
              <li><strong>Darsh</strong> — Owner &amp; Co-Founder: Community architect shaping guidelines, engagement, and atmosphere.</li>
            </ul>
          </section>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join our Discord community</a>
        </article>
      </main>
    `,
  },
  {
    path: 'perks',
    title: 'Community Perks & Server Boosts — Mellow Cafe',
    description: 'Explore Mellow Cafe community perks: Level 3 Discord server boosts, 24/7 lossless lo-fi voice channels, game nights, and Vetlo Bot security.',
    canonical: 'https://mellowcafe.site/perks',
    content: `
      <main>
        <article>
          <h1>Community Perks &amp; Server Boosts — Mellow Cafe</h1>
          <p>Mellow Cafe is a Level 3 boosted aesthetic Discord community built for lo-fi lovers, night owls, gamers, and creatives worldwide.</p>
          <section>
            <h2>Exclusive Perks</h2>
            <ul>
              <li><strong>24/7 Lo-Fi Voice Channels:</strong> Lossless 384kbps audio streaming for studying, coding, or relaxing.</li>
              <li><strong>Active Community Events:</strong> Weekly game sessions, anime movie watch parties, and art sharing.</li>
              <li><strong>Nitro Giveaways:</strong> Monthly Discord Nitro and special rewards for active boosters and chatters.</li>
              <li><strong>Enterprise Security:</strong> Protected 24/7 by Vetlo Bot anti-nuke and automated moderation systems.</li>
            </ul>
          </section>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Unlock Perks on Discord</a>
        </article>
      </main>
    `,
  },
  {
    path: 'rules',
    title: 'Server Rules & Community Guidelines — Mellow Cafe',
    description: 'Official community guidelines and rules for Mellow Cafe to maintain a respectful, fair, and welcoming environment for all members.',
    canonical: 'https://mellowcafe.site/rules',
    content: `
      <main>
        <article>
          <h1>Server Rules &amp; Guidelines — Mellow Cafe</h1>
          <p>Our core community rules to keep Mellow Cafe safe, welcoming, and enjoyable for everyone.</p>
          <ol>
            <li><strong>Be Respectful:</strong> Treat everyone with respect. No toxicity, harassment, racism, or attacks.</li>
            <li><strong>No Cheating:</strong> Unfair advantages, hacks, or exploitation are prohibited.</li>
            <li><strong>No Exploiting Bugs:</strong> Report bugs to staff immediately.</li>
            <li><strong>No Spamming:</strong> Keep channels clear and readable.</li>
            <li><strong>No Unauthorized Advertising:</strong> Do not advertise other servers or services without permission.</li>
            <li><strong>Keep Chat Clean:</strong> Avoid excessive swearing or inappropriate media.</li>
            <li><strong>No Scamming:</strong> Zero tolerance for fraudulent activity.</li>
            <li><strong>Do Not Impersonate Staff:</strong> Respect administrative roles.</li>
            <li><strong>Respect Member Creations:</strong> Honor builds, artwork, and creative shares.</li>
            <li><strong>Listen to Staff:</strong> Use proper support tickets for appeals.</li>
            <li><strong>No Ban Evasion:</strong> Obey moderation decisions.</li>
            <li><strong>Use Common Sense:</strong> Maintain positive community spirit.</li>
          </ol>
        </article>
      </main>
    `,
  },
  {
    path: 'apply',
    title: 'Staff Application & Recruitment — Mellow Cafe',
    description: 'Join the Mellow Cafe staff team. Announcements, requirements, and information regarding moderation and community host roles.',
    canonical: 'https://mellowcafe.site/apply',
    content: `
      <main>
        <article>
          <h1>Staff Applications — Mellow Cafe</h1>
          <p>Staff applications for Mellow Cafe are currently in preparation. Our next recruitment wave will open soon for Moderation, Event Coordination, and Voice Host positions.</p>
          <p>Stay tuned on our official Discord server for instant recruitment announcements.</p>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join Discord for Updates</a>
        </article>
      </main>
    `,
  },
  {
    path: 'event',
    title: 'Community Events & Calendar — Mellow Cafe',
    description: 'Upcoming community events at Mellow Cafe: Friday lo-fi chill sessions, weekend anime screenings, and monthly Discord Nitro giveaways.',
    canonical: 'https://mellowcafe.site/event',
    content: `
      <main>
        <article>
          <h1>Community Events &amp; Gatherings — Mellow Cafe</h1>
          <p>There is always something happening at Mellow Cafe. Check out our scheduled community experiences:</p>
          <ul>
            <li><strong>Lo-Fi Chill &amp; Community Night:</strong> Every Friday at 8:00 PM EST in #late-night-lounge.</li>
            <li><strong>Café Movie &amp; Anime Screening:</strong> Every Saturday at 9:00 PM EST on the 1080p stage.</li>
            <li><strong>Monthly Nitro &amp; Booster Raffle:</strong> Active giveaways for community members and server boosters.</li>
          </ul>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">RSVP on Discord</a>
        </article>
      </main>
    `,
  },
  {
    path: 'events',
    title: 'Community Events & Calendar — Mellow Cafe',
    description: 'Upcoming community events at Mellow Cafe: Friday lo-fi chill sessions, weekend anime screenings, and monthly Discord Nitro giveaways.',
    canonical: 'https://mellowcafe.site/event',
    content: `
      <main>
        <article>
          <h1>Community Events &amp; Gatherings — Mellow Cafe</h1>
          <p>There is always something happening at Mellow Cafe. Check out our scheduled community experiences:</p>
          <ul>
            <li><strong>Lo-Fi Chill &amp; Community Night:</strong> Every Friday at 8:00 PM EST in #late-night-lounge.</li>
            <li><strong>Café Movie &amp; Anime Screening:</strong> Every Saturday at 9:00 PM EST on the 1080p stage.</li>
            <li><strong>Monthly Nitro &amp; Booster Raffle:</strong> Active giveaways for community members and server boosters.</li>
          </ul>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">RSVP on Discord</a>
        </article>
      </main>
    `,
  },
  {
    path: 'about',
    title: 'Mellow Cafe — A Cozy Digital Cafe & Community',
    description: 'Welcome to Mellow Cafe, a cozy aesthetic digital cafe and Discord community. Chill to 24/7 lo-fi beats, meet friendly night owls, and share creative moments.',
    canonical: 'https://mellowcafe.site/',
    content: `
      <main>
        <article>
          <h1>Mellow Cafe — A Cozy Digital Cafe</h1>
          <p>Welcome to Mellow Cafe, a cozy aesthetic digital cafe and Discord community. Chill to 24/7 lo-fi beats, meet friendly night owls, and share creative moments.</p>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join Discord</a>
        </article>
      </main>
    `,
  },
  {
    path: 'team',
    title: 'Management & Leadership Team — Mellow Cafe',
    description: 'Meet the leadership and administration behind Mellow Cafe: Dexx, Yuki, Darsh, and the dedicated team keeping our digital cafe safe and vibrant.',
    canonical: 'https://mellowcafe.site/management',
    content: `
      <main>
        <article>
          <h1>Management Team — Mellow Cafe</h1>
          <p>The dedicated team and leadership behind Mellow Cafe, curating a cozy, safe, and active aesthetic community.</p>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join our Discord community</a>
        </article>
      </main>
    `,
  },
  {
    path: 'staff',
    title: 'Staff Application & Recruitment — Mellow Cafe',
    description: 'Join the Mellow Cafe staff team. Announcements, requirements, and information regarding moderation and community host roles.',
    canonical: 'https://mellowcafe.site/apply',
    content: `
      <main>
        <article>
          <h1>Staff Applications — Mellow Cafe</h1>
          <p>Staff applications for Mellow Cafe are currently open. Join our moderation and host team.</p>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join Discord for Updates</a>
        </article>
      </main>
    `,
  },
  {
    path: 'home',
    title: 'Mellow Cafe — A Cozy Digital Cafe & Community',
    description: 'Welcome to Mellow Cafe, a cozy aesthetic digital cafe and Discord community.',
    canonical: 'https://mellowcafe.site/',
    content: `
      <main>
        <article>
          <h1>Mellow Cafe</h1>
          <a href="https://discord.gg/mellowcafe" rel="noopener noreferrer">Join Discord</a>
        </article>
      </main>
    `,
  },
];

for (const route of ROUTES) {
  let html = baseHtml;

  // Replace Title
  html = html.replace(/<title>.*?<\/title>/, `<title>${route.title}</title>`);

  // Replace Description
  html = html.replace(
    /<meta name="description" content=".*?" \/>/,
    `<meta name="description" content="${route.description}" />`
  );

  // Replace Canonical Link
  html = html.replace(
    /<link rel="canonical" href=".*?" \/>/,
    `<link rel="canonical" href="${route.canonical}" />`
  );

  // Replace Open Graph Tags
  html = html.replace(
    /<meta property="og:title" content=".*?" \/>/,
    `<meta property="og:title" content="${route.title}" />`
  );
  html = html.replace(
    /<meta property="og:description" content=".*?" \/>/,
    `<meta property="og:description" content="${route.description}" />`
  );
  html = html.replace(
    /<meta property="og:url" content=".*?" \/>/,
    `<meta property="og:url" content="${route.canonical}" />`
  );

  // Replace Twitter Tags
  html = html.replace(
    /<meta name="twitter:title" content=".*?" \/>/,
    `<meta name="twitter:title" content="${route.title}" />`
  );
  html = html.replace(
    /<meta name="twitter:description" content=".*?" \/>/,
    `<meta name="twitter:description" content="${route.description}" />`
  );

  // Replace <main> inside #root
  html = html.replace(/<main>[\s\S]*?<\/main>/, route.content.trim());

  const targetDir = path.join(distDir, route.path);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
  fs.writeFileSync(path.join(distDir, `${route.path}.html`), html, 'utf-8');
  console.log(`[SEO Pre-render] Generated static route: /${route.path}/index.html and /${route.path}.html`);
}

// Generate 404.html SPA fallback so Vercel never returns "This page could not be found"
fs.writeFileSync(path.join(distDir, '404.html'), baseHtml, 'utf-8');
console.log('[SEO Pre-render] Generated dist/404.html SPA fallback');

// Generate _redirects for Netlify / Cloudflare Pages / edge hosting
fs.writeFileSync(
  path.join(distDir, '_redirects'),
  '/api/*  /api/:splat  200\n/*      /index.html   200\n',
  'utf-8'
);
console.log('[SEO Pre-render] Generated dist/_redirects SPA routing rule');

console.log('[SEO Pre-render] All static route pages generated successfully!');

