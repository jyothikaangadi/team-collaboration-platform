// routes.js - the REST API. Each route reads/writes SQLite, then tells every
// connected browser (via Socket.IO) that something changed.
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('./db');
const { hash, check, sign, requireAuth } = require('./auth');

const UPLOADS = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
const upload = multer({ dest: UPLOADS, limits: { fileSize: 10 * 1024 * 1024 } }); // 10 MB max

module.exports = io => {
  const api = express.Router();

  // ---------- Auth (public) ----------
  api.post('/auth/register', (req, res) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username))
      return res.status(400).json({ error: 'Username: 3-20 letters, numbers or underscores.' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    if (db.prepare('SELECT 1 FROM users WHERE username = ? COLLATE NOCASE').get(username))
      return res.status(409).json({ error: 'That username is taken.' });
    const info = db.prepare('INSERT INTO users(username, password) VALUES (?, ?)').run(username, hash(password));
    res.status(201).json({ token: sign({ id: info.lastInsertRowid, username }), username });
  });

  api.post('/auth/login', (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(String(req.body.username || ''));
    if (!user || !check(String(req.body.password || ''), user.password))
      return res.status(401).json({ error: 'Wrong username or password.' });
    res.json({ token: sign(user), username: user.username });
  });

  // Everything below needs a valid login token.
  api.use(requireAuth);

  // ---------- Channels ----------
  api.get('/channels', (req, res) => res.json(db.prepare('SELECT name FROM channels ORDER BY id').all().map(c => c.name)));

  api.post('/channels', (req, res) => {
    const name = String(req.body.name || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{2,20}$/.test(name))
      return res.status(400).json({ error: 'Channel name: 2-20 lowercase letters, numbers or dashes.' });
    if (db.prepare('SELECT 1 FROM channels WHERE name = ?').get(name))
      return res.status(409).json({ error: 'That channel already exists.' });
    db.prepare('INSERT INTO channels(name) VALUES (?)').run(name);
    io.emit('channels:changed');
    res.status(201).json({ name });
  });

  // ---------- Messages (history only; new ones are sent over Socket.IO) ----------
  api.get('/messages/:channel', (req, res) =>
    res.json(db.prepare('SELECT * FROM (SELECT * FROM messages WHERE channel = ? ORDER BY id DESC LIMIT 200) ORDER BY id').all(req.params.channel)));

  // ---------- Tasks (kanban) ----------
  api.get('/tasks', (req, res) => res.json(db.prepare('SELECT * FROM tasks ORDER BY id').all()));

  api.post('/tasks', (req, res) => {
    const text = String(req.body.text || '').trim().slice(0, 200);
    if (!text) return res.status(400).json({ error: 'Task text is required.' });
    db.prepare('INSERT INTO tasks(text, author) VALUES (?, ?)').run(text, req.user.username);
    io.emit('tasks:changed');
    res.sendStatus(201);
  });

  api.patch('/tasks/:id', (req, res) => {
    if (!['todo', 'doing', 'done'].includes(req.body.col)) return res.status(400).json({ error: 'Invalid column.' });
    db.prepare('UPDATE tasks SET col = ? WHERE id = ?').run(req.body.col, req.params.id);
    io.emit('tasks:changed');
    res.sendStatus(204);
  });

  api.delete('/tasks/:id', (req, res) => {
    db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
    io.emit('tasks:changed');
    res.sendStatus(204);
  });

  // ---------- Files ----------
  api.get('/files', (req, res) => res.json(db.prepare('SELECT * FROM files ORDER BY id DESC').all()));

  // upload.single('file') = Multer saves the file into /uploads and fills req.file
  api.post('/files', upload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    db.prepare('INSERT INTO files(name, stored, size, author, t) VALUES (?,?,?,?,?)')
      .run(req.file.originalname, req.file.filename, req.file.size, req.user.username, Date.now());
    io.emit('files:changed');
    res.sendStatus(201);
  });

  api.get('/files/:id/download', (req, res) => {
    const f = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
    if (!f) return res.sendStatus(404);
    res.download(path.join(UPLOADS, f.stored), f.name);   // sets the Content-Disposition header
  });

  api.delete('/files/:id', (req, res) => {
    const f = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
    if (!f) return res.sendStatus(404);
    if (f.author !== req.user.username) return res.status(403).json({ error: 'Only the uploader can delete this file.' });
    fs.unlink(path.join(UPLOADS, f.stored), () => {});
    db.prepare('DELETE FROM files WHERE id = ?').run(f.id);
    io.emit('files:changed');
    res.sendStatus(204);
  });

  // ---------- Shared notes ----------
  api.get('/notes', (req, res) => res.json(db.prepare('SELECT * FROM notes WHERE id = 1').get()));

  api.put('/notes', (req, res) => {
    const body = String(req.body.body || '').slice(0, 100000);
    const t = Date.now();
    db.prepare('UPDATE notes SET body = ?, author = ?, t = ? WHERE id = 1').run(body, req.user.username, t);
    io.emit('notes:updated', { body, author: req.user.username, t });
    res.sendStatus(204);
  });

  // JSON error handler (e.g. file too large)
  api.use((err, req, res, next) => {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 10 MB.' : 'Something went wrong.';
    res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({ error: msg });
  });

  return api;
};
