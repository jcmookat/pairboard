import { WebSocketServer, WebSocket } from "ws";
import type { ClientMessage, ServerMessage, Shape } from "./types.js";

const PORT = Number(process.env.PORT) || 8080;

const board = new Map<string, Shape>();

const wss = new WebSocketServer({ port: PORT });

function send(ws: WebSocket, message: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcast(message: ServerMessage, except?: WebSocket) {
  for (const client of wss.clients) {
    if (client !== except) send(client, message);
  }
}

wss.on("connection", (ws) => {
  send(ws, { type: "sync", shapes: [...board.values()] });

  ws.on("message", (raw) => {
    let message: ClientMessage;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }

    switch (message.type) {
      case "shape:create":
        board.set(message.shape.id, message.shape);
        broadcast(message, ws);
        break;
      case "shape:update": {
        const existing = board.get(message.id);
        if (!existing) return;
        board.set(message.id, { ...existing, ...message.patch });
        broadcast(message, ws);
        break;
      }
      case "shape:delete":
        board.delete(message.id);
        broadcast(message, ws);
        break;
    }
  });
});

console.log(`pairboard server listening on ws://localhost:${PORT}`);
