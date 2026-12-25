import express from 'express';

// Domener som viser selve prosjektappen (med innlogging). Alle andre domener
// får en offentlig side hentet fra tabellen «sites».
const APP_HOSTS = new Set(['tenrix.com', 'localhost', '127.0.0.1']);

// Domener som viser Raidgeek-siden med logo. Undertittel og tekst kan fortsatt
// endres på tenrix.com/domener; er domenet «parkert» der, vises bare logoen.
const RAIDGEEK_HOSTS = new Set(['raidgeek.com', 'raidgeek.no', 'rgeek.no']);
// Spillet lastes ned fra kontosiden /konto/, som bare finnes på dette domenet.
const RAIDGEEK_DOWNLOAD_HOST = 'raidgeek.com';
// Nedlastingsknappen er skjult til betaen av ny versjon er klar. Sett til true for å vise den igjen.
const RAIDGEEK_DOWNLOAD_OPEN = false;
const raidgeekFiles = express.static('public/img/raidgeek', { index: false, maxAge: '1h' });

const COLOR = /^#[0-9a-f]{6}$/i;
const DOMAIN = /^(?!-)[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/;

export async function initSitesTable(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS sites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    domain VARCHAR(253) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    tagline VARCHAR(300) NOT NULL DEFAULT '',
    body TEXT,
    accent CHAR(7) NOT NULL DEFAULT '#2563eb',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  const [cols] = await db.query("SHOW COLUMNS FROM sites LIKE 'parked'");
  if (!cols.length) {
    await db.query('ALTER TABLE sites ADD COLUMN parked BOOLEAN NOT NULL DEFAULT TRUE');
  }
}

function parkedPage(domain) {
  return `<!DOCTYPE html>
<html lang="no">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${escape(domain)} – parkert</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; text-align: center; padding: 1.5rem; box-sizing: border-box; }
    h1 { margin: 0 0 .5rem; font-size: clamp(1.75rem, 6vw, 3rem); overflow-wrap: anywhere; }
    p { margin: 0; color: #888; font-size: 1.1rem; }
  </style>
</head>
<body>
  <div>
    <h1>${escape(domain)}</h1>
    <p>Dette domenet er parkert.</p>
  </div>
</body>
</html>`;
}

export const normalizeHost = (host = '') => host.toLowerCase().replace(/^www\./, '');
export const isAppHost = (host) => APP_HOSTS.has(normalizeHost(host));

const escape = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const toParagraphs = (body) =>
  String(body ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n      ');

function raidgeekPage(site, showDownload = false) {
  const live = site && !site.parked;
  const text = live ? toParagraphs(site.body) : '';
  // Med nedlasting sier beta-linjen under knappen at spillet er under arbeid.
  const tagline = live ? site.tagline : showDownload ? '' : 'Siden er under arbeid.';
  return `<!DOCTYPE html>
<html lang="no">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${live ? '' : '<meta name="robots" content="noindex">'}
  <meta name="theme-color" content="#090b0b">
  <title>${escape(live ? site.title : 'Raidgeek')}</title>
  <link rel="icon" href="/raidgeek/viking-favicon.png" sizes="64x64" type="image/png">
  <link rel="apple-touch-icon" href="/raidgeek/viking-touch-icon.png">
  <style>
    :root { color-scheme: dark; font-family: system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; min-height: 100svh; box-sizing: border-box; padding: 2rem 1.25rem; display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; text-align: center; color: #d5d9e6; background: #090b0b; }
    h1 { margin: 0; width: 100%; line-height: 0; }
    h1 img { width: auto; height: auto; max-width: 100%; max-height: min(720px, 76vh); }
    .tagline { margin: 1.75rem 0 0; font-size: 1.2rem; }
    .text { max-width: 620px; margin-top: 1rem; line-height: 1.6; overflow-wrap: anywhere; }${showDownload ? `
    body { text-shadow: 0 1px 10px rgba(0, 0, 0, .85); }
    /* Øya bak alt, duset ned så teksten er lett å lese. */
    body::before { content: ""; position: fixed; inset: 0; z-index: -1; background: radial-gradient(ellipse at center, rgba(9, 11, 11, .62), rgba(9, 11, 11, .30) 62%, rgba(9, 11, 11, .68)), url("/raidgeek/oya-bakgrunn.webp") center / cover no-repeat; }
    @media (max-width: 700px) { body::before { background-image: linear-gradient(rgba(9, 11, 11, .55), rgba(9, 11, 11, .62)), url("/raidgeek/oya-bakgrunn-liten.webp"); } }
    h1 img { max-height: min(720px, max(240px, 100svh - 21rem)); }
    .download { margin-top: 1.75rem; }
    .download .button { display: inline-block; padding: .9rem 1.5rem; border-radius: 10px; background: #f0b429; color: #14100a; font-size: 1.25rem; font-weight: 700; text-decoration: none; text-shadow: none; }
    .download .button:hover { background: #ffc94d; }
    .download a:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
    .download .login { color: #f0b429; font-size: 1.05rem; border-radius: 4px; }
    .download .login:hover { color: #ffc94d; }
    .download p { max-width: 26rem; margin: .9rem auto 0; font-size: .95rem; line-height: 1.5; color: #d3d8e4; }
    .download .beta { font-size: 1.2rem; font-weight: 600; color: #fff; }` : ''}
  </style>
</head>
<body>
  <h1><img src="/raidgeek/viking-logo.webp" alt="Raidgeek" width="868" height="963"></h1>
  ${tagline ? `<p class="tagline">${escape(tagline)}</p>` : ''}
  ${text ? `<div class="text">\n      ${text}\n  </div>` : ''}
  ${showDownload ? `<div class="download">
    ${RAIDGEEK_DOWNLOAD_OPEN ? `<a class="button" href="/konto/#ny">Lag konto og prøv early beta</a>
    <p class="beta">Spillet er under arbeid. Mye mangler, og ting kan endre seg.</p>` : '<p class="beta">En ny beta er på vei. Nedlastingen åpner igjen når den er klar.</p>'}
    <p><a class="login" href="/konto/">Har du konto? Logg inn</a></p>
    ${RAIDGEEK_DOWNLOAD_OPEN ? '<p>Windows, ca. 104 MB. Pakk ut hele zip-filen før du starter Raidgeek.exe.</p>' : ''}
  </div>` : ''}
</body>
</html>`;
}

function page({ title, tagline = '', body = '', accent = '#2563eb' }, status = '') {
  const paragraphs = toParagraphs(body);
  return `<!DOCTYPE html>
<html lang="no">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)}</title>
  <style>
    :root { color-scheme: light dark; --accent: ${COLOR.test(accent) ? accent : '#2563eb'}; font-family: system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; }
    .hero { background: var(--accent); color: #fff; padding: 4rem 1.25rem 3rem; }
    .hero h1 { margin: 0; font-size: clamp(2rem, 6vw, 3.5rem); overflow-wrap: anywhere; }
    .hero p { margin: .75rem 0 0; font-size: 1.2rem; opacity: .9; }
    .wrap { max-width: 760px; margin: 0 auto; }
    main { flex: 1; padding: 2rem 1.25rem; line-height: 1.6; }
    footer { padding: 1.5rem; text-align: center; color: #888; font-size: .85rem; }
  </style>
</head>
<body>
  <header class="hero"><div class="wrap">
    <h1>${escape(title)}</h1>
    ${tagline ? `<p>${escape(tagline)}</p>` : ''}
  </div></header>
  <main><div class="wrap">
      ${paragraphs || (status ? `<p>${escape(status)}</p>` : '')}
  </div></main>
  <footer>${escape(title)}</footer>
</body>
</html>`;
}

// Middleware: viser domenets side hvis forespørselen ikke gjelder selve appen.
export function siteMiddleware(db) {
  const router = express.Router();
  // Logofilene, åpent tilgjengelig bare på Raidgeek-domenene.
  router.use('/raidgeek', (req, res, next) =>
    RAIDGEEK_HOSTS.has(normalizeHost(req.hostname)) ? raidgeekFiles(req, res, next) : next()
  );
  router.use(async (req, res, next) => {
    if (isAppHost(req.hostname)) return next();
    const domain = normalizeHost(req.hostname);
    const [rows] = await db.execute('SELECT * FROM sites WHERE domain = ?', [domain]);
    if (req.path !== '/') return res.redirect(302, '/');
    if (RAIDGEEK_HOSTS.has(domain)) return res.type('html').send(raidgeekPage(rows[0], domain === RAIDGEEK_DOWNLOAD_HOST));
    if (!rows[0]) return res.status(404).type('html').send(parkedPage(domain));
    if (rows[0].parked) return res.type('html').send(parkedPage(domain));
    res.type('html').send(page(rows[0]));
  });
  return router;
}

// API for å administrere domenesidene (krever administrator).
export function sitesRouter(db, auth) {
  const router = express.Router();
  router.use(auth.requireAdmin);

  const clean = (b = {}) => ({
    title: String(b.title ?? '').trim().slice(0, 200),
    tagline: String(b.tagline ?? '').trim().slice(0, 300),
    body: String(b.body ?? '').slice(0, 20000),
    accent: COLOR.test(b.accent) ? b.accent : '#2563eb',
    parked: b.parked === true || b.parked === 'on',
  });

  router.get('/', async (req, res) => {
    const [rows] = await db.query('SELECT * FROM sites ORDER BY domain');
    res.json(rows);
  });

  router.post('/', async (req, res) => {
    const domain = normalizeHost(String(req.body?.domain ?? '').trim());
    if (!DOMAIN.test(domain)) return res.status(400).json({ error: 'Ugyldig domenenavn' });
    if (isAppHost(domain)) return res.status(400).json({ error: 'Det domenet brukes av prosjektappen' });
    const s = clean({ title: domain, parked: true, ...req.body });
    try {
      await db.execute('INSERT INTO sites (domain, title, tagline, body, accent, parked) VALUES (?, ?, ?, ?, ?, ?)', [
        domain, s.title || domain, s.tagline, s.body, s.accent, s.parked,
      ]);
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Domenet finnes allerede' });
      throw err;
    }
    res.status(201).json({ ok: true });
  });

  router.put('/:id', async (req, res) => {
    const s = clean(req.body);
    if (!s.title) return res.status(400).json({ error: 'Tittel mangler' });
    await db.execute('UPDATE sites SET title = ?, tagline = ?, body = ?, accent = ?, parked = ? WHERE id = ?', [
      s.title, s.tagline, s.body, s.accent, s.parked, req.params.id,
    ]);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    await db.execute('DELETE FROM sites WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  });

  return router;
}
