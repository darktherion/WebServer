import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'sid';
const SESSION_DAYS = 30;

export async function initAuthTables(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await db.query(`CREATE TABLE IF NOT EXISTS sessions (
    token CHAR(64) PRIMARY KEY,
    user_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  const [cols] = await db.query("SHOW COLUMNS FROM users LIKE 'is_admin'");
  if (!cols.length) {
    await db.query('ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT FALSE');
  }
  // Finnes det ingen administrator, blir den første brukeren det.
  const [admins] = await db.query('SELECT 1 FROM users WHERE is_admin LIMIT 1');
  if (!admins.length) {
    await db.query('UPDATE users SET is_admin = TRUE ORDER BY id LIMIT 1');
  }
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [, saltHex, keyHex] = stored.split('$');
  const key = await scrypt(password, Buffer.from(saltHex, 'hex'), 64);
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}

// Brukes når brukernavnet ikke finnes, så svartiden ikke avslører det.
const DUMMY_HASH = await hashPassword(crypto.randomBytes(16).toString('hex'));

function getCookie(req, name) {
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match?.[1];
}

// Enkel beskyttelse mot gjetting: maks 10 feil per IP per 15 minutter.
const failures = new Map();
function tooManyFailures(ip) {
  const entry = failures.get(ip);
  if (!entry || entry.until < Date.now()) return false;
  return entry.count >= 10;
}
function recordFailure(ip) {
  const entry = failures.get(ip);
  if (!entry || entry.until < Date.now()) failures.set(ip, { count: 1, until: Date.now() + 15 * 60_000 });
  else entry.count++;
}

export function createAuth(db) {
  async function login(req, res) {
    const { username = '', password = '' } = req.body ?? {};
    if (tooManyFailures(req.ip)) return res.redirect(303, '/login?feil=sperret');

    const [rows] = await db.execute('SELECT id, password_hash FROM users WHERE username = ?', [username.trim()]);
    const user = rows[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) {
      recordFailure(req.ip);
      return res.redirect(303, '/login?feil=1');
    }

    failures.delete(req.ip);
    const token = crypto.randomBytes(32).toString('hex');
    await db.execute(
      'INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ? DAY)',
      [token, user.id, SESSION_DAYS]
    );
    res.cookie(COOKIE, token, {
      httpOnly: true,
      secure: req.secure,
      sameSite: 'lax',
      maxAge: SESSION_DAYS * 86400_000,
    });
    res.redirect(303, '/');
  }

  async function logout(req, res) {
    const token = getCookie(req, COOKIE);
    if (token) await db.execute('DELETE FROM sessions WHERE token = ?', [token]);
    res.clearCookie(COOKIE);
    res.redirect(303, '/login');
  }

  async function requireLogin(req, res, next) {
    const token = getCookie(req, COOKIE);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const [rows] = await db.execute(
        `SELECT u.id, u.username, u.is_admin FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > NOW()`,
        [token]
      );
      if (rows[0]) {
        req.user = rows[0];
        return next();
      }
    }
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Ikke innlogget' });
    res.redirect(303, '/login');
  }

  function requireAdmin(req, res, next) {
    if (req.user?.is_admin) return next();
    if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'Krever administrator' });
    res.redirect(303, '/');
  }

  return { login, logout, requireLogin, requireAdmin, getToken: (req) => getCookie(req, COOKIE) };
}
