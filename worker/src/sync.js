// Pure merge logic, shared by the Worker and local tests.
export const MAX_BYTES = 20 * 1024 * 1024;
export function validCode(c) { return typeof c === 'string' && /^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/.test(c); }
export async function keyFor(code) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('toeic-sync:' + code));
  return 'u:' + [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// stored: {ev:[...], st:{...}}; incoming: {ev:[...], st:{...}}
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
  return out;
}
