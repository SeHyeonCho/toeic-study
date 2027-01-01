// Pure merge logic, shared by the Worker and local tests.
export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_PLACES = 300;
export function validCode(c) { return typeof c === 'string' && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/.test(c); }
export async function keyFor(code) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('toeic-sync:' + code));
  return 'u:' + [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Unfinished places (app 1.2.0+): { 'r:p5': { t, v: run | null }, 's:3': { t, v: position | null } }.
// The newer copy of each place wins; v null means finished or dropped, so an older copy can't bring it back.
// The same mock sitting (same t0) answered on two devices keeps both devices' answers.
function validPlace(k, p) {
  return typeof k === 'string' && k.length <= 80 && /^[rs]:/.test(k) && p && typeof p === 'object' && typeof p.t === 'number' && isFinite(p.t) && (p.v === null || (typeof p.v === 'object' && !Array.isArray(p.v)));
}
export function mergePlaces(stored, incoming) {
  const out = {};
  for (const [k, p] of Object.entries(stored && typeof stored === 'object' ? stored : {})) if (validPlace(k, p)) out[k] = p;
  for (const [k, p] of Object.entries(incoming && typeof incoming === 'object' ? incoming : {})) {
    if (!validPlace(k, p)) continue;
    const s = out[k];
    if (s && s.v && p.v && s.v.mock && p.v.mock && s.v.t0 === p.v.t0) {
      const [older, newer] = p.t > s.t ? [s, p] : [p, s];
      out[k] = { t: newer.t, v: Object.assign({}, newer.v, { ans: Object.assign({}, older.v.ans, newer.v.ans) }) };
    } else if (!s || p.t > s.t) out[k] = p;
  }
  const keys = Object.keys(out);
  if (keys.length > MAX_PLACES) keys.sort((a, b) => (out[a].v ? 1 : 0) - (out[b].v ? 1 : 0) || out[a].t - out[b].t).slice(0, keys.length - MAX_PLACES).forEach(k => delete out[k]);
  return out;
}
// stored: {ev:[...], st:{...}, pl:{...}}; incoming: {ev:[...], st:{...}, pl:{...}}. Apps before 1.2.0 send no pl; the stored one is kept.
export function merge(stored, incoming) {
  const out = { ev: Array.isArray(stored?.ev) ? stored.ev.slice() : [], st: stored?.st || { t: 0 } };
  const ids = new Set(out.ev.map(e => e.i));
  for (const e of Array.isArray(incoming?.ev) ? incoming.ev : []) {
    if (!e || typeof e.i !== 'string' || e.i.length > 80 || ids.has(e.i)) continue;
    if (e.k !== 'a' && e.k !== 'r') continue;
    ids.add(e.i); out.ev.push(e);
  }
  const ist = incoming?.st;
  if (ist && typeof ist === 'object' && (ist.t || 0) > (out.st.t || 0)) out.st = ist;
  if (stored?.pl || incoming?.pl) out.pl = mergePlaces(stored?.pl, incoming?.pl);
  return out;
}
