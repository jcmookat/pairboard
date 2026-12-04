import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, ServerMessage, Shape, ShapePatch } from "./types";

const WS_URL = import.meta.env.VITE_WS_URL ?? "ws://localhost:8080";

export function useBoardSocket() {
  const [shapes, setShapes] = useState<Record<string, Shape>>({});
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let cancelled = false;
    let socket: WebSocket;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    function connect() {
      socket = new WebSocket(WS_URL);
      wsRef.current = socket;

      socket.onopen = () => !cancelled && setConnected(true);
      socket.onclose = () => {
        if (cancelled) return;
        setConnected(false);
        reconnectTimer = setTimeout(connect, 1000);
      };

      socket.onmessage = (event) => {
        const message: ServerMessage = JSON.parse(event.data);
        switch (message.type) {
          case "sync":
            setShapes(Object.fromEntries(message.shapes.map((s) => [s.id, s])));
            break;
          case "shape:create":
            setShapes((prev) => ({ ...prev, [message.shape.id]: message.shape }));
            break;
          case "shape:update":
            setShapes((prev) => {
              const existing = prev[message.id];
              if (!existing) return prev;
              return { ...prev, [message.id]: { ...existing, ...message.patch } };
            });
            break;
          case "shape:delete":
            setShapes((prev) => {
              const next = { ...prev };
              delete next[message.id];
              return next;
            });
            break;
        }
      };
    }

    connect();
    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const send = useCallback((message: ClientMessage) => {
    // Calling send() on a socket that isn't OPEN (closing/closed during a
    // server restart or reconnect window) throws synchronously, which would
    // abort whatever code runs after it — e.g. the caller's next state
    // update. Local state is already optimistically updated by the time
    // this is called, so it's safe to just drop the message here.
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const createShape = useCallback(
    (shape: Shape) => {
      setShapes((prev) => ({ ...prev, [shape.id]: shape }));
      send({ type: "shape:create", shape });
    },
    [send],
  );

  const updateShape = useCallback(
    (id: string, patch: ShapePatch) => {
      setShapes((prev) => {
        const existing = prev[id];
        if (!existing) return prev;
        return { ...prev, [id]: { ...existing, ...patch } };
      });
      send({ type: "shape:update", id, patch });
    },
    [send],
  );

  const deleteShape = useCallback(
    (id: string) => {
      setShapes((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      send({ type: "shape:delete", id });
    },
    [send],
  );

  return { shapes, connected, createShape, updateShape, deleteShape };
}
