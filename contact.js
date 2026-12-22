// Kontaktskjema: lagrer meldinger i databasen og sender dem som e-post
// via Microsoft Graph (Microsoft 365 / Exchange Online).
//
// E-post sendes bare når disse er satt i .env:
//   MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET  – app-registreringen i Microsoft Entra
//   MAIL_FROM  – postkassen e-posten sendes fra (f.eks. post@tenrix.com)
//   MAIL_TO    – hvor meldingene skal (standard: samme som MAIL_FROM)
// Uten dem lagres meldingene bare i databasen.

export async function initContactTable(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      email VARCHAR(254) NOT NULL,
      message TEXT NOT NULL,
      ip VARCHAR(64),
      mailed BOOLEAN NOT NULL DEFAULT FALSE,
      mail_error VARCHAR(500),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) CHARACTER SET utf8mb4`);
}

// Maks 5 meldinger per IP i timen
const recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter(t => now - t < 60 * 60_000);
  recent.set(ip, list);
  if (list.length >= 5) return true;
  list.push(now);
  return false;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function mailConfigured() {
  const e = process.env;
  return Boolean(e.MS_TENANT_ID && e.MS_CLIENT_ID && e.MS_CLIENT_SECRET && e.MAIL_FROM);
}

let token = { value: null, expires: 0 };
async function graphToken() {
  if (token.value && token.expires > Date.now() + 60_000) return token.value;
  const e = process.env;
  const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(e.MS_TENANT_ID)}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: e.MS_CLIENT_ID,
      client_secret: e.MS_CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Token: ${data.error_description || data.error || res.status}`);
  token = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return token.value;
}

export async function sendMail({ subject, text, replyTo }) {
  const from = process.env.MAIL_FROM;
  const to = process.env.MAIL_TO || from;
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}/sendMail`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await graphToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'Text', content: text },
        toRecipients: [{ emailAddress: { address: to } }],
        ...(replyTo ? { replyTo: [{ emailAddress: { address: replyTo } }] } : {}),
      },
      saveToSentItems: false,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`sendMail: ${data.error?.message || res.status}`);
  }
}

export function contactHandler(db) {
  return async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const message = String(req.body.message || '').trim();

    // Skjult felt som bare roboter fyller ut
    if (req.body.website) return res.json({ ok: true });

    if (!name || name.length > 200) return res.status(400).json({ error: 'Skriv inn navnet ditt.' });
    if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ error: 'Skriv inn en gyldig e-postadresse.' });
    if (message.length < 5 || message.length > 5000) return res.status(400).json({ error: 'Meldingen må være mellom 5 og 5000 tegn.' });
    if (tooMany(req.ip)) return res.status(429).json({ error: 'Du har sendt mange meldinger. Prøv igjen senere.' });

    const [r] = await db.query(
      'INSERT INTO contact_messages (name, email, message, ip) VALUES (?, ?, ?, ?)',
      [name, email, message, req.ip]);

    if (mailConfigured()) {
      try {
        await sendMail({
          subject: `Ny melding fra tenrix.com: ${name}`.slice(0, 200),
          text: `Navn: ${name}\nE-post: ${email}\n\n${message}\n\n— Sendt fra kontaktskjemaet på tenrix.com`,
          replyTo: email,
        });
        await db.query('UPDATE contact_messages SET mailed = TRUE WHERE id = ?', [r.insertId]);
      } catch (err) {
        console.error('Kontaktskjema:', err.message);
        await db.query('UPDATE contact_messages SET mail_error = ? WHERE id = ?', [err.message.slice(0, 500), r.insertId]);
      }
    }
    res.json({ ok: true });
  };
}
