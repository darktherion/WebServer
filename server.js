import express from 'express';
import mysql from 'mysql2/promise';
import { createAuth, initAuthTables } from './auth.js';
import { usersRouter } from './users.js';
import { initSitesTable, siteMiddleware, sitesRouter } from './sites.js';
import { initContactTable, contactHandler } from './contact.js';

const db = mysql.createPool({
  socketPath: process.env.DB_SOCKET,
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
  connectionLimit: 10,
});

await initAuthTables(db);
await initSitesTable(db);
await initContactTable(db);
const auth = createAuth(db);

const app = express();
app.set('trust proxy', 'loopback'); // nginx står foran og sier om det er https
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const STATUSES = ['idé', 'pågår', 'ferdig'];

// --- Andre domener enn tenrix.com får sin egen offentlige side fra databasen ---
app.use(siteMiddleware(db));

// --- Åpent for alle ---
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ ok: true, db: 'tilkoblet' });
  } catch (err) {
    res.status(500).json({ ok: false, db: err.code });
  }
});
app.get('/login', (req, res) => res.sendFile('login.html', { root: 'views' }));
app.get('/style.css', (req, res) => res.sendFile('style.css', { root: 'public' }));
app.get('/clock.js', (req, res) => res.sendFile('clock.js', { root: 'public' }));
app.post('/login', auth.login);
app.post('/logout', auth.logout);
app.post('/api/contact', contactHandler(db));

// --- Alt under her krever innlogging ---
app.use(auth.requireLogin);
app.get('/brukere', auth.requireAdmin, (req, res) => res.sendFile('brukere.html', { root: 'views' }));
app.get('/domener', auth.requireAdmin, (req, res) => res.sendFile('domener.html', { root: 'views' }));
app.get('/prosjekter', (req, res) => res.sendFile('prosjekter.html', { root: 'public' }));
app.use(express.static('public'));

app.get('/api/me', (req, res) =>
  res.json({ id: req.user.id, username: req.user.username, is_admin: !!req.user.is_admin })
);
app.use('/api/users', usersRouter(db, auth));
app.use('/api/sites', sitesRouter(db, auth));

app.get('/api/projects', async (req, res) => {
  const [rows] = await db.query('SELECT * FROM projects ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/projects', async (req, res) => {
  const { name, description = '' } = req.body ?? {};
  if (!name?.trim()) return res.status(400).json({ error: 'Navn mangler' });
  const [result] = await db.execute(
    'INSERT INTO projects (name, description) VALUES (?, ?)',
    [name.trim(), description]
  );
  res.status(201).json({ id: result.insertId });
});

app.patch('/api/projects/:id', async (req, res) => {
  const { status } = req.body ?? {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Ugyldig status' });
  await db.execute('UPDATE projects SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ ok: true });
});

app.delete('/api/projects/:id', async (req, res) => {
  await db.execute('DELETE FROM projects WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Serverfeil' });
});

const port = process.env.PORT || 3000;
app.listen(port, '127.0.0.1', () => console.log(`startapp lytter på http://127.0.0.1:${port}`));
