// Daily study reminder with Web Push.
// Pushes carry no payload, so nothing needs encrypting: the service worker shows a fixed message.
// The VAPID key pair is made by the Worker on first use and kept in KV, so no key is ever
// written into the repository, a chat or a settings page.
const VKEY = 'meta:vapid';
const PREFIX = 'push:';
export const MAX_SUBS = 5;
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = s => new TextEncoder().encode(s);
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export function validEndpoint(e) {
  try { const u = new URL(e); return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) && e.length < 1000; } catch { return false; }
}
export async function subKey(endpoint) { return PREFIX + hex(await crypto.subtle.digest('SHA-256', text(endpoint))); }

export async function vapidKeys(kv) {
  let v = await kv.get(VKEY, 'json');
  if (!v) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
    await kv.put(VKEY, JSON.stringify(v));
  }
  return v;
}

export async function vapidAuth(endpoint, v, subject) {
  const enc = o => b64u(text(JSON.stringify(o)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject };
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc(claims);
  const key = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(unsigned));
  return `vapid t=${unsigned}.${b64u(sig)}, k=${v.pub}`;
}

export async function listSubs(kv) {
  const out = []; let cursor;
  do {
    const r = await kv.list({ prefix: PREFIX, cursor });
    for (const k of r.keys) { const s = await kv.get(k.name, 'json'); if (s) out.push({ key: k.name, ...s }); }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}

// Sends one empty push to each subscription; drops subscriptions the push service says are gone.
export async function sendAll(kv, subs, subject) {
  const v = await vapidKeys(kv);
  let sent = 0;
  for (const s of subs) {
    try {
      const r = await fetch(s.endpoint, { method: 'POST', headers: { Authorization: await vapidAuth(s.endpoint, v, subject), TTL: '43200', Urgency: 'normal', 'Content-Length': '0' } });
      if (r.status === 404 || r.status === 410) await kv.delete(s.key);
      else if (r.ok) sent++;
    } catch { /* try again tomorrow */ }
  }
  return sent;
}
