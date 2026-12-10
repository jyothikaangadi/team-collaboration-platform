/* =====================================================================
   TeamSync frontend
   1. Helpers  2. Login/Register  3. Start app + Socket.IO  4. Navigation
   5. Chat  6. Channels  7. Files  8. Task board  9. Notes  10. Presence
   ===================================================================== */

/* ---------- 1. HELPERS ---------- */
const $ = s => document.querySelector(s);
const COLS = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done']];
let token = localStorage.getItem('ts_token');
let me = localStorage.getItem('ts_user');
let channel = 'general';
let socket = null;

// el() builds elements with textContent, so user text is never parsed as HTML (stops XSS).
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// api() = fetch + login token + JSON handling. Throws an Error with the server's message.
async function api(path, method = 'GET', body) {
  const opts = { method, headers: { Authorization: 'Bearer ' + token } };
  if (body instanceof FormData) opts.body = body;                      // file upload
  else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch('/api' + path, opts);
  if (res.status === 401) { logout(); throw new Error('Session expired.'); }
  const data = res.status === 204 ? null : await res.json().catch(() => null);   // 201/204 may have no JSON body
  if (!res.ok) throw new Error((data && data.error) || 'Request failed.');
  return data;
}
function toast(msg) {
  const t = el('div', 'toast', msg); t.setAttribute('role', 'alert');
  document.body.append(t); setTimeout(() => t.remove(), 3500);
}
const safe = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };  // show errors as toasts

/* ---------- 2. LOGIN / REGISTER ---------- */
let mode = 'login';
function setMode(m) {
  mode = m;
  $('#authBtn').textContent = m === 'login' ? 'Log in' : 'Create account';
  $('#authSub').textContent = m === 'login' ? 'Log in to your team workspace.' : 'Create an account to join the team.';
  $('#switchText').textContent = m === 'login' ? 'New here?' : 'Already have an account?';
  $('#switchBtn').textContent = m === 'login' ? 'Create an account' : 'Log in';
  $('#password').autocomplete = m === 'login' ? 'current-password' : 'new-password';
  $('#authError').textContent = '';
}
async function submitAuth() {
  try {
    const res = await fetch('/api/auth/' + (mode === 'login' ? 'login' : 'register'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('#username').value, password: $('#password').value })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    token = data.token; me = data.username;
    localStorage.setItem('ts_token', token); localStorage.setItem('ts_user', me);
    start();
  } catch (e) { $('#authError').textContent = e.message; }
}
function logout() {
  localStorage.removeItem('ts_token'); localStorage.removeItem('ts_user');
  if (socket) socket.disconnect();
  location.reload();
}
$('#authBtn').onclick = submitAuth;
$('#password').onkeydown = e => { if (e.key === 'Enter') submitAuth(); };
$('#switchBtn').onclick = () => setMode(mode === 'login' ? 'register' : 'login');
$('#logout').onclick = logout;

/* ---------- 3. START APP + SOCKET.IO ---------- */
function start() {
  $('#auth').hidden = true; $('#app').hidden = false;
  $('#meName').textContent = me;

  socket = io({ auth: { token } });                        // server checks the token on connect
  socket.on('connect_error', err => { if (err.message === 'unauthorized') logout(); });
  socket.on('connect', () => $('#status').textContent = 'Connected');
  socket.on('disconnect', () => $('#status').textContent = 'Reconnecting…');

  // The server announces changes; each client reloads just that part.
  socket.on('chat:new', m => { if (m.channel === channel) addMsg(m); });
  socket.on('channels:changed', safe(loadChannels));
  socket.on('tasks:changed', safe(loadTasks));
  socket.on('files:changed', safe(loadFiles));
  socket.on('notes:updated', showNotes);
  socket.on('presence', renderPresence);

  safe(async () => {
    await loadChannels(); await loadChat(); await loadTasks(); await loadFiles();
    showNotes(await api('/notes'));
  })();
}

/* ---------- 4. NAVIGATION (event delegation) ----------
   One click listener for the sidebar; buttons are found with data-* attributes. */
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('#viewNav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  $('#title').textContent = name === 'chat' ? '# ' + channel : { files: 'Files', board: 'Task board', notes: 'Shared notes' }[name];
}
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.view) showView(b.dataset.view);
  if (b.dataset.channel) { channel = b.dataset.channel; renderChannels(); showView('chat'); safe(loadChat)(); }
  if (b.dataset.move) safe(moveTask)(b);
  if (b.dataset.deltask) safe(() => api('/tasks/' + b.dataset.deltask, 'DELETE'))();
  if (b.dataset.delfile) safe(() => api('/files/' + b.dataset.delfile, 'DELETE'))();
});

/* ---------- 5. CHAT ---------- */
function addMsg(m) {
  const box = $('#msgs');
  box.querySelector('.empty')?.remove();
  const d = el('div', 'msg' + (m.author === me ? ' mine' : ''));
  const h = el('small'); h.append(el('b', '', m.author), ' · ' + time(m.t));
  d.append(h, el('div', '', m.text));
  box.append(d); box.scrollTop = box.scrollHeight;
}
async function loadChat() {
  const list = await api('/messages/' + channel);
  const box = $('#msgs'); box.replaceChildren();
  if (!list.length) box.append(el('p', 'empty', 'No messages in #' + channel + ' yet. Say hello to your team.'));
  list.forEach(addMsg);
}
function sendMsg() {
  const text = $('#msgInput').value.trim();
  if (!text) return;
  socket.emit('chat:send', { channel, text });            // server saves it, then broadcasts chat:new
  $('#msgInput').value = '';
}
$('#sendBtn').onclick = sendMsg;
$('#msgInput').onkeydown = e => { if (e.key === 'Enter') sendMsg(); };

