// server.js - entry point: Express (web + API) and Socket.IO (real-time) on one HTTP server.
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const db = require('./db');
const { verify } = require('./auth');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));   // serves the frontend
app.use('/api', require('./routes')(io));

// ---------- Socket.IO: login check + presence + chat ----------
io.use((socket, next) => {                 // runs once per connection
  const user = verify(socket.handshake.auth.token);
  if (!user) return next(new Error('unauthorized'));
  socket.user = user;
  next();
});

const online = new Map();                  // username -> number of open tabs
const broadcastPresence = () => io.emit('presence', [...online.keys()].sort());

io.on('connection', socket => {
  const name = socket.user.username;
  online.set(name, (online.get(name) || 0) + 1);
  broadcastPresence();

  socket.on('chat:send', ({ channel, text } = {}) => {
    text = String(text || '').trim().slice(0, 2000);
    if (!text || !db.prepare('SELECT 1 FROM channels WHERE name = ?').get(channel)) return;
    const msg = { channel, author: name, text, t: Date.now() };
    const info = db.prepare('INSERT INTO messages(channel, author, text, t) VALUES (?,?,?,?)')
      .run(msg.channel, msg.author, msg.text, msg.t);
    io.emit('chat:new', { id: Number(info.lastInsertRowid), ...msg });   // to everyone, including sender
  });

  socket.on('disconnect', () => {
    const n = (online.get(name) || 1) - 1;
    n ? online.set(name, n) : online.delete(name);
    broadcastPresence();
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`TeamSync running at http://localhost:${PORT}`));
