// Viser brukernavn og admin-lenker på forsiden
fetch('/api/me').then(async res => {
  if (res.status === 401) return (location.href = '/login');
  const u = await res.json();
  document.getElementById('user').textContent = u.username;
  document.getElementById('users-link').hidden = !u.is_admin;
  document.getElementById('sites-link').hidden = !u.is_admin;
});
