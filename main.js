// Startpunt van Vorm. In de apps en lokaal laden we data en schermen direct.
// Op het web staan ze samen versleuteld in één bestand; hier staat alleen het slot.
import { fetchBox, remembered, unlock, forget } from './gate.js';

const root = document.getElementById('app');
const inApp = location.protocol === 'vorm:';
const local = inApp || (['127.0.0.1', 'localhost'].includes(location.hostname) && new URLSearchParams(location.search).has('lokaal'));
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/** Maakt modules van de ontsleutelde code en start de app. */
async function open({ code, data }) {
  const url = (src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  let app = code['app.js'];
  for (const f of Object.keys(code)) if (f !== 'app.js') app = app.replace(`'./${f}'`, `'${url(code[f])}'`);
  const { start } = await import(url(app));
  start(data, { lock: async () => { await forget(); location.reload(); } });
}

function gate(box) {
  const code = el('input', { type: 'password', id: 'code', name: 'password', autocomplete: 'current-password', required: true, autocapitalize: 'none', spellcheck: false });
  const keep = el('input', { type: 'checkbox', id: 'keep', checked: true });
  const btn = el('button', { type: 'submit', className: 'btn' }, 'Open');
  const msg = el('p', { className: 'err' });
  msg.setAttribute('role', 'alert');
  const form = el('form', {}, el('h1', {}, 'Vorm'), el('p', {}, 'Deze pagina is versleuteld. Vul je code in om hem te openen.'), el('label', { htmlFor: 'code' }, 'Code'), code, el('label', { className: 'keep', htmlFor: 'keep' }, keep, 'Onthoud op dit apparaat'), btn, msg);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true; btn.textContent = 'Openen'; msg.textContent = '';
    let payload;
    try { payload = await unlock(code.value, box, keep.checked); } catch {
      msg.textContent = 'Die code klopt niet. Je vindt hem in de Mac-app bij Instellingen.';
      btn.disabled = false; btn.textContent = 'Open'; code.select();
      return;
    }
    await open(payload);
  });
  root.replaceChildren(el('div', { className: 'gate' }, form));
  code.focus();
}

/** Eerste keer in de Mac-app: er is nog geen data. */
function firstRun() {
  const text = el('p', {}, 'Vorm haalt je gegevens op. De eerste keer duurt dat een paar minuten.'), bar = el('div', { className: 'progress-wide' }, el('i'));
  root.replaceChildren(el('div', { className: 'gate' }, el('form', {}, el('h1', {}, 'Vorm'), text, bar)));
  window.vorm = {
    reload: () => location.reload(),
    progress: (t, pct) => { text.textContent = t; bar.firstChild.style.width = `${pct * 100}%`; },
    error: (t) => { text.textContent = t; },
  };
}

const ready = () => window.webkit?.messageHandlers?.vorm?.postMessage({ type: 'ready' });
try {
  const pad = inApp && location.host === 'ipad';
  if (inApp) document.documentElement.classList.add(pad ? 'pad' : 'mac');
  if (pad) document.querySelector('meta[name=viewport]').content += ', maximum-scale=1, user-scalable=no'; // Dubbel tikken zoomt niet in, net als in andere apps.
  if (local) {
    const r = await fetch('data.json', { cache: 'no-store' }).catch(() => null);
    if (r?.ok) (await import('./app.js')).start(await r.json()); else firstRun();
    ready();
  } else {
    const box = await fetchBox();
    const known = await remembered(box);
    if (known) await open(known); else gate(box);
  }
} catch (e) { root.replaceChildren(el('p', { className: 'boot' }, e.message)); ready(); }
