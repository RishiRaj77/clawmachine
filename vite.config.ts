import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';
import os from 'node:os';
import { WebSocketServer, WebSocket } from 'ws';

function getLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: Array<{ ip: string; score: number }> = [];
  for (const [name, addrs] of Object.entries(nets)) {
    const isVirtual = /vethernet|wsl|docker|virtual|vmware|vbox|loopback|tailscale/i.test(name);
    for (const net of addrs ?? []) {
      if (net.family !== 'IPv4' || net.internal) continue;
      let score = isVirtual ? 0 : 10;
      if (net.address.startsWith('192.168.')) score += 5;
      else if (net.address.startsWith('10.')) score += 4;
      if (/wi-fi|wifi|wlan|ethernet/i.test(name) && !isVirtual) score += 3;
      candidates.push({ ip: net.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ip ?? '127.0.0.1';
}

interface Room {
  host: WebSocket | null;
  controllers: Map<WebSocket, { playerName: string }>;
}

function attachRelay(server: import('node:http').Server) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Room>();

  const getRoom = (id: string): Room => {
    let room = rooms.get(id);
    if (!room) {
      room = { host: null, controllers: new Map() };
      rooms.set(id, room);
    }
    return room;
  };

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const roomId = (url.searchParams.get('room') ?? 'MAIN').toUpperCase().slice(0, 12);
    const role = url.searchParams.get('role') === 'controller' ? 'controller' : 'host';
    const room = getRoom(roomId);

    if (role === 'host') {
      room.host = ws;
      ws.send(JSON.stringify({ type: 'room_ready', roomId, count: room.controllers.size }));
    } else {
      room.controllers.set(ws, { playerName: 'Player' });
      ws.send(JSON.stringify({ type: 'connected', roomId, hostOnline: room.host?.readyState === WebSocket.OPEN }));
      if (room.host?.readyState === WebSocket.OPEN) {
        room.host.send(JSON.stringify({ type: 'controller_count', count: room.controllers.size }));
      }
    }

    ws.on('message', (raw) => {
      const text = raw.toString();
      if (text.length > 262144) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }

      if (role === 'controller') {
        if (msg.type === 'hello' && typeof msg.playerName === 'string') {
          const clean = msg.playerName.trim().slice(0, 24) || 'Player';
          room.controllers.set(ws, { playerName: clean });
          if (room.host?.readyState === WebSocket.OPEN) {
            room.host.send(JSON.stringify({ type: 'player_joined', playerName: clean, count: room.controllers.size }));
          }
          return;
        }
        if (room.host?.readyState === WebSocket.OPEN) {
          room.host.send(text);
        }
      } else {
        for (const client of room.controllers.keys()) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(text);
          }
        }
      }
    });

    ws.on('close', () => {
      if (role === 'host') {
        if (room.host === ws) room.host = null;
        for (const client of room.controllers.keys()) {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: 'host_offline' }));
          }
        }
      } else {
        room.controllers.delete(ws);
        if (room.host?.readyState === WebSocket.OPEN) {
          room.host.send(JSON.stringify({ type: 'controller_count', count: room.controllers.size }));
        }
      }
      if (!room.host && room.controllers.size === 0) {
        rooms.delete(roomId);
      }
    });
  });
}

function clawRelayPlugin(): Plugin {
  return {
    name: 'claw-ws-relay',
    configureServer(server) {
      if (server.httpServer) {
        attachRelay(server.httpServer as import('node:http').Server);
      }
      server.middlewares.use('/api/net-info', (_req, res) => {
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr ? addr.port : 8080;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ip: getLanIp(), port }));
      });
      // Match Netlify clean routes (/touch, /admin, /controller) during local Vite dev
      server.middlewares.use((req, _res, next) => {
        if (req.url) {
          const [pathname, query] = req.url.split('?');
          const clean = pathname.replace(/\/+$/, '');
          if (
            clean === '/holobox' ||
            clean === '/holotube' ||
            clean === '/touch' ||
            clean === '/admin' ||
            clean === '/controller'
          ) {
            req.url = `${clean}.html${query ? `?${query}` : ''}`;
          }
        }
        next();
      });
    },
  };
}

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 8080,
  },
  plugins: [clawRelayPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        holobox: resolve(__dirname, 'holobox.html'),
        holotube: resolve(__dirname, 'holotube.html'),
        touch: resolve(__dirname, 'touch.html'),
        admin: resolve(__dirname, 'admin.html'),
        controller: resolve(__dirname, 'controller.html'),
      },
    },
  },
});
