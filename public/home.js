// Viser brukernavn og admin-lenker på forsiden
fetch('/api/me').then(async res => {
  if (res.status === 401) return (location.href = '/login');
  const u = await res.json();
  document.getElementById('user').textContent = u.username;
  document.getElementById('users-link').hidden = !u.is_admin;
  document.getElementById('sites-link').hidden = !u.is_admin;
});

// Trykk på en flis viser teksten for den under flisene. Feltet er alltid åpent.
const info = document.getElementById('info');
const tiles = document.querySelectorAll('.tile[data-info]');
function showInfo(key, color) {
  tiles.forEach(t => t.setAttribute('aria-expanded', String(t.dataset.info === key)));
  info.querySelectorAll('.info-item').forEach(item => { item.hidden = item.dataset.info !== key; });
  info.dataset.color = color;
}
tiles.forEach(tile => tile.addEventListener('click', () => showInfo(tile.dataset.info, tile.classList[1])));
// Logoen tar deg tilbake til velkomstteksten
document.querySelector('.logo-btn').addEventListener('click', () => showInfo('welcome', 'brand'));

// Skalerer forsiden opp på store skjermer (f.eks. 4K), så den ser ut som på 1920×1080.
function scalePage() {
  const s = Math.max(1, Math.min(innerWidth / 1920, innerHeight / 1080));
  document.body.style.setProperty('--s', s.toFixed(4));
  // Bakgrunnen følger logoen: i originalbildet står logoen 217 px fra toppen.
  const logo = document.querySelector('.hero h1 img').getBoundingClientRect();
  const top = logo.top + scrollY - 217 * s - 6; // 6 = grønn kant øverst
  document.body.style.setProperty('--bgy', `${top.toFixed(1)}px`);
}
scalePage();
addEventListener('resize', scalePage);
addEventListener('load', scalePage);

// Kontaktskjema
const dialog = document.getElementById('contact');
const contactForm = document.getElementById('contact-form');
const contactStatus = document.getElementById('contact-status');
document.getElementById('contact-open').addEventListener('click', () => {
  contactStatus.textContent = '';
  contactStatus.className = '';
  dialog.showModal();
});
document.getElementById('contact-close').addEventListener('click', () => dialog.close());
contactForm.addEventListener('submit', async e => {
  e.preventDefault();
  const button = contactForm.querySelector('[type=submit]');
  button.disabled = true;
  contactStatus.className = '';
  contactStatus.textContent = 'Sender …';
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(contactForm))),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Noe gikk galt. Prøv igjen.');
    contactForm.reset();
    contactStatus.className = 'ok';
    contactStatus.textContent = 'Takk! Meldingen er sendt.';
  } catch (err) {
    contactStatus.className = 'error';
    contactStatus.textContent = err.message;
  } finally {
    button.disabled = false;
  }
});
