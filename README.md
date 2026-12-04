# Pairboard

A simple real-time collaborative drawing board, Figma-lite.

## Current features

- Draw rectangles/squares (hold Shift while drawing for a square)
- Select, move, and resize shapes
- Changes sync in real time to every connected browser tab/client

## Architecture

- `client/` — React + TypeScript + Vite, canvas rendering via `react-konva`
- `server/` — Node.js WebSocket server. Holds the board's shape state in memory
  and broadcasts every create/update/delete to all connected clients.

There's a single shared board (no rooms/boards yet), and state is in-memory
only — it resets when the server restarts. Both are intentional simplifications
for now and can be upgraded later (multiple boards, persistence, auth, etc).

## Running locally

In two terminals:

```bash
cd server && npm install && npm run dev
```

```bash
cd client && npm install && npm run dev
```

Open the client URL (printed by Vite, usually http://localhost:5173) in two
browser tabs to see real-time sync in action.
