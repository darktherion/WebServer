// Viser brukernavn og admin-lenker på forsiden
fetch('/api/me').then(async res => {
  if (res.status === 401) return (location.href = '/login');
  const u = await res.json();
  document.getElementById('user').textContent = u.username;
  document.getElementById('users-link').hidden = !u.is_admin;
  document.getElementById('sites-link').hidden = !u.is_admin;
});

// Trykk på en flis viser teksten for den under flisene. Trykk igjen for å skjule.
const info = document.getElementById('info');
const tiles = document.querySelectorAll('.tile[data-info]');
tiles.forEach(tile => tile.addEventListener('click', () => {
  const open = tile.getAttribute('aria-expanded') !== 'true';
  tiles.forEach(t => t.setAttribute('aria-expanded', String(open && t === tile)));
  info.querySelectorAll('.info-item').forEach(item => {
    item.hidden = !(open && item.dataset.info === tile.dataset.info);
  });
  info.dataset.color = open ? tile.classList[1] : '';
  info.hidden = !open;
}));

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
