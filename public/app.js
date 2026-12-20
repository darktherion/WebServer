const list = document.getElementById('projects');
const form = document.getElementById('new-project');
const STATUSES = ['idé', 'pågår', 'ferdig'];

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 401) location.href = '/login';
  if (!res.ok) throw new Error((await res.json()).error || res.statusText);
  return res.json();
}

async function checkHealth() {
  const el = document.getElementById('health');
  try {
    await api('/api/health');
    el.textContent = 'Databasen er tilkoblet ✓';
  } catch {
    el.textContent = 'Får ikke kontakt med databasen';
  }
}

async function load() {
  const projects = await api('/api/projects');
  list.replaceChildren(...projects.map(renderProject));
  if (!projects.length) list.innerHTML = '<li class="muted">Ingen prosjekter ennå.</li>';
}

function renderProject(p) {
  const li = document.createElement('li');

  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = p.name;
  const desc = document.createElement('span');
  desc.className = 'muted';
  desc.textContent = p.description || '';
  text.append(title, desc);

  const select = document.createElement('select');
  for (const s of STATUSES) select.add(new Option(s, s, false, s === p.status));
  select.onchange = () => api(`/api/projects/${p.id}`, {
    method: 'PATCH', body: JSON.stringify({ status: select.value }),
  });

  const del = document.createElement('button');
  del.textContent = 'Slett';
  del.className = 'secondary';
  del.onclick = async () => {
    if (!confirm(`Slette «${p.name}»?`)) return;
    await api(`/api/projects/${p.id}`, { method: 'DELETE' });
    load();
  };

  li.append(text, select, del);
  return li;
}

form.onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  await api('/api/projects', { method: 'POST', body: JSON.stringify(data) });
  form.reset();
  load();
};

api('/api/me').then(u => {
  document.getElementById('user').textContent = u.username;
  document.getElementById('users-link').hidden = !u.is_admin;
  document.getElementById('sites-link').hidden = !u.is_admin;
}).catch(() => {});
checkHealth();
load().catch(() => {});

