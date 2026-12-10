// auth.js - password hashing (bcrypt) and login tokens (JWT).
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Change this in production: set the JWT_SECRET environment variable.
const SECRET = process.env.JWT_SECRET || 'teamsync-dev-secret-change-me';

const hash = pw => bcrypt.hashSync(pw, 10);
const check = (pw, h) => bcrypt.compareSync(pw, h);
const sign = user => jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
const verify = token => { try { return jwt.verify(token, SECRET); } catch { return null; } };

// Express middleware: blocks requests that have no valid token.
// Token comes from the "Authorization: Bearer <token>" header, or ?token= (used by download links).
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : req.query.token;
  const user = token && verify(token);
  if (!user) return res.status(401).json({ error: 'Please log in again.' });
  req.user = user;
  next();
}

module.exports = { hash, check, sign, verify, requireAuth };
