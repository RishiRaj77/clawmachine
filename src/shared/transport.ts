import Peer, { type DataConnection } from 'peerjs';
import type { ControllerInboundMsg, ControllerToHostMsg, HostInboundMsg, HostToControllerMsg } from './protocol';

export function isLocalNetworkHost(): boolean {
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

function peerIdForRoom(roomId: string): string {
  const clean = roomId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'MAIN';
  return `cyberclaw-room-${clean}`;
}

export interface HostTransport {
  broadcast: (msg: HostToControllerMsg) => void;
  close: () => void;
}

export interface ControllerTransport {
  send: (msg: ControllerToHostMsg) => void;
  close: () => void;
}

/**
 * Creates the Cabinet Host link:
 * - On local LAN/dev: uses built-in WebSocket relay (works offline on same Wi-Fi).
 * - On Netlify / HTTPS cloud: uses PeerJS WebRTC P2P DataChannels (zero backend needed!).
 */
export function createHostTransport(
  roomId: string,
  onMessage: (msg: HostInboundMsg) => void,
): HostTransport {
  if (isLocalNetworkHost()) {
    let ws: WebSocket | null = null;
    let closed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws?role=host&room=${encodeURIComponent(roomId)}`);
      ws.addEventListener('message', (ev) => {
        try {
          onMessage(JSON.parse(String(ev.data)) as HostInboundMsg);
        } catch {
          // Ignore malformed message
        }
      });
      ws.addEventListener('close', () => {
        if (!closed) reconnectTimer = window.setTimeout(connect, 2200);
      });
    };
    connect();

    return {
      broadcast(msg) {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
        }
      },
      close() {
        closed = true;
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        ws?.close();
      },
    };
  }

  // Cloud / Netlify mode -> PeerJS WebRTC DataChannel host
  const peer = new Peer(peerIdForRoom(roomId), { debug: 0 });
  const conns = new Set<DataConnection>();

  peer.on('open', () => {
    onMessage({ type: 'room_ready', roomId, count: conns.size });
  });

  peer.on('connection', (conn) => {
    conn.on('open', () => {
      conns.add(conn);
      onMessage({ type: 'controller_count', count: conns.size });
    });

    conn.on('data', (raw) => {
      const msg = (typeof raw === 'string' ? safeParse(raw) : raw) as ControllerToHostMsg | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'hello') {
        onMessage({
          type: 'player_joined',
          playerName: msg.playerName?.trim().slice(0, 24) || 'Player',
          count: conns.size,
        });
      } else {
        onMessage(msg);
      }
    });

    const cleanup = () => {
      if (conns.delete(conn)) {
        onMessage({ type: 'controller_count', count: conns.size });
      }
    };
    conn.on('close', cleanup);
    conn.on('error', cleanup);
  });

  return {
    broadcast(msg) {
      for (const c of conns) {
        if (c.open) c.send(msg);
      }
    },
    close() {
      for (const c of conns) c.close();
      conns.clear();
      peer.destroy();
    },
  };
}

/**
 * Creates the Phone Controller / Remote Admin client link:
 * - On local LAN/dev: connects to ws://<host>/ws.
 * - On Netlify / HTTPS cloud: connects via PeerJS WebRTC DataChannel to room host.
 */
export function createControllerTransport(
  roomId: string,
  callbacks: {
    onOpen: () => void;
    onMessage: (msg: ControllerInboundMsg) => void;
    onClose: () => void;
  },
): ControllerTransport {
  if (isLocalNetworkHost()) {
    let ws: WebSocket | null = null;
    let closed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws?role=controller&room=${encodeURIComponent(roomId)}`);
      ws.addEventListener('open', () => callbacks.onOpen());
      ws.addEventListener('message', (ev) => {
        try {
          callbacks.onMessage(JSON.parse(String(ev.data)) as ControllerInboundMsg);
        } catch {
          // Ignore malformed message
        }
      });
      ws.addEventListener('close', () => {
        callbacks.onClose();
        if (!closed) reconnectTimer = window.setTimeout(connect, 2000);
      });
    };
    connect();

    return {
      send(msg) {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
        }
      },
      close() {
        closed = true;
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        ws?.close();
      },
    };
  }

  // Cloud / Netlify mode -> PeerJS WebRTC DataChannel client
  let closed = false;
  let peer: Peer | null = null;
  let conn: DataConnection | null = null;
  let retryTimer: number | null = null;

  const connect = () => {
    if (closed) return;
    peer?.destroy();
    peer = new Peer({ debug: 0 });

    peer.on('open', () => {
      if (closed || !peer) return;
      conn = peer.connect(peerIdForRoom(roomId), { reliable: true });

      conn.on('open', () => {
        callbacks.onOpen();
        callbacks.onMessage({ type: 'connected', roomId, hostOnline: true });
      });

      conn.on('data', (raw) => {
        const msg = (typeof raw === 'string' ? safeParse(raw) : raw) as ControllerInboundMsg | null;
        if (msg && typeof msg === 'object') callbacks.onMessage(msg);
      });

      conn.on('close', () => {
        callbacks.onClose();
        if (!closed) retryTimer = window.setTimeout(connect, 2500);
      });

      conn.on('error', () => {
        callbacks.onClose();
        if (!closed) retryTimer = window.setTimeout(connect, 2500);
      });
    });

    peer.on('error', () => {
      callbacks.onClose();
      if (!closed) retryTimer = window.setTimeout(connect, 3000);
    });
  };

  connect();

  return {
    send(msg) {
      if (conn && conn.open) conn.send(msg);
    },
    close() {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      conn?.close();
      peer?.destroy();
    },
  };
}

function safeParse(str: string): unknown {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}
