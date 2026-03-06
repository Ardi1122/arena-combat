/**
 * Arena Combat — Server
 */
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const path = require('path');
const os = require('os');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingTimeout: 10000,
  pingInterval: 5000,
});

app.use(express.static(path.join(__dirname, 'public')));

// ── Constants ──
const AW = 1280, AH = 720;
const MAX = 1000, SPD = 3, DMG = 10, RNG = 60, RESP = 3000;
const ITEM_R = 30; // Radius for item collision
const COLORS = [
  '#FF4757', '#FF6B81', '#FF7F50', '#FFA502', '#FFDD59',
  '#7BED9F', '#2ED573', '#1E90FF', '#5352ED', '#A29BFE',
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#73C6B6',
];

const players = new Map();
const items = new Map(); // id -> {id, type, x, y}
let itemCounter = 0;

function getIP() {
  // Collect all non-internal IPv4 addresses
  const addrs = [];
  for (const ifaces of Object.values(os.networkInterfaces()))
    for (const i of ifaces)
      if (i.family === 'IPv4' && !i.internal) addrs.push(i.address);

  if (!addrs.length) return 'localhost';

  // Prefer real WiFi/LAN IPs — skip Windows Mobile Hotspot range (192.168.137.x)
  // and APIPA (169.254.x.x)
  const preferred = addrs.find(ip =>
    !ip.startsWith('192.168.137.') &&
    !ip.startsWith('169.254.')
  );
  return preferred || addrs[0];
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function spawn(id, name) {
  return {
    id, name,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    x: 80 + Math.random() * (AW - 160),
    y: 80 + Math.random() * (AH - 160),
    hp: 100, maxHp: 100,
    score: 0, kills: 0,
    alive: true, punching: false,
    punchTimer: 0, respawnTimer: 0,
    facing: 1, moving: false,
    input: { dx: 0, dy: 0, punch: false },
    buffs: { weapon: 0 }, // Timestamp when weapon buff expires
  };
}

function spawnItem(type) {
  const id = 'item_' + (itemCounter++);
  const item = {
    id, type,
    x: 100 + Math.random() * (AW - 200),
    y: 100 + Math.random() * (AH - 200)
  };
  items.set(id, item);
  io.to('arena').emit('itemSpawn', item);
  console.log(`[ITEM] Spawned ${type} | ID: ${id}`);
}

// ── Game Loop 60fps ──
function tick() {
  const evts = [];
  for (const [id, p] of players) {
    if (!p.alive) {
      p.respawnTimer -= 16;
      if (p.respawnTimer <= 0) {
        p.x = 80 + Math.random() * (AW - 160);
        p.y = 80 + Math.random() * (AH - 160);
        p.hp = p.maxHp; p.alive = true;
      }
      continue;
    }
    const { dx, dy, punch } = p.input;
    p.moving = dx !== 0 || dy !== 0;
    if (dx) p.facing = dx > 0 ? 1 : -1;
    p.x = Math.max(16, Math.min(AW - 16, p.x + dx * SPD));
    p.y = Math.max(16, Math.min(AH - 16, p.y + dy * SPD));
    if (p.punchTimer > 0) { p.punchTimer -= 16; if (p.punchTimer <= 0) p.punching = false; }

    // Item Collisions
    for (const [iid, item] of items) {
      if (dist(p, item) < ITEM_R) {
        items.delete(iid);
        io.to('arena').emit('itemDestroy', { id: iid, type: item.type, by: id });
        if (item.type === 'heal') {
          p.hp = Math.min(p.maxHp, p.hp + 30);
        } else if (item.type === 'weapon') {
          p.buffs.weapon = Date.now() + 15000; // 15s buff
        }
      }
    }

    if (punch && p.punchTimer <= 0) {
      p.punching = true; p.punchTimer = 400;
      let hit = false;
      const currentDmg = (p.buffs.weapon > Date.now()) ? (DMG * 2.5) : DMG;

      for (const [tid, t] of players) {
        if (tid === id || !t.alive || dist(p, t) > RNG) continue;
        hit = true; t.hp -= currentDmg;
        const a = Math.atan2(t.y - p.y, t.x - p.x);
        t.x = Math.max(16, Math.min(AW - 16, t.x + Math.cos(a) * 20));
        t.y = Math.max(16, Math.min(AH - 16, t.y + Math.sin(a) * 20));
        if (t.hp <= 0) {
          t.alive = false; t.respawnTimer = RESP;
          p.kills++; p.score += 100;
          evts.push({ type: 'kill', killer: id, victim: tid });
        } else {
          evts.push({ type: 'hit', attacker: id, victim: tid });
        }
      }
      if (hit) io.to(id).emit('vibrate', { ms: 50 });
      else evts.push({ type: 'swing', player: id });
    }
  }
  if (evts.length) io.to('arena').emit('punchEvents', evts);
}

// ── Broadcast 20fps ──
function broadcast() {
  if (!players.size) return;
  const s = [];
  for (const [id, p] of players)
    s.push([
      id, Math.round(p.x), Math.round(p.y), p.hp,
      p.alive ? 1 : 0, p.punching ? 1 : 0, p.facing, p.score, p.moving ? 1 : 0,
      p.buffs.weapon > Date.now() ? 1 : 0
    ]);
  io.to('arena').emit('gs', s);
}

// ── Helper: register a player from a socket ──
function registerPlayer(socket, name) {
  if (players.has(socket.id)) return; // already registered
  if (players.size >= MAX) { socket.emit('game_error', { msg: 'Arena penuh!' }); return; }

  const pname = (name || '').trim().substring(0, 16) || ('Pixel' + Math.floor(Math.random() * 9999));
  const p = spawn(socket.id, pname);
  players.set(socket.id, p);
  console.log('[JOIN]', pname, '| Total:', players.size);

  socket.emit('joined', { id: socket.id, name: p.name, color: p.color, hp: p.hp });
  io.to('arena').emit('playerJoined', {
    id: socket.id, name: p.name, color: p.color,
    x: p.x, y: p.y, hp: p.hp, score: 0, kills: 0,
  });

  socket.on('input', data => {
    const pl = players.get(socket.id);
    if (!pl) return;
    pl.input = {
      dx: Math.max(-1, Math.min(1, Number(data.dx) || 0)),
      dy: Math.max(-1, Math.min(1, Number(data.dy) || 0)),
      punch: !!data.punch,
    };
  });

  socket.on('ping_req', () => socket.emit('pong_res'));
}

// ── Socket Events ──
io.on('connection', socket => {
  const { type, name } = socket.handshake.query;

  // Arena screen
  if (type === 'arena') {
    socket.join('arena');
    console.log('[ARENA] Connected');
    const roster = {};
    for (const [id, p] of players)
      roster[id] = { name: p.name, color: p.color, x: p.x, y: p.y, hp: p.hp, score: p.score, kills: p.kills };
    socket.emit('roster', roster);
    // Sync current items
    for (const item of items.values()) socket.emit('itemSpawn', item);
    return;
  }

  // Controller: joined WITH query (e.g. after reconnect)
  if (type === 'controller') {
    registerPlayer(socket, name);
  }

  // Controller: joined WITHOUT query, waits for 'join' event
  socket.on('join', data => {
    registerPlayer(socket, data && data.name);
  });

  socket.on('disconnect', () => {
    if (players.has(socket.id)) {
      const p = players.get(socket.id);
      players.delete(socket.id);
      io.to('arena').emit('playerLeft', { id: socket.id });
      console.log('[LEAVE]', p.name, '| Remaining:', players.size);
    }
  });
});

// ── Routes ──
// Explicit routes so both /controller and /controller.html work
app.get('/arena', (req, res) => res.sendFile(path.join(__dirname, 'public', 'arena.html')));
app.get('/controller', (req, res) => res.sendFile(path.join(__dirname, 'public', 'controller.html')));

app.get('/qr', async (req, res) => {
  const ip = getIP();
  const port = process.env.PORT || 3000;
  const url = `http://${ip}:${port}/controller`;
  try { res.json({ qr: await QRCode.toDataURL(url, { width: 300, margin: 2 }), url }); }
  catch (e) { res.status(500).json({ error: 'QR gagal: ' + e.message }); }
});
app.get('/status', (req, res) => res.json({ players: players.size, max: MAX }));

// ── Start ──
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  const ip = getIP();
  const border = '═'.repeat(42);
  console.log(`\n╔${border}╗`);
  console.log('║               🎮 Arena Combat             ║');
  console.log(`╠${border}╣`);
  console.log(`║  🖥️  Arena  (PC)  : http://localhost:${PORT}/arena      ║`);
  console.log(`║  📱 Controller HP : http://${ip}:${PORT}/controller ║`);
  console.log(`║  🔗 QR Code URL   : http://${ip}:${PORT}/qr          ║`);
  console.log(`╚${border}╝\n`);
  console.log('⚠️  Pastikan HP & PC terhubung ke WiFi yang SAMA!');
  console.log('⚠️  Jika HP tidak bisa akses, jalankan START_GAME.bat sebagai Admin.\n');
  setInterval(tick, 16);
  setInterval(broadcast, 50);

  // Periodic Spawns
  setTimeout(() => { spawnItem('heal'); spawnItem('weapon'); }, 5000);
  setInterval(() => spawnItem('heal'), 30000);
  setInterval(() => spawnItem('weapon'), 60000);
});
