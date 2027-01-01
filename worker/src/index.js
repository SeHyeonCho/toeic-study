// Cloudflare Worker: serves the app (static assets) and /api/sync.
// Records are stored in KV under a hash of the sync code, so the code itself is never stored.
// Only the first MAX_USERS codes ever used are accepted (default 1), so strangers who find
// the address can't create their own storage or use up the free KV quota.
import { validCode, keyFor, merge, MAX_BYTES } from './sync.js';
import { MAX_SUBS, validEndpoint, subKey, vapidKeys, listSubs, sendAll } from './push.js';
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const META = 'meta:users';
export async function handleSync(req, env) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!env.RECORDS) return json({ error: 'storage not set up' }, 500);
  const auth = req.headers.get('authorization') || '';
  const code = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!validCode(code)) return json({ error: 'code' }, 401);
  const len = +(req.headers.get('content-length') || 0);
  if (len > MAX_BYTES) return json({ error: 'too large' }, 413);
  const key = await keyFor(code);
  const users = (await env.RECORDS.get(META, 'json')) || [];
  if (!users.includes(key)) {
    const max = Math.max(1, parseInt(env.MAX_USERS || '1', 10) || 1);
    if (users.length >= max) return json({ error: 'code' }, 403);
    users.push(key); await env.RECORDS.put(META, JSON.stringify(users));
  }
  let body; try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const stored = await env.RECORDS.get(key, 'json');
  const merged = merge(stored, body);
  const text = JSON.stringify(merged);
  if (text.length > MAX_BYTES) return json({ error: 'too large' }, 413);
  const changed = !stored || merged.ev.length !== stored.ev.length || merged.st !== stored.st || JSON.stringify(merged.pl || null) !== JSON.stringify(stored.pl || null);
  if (changed) await env.RECORDS.put(key, text);
  return json(merged);
}
const SUBJECT = env => env.PUSH_SUBJECT || 'https://github.com/SeHyeonCho/toeic-study';
// The sync code is the app's only key, so the reminder can be turned on only with a code
// that this Worker already accepts.
async function knownUser(req, env) {
  const auth = req.headers.get('authorization') || '';
  const code = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!validCode(code)) return null;
  const key = await keyFor(code);
  const users = (await env.RECORDS.get(META, 'json')) || [];
  return users.includes(key) ? key : null;
}
export async function handlePush(req, env, path) {
  if (!env.RECORDS) return json({ error: 'storage not set up' }, 500);
  if (path === '/api/push/key' && req.method === 'GET') return json({ key: (await vapidKeys(env.RECORDS)).pub });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const user = await knownUser(req, env);
  if (!user) return json({ error: 'code' }, 403);
  if (path === '/api/push/test') {
    const subs = (await listSubs(env.RECORDS)).filter(s => s.u === user);
    return json({ sent: await sendAll(env.RECORDS, subs, SUBJECT(env)) });
  }
  let body; try { body = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
  const endpoint = body && body.endpoint;
  if (!validEndpoint(endpoint)) return json({ error: 'endpoint' }, 400);
  const k = await subKey(endpoint);
  if (path === '/api/push/unsubscribe') { await env.RECORDS.delete(k); return json({ ok: true }); }
  if (path === '/api/push/subscribe') {
    const mine = (await listSubs(env.RECORDS)).filter(s => s.u === user && s.key !== k);
    if (mine.length >= MAX_SUBS) return json({ error: 'too many devices' }, 409);
    await env.RECORDS.put(k, JSON.stringify({ endpoint, u: user, t: Date.now() }));
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/sync') return handleSync(req, env);
    if (url.pathname.startsWith('/api/push/')) return handlePush(req, env, url.pathname);
    return env.ASSETS.fetch(req);
  },
  // cron "0 0 * * *" = 09:00 in Korea
  async scheduled(event, env, ctx) {
    if (!env.RECORDS) return;
    ctx.waitUntil(listSubs(env.RECORDS).then(subs => sendAll(env.RECORDS, subs, SUBJECT(env))));
  }
};
