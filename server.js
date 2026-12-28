const express = require('express');

const app = express();
const PORT = process.env.PORT || 8080;

const PEER_TTL_MS = 30 * 1000;
const SIGNAL_TTL_MS = 5 * 60 * 1000;
const CHAT_TTL_MS = 60 * 60 * 1000;

const rooms = new Map();

app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

function getRoom(roomId) {
  const id = String(roomId || 'DEFAULT').trim().toUpperCase();
  if (!rooms.has(id)) {
    rooms.set(id, {
      id,
      peers: new Map(),
      signals: [],
      chat: [],
      updatedAt: Date.now(),
    });
  }
  const room = rooms.get(id);
  pruneRoom(room);
  return room;
}

function pruneRoom(room) {
  const now = Date.now();
  for (const [peerId, peer] of room.peers.entries()) {
    if (now - peer.lastSeen > PEER_TTL_MS) {
      room.peers.delete(peerId);
    }
  }
  room.signals = room.signals.filter((s) => now - s.ts < SIGNAL_TTL_MS);
  room.chat = room.chat.filter((m) => now - m.ts < CHAT_TTL_MS);
  room.updatedAt = now;
}

function listPeers(room) {
  return Array.from(room.peers.values()).map((p) => ({
    peerId: p.peerId,
    id: p.peerId,
    name: p.name,
    callsign: p.callsign,
    lastSeen: p.lastSeen,
  }));
}

app.get('/health', (req, res) => {
  for (const room of rooms.values()) pruneRoom(room);
  res.json({ ok: true, rooms: rooms.size });
});

app.post('/room/:id/join', (req, res) => {
  const { peerId, name, callsign } = req.body || {};
  if (!peerId) return res.status(400).json({ error: 'peerId required' });

  const room = getRoom(req.params.id);
  const now = Date.now();
  const id = String(peerId);

  room.peers.set(id, {
    peerId: id,
    name: name ? String(name) : id,
    callsign: callsign ? String(callsign) : '',
    lastSeen: now,
  });

  res.json({
    ok: true,
    roomId: room.id,
    peers: listPeers(room),
    ts: now,
  });
});

app.get('/room/:id/state', (req, res) => {
  const room = getRoom(req.params.id);
  res.json({
    ok: true,
    roomId: room.id,
    peers: listPeers(room),
    ts: Date.now(),
  });
});

app.post('/signal/send', (req, res) => {
  const { roomId, from, to, type, payload } = req.body || {};
  if (!roomId || !from || !type) {
    return res.status(400).json({ error: 'roomId, from, type required' });
  }

  const room = getRoom(roomId);
  const now = Date.now();
  const signal = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    roomId: room.id,
    from: String(from),
    to: to ? String(to) : null,
    type: String(type),
    payload: payload ?? null,
    ts: now,
  };

  room.signals.push(signal);
  res.json({ ok: true, id: signal.id, ts: now });
});

app.get('/signal/poll', (req, res) => {
  const roomId = req.query.roomId;
  const peerId = String(req.query.peerId || '');
  const since = Number(req.query.since) || 0;

  if (!roomId || !peerId) {
    return res.status(400).json({ error: 'roomId and peerId required' });
  }

  const room = getRoom(roomId);
  const now = Date.now();
  const signals = room.signals.filter(
    (s) =>
      s.ts > since &&
      s.from !== peerId &&
      (!s.to || s.to === peerId)
  );

  res.json({
    ok: true,
    signals,
    ts: now,
  });
});

app.post('/room/:id/chat', (req, res) => {
  const { peerId, name, text } = req.body || {};
  if (!peerId || !text) {
    return res.status(400).json({ error: 'peerId and text required' });
  }

  const room = getRoom(req.params.id);
  const now = Date.now();
  const message = {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    peerId: String(peerId),
    name: name ? String(name) : String(peerId),
    text: String(text).slice(0, 1000),
    timestamp: now,
    ts: now,
  };

  room.chat.push(message);
  res.json({ ok: true, message, ts: now });
});

app.get('/room/:id/chat', (req, res) => {
  const room = getRoom(req.params.id);
  const since = Number(req.query.since) || 0;
  const now = Date.now();
  const messages = room.chat.filter((m) => m.ts > since);

  res.json({
    ok: true,
    messages,
    ts: now,
  });
});

app.listen(PORT, () => {
  console.log(`Signaling running on ${PORT}`);
});