/* ---------- 6. CHANNELS ---------- */
let channels = [];
function renderChannels() {
  const box = $('#channelList'); box.replaceChildren();
  channels.forEach(name => {
    const b = el('button', 'nav-btn' + (name === channel ? ' active' : ''), '# ' + name);
    b.dataset.channel = name; box.append(b);
  });
}
async function loadChannels() { channels = await api('/channels'); renderChannels(); }
$('#newChannel').onclick = safe(async () => {
  const name = prompt('New channel name (lowercase letters, numbers, dashes):');
  if (name) { await api('/channels', 'POST', { name }); channel = name.trim().toLowerCase(); await loadChannels(); showView('chat'); await loadChat(); }
});

/* ---------- 7. FILES: Drag and Drop API + FormData upload ---------- */
async function loadFiles() {
  const files = await api('/files'), box = $('#fileList'); box.replaceChildren();
  if (!files.length) box.append(el('p', 'empty', 'No files shared yet. Drop one above to share it with the team.'));
  files.forEach(f => {
    const row = el('div', 'row'), meta = el('div', 'meta'), act = el('div', 'actions');
    meta.append(el('div', '', f.name), el('small', '', (f.size / 1024).toFixed(1) + ' KB · shared by ' + f.author + ' at ' + time(f.t)));
    const dl = el('a', 'btn ghost', 'Download');
    dl.href = '/api/files/' + f.id + '/download?token=' + encodeURIComponent(token);
    act.append(dl);
    if (f.author === me) { const del = el('button', 'btn ghost', 'Delete'); del.dataset.delfile = f.id; act.append(del); }
    row.append(meta, act); box.append(row);
  });
}
function upload(list) {
  [...list].forEach(safe(async file => {
    if (file.size > 10 * 1024 * 1024) throw new Error(file.name + ' is over 10 MB.');
    const fd = new FormData(); fd.append('file', file);    // Multer reads the field named "file"
    await api('/files', 'POST', fd);
  }));
}
const drop = $('#drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => upload(e.dataTransfer.files));
$('#fileInput').onchange = e => { upload(e.target.files); e.target.value = ''; };

/* ---------- 8. TASK BOARD ---------- */
async function loadTasks() {
  const tasks = await api('/tasks'), board = $('#board'); board.replaceChildren();
  COLS.forEach(([key, label], ci) => {
    const items = tasks.filter(t => t.col === key), col = el('div', 'col');
    const h = el('h3', '', label); h.append(el('span', '', items.length)); col.append(h);
    items.forEach(t => {
      const card = el('div', 'task'), act = el('div', 'actions');
      const back = el('button', 'btn ghost', 'Back'), next = el('button', 'btn ghost', 'Next'), del = el('button', 'btn ghost', 'Delete');
      back.dataset.move = -1; next.dataset.move = 1;
      [back, next].forEach(b => { b.dataset.id = t.id; b.dataset.col = key; });
      back.disabled = ci === 0; next.disabled = ci === COLS.length - 1; del.dataset.deltask = t.id;
      act.append(back, next, del);
      card.append(el('p', '', t.text), act, el('small', '', 'Added by ' + t.author)); col.append(card);
    });
    board.append(col);
  });
}
async function moveTask(b) {
  const i = COLS.findIndex(c => c[0] === b.dataset.col) + Number(b.dataset.move);
  if (COLS[i]) await api('/tasks/' + b.dataset.id, 'PATCH', { col: COLS[i][0] });
}
const addTask = safe(async () => {
  const text = $('#taskInput').value.trim();
  if (!text) return;
  await api('/tasks', 'POST', { text }); $('#taskInput').value = '';
});
$('#addTask').onclick = addTask;
$('#taskInput').onkeydown = e => { if (e.key === 'Enter') addTask(); };

/* ---------- 9. SHARED NOTES (debounced autosave) ---------- */
function showNotes(n) {
  const ta = $('#notes');
  if (document.activeElement !== ta) ta.value = n.body;    // never overwrite while this user is typing
  $('#notesInfo').textContent = n.t ? 'Last edited by ' + n.author + ' at ' + time(n.t) : 'Nobody has edited the notes yet.';
}
// Wait until the user stops typing for 600 ms, then save once (instead of on every keystroke).
const saveNotes = debounce(safe(async body => { await api('/notes', 'PUT', { body }); $('#status').textContent = 'Notes saved'; }), 600);
$('#notes').addEventListener('input', e => { $('#status').textContent = 'Saving…'; saveNotes(e.target.value); });

/* ---------- 10. PRESENCE ---------- */
function renderPresence(users) {
  const ul = $('#onlineList'); ul.replaceChildren();
  users.forEach(u => ul.append(el('li', '', u === me ? u + ' (you)' : u)));
}

/* ---------- BOOT: already logged in? ---------- */
if (token && me) start(); else $('#username').focus();
