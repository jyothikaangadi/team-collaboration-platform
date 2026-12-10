// db.js - opens the SQLite database and creates the tables on first run.
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'teamsync.db'));
db.pragma('journal_mode = WAL');   // faster writes, safe for several readers

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL            -- bcrypt hash, never the real password
);
CREATE TABLE IF NOT EXISTS channels(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, t INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL, col TEXT NOT NULL DEFAULT 'todo', author TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, stored TEXT NOT NULL, size INTEGER NOT NULL, author TEXT NOT NULL, t INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notes(
  id INTEGER PRIMARY KEY CHECK (id = 1),   -- one shared notes document
  body TEXT NOT NULL, author TEXT NOT NULL, t INTEGER NOT NULL
);
INSERT OR IGNORE INTO notes VALUES (1, '', '', 0);
INSERT OR IGNORE INTO channels(name) VALUES ('general'), ('dev'), ('design');
`);

module.exports = db;
