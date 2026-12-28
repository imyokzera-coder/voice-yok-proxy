const express = require('express');
const app = express();
app.use(express.json());

const rooms = new Map();
const TTL_MS = 60_000;

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { peers: new Map(), signals: [] });
  }
  const room = rooms.get(roomId);
  const now = Date.now();
  for (const [id, p] of room.peers.entries()) {
    if (now - p.lastSeen > TTL_MS) room.peers.delete(id);
  }
  room.signals = room.signals.filter((s) => now - s.ts < TTL_MS);
  return room;
}

app.post('/room/:id/join', (req, res) => {
  const { peerId, name, callsign } = req.body || {};
  if (!peerId) return res.status(400).json({ error: 'peerId required' });
  const room = getRoom(req.params.id);
  room.peers.set(peerId, { peerId, name: name || peerId, callsign: callsign || '', lastSeen: Date.now() });
  res.json({ ok: true, peers: [...room.peers.values()] });
});

app.get('/room/:id/state', (req, res) => {
  const room = getRoom(req.params.id);
  res.json({ roomId: req.params.id, peers: [...room.peers.values()] });
});

app.post('/signal/send', (req, res) => {
  const { roomId, from, to, type, payload } = req.body || {};
  if (!roomId || !from || !type) return res.status(400).json({ error: 'bad signal' });
  const room = getRoom(roomId);
  room.signals.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, from, to: to || null, type, payload, ts: Date.now() });
  res.json({ ok: true });
});

app.get('/signal/poll', (req, res) => {
  const { roomId, peerId, since = 0 } = req.query;
  if (!roomId || !peerId) return res.json({ signals: [], ts: Date.now() });
  const room = getRoom(String(roomId));
  const sinceTs = Number(since) || 0;
  const signals = room.signals.filter((s) => s.ts > sinceTs && s.from !== peerId && (!s.to || s.to === peerId));
  res.json({ signals, ts: Date.now() });
});

app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Signaling running on ${PORT}`));
