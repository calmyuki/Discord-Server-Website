# Mellow Café

An interactive Discord community website and real-time gateway bot featuring live Discord profiles, Spotify & application activity tracking, scheduled server events, community perks, rules, and an OAuth2-verified staff application portal.

## Features

- **Live Discord Profiles & Activity Viewer:** Real-time presence (`online`, `idle`, `dnd`, `offline`), custom statuses, Discord avatar decorations & banners, Spotify listening progress, and game/editor Rich Presence streamed via Discord Gateway + Server-Sent Events (SSE).
- **Management & Leadership Showcase:** Interactive profile cards with live role syncing from the Discord server and activity tooltips.
- **Events Calendar:** Syncs live Discord Scheduled Events and bot-managed community events (`/api/events`) with fallback support.
- **OAuth2 Staff Application Desk:** Verifies applicant identity via Discord OAuth2, checks live Discord guild membership server-side, enforces 1-submission-per-account/IP rules, defangs mentions, and dispatches review embeds with interactive Discord ticket/approve/reject buttons.
- **24/7 Companion Bot & SSE Gateway (`bot/`):** Tracks real-time presence, chat & voice activity leaderboards, server stats, and slash-command event management.
- **Security Hardening:** Strict Content Security Policy (`CSP`), CORS origin validation, sliding-window IP/user rate limiting, Discord outbound rate limiting, payload size caps, OAuth2 CSRF `state` verification, and escaped HTML rendering.

## Tech Stack

- **Frontend:** React 19, Vite, Lottie, Lucide Icons, Anime.js
- **Backend / Serverless API (`api/`):** Node.js Vercel Serverless Functions + Discord REST API v10
- **Companion Bot (`bot/`):** Node.js HTTP/SSE server + Discord Gateway WebSocket client

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or newer)
- A Discord Bot Token with **Presence**, **Server Members**, and **Message Content** intents enabled

### 1. Configure Environment Variables

Copy `.env.example` to `.env` (in the project root and/or `bot/.env`) and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
- `DISCORD_TOKEN` — Your Discord bot token *(never commit `.env` to Git)*
- `GUILD_ID` — Target Discord server ID
- `STAFF_APPLY_CHANNEL_ID` — Channel ID for staff application embeds
- `SECURITY_LOG_CHANNEL_ID` — Channel ID for security/audit logs
- `VITE_BOT_API_URL` — Public or local URL of the bot HTTP/SSE server (e.g. `http://localhost:2068`)

### 2. Install & Run Locally

```bash
# Install website dependencies
npm install

# Install bot dependencies
cd bot && npm install && cd ..

# Start the bot gateway & API server
cd bot && npm start

# In a separate terminal, start the Vite dev server
npm run dev
```

Or use the included launcher scripts (`./start_all.sh` on macOS/Linux, `start_all.bat` on Windows).

### 3. Build for Production

```bash
npm run lint
npm run build
npm run preview
```

`npm run build` outputs the production bundle to `dist/` and pre-renders static route fallbacks via `scripts/generate-static-pages.js`.

## Project Structure

```text
.
├── api/                # Vercel serverless endpoints (team, events, apply, visit, security)
├── bot/                # Discord Gateway bot, activity tracker & SSE server
├── public/             # Static assets, audio, fonts, icons & fallback JSON
├── scripts/            # Static route SEO & SPA fallback generator
├── src/
│   ├── components/     # Hero, Navbar, LiveActivityCard, Management, Events, StaffApply
│   ├── hooks/          # Real-time Discord team & SEO hooks
│   └── services/       # Discord OAuth2 & presence aggregation services
├── vercel.json         # Vercel CSP, security headers & SPA rewrites
└── vite.config.js      # Vite build config & local dev API middleware
```
