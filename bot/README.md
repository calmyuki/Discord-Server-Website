# 🎵 Mellow Café Discord Activity & Presence Bot

Real-time Discord Gateway & Activity Bot for the **Mellow Café** website.

## 🚀 What This Bot Does

1. **👑 3 Primary Owners & Management Presence**:
   - Real-time Discord status (`online`, `idle`, `dnd`, `offline`)
   - Platform indicators (Desktop, Mobile, Web)
   - Custom Status (Custom emojis and text status)
   - Live Spotify track, artist, album art, and duration
   - Game & Rich Presence (Minecraft, VS Code, Roblox, etc.)
   - Tracked IDs:
     - **Dexx**: `1508779403545542818` (Founder & Owner)
     - **Yuki**: `1508571843861413998` (Supreme Owner)
     - **ReV**: `1508395342805340229` (Server Owner)
     - **Julius**: `1282776755144360022` (Co-Owner)
     - **Darsh**: `1540719864665210924` (Co-Founder)

2. **💬 Real Top 10 Chat Activity**:
   - Listens to messages across all text channels in Guild `1503443207244218408`
   - Pre-seeds historical chat counts on startup
   - Real-time leaderboards ranked #1 to #10 with message count meters
   - Persists chat counts to `activity-stats.json`

3. **🎙️ Real Top 10 Voice (VC) Activity**:
   - Tracks members currently in voice channels with live soundwave tags
   - Logs cumulative voice hours and minutes spent in VC
   - Real-time leaderboards ranked #1 to #10
   - Live Voice Lounges showing members chilling inside

4. **⚡ Zero-Latency API & WebSocket Server**:
   - Runs on `http://localhost:8253`
   - Server-Sent Events (SSE) stream on `/api/stream` for instant live updates
   - Automatically syncs `public/team_status.json` and `public/server_activity.json` in the website folder!

---

## 🏃 How to Start the Bot

### Option 1: One-Click (Windows)
Double-click `start.bat` inside the `bot/` folder.

### Option 2: Command Line
```bash
cd bot
node bot.js
```

### Option 3: With NPM
```bash
cd bot
npm install
npm start
```

---

## 🌐 API Endpoints
- `GET http://localhost:2068/` - Bot Dashboard & Status
- `GET http://localhost:2068/api/activity` - Full Server Stats, Top 10 Chat, Top 10 VC, Active Lounges
- `GET http://localhost:2068/api/team` - Real-time Management Presence & Spotify
- `GET http://localhost:2068/api/stream` - Live Server-Sent Events (SSE)
- `GET http://localhost:2068/health` - Bot Health Check
