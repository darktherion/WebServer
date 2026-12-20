const list = document.getElementById('users');
const form = document.getElementById('new-user');
const message = document.getElementById('message');

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 401) location.href = '/login';
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

function show(text, isError = false) {
  message.textContent = text;
  message.className = isError ? 'message error' : 'message success';
  message.hidden = false;
}

async function run(action, successText) {
  try {
    await action();
    if (successText) show(successText);
    await load();
  } catch (err) {
    show(err.message, true);
  }
}

async function load() {
  const users = await api('/api/users');
  list.replaceChildren(...users.map(renderUser));
}

function renderUser(u) {
  const li = document.createElement('li');

  const text = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = u.username + (u.is_me ? ' (deg)' : '');
  const meta = document.createElement('span');
  meta.className = 'muted';
  meta.textContent = (u.is_admin ? 'Administrator · ' : '') +
    'laget ' + new Date(u.created_at).toLocaleDateString('nb-NO');
  text.append(name, meta);

  const pw = button('Bytt passord', () => {
    const password = prompt(`Nytt passord for «${u.username}» (minst 8 tegn):`);
    if (password === null) return;
    run(() => api(`/api/users/${u.id}/password`, {
      method: 'PATCH', body: JSON.stringify({ password }),
    }), `Passordet til «${u.username}» er byttet.`);
  });
  li.append(text, pw);

  if (!u.is_me) {
    li.append(button(u.is_admin ? 'Fjern admin' : 'Gjør til admin', () =>
      run(() => api(`/api/users/${u.id}/admin`, {
        method: 'PATCH', body: JSON.stringify({ is_admin: !u.is_admin }),
      }))
    ));
    li.append(button('Slett', () => {
      if (!confirm(`Slette brukeren «${u.username}»?`)) return;
      run(() => api(`/api/users/${u.id}`, { method: 'DELETE' }), `«${u.username}» er slettet.`);
    }, 'danger'));
  }
  return li;
}

function button(label, onclick, extra = '') {
  const b = document.createElement('button');
  b.textContent = label;
  b.className = `secondary ${extra}`;
  b.onclick = onclick;
  return b;
}

form.onsubmit = (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.is_admin = !!data.is_admin;
  run(async () => {
    await api('/api/users', { method: 'POST', body: JSON.stringify(data) });
    form.reset();
  }, `Brukeren «${data.username}» er laget.`);
};

load().catch((err) => show(err.message, true));
