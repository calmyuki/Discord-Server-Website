#!/bin/bash
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
echo "==================================================="
echo "  Starting Mellow Cafe Discord Bot + Web Server"
echo "==================================================="
echo ""

echo "[1/2] Launching Discord Activity Bot (Port 8253)..."
(cd "$DIR/bot" && node bot.js) &
BOT_PID=$!

echo "[2/2] Launching Mellow Cafe Website (Vite Dev Server)..."
(cd "$DIR" && npm run dev) &
WEB_PID=$!

trap "kill $BOT_PID $WEB_PID 2>/dev/null; exit" SIGINT SIGTERM EXIT

echo ""
echo "==================================================="
echo " Both servers launched successfully!"
echo "  Website:  http://localhost:5173"
echo "  Bot API:  http://localhost:8253"
echo "==================================================="
echo "Press Ctrl+C to stop both servers."
wait
