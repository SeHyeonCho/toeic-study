// Cloudflare Worker: serves the app (static assets) and /api/sync.
// Records are stored in KV under a hash of the sync code, so the code itself is never stored.
// Only the first MAX_USERS codes ever used are accepted (default 1), so strangers who find
// the address can't create their own storage or use up the free KV quota.
import { validCode, keyFor, merge, MAX_BYTES } from './sync.js';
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
  const changed = !stored || merged.ev.length !== stored.ev.length || merged.st !== stored.st;
  if (changed) await env.RECORDS.put(key, text);
  return json(merged);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/sync') return handleSync(req, env);
    return env.ASSETS.fetch(req);
  }
};
