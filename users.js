import express from 'express';
import { hashPassword } from './auth.js';

// API for brukeradministrasjon. Alt her krever administrator.
export function usersRouter(db, auth) {
  const router = express.Router();
  router.use(auth.requireAdmin);

  const validPassword = (p) => typeof p === 'string' && p.length >= 8;

  router.get('/', async (req, res) => {
    const [rows] = await db.query(
      'SELECT id, username, is_admin, created_at FROM users ORDER BY username'
    );
    res.json(rows.map((u) => ({ ...u, is_admin: !!u.is_admin, is_me: u.id === req.user.id })));
  });

  router.post('/', async (req, res) => {
    const { username = '', password, is_admin = false } = req.body ?? {};
    const name = username.trim();
    if (!/^[\p{L}\p{N}._-]{2,100}$/u.test(name)) {
      return res.status(400).json({ error: 'Brukernavnet må ha 2–100 tegn (bokstaver, tall, . _ -)' });
    }
    if (!validPassword(password)) return res.status(400).json({ error: 'Passordet må ha minst 8 tegn' });
    try {
      await db.execute(
        'INSERT INTO users (username, password_hash, is_admin) VALUES (?, ?, ?)',
        [name, await hashPassword(password), !!is_admin]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Brukernavnet er tatt' });
      throw err;
    }
    res.status(201).json({ ok: true });
  });

  router.patch('/:id/password', async (req, res) => {
    const { password } = req.body ?? {};
    if (!validPassword(password)) return res.status(400).json({ error: 'Passordet må ha minst 8 tegn' });
    const [result] = await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      await hashPassword(password),
      req.params.id,
    ]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Fant ikke brukeren' });
    // Logg ut brukeren alle andre steder (men ikke denne økten).
    await db.execute('DELETE FROM sessions WHERE user_id = ? AND token <> ?', [
      req.params.id,
      auth.getToken(req) ?? '',
    ]);
    res.json({ ok: true });
  });

  router.patch('/:id/admin', async (req, res) => {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Du kan ikke fjerne din egen administratortilgang' });
    }
    await db.execute('UPDATE users SET is_admin = ? WHERE id = ?', [!!req.body?.is_admin, req.params.id]);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    if (Number(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Du kan ikke slette deg selv' });
    }
    await db.execute('DELETE FROM users WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  });

  return router;
}
