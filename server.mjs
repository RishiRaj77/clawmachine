import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
};

function getLanIp() {
  const nets = os.networkInterfaces();
  const candidates = [];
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

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  if (url.pathname === '/api/net-info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ip: getLanIp(), port: PORT }));
    return;
  }

  let cleanPath = url.pathname.replace(/\/+$/, '') || '/';
  if (
    cleanPath === '/holobox' ||
    cleanPath === '/holotube' ||
    cleanPath === '/touch' ||
    cleanPath === '/admin' ||
    cleanPath === '/controller'
  ) {
    cleanPath = `${cleanPath}.html`;
  }
  let rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const fullPath = path.resolve(DIST, rel);
  if (!fullPath.startsWith(DIST) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

const wss = new WebSocketServer({ noServer: true });
const rooms = new Map();
const getRoom = (id) => {
  let room = rooms.get(id);
  if (!room) {
    room = { host: null, controllers: new Map() };
    rooms.set(id, room);
  }
  return room;
};

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  if (url.pathname !== '/ws') return;
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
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
    let msg;
    try { msg = JSON.parse(text); } catch { return; }

    if (role === 'controller') {
      if (msg.type === 'hello' && typeof msg.playerName === 'string') {
        const clean = msg.playerName.trim().slice(0, 24) || 'Player';
        room.controllers.set(ws, { playerName: clean });
        if (room.host?.readyState === WebSocket.OPEN) {
          room.host.send(JSON.stringify({ type: 'player_joined', playerName: clean, count: room.controllers.size }));
        }
        return;
      }
      if (room.host?.readyState === WebSocket.OPEN) room.host.send(text);
    } else {
      for (const client of room.controllers.keys()) {
        if (client.readyState === WebSocket.OPEN) client.send(text);
      }
    }
  });

  ws.on('close', () => {
    if (role === 'host') {
      if (room.host === ws) room.host = null;
      for (const client of room.controllers.keys()) {
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'host_offline' }));
      }
    } else {
      room.controllers.delete(ws);
      if (room.host?.readyState === WebSocket.OPEN) {
        room.host.send(JSON.stringify({ type: 'controller_count', count: room.controllers.size }));
      }
    }
    if (!room.host && room.controllers.size === 0) rooms.delete(roomId);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Cyber Claw Arcade ready:\n  Local:   http://localhost:${PORT}\n  Network: http://${getLanIp()}:${PORT}`);
});
