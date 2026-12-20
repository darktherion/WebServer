// Legger inn en enkel startside for hvert domene i domains.txt som ikke finnes fra før.
// Bruk: node --env-file=.env scripts/seed-sites.js
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { initSitesTable } from '../sites.js';

const COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#0891b2', '#4f46e5'];
const domains = fs.readFileSync(new URL('../domains.txt', import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#'));

const db = await mysql.createConnection({
  socketPath: process.env.DB_SOCKET, host: process.env.DB_HOST,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
});
await initSitesTable(db);
let added = 0;
for (const [i, domain] of domains.entries()) {
  const name = domain.split('.')[0];
  const title = name.charAt(0).toUpperCase() + name.slice(1);
  const [r] = await db.execute(
    'INSERT IGNORE INTO sites (domain, title, tagline, body, accent) VALUES (?, ?, ?, ?, ?)',
    [domain, title, `Velkommen til ${domain}`,
     `Dette er en prøveside for ${domain}.\n\nInnholdet hentes fra databasen og kan endres på tenrix.com/domener.`,
     COLORS[i % COLORS.length]]
  );
  added += r.affectedRows;
}
await db.end();
console.log(`${added} nye domener lagt inn (${domains.length} i listen).`);
