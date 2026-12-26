// Ontgrendelt de versleutelde schermen en data op de webversie. De code verlaat je browser nooit.
const te = new TextEncoder();
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const store = () => new Promise((ok, no) => {
  const r = indexedDB.open('vorm', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('k');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const idb = async (mode, fn) => {
  const db = await store();
  return new Promise((ok, no) => {
    const q = fn(db.transaction('k', mode).objectStore('k'));
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
};

export const normalize = (code) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

async function derive(code, box) {
  const base = await crypto.subtle.importKey('raw', te.encode(normalize(code)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(box.salt), iterations: box.iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

async function open(key, box) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(box.iv), additionalData: te.encode('vorm-1') }, key, b64(box.data));
  return new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

export async function fetchBox() {
  const r = await fetch('data.enc.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Er staat nog geen data klaar.');
  return r.json();
}

/** Probeert de sleutel die dit apparaat eerder onthield. */
export async function remembered(box) {
  try {
    const k = await idb('readonly', (o) => o.get('key'));
    return k && k.salt === box.salt ? await open(k.key, box) : null;
  } catch { return null; }
}

export async function unlock(code, box, keep) {
  const key = await derive(code, box);
  const payload = await open(key, box);
  if (keep) try { await idb('readwrite', (o) => o.put({ key, salt: box.salt }, 'key')); } catch { /* privévenster */ }
  return payload;
}
export const forget = () => idb('readwrite', (o) => o.delete('key')).catch(() => {});
