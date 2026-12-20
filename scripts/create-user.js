// Oppretter en bruker, eller bytter passord på en som finnes.
// Bruk: npm run create-user -- <brukernavn>
import readline from 'node:readline';
import mysql from 'mysql2/promise';
import { hashPassword, initAuthTables } from '../auth.js';

const username = process.argv[2]?.trim();
if (!username) {
  console.error('Bruk: npm run create-user -- <brukernavn>');
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); };
    rl.question(question, (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

const password = await askHidden('Nytt passord: ');
if (password.length < 8) {
  console.error('Passordet må ha minst 8 tegn.');
  process.exit(1);
}
if ((await askHidden('Gjenta passord: ')) !== password) {
  console.error('Passordene er ikke like.');
  process.exit(1);
}

const db = await mysql.createConnection({
  socketPath: process.env.DB_SOCKET,
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
await initAuthTables(db);
await db.execute(
  `INSERT INTO users (username, password_hash) VALUES (?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
  [username, await hashPassword(password)]
);
await db.end();
console.log(`Brukeren «${username}» er klar. Logg inn på https://tenrix.com`);
