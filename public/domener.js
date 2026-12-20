const container = document.getElementById('sites');
const message = document.getElementById('message');
const newForm = document.getElementById('new-site');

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

function field(label, el) {
  const wrap = document.createElement('label');
  wrap.className = 'field';
  wrap.append(label, el);
  return wrap;
}

function renderSite(s) {
  const card = document.createElement('details');
  card.className = 'site-card';

  const summary = document.createElement('summary');
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = s.accent;
  const name = document.createElement('strong');
  name.textContent = s.domain;
  const title = document.createElement('span');
  title.className = 'muted';
  title.textContent = s.parked ? 'Parkert' : s.title;
  summary.append(swatch, name, title);

  const form = document.createElement('form');
  form.className = 'site-form';
  const t = Object.assign(document.createElement('input'), { name: 'title', value: s.title, required: true });
  const tag = Object.assign(document.createElement('input'), { name: 'tagline', value: s.tagline });
  const body = Object.assign(document.createElement('textarea'), { name: 'body', value: s.body ?? '', rows: 6 });
  const color = Object.assign(document.createElement('input'), { name: 'accent', type: 'color', value: s.accent });
  const parked = Object.assign(document.createElement('input'), { name: 'parked', type: 'checkbox', checked: !!s.parked });
  const parkedLabel = document.createElement('label');
  parkedLabel.className = 'check';
  parkedLabel.append(parked, ' Parkert (viser bare «Dette domenet er parkert»)');

  const actions = document.createElement('div');
  actions.className = 'actions';
  const save = Object.assign(document.createElement('button'), { textContent: 'Lagre' });
  const open = Object.assign(document.createElement('a'), {
    textContent: 'Åpne siden ↗', href: `https://${s.domain}`, target: '_blank', rel: 'noopener',
  });
  const del = Object.assign(document.createElement('button'), {
    type: 'button', textContent: 'Slett', className: 'secondary danger',
  });
  actions.append(save, open, del);

  form.append(
    parkedLabel,
    field('Tittel', t),
    field('Undertittel', tag),
    field('Tekst (tom linje = nytt avsnitt)', body),
    field('Farge', color),
    actions,
  );

  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/sites/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), parked: parked.checked }),
      });
      title.textContent = parked.checked ? 'Parkert' : t.value;
      swatch.style.background = color.value;
      show(`${s.domain} er lagret.`);
    } catch (err) {
      show(err.message, true);
    }
  };

  del.onclick = async () => {
    if (!confirm(`Slette siden for ${s.domain}?`)) return;
    try {
      await api(`/api/sites/${s.id}`, { method: 'DELETE' });
      show(`${s.domain} er slettet.`);
      load();
    } catch (err) {
      show(err.message, true);
    }
  };

  card.append(summary, form);
  return card;
}

async function load() {
  const sites = await api('/api/sites');
  container.replaceChildren(...sites.map(renderSite));
}

newForm.onsubmit = async (e) => {
  e.preventDefault();
  const domain = newForm.domain.value;
  try {
    await api('/api/sites', { method: 'POST', body: JSON.stringify({ domain }) });
    newForm.reset();
    show(`${domain} er lagt til. Husk DNS, nginx og SSL for nye domener.`);
    load();
  } catch (err) {
    show(err.message, true);
  }
};

load().catch((err) => show(err.message, true));
