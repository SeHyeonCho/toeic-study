'use strict';
/* 토익 앱 — 단어 1,150 · Part 1~7 · 문법 공식 · 모의고사 · 기록(폰·맥 동기화) */
const VERSION = '1.3.0';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/([\u2190-\u21FF\u2600-\u27BF])(?!\uFE0E)/g, '$1\uFE0E');
const LET = 'ABCD';
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
const dayOf = t => ymd(new Date(t));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const fmtDate = s => { const [y, m, d] = s.split('-'); return `${+m}월 ${+d}일`; };
const wk = s => '일월화수목금토'[new Date(s + 'T00:00:00').getDay()];
const API = 'api/sync';

/* line icons (no emoji) */
const svg = (d, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  spk: svg('<path d="M4 9.5h3L11.5 6v12L7 14.5H4z"/><path d="M15 9.2a4 4 0 010 5.6"/><path d="M17.6 6.6a7.6 7.6 0 010 10.8"/>'),
  spkoff: svg('<path d="M4 9.5h3L11.5 6v12L7 14.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>'),
  play: svg('<path d="M8 5.8v12.4L18 12z"/>'),
  replay: svg('<path d="M4.5 12a7.5 7.5 0 102.2-5.3"/><path d="M4.5 4.5v3.8h3.8"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M7 7l10 10M17 7L7 17"/>'),
  l: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
  r: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeoff: svg('<path d="M4 4l16 16"/><path d="M9.9 5.8A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3 3.7M6.3 7.6A16 16 0 002.5 12s3.5 6.5 9.5 6.5a9 9 0 004-.9"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>'),
  book: svg('<path d="M5 4.5h10.5a3 3 0 013 3V20H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h10.5"/>'),
  timer: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.8h5"/>'),
  chart: svg('<path d="M5 20V11M12 20V5M19 20v-7"/>')
};
/* ---------------- long text ---------------- */
// Advance widths (per 1000 em) of Source Serif 4 SemiBold, characters 32~126, at its widest optical size.
const SERIF_W = [224,316,398,545,520,883,720,207,357,357,435,537,300,325,300,356,520,520,520,520,520,520,520,520,520,520,300,300,537,537,537,431,861,669,639,627,708,599,579,679,777,379,384,681,589,899,732,705,600,705,666,526,618,729,668,971,651,629,557,333,356,333,537,525,400,519,592,500,580,515,358,530,609,307,291,571,310,904,611,557,596,569,443,444,341,594,515,776,538,522,460,341,301,341,537];
const emOf = t => [...t].reduce((n, c) => { const k = c.charCodeAt(0) - 32; return n + (k >= 0 && k < 95 ? SERIF_W[k] : 600); }, 0) / 1000 - 0.01 * t.length;
// How many em wide the headword is laid out: one word stays on one line; a phrase may break at spaces, aiming for two lines.
function wordEm(w) {
  const toks = String(w).split(/\s+/).filter(Boolean);
  if (toks.length < 2) return emOf(toks[0] || '');
  // the narrowest two-line split of the phrase
  let best = Infinity;
  for (let k = 1; k < toks.length; k++) best = Math.min(best, Math.max(emOf(toks.slice(0, k).join(' ')), emOf(toks.slice(k).join(' '))));
  return best;
}
// The headword shrinks to fit its line instead of breaking inside a word (container query, see .wfit in index.html).
function wordEl(w) { return `<div class="wfit"><div class="word en" style="--em:${(wordEm(w) * 1.03).toFixed(2)}">${esc(w)}</div></div>`; }
// A meaning with several senses ("a; b; c") shows one sense per line; notes in brackets are quieter.
function meanHTML(m) { const ps = String(m).split(/\s*;\s*/).filter(Boolean); return ps.map((x, i) => `<span class="ml">${esc(x).replace(/\(([^)]*)\)/g, '<span class="par">($1)</span>')}${i < ps.length - 1 ? '<span class="sep">; </span>' : ''}</span>`).join(''); }
/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('저장 공간이 부족해요. 기록 탭에서 백업을 받아 주세요.'); } acctTouch(k); }
};
/* ---------------- account storage (Claude app preview only) ----------------
   Inside the Claude app, a page's localStorage can be wiped when the page is closed,
   so there the same records are also kept in the page's private account store.
   Outside the Claude app (the installed web app) window.claude is missing and this does nothing. */
const ACCT = { on: false, ready: false, loading: !!(window.claude && typeof window.claude.use === 'function'), col: null, written: {}, busy: {}, again: {}, dirty: new Set(), timer: 0, warned: false,
  ts: (() => { try { return JSON.parse(localStorage.getItem('tk-ts') || '{}') || {}; } catch (e) { return {}; } })() };
const ACCT_DOC = { 'tk-st': 'st', 'tk-pend': 'pend', 'tk-run': 'run', 'tk-runs': 'runs', 'tk-local': 'local', 'tk-code': 'code' };
const EV_CHUNK = 1000;
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');
function acctTouch(k) {
  // while the stored copy is still loading, nothing here is a real change yet
  if (!ACCT.loading && (k === 'tk-ev' || ACCT_DOC[k])) { ACCT.ts[k] = Date.now(); try { localStorage.setItem('tk-ts', JSON.stringify(ACCT.ts)); } catch (e) { } }
  if (!ACCT.on) return;
  ACCT.dirty.add(k);
  if (ACCT.ready) { clearTimeout(ACCT.timer); ACCT.timer = setTimeout(acctFlush, 150); }
}
function evChunks() {
  const evs = DB.ev.slice().sort((a, b) => a.t - b.t || (a.i < b.i ? -1 : a.i > b.i ? 1 : 0));
  const out = []; for (let i = 0; i < evs.length; i += EV_CHUNK) out.push(evs.slice(i, i + EV_CHUNK));
  return out;
}
function acctBody(k) {
  if (k === 'tk-code') return localStorage.getItem('tk-code') || '';
  return localStorage.getItem(k) || 'null';
}
function acctFlush() {
  clearTimeout(ACCT.timer);
  if (!ACCT.on || !ACCT.ready) return;
  const keys = [...ACCT.dirty]; ACCT.dirty.clear();
  for (const k of keys) {
    if (k === 'tk-ev') evChunks().forEach((c, n) => acctWrite('ev' + n, JSON.stringify(c), ACCT.ts[k] || Date.now()));
    else if (ACCT_DOC[k]) acctWrite(ACCT_DOC[k], acctBody(k), ACCT.ts[k] || Date.now());
  }
}
function acctWrite(doc, v, t) {
  if (ACCT.written[doc] === v) return;
  if (ACCT.busy[doc]) { ACCT.again[doc] = [v, t]; return; }
  ACCT.busy[doc] = true;
  const done = () => { ACCT.busy[doc] = false; const a = ACCT.again[doc]; if (a) { delete ACCT.again[doc]; acctWrite(doc, a[0], a[1]); } };
  const once = retry => ACCT.col.doc(doc).set({ v, t }).then(() => { ACCT.written[doc] = v; done(); }, err => {
    const c = err && err.code;
    if (!retry && (c === 'unavailable' || c === 'resource_exhausted' || !c)) return setTimeout(() => once(true), 800 + Math.random() * 800);
    done();
    if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed') { ACCT.on = false; return; }
    if (!ACCT.warned) { ACCT.warned = true; toast(c === 'quota_exceeded' ? '계정 저장 공간이 가득 찼어요. 기록 탭에서 백업을 받아 주세요.' : '기록을 계정에 저장하지 못했어요. 이 화면을 닫기 전에 기록 탭에서 백업을 받아 주세요.'); }
  });
  once(false);
}
/* Read everything once (from the store, not a cached copy), merge with what this page already has,
   then write back whatever the store is missing. Resolves when the screen can be drawn. */
function acctInit() {
  return new Promise(resolve => {
    if (!inClaude()) return resolve();
    let finished = false;
    const fin = () => { if (finished) return; finished = true; clearTimeout(to); ACCT.loading = false; resolve(); };
    const to = setTimeout(() => { ACCT.on = false; ACCT.note = '계정 저장 공간에 연결하지 못했어요. 지금은 이 화면에만 저장돼요.'; fin(); }, 10000);
    (async () => {
      const db = await window.claude.use('db'); const user = db && await window.claude.use('user');
      const id = user && await user.id();
      if (!db || !id) { ACCT.note = '이 화면에서는 기록이 이 화면에만 저장돼요.'; return fin(); }
      ACCT.col = db.collection('data/users/' + id); ACCT.on = true;
      let un = null, last = null, got = false;
      const apply = snap => {
        if (got || finished) return; got = true; if (un) un();
        acctMerge(snap); ACCT.ready = true; ACCT.note = '기록은 Claude 계정에 저장돼서 화면을 닫았다 열어도 남아요.';
        acctFlush(); fin();
      };
      un = ACCT.col.onSnapshot(s => { last = s; if (!s.metadata.fromCache) apply(s); }, () => { if (last) apply(last); else { ACCT.on = false; ACCT.note = '계정 저장 공간에 연결하지 못했어요. 지금은 이 화면에만 저장돼요.'; fin(); } });
      if (got && un) un();
    })().catch(() => { ACCT.on = false; fin(); });
  });
}
function acctMerge(snap) {
  const docs = {}; snap.docs.forEach(d => { const x = d.data(); if (x && typeof x.v === 'string') docs[d.id] = x; });
  // events: union by id
  let added = 0;
  Object.keys(docs).filter(k => /^ev\d+$/.test(k)).forEach(k => {
    ACCT.written[k] = docs[k].v;
    let arr = []; try { arr = JSON.parse(docs[k].v) || []; } catch (e) { }
    arr.forEach(e => { if (e && e.i && !evIds.has(e.i)) { DB.ev.push(e); evIds.add(e.i); added++; } });
  });
  // pending ids for the sync server: union
  if (docs.pend) { ACCT.written.pend = docs.pend.v; try { (JSON.parse(docs.pend.v) || []).forEach(i => DB.pend.add(i)); } catch (e) { } }
  // settings carry their own time
  if (docs.st) { ACCT.written.st = docs.st.v; try { const r = JSON.parse(docs.st.v); if (r && (r.t || 0) > (DB.st.t || 0)) Object.assign(DB.st, r); } catch (e) { } }
  // the rest: newer copy wins
  const newer = (k, doc) => docs[doc] && (+docs[doc].t || 0) > (ACCT.ts[k] || 0);
  if (docs.run) ACCT.written.run = docs.run.v;
  if (newer('tk-run', 'run')) { try { DB.run = JSON.parse(docs.run.v); } catch (e) { } }
  if (docs.runs) {
    ACCT.written.runs = docs.runs.v;
    try { const r = JSON.parse(docs.runs.v) || {}; Object.keys(r).forEach(k => { const a = DB.runs[k], b = r[k]; if (b && (!a || (b.saved || 0) > (a.saved || 0))) DB.runs[k] = b; }); } catch (e) { }
  }
  if (docs.local) ACCT.written.local = docs.local.v;
  if (newer('tk-local', 'local')) { try { const r = JSON.parse(docs.local.v); if (r) Object.assign(DB.local, r); } catch (e) { } }
  if (docs.code) ACCT.written.code = docs.code.v;
  if (newer('tk-code', 'code')) { if (docs.code.v) localStorage.setItem('tk-code', docs.code.v); else localStorage.removeItem('tk-code'); }
  // keep the local copy in step, without bumping its times past the store's
  const keepTs = Object.assign({}, ACCT.ts);
  ['tk-run', 'tk-local', 'tk-code'].forEach(k => { const d = ACCT_DOC[k]; if (newer(k, d)) keepTs[k] = +docs[d].t; });
  const on = ACCT.on; ACCT.on = false;
  persist(); LS.set('tk-run', DB.run); LS.set('tk-runs', DB.runs);
  ACCT.on = on; ACCT.ts = keepTs; try { localStorage.setItem('tk-ts', JSON.stringify(ACCT.ts)); } catch (e) { }
  // write back anything the store doesn't have yet (also moves records left on this page before)
  ['tk-ev', 'tk-st', 'tk-pend', 'tk-run', 'tk-runs', 'tk-local', 'tk-code'].forEach(k => ACCT.dirty.add(k));
  ACCT.added = added;
}
// A run saved by an older version can hold unit kinds this version no longer has; drop it instead of failing on resume.
function dropBrokenRun() {
  const okUnit = u => u && ['c', 'v', 'cf', 'u'].includes(u.t) && byId[u.q];
  const r = DB.run;
  const bad = x => !x || !Array.isArray(x.units) || !x.units.length || !x.units.every(okUnit) || typeof x.i !== 'number' || x.result;
  if (r && bad(r)) { DB.run = null; saveRun(); }
  else if (r && (r.i < 0 || r.i >= r.units.length)) { r.i = 0; saveRun(); }
  let rc = false; Object.keys(DB.runs).forEach(k => { if (bad(DB.runs[k])) { delete DB.runs[k]; rc = true; } });
  // the latest run and its saved copy are the same object again after loading
  if (DB.run && DB.run.rkey && DB.runs[DB.run.rkey]) { if ((DB.runs[DB.run.rkey].saved || 0) >= (DB.run.saved || 0)) DB.run = DB.runs[DB.run.rkey]; else DB.runs[DB.run.rkey] = DB.run; rc = true; }
  if (rc) LS.set('tk-runs', DB.runs);
  const ss = DB.local.setState || {}; let ch = false;
  Object.keys(ss).forEach(k => { const x = ss[k]; if (!x || !Array.isArray(x.ids) || !x.ids.every(id => byId[id])) { delete ss[k]; ch = true; } });
  if (ch) persist();
}
function setCode(c) { if (c) localStorage.setItem('tk-code', c); else localStorage.removeItem('tk-code'); acctTouch('tk-code'); }
window.addEventListener('pagehide', () => saveOnLeave());
// iOS may close a home-screen app without pagehide, so the place is also saved whenever the app goes to the background
function saveOnLeave() {
  if (typeof sess !== 'undefined' && sess && !sess.result && !sess.review) { if (sess.mock) mockPause(); else { DB.run = sess; saveRun(); } }
  acctFlush();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveOnLeave(); else { if (typeof mockWake === 'function') mockWake(); if (typeof syncWake === 'function' && dataReady) syncWake(); } });
// ask the browser not to clear this app's storage when space runs low (no prompt on iPhone; ignored where unsupported)
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).catch(() => { }); } catch (e) { }
const DB = {
  ev: LS.get('tk-ev', []),
  st: Object.assign({ t: 0, exam: '', rate: 0.9, showOpts: false }, LS.get('tk-st', {})),
  pend: new Set(LS.get('tk-pend', [])),
  run: LS.get('tk-run', null),
  // every unfinished session by kind (Day 3 meanings, Part 5, ...), so tapping the same thing again carries on
  runs: LS.get('tk-runs', {}) || {},
  // when each place (r:<kind> run, s:<set> word-set position) last changed here; a place with a time and no value was finished or dropped
  plT: LS.get('tk-plt', {}) || {},
  local: Object.assign({ ttsOk: null, lastSync: 0, syncErr: '', sound: true, theme: 'system' }, LS.get('tk-local', {}))
};
const evIds = new Set(DB.ev.map(e => e.i));
function persist() {
  LS.set('tk-ev', DB.ev); LS.set('tk-st', DB.st); LS.set('tk-pend', [...DB.pend]); LS.set('tk-local', DB.local);
}
function saveRun() {
  if (DB.run) {
    DB.run.saved = Date.now();
    // a mock test keeps the reading time that is left, so it carries on from there
    if (DB.run.mock && DB.run.phase === 'rc' && DB.run.rcEnd && !DB.run.paused) DB.run.rcLeft = Math.max(0, DB.run.rcEnd - Date.now());
    if (DB.run.rkey) markPl('r:' + DB.run.rkey, DB.run.saved);
    if (DB.run.rkey) { DB.runs[DB.run.rkey] = DB.run; LS.set('tk-runs', DB.runs); } }
  LS.set('tk-run', DB.run);
  if (DB.run && typeof sess !== 'undefined' && DB.run === sess) saveSetState();
}
function dropRunKey(k) { if (k && DB.runs[k]) { delete DB.runs[k]; LS.set('tk-runs', DB.runs); markPl('r:' + k); } }
function markPl(key, t) { DB.plT[key] = Math.max(t || Date.now(), (DB.plT[key] || 0) + 1); LS.set('tk-plt', DB.plT); }
function addEv(e) {
  e.i = e.i || uid(); e.t = e.t || Date.now();
  if ((e.k === 'a' && CF_FIXED.has(e.q)) || e.k === 'r') e.cf2 = 1;
  if (evIds.has(e.i)) return;
  DB.ev.push(e); evIds.add(e.i); DB.pend.add(e.i);
  persist(); derive(); scheduleSync();
}
// A changed answer is a new event that names the one it replaces (fix), so records stay append-only
// and merge the same way across devices; the replaced event is skipped when counting.
function liveEv() { const fixed = new Set(); for (const e of DB.ev) if (e.fix) fixed.add(e.fix); return (fixed.size ? DB.ev.filter(e => !fixed.has(e.i)) : DB.ev).map(cfFix); }
// Before 1.2.3, 14 confusable-word pairs had both answers swapped, so a right pick was saved as wrong and the
// other way round. With two choices the saved result is simply the opposite, so answers saved without the cf2
// mark (by any older version, on any device) are read the other way, and those words leave old wrong lists.
const CF_FIXED = new Set(['09', '10', '11', '17', '18', '24', '26', '27', '28', '29', '35', '36', '37', '39'].flatMap(n => ['cf:' + n + '#1', 'cf:' + n + '#2']));
function cfFix(e) {
  if (e.cf2) return e;
  if (e.k === 'a' && CF_FIXED.has(e.q)) return Object.assign({}, e, { ok: e.ok ? 0 : 1 });
  if (e.k === 'r' && Array.isArray(e.w) && e.w.some(q => CF_FIXED.has(q))) { const w = e.w.filter(q => !CF_FIXED.has(q)); return Object.assign({}, e, { w, ok: (e.ok || 0) + e.w.length - w.length }); }
  return e;
}
function setSt(patch) { Object.assign(DB.st, patch, { t: Date.now() }); persist(); scheduleSync(); }

/* ---------------- data ---------------- */
const D = { vocab: [], p5: [], p6: [], p7: [], lc: {}, cf: [], m1: null, m2: null };
const byId = {};      // item or unit id -> object
const Q = {};         // question id -> {part, cat, unit}
const VD = {};        // vocab by day
let dataReady = false;

function catP7(q) {
  if (/\[1\]/.test(q)) return 'P7 문장 위치';
  if (/closest in meaning/i.test(q)) return 'P7 어휘';
  if (/\bNOT\b/.test(q)) return 'P7 NOT 문제';
  if (/mean when|means when/i.test(q)) return 'P7 의도 파악';
  if (/most likely|suggested|implied|inferred|probably/i.test(q)) return 'P7 추론';
  if (/purpose|mainly|main topic|why .*(written|sent)|what is .* about/i.test(q)) return 'P7 주제·목적';
  return 'P7 세부 사항';
}
function catLC(part, q) {
  if (/graphic/i.test(q)) return `P${part} 시각 자료`;
  if (/mean when|means when|imply when/i.test(q)) return `P${part} 의도 파악`;
  if (/(do|happen) next|will .* (do|probably)|most likely do/i.test(q)) return `P${part} 다음 행동`;
  if (/(where|who) (is|are|does|do|most likely)|work\b|occupation|profession|speaker'?s? (job|business)|what (kind|type) of (business|company)/i.test(q)) return `P${part} 장소·직업`;
  if (/purpose|mainly|about\?|topic|why is the (man|woman|speaker) calling/i.test(q)) return `P${part} 주제·목적`;
  return `P${part} 세부 사항`;
}
function catP2(q) {
  const w = q.trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z']/g, '');
  if (/\bor\b/i.test(q) && /\?$/.test(q.trim()) && !/^(who|what|when|where|why|how|which)/i.test(w)) return 'P2 선택 의문문';
  if (['who', 'what', 'when', 'where', 'why', 'how', 'which', 'whose'].includes(w)) return 'P2 의문사 의문문';
  if (/,\s*(isn't|aren't|don't|doesn't|didn't|won't|wasn't|weren't|haven't|hasn't|can't|shouldn't|right)\b.*\?$/i.test(q) || /^(isn't|aren't|don't|doesn't|didn't|won't|haven't|hasn't|wasn't|weren't|can't)/i.test(w)) return 'P2 부정·부가 의문문';
  if (/^(could|can|would|will|shall|let's|why don't|how about|please)/i.test(w) || /^why don't|^how about/i.test(q)) return 'P2 요청·제안';
  if (!/\?$/.test(q.trim())) return 'P2 평서문';
  return 'P2 일반 의문문';
}
function reg(qid, part, cat, unit) { Q[qid] = { part, cat, unit }; }
function indexUnit(u, kind, prefix) {
  // kind: p5,p6,p7,l1..l4 ; prefix '' or 'm1:'
  byId[u.id] = u; u.kind = kind;
  if (kind === 'p5') reg(u.id, 'Part 5', 'P5 ' + u.c, u.id);
  else if (kind === 'l1') reg(u.id, 'Part 1', 'Part 1', u.id);
  else if (kind === 'l2') reg(u.id, 'Part 2', catP2(u.q), u.id);
  else (u.qs || []).forEach((q, j) => {
    const qid = u.id + '#' + (j + 1);
    if (kind === 'p6') reg(qid, 'Part 6', 'P6 ' + q.c, u.id);
    else if (kind === 'p7') reg(qid, 'Part 7', catP7(q.q), u.id);
    else reg(qid, kind === 'l3' ? 'Part 3' : 'Part 4', catLC(kind === 'l3' ? 3 : 4, q.q), u.id);
  });
}
function qidsOf(u) {
  if (!u) return [];
  if (u.kind === 'p5' || u.kind === 'l1' || u.kind === 'l2') return [u.id];
  return (u.qs || []).map((q, j) => u.id + '#' + (j + 1));
}
async function loadData() {
  const get = async f => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f); return r.json(); };
  const [vocab, p5, p6, p7, lc, cf, m1, m2, gr] = await Promise.all(['vocab.json', 'p5.json', 'p6.json', 'p7.json', 'lc.json', 'cf.json', 'mock1.json', 'mock2.json', 'grammar.json'].map(get));
  Object.assign(D, { vocab, p5, p6, p7, lc, cf, m1, m2, gr });
  vocab.forEach(v => { byId[v.id] = v; v.kind = 'v'; (VD[v.day] = VD[v.day] || []).push(v); reg(v.id, '단어', '단어', v.id); });
  p5.forEach(u => indexUnit(u, 'p5')); p6.forEach(u => indexUnit(u, 'p6')); p7.forEach(u => indexUnit(u, 'p7'));
  ['p1', 'p2', 'p3', 'p4'].forEach((p, k) => lc[p].forEach(u => indexUnit(u, 'l' + (k + 1))));
  cf.forEach(p => p.qs.forEach((q, j) => { const id = p.id + '#' + (j + 1); byId[id] = { kind: 'cf', id, pair: p, q }; reg(id, '헷갈리는 단어', '헷갈리는 단어', id); }));
  [m1, m2].forEach(m => {
    ['p1', 'p2', 'p3', 'p4'].forEach((p, k) => m[p].forEach(u => indexUnit(u, 'l' + (k + 1))));
    m.p5.forEach(u => indexUnit(u, 'p5')); m.p6.forEach(u => indexUnit(u, 'p6')); m.p7.forEach(u => indexUnit(u, 'p7'));
  });
  buildDict();
  dataReady = true;
}

/* dictation items built from listening scripts */
const DICT = [];
const STOP = new Set('the a an and or but to of in on at for with from by is are was were be been being have has had do does did will would can could should may might must this that these those it its i you he she we they me him her us them my your our their there here what when where who why how which not no yes so if than then as about into over just also very really please thank thanks okay ok'.split(' '));
function buildDict() {
  const src = [];
  D.lc.p2.forEach(u => { src.push(u.q); src.push(u.r[u.a]); });
  D.lc.p3.forEach(u => u.lines.forEach(l => src.push(l.t)));
  D.lc.p4.forEach(u => u.lines.forEach(l => src.push(l.t)));
  const seen = new Set();
  src.forEach(s => {
    s.split(/(?<=[.?!])\s+/).forEach(sen => {
      const w = sen.split(/\s+/);
      if (w.length < 6 || w.length > 16 || seen.has(sen)) return;
      seen.add(sen);
      const cand = w.map((x, i) => ({ i, c: x.replace(/[^A-Za-z'-]/g, '') })).filter(o => o.i > 0 && o.c.length >= 4 && !STOP.has(o.c.toLowerCase()) && !/^[A-Z]/.test(o.c));
      if (cand.length < 2) return;
      const pick = cand.sort((a, b) => b.c.length - a.c.length).slice(0, 2).map(o => o.i).sort((a, b) => a - b);
      const id = 'd:' + hash(sen);
      const it = { kind: 'dict', id, s: sen, gaps: pick };
      DICT.push(it); byId[id] = it; reg(id, '받아쓰기', '받아쓰기', id);
    });
  });
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

/* ---------------- derived stats ---------------- */
let S = null;
function derive() {
  const s = { item: {}, srs: {}, rounds: {}, todayM: {}, todayQ: new Set(), cat: {}, allRounds: [], retired: new Set(), kToday: 0, todayQM: {}, catRecent: {} };
  const evs = liveEv().sort((a, b) => a.t - b.t);
  const td = today();
  for (const e of evs) {
    if (e.k === 'a') {
      const it = s.item[e.q] || (s.item[e.q] = { n: 0, c: 0, last: 0, lok: 0 });
      it.n++; if (e.ok) it.c++; it.last = e.t; it.lok = e.ok ? 1 : 0;
      const d = dayOf(e.t);
      if (e.q.startsWith('v:')) {
        // wrong words: 1, 3, 7 days (tr 'w'). Right words: 7 (+0~6), 21, 60 days (tr 'k'), then done.
        // A wrong word that gets through its 7-day check joins the right-word line at 21 days.
        const r = s.srs[e.q];
        if (r && r.tr === 'k' && r.due <= d && d === td) s.kToday++;
        if (!e.ok) { s.srs[e.q] = { tr: 'w', step: 0, due: addDays(d, 1) }; s.retired.delete(e.q); }
        else if (!r) { if (!s.retired.has(e.q)) s.srs[e.q] = { tr: 'k', step: 0, due: addDays(d, RIGHT_GAPS[0] + spreadDays(e.q)) }; }
        else if (r.due <= d) {
          r.step++;
          if (r.tr === 'w') { if (r.step >= 3) s.srs[e.q] = { tr: 'k', step: 1, due: addDays(d, RIGHT_GAPS[1]) }; else r.due = addDays(d, [1, 3, 7][r.step]); }
          else if (r.step >= RIGHT_GAPS.length) { delete s.srs[e.q]; s.retired.add(e.q); }
          else r.due = addDays(d, RIGHT_GAPS[r.step]);
        }
      }
      if (d === td) { s.todayM[e.m] = (s.todayM[e.m] || 0) + 1; s.todayQ.add(e.q); (s.todayQM[e.m] = s.todayQM[e.m] || new Set()).add(e.q); }
      const q = Q[e.q];
      if (q && q.cat !== '단어') {
        const c = s.cat[q.cat] || (s.cat[q.cat] = { n: 0, c: 0 }); c.n++; if (e.ok) c.c++;
        const r = s.catRecent[q.cat] || (s.catRecent[q.cat] = []); r.push(e.ok ? 1 : 0); if (r.length > WEAK_RECENT) r.shift();
      }
    } else if (e.k === 'r') {
      (s.rounds[e.m] = s.rounds[e.m] || []).push(e); s.allRounds.push(e);
      if (dayOf(e.t) === td) s.todayM['r:' + e.m] = (s.todayM['r:' + e.m] || 0) + 1;
    }
  }
  S = s;
}
const seen = id => S.item[id] && S.item[id].n > 0;
const wrongNow = id => S.item[id] && S.item[id].n > 0 && !S.item[id].lok;
// Right words come back after 7, 21 and 60 days. The first check is spread over a week (by the word) so a
// Day learned in one go does not all return on one morning, and at most RIGHT_PER_DAY of them are due a day,
// oldest first, so words seen before this came in return a little at a time. Wrong words are never held back.
const RIGHT_GAPS = [7, 21, 60], RIGHT_PER_DAY = 20;
function spreadDays(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 7; }
function dueVocab() {
  const td = today(), all = Object.entries(S.srs).filter(([k, v]) => v.due <= td && byId[k]);
  const wrong = all.filter(([, v]) => v.tr !== 'k').map(([k]) => k);
  const right = all.filter(([, v]) => v.tr === 'k').sort((a, b) => a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : a[0] < b[0] ? -1 : 1);
  return [...wrong, ...right.slice(0, Math.max(0, RIGHT_PER_DAY - S.kToday)).map(([k]) => k)];
}
// Retries of wrong words used to be saved under the Day or set itself; those rounds are skipped so the full score stays.
const isRetry = r => /· 틀린 것만$/.test(r.l || '');
const mainRounds = m => (S.rounds[m] || []).filter(r => !isRetry(r));
// 50-word set K holds exactly Day 2K-1 and Day 2K, so a finished set counts for both Days (the newer of the
// Day's own round and the set's round wins). The set's score is split by which wrong words belong to the Day.
function dayScore(d) {
  const own = mainRounds('v:d' + d), a = own.length ? own[own.length - 1] : null;
  const sr = mainRounds('v:s' + Math.ceil(d / 2)), s = sr.length ? sr[sr.length - 1] : null;
  if (!s || (a && a.t >= s.t)) return a;
  const ids = new Set((VD[d] || []).map(v => v.id)), n = ids.size;
  const tot = s.sk ? Math.round(n * s.tot / (s.tot + s.sk)) : n;
  return { k: 'r', m: 'v:d' + d, l: s.l, t: s.t, tot, ok: Math.max(0, tot - (s.w || []).filter(q => ids.has(q)).length), fromSet: 1 };
}
const setDone = k => !!dayScore(2 * k - 1) && !!dayScore(2 * k);
// Words come as 50-word sets on 오늘 once a set was the last thing used for words (세현 studies them that way).
function vocabBySet() { const last = S.allRounds.filter(r => /^v:[sd]\d+$/.test(r.m) && !isRetry(r)).slice(-1)[0]; return !!last && last.m.startsWith('v:s'); }
const WSN = { c: '카드로 외우기', l: '듣고 떠올리기', r: '뜻 보고 쓰기' };
function openSet(k) { view.tab = 'words'; const sub = DB.local.wsub || 'c'; return sub === 'c' ? startCardSet(k) : startVocabSet(k, sub); }
// Words sort by Day, so the last word's Day is the number of Days (40 until 1.2.x, 46 from 1.3.0).
const maxDay = () => D.vocab.length ? D.vocab[D.vocab.length - 1].day : 40;
// Days 41~43 (connectors, prepositions, adverbs) are asked about in nearly every Part 5 set, so the next new
// Day is one of them until they are done; the rest follow in number order. Finished Days stay finished.
const FIRST_DAYS = [41, 42, 43];
function dayOrder() {
  const n = maxDay(), first = FIRST_DAYS.filter(d => d <= n), out = [...first];
  for (let d = 1; d <= n; d++) if (!first.includes(d)) out.push(d);
  return out;
}
// 50-word sets in the same spirit: the sets that hold Days 41~43 come first.
function setOrder() {
  const n = vocabSets(), first = [...new Set(FIRST_DAYS.map(d => Math.ceil(d / 2)))].filter(k => k <= n), out = [...first];
  for (let k = 1; k <= n; k++) if (!first.includes(k)) out.push(k);
  return out;
}
function daysDone() { let n = 0; for (let d = 1; d <= maxDay(); d++) if (dayScore(d)) n++; return n; }
function nextDay() { const d = dayOrder().find(x => !dayScore(x)); return d == null ? null : d; }
// Units (a Part 5 question, a Part 1~2 question, a passage or talk) finished today in sessions of kind m:
// a passage counts once all its questions were answered, so two short Part 7 passages finish 'two passages'.
function doneUnitsToday(m) {
  const qs = S.todayQM[m]; if (!qs) return 0;
  const units = new Set([...qs].map(q => Q[q] && Q[q].unit).filter(Boolean));
  return [...units].filter(u => byId[u] && qidsOf(byId[u]).every(q => qs.has(q))).length;
}
function seenCount(list) { return list.filter(u => qidsOf(u).some(seen)).length; }

/* ---------------- speech ---------------- */
const TTS = {
  ok: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
  voices: [], v: {}, token: 0,
  init() {
    if (!this.ok) return;
    // On iPhone, sound marked as playback may play with the ring switch on silent; not confirmed for speech, so it is only a hint.
    try { if (navigator.audioSession && 'type' in navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
    const load = () => {
      const all = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
      if (!all.length) return;
      this.voices = all;
      const F = /samantha|karen|moira|tessa|victoria|allison|ava|susan|zira|serena|kate|nicky|female|google us english|aria|jenny|libby|sonia|natasha/i;
      const M = /daniel|alex\b|fred|tom\b|aaron|arthur|rishi|david|mark|guy|ryan|male|oliver|george|gordon|lee\b|rocko/i;
      const pref = l => all.filter(v => /en[-_]US/i.test(v.lang)).concat(all.filter(v => !/en[-_]US/i.test(v.lang)));
      const ord = pref();
      const f = ord.find(v => F.test(v.name) && !/male/i.test(v.name.replace(/female/i, ''))) || ord[0];
      const m = ord.find(v => M.test(v.name) && v !== f) || ord.find(v => v !== f) || f;
      const f2 = ord.find(v => F.test(v.name) && v !== f) || f;
      const m2 = ord.find(v => M.test(v.name) && v !== m) || m;
      this.v = { W: f, M: m, W2: f2, M2: m2, N: ord.find(v => /en[-_]US/i.test(v.lang)) || f };
    };
    load(); speechSynthesis.onvoiceschanged = load;
  },
  stop() { this.token++; if (this.ok) speechSynthesis.cancel(); },
  // lines: [{s:'W', t:'...'}]
  play(lines, onLine) {
    if (!this.ok) return Promise.resolve(false);
    this.stop(); const tk = this.token;
    return new Promise(res => {
      let i = 0;
      const next = () => {
        if (tk !== this.token) return res(false);
        if (i >= lines.length) return res(true);
        const l = lines[i++]; if (onLine) onLine(i - 1);
        const u = new SpeechSynthesisUtterance(l.t);
        const voice = this.v[l.s] || this.v.N;
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-US';
        u.rate = DB.st.rate || 0.9;
        const sameVoice = this.v.W === this.v.M;
        u.pitch = sameVoice ? ({ W: 1.15, W2: 1.3, M: 0.85, M2: 0.75 }[l.s] || 1) : 1;
        let done = false;
        const fin = () => { if (done) return; done = true; clearTimeout(tm); setTimeout(next, l.gap ?? 350); };
        const est = (l.t.split(/\s+/).length / (2.6 * u.rate)) * 1000 + 2500;
        const tm = setTimeout(fin, est);
        u.onend = fin; u.onerror = fin;
        speechSynthesis.speak(u);
      };
      next();
    });
  }
};

/* ---------------- sync ---------------- */
let syncTimer = null, syncing = false;
const code = () => localStorage.getItem('tk-code') || '';
function scheduleSync() { if (!code()) return; clearTimeout(syncTimer); syncTimer = setTimeout(sync, 30000); }
async function sync(manual) {
  if (!code() || syncing) return;
  if (!navigator.onLine) { if (manual) toast('인터넷에 연결되면 자동으로 합칠게요.'); return; }
  syncing = true;
  try {
    const sent = [...DB.pend];
    const body = { ev: DB.ev.filter(e => DB.pend.has(e.i)), st: DB.st, pl: placesOut(), v: VERSION };
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + code() }, body: JSON.stringify(body) });
    if (r.status === 401) throw new Error('code');
    if (r.status === 403) throw new Error('other');
    if (!r.ok) throw new Error('http ' + r.status);
    const data = await r.json();
    let added = 0;
    for (const e of data.ev || []) if (e && e.i && !evIds.has(e.i)) { DB.ev.push(e); evIds.add(e.i); added++; }
    if (data.st && (data.st.t || 0) > (DB.st.t || 0)) DB.st = Object.assign(DB.st, data.st);
    // a server from before 1.2.0 sends no places back; then places just stay on each device
    if (data.pl && typeof data.pl === 'object') placesIn(data.pl);
    sent.forEach(i => DB.pend.delete(i));
    const sv = new Set((data.ev || []).map(e => e.i));
    DB.ev.forEach(e => { if (!sv.has(e.i)) DB.pend.add(e.i); });
    if (DB.pend.size) setTimeout(() => sync(), 15000);
    DB.local.lastSync = Date.now(); DB.local.syncErr = '';
    persist(); derive();
    if (manual) toast(added ? `다른 기기 기록 ${added}개를 합쳤어요.` : '기록이 최신이에요.');
    if (added || manual) render();
  } catch (e) {
    DB.local.syncErr = e.message === 'code' ? '동기화 코드 형식이 맞지 않아요.' : e.message === 'other' ? '이 앱은 처음 만든 코드 하나만 받아요. 첫 기기의 기록 탭에서 코드를 보고 그대로 넣어 주세요.' : '서버에 연결하지 못했어요. 기록은 이 기기에 남아 있고, 다음에 합쳐져요.';
    persist();
    if (manual) toast(DB.local.syncErr);
  } finally { syncing = false; }
}
// Unfinished places travel with the sync so a Part set or a mock test started on the phone carries on on the Mac.
// Each place keeps the newer copy; a finished or dropped place stays gone. A mock test started once and answered
// on both devices keeps every answer (same t0 means the same sitting).
const PL_KEEP_GONE = 90 * 864e5;
function placeNow(key) { return key.startsWith('r:') ? DB.runs[key.slice(2)] || null : (DB.local.setState || {})[key.slice(2)] || null; }
function placesOut() {
  const out = {}, old = Date.now() - PL_KEEP_GONE;
  // places saved before 1.2.0 have no time yet
  Object.keys(DB.runs).forEach(k => { if (!DB.plT['r:' + k]) DB.plT['r:' + k] = DB.runs[k].saved || 1; });
  Object.keys(DB.local.setState || {}).forEach(k => { if (!DB.plT['s:' + k]) DB.plT['s:' + k] = 1; });
  Object.keys(DB.plT).forEach(k => { const v = placeNow(k); if (!v && DB.plT[k] < old) { delete DB.plT[k]; return; } out[k] = { t: DB.plT[k], v }; });
  return out;
}
const okPlace = (key, v) => !v || (typeof v === 'object' && (key.startsWith('s:') ? Array.isArray(v.ids) : Array.isArray(v.units) && v.units.length && !v.result));
function placesIn(pl) {
  let ch = false;
  const active = typeof sess !== 'undefined' && sess && !sess.result && !sess.review ? [sess.rkey && 'r:' + sess.rkey, setKey(sess) && 's:' + setKey(sess)] : [];
  Object.entries(pl).forEach(([key, p]) => {
    if (!p || typeof p.t !== 'number' || !/^[rs]:/.test(key) || !okPlace(key, p.v) || active.includes(key)) return;
    const mine = placeNow(key), newer = p.t > (DB.plT[key] || 0);
    if (key.startsWith('r:') && p.v && mine && p.v.mock && mine.mock && p.v.t0 === mine.t0) {
      // the same mock sitting answered on two devices: keep both sets of answers, the newer wins where they differ
      const ans = newer ? Object.assign({}, mine.ans, p.v.ans) : Object.assign({}, p.v.ans, mine.ans);
      if (newer) { DB.runs[key.slice(2)] = Object.assign(p.v, { ans }); DB.plT[key] = p.t; ch = true; }
      else if (Object.keys(ans).length !== Object.keys(mine.ans || {}).length) { mine.ans = ans; markPl(key); ch = true; }
      return;
    }
    if (!newer) return;
    const k = key.slice(2);
    if (key.startsWith('r:')) { if (p.v) DB.runs[k] = p.v; else delete DB.runs[k]; if (DB.run && DB.run.rkey === k) DB.run = p.v || null; }
    else { DB.local.setState = DB.local.setState || {}; if (p.v) DB.local.setState[k] = p.v; else delete DB.local.setState[k]; if (DB.run && !DB.run.rkey && setKey(DB.run) === k && !p.v) DB.run = null; }
    DB.plT[key] = p.t; ch = true;
  });
  if (ch) { LS.set('tk-runs', DB.runs); LS.set('tk-run', DB.run); LS.set('tk-plt', DB.plT); acctTouch('tk-runs'); }
}
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = new Uint8Array(24); crypto.getRandomValues(b);
  return Array.from(b, x => A[x % A.length]).join('').replace(/(.{4})(?!$)/g, '$1-');
}

/* ---------------- ui helpers ---------------- */
let toastT = null;
function toast(msg) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hide'), 2800);
}
const view = { tab: 'today', screen: null, opts: {} };
function go(tab, screen = null, opts = {}) { TTS.stop(); view.tab = tab; view.screen = screen; view.opts = opts; window.scrollTo(0, 0); render(); }
function setTabs(show) {
  const t = $('#tabs'); t.classList.toggle('hide', !show);
  t.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === (view.tab === 'words' ? 'today' : view.tab)));
}

/* ---------------- daily plan ---------------- */
function plan() {
  const td = today(), exam = DB.st.exam;
  const left = exam ? diffDays(td, exam) : null;
  const tasks = [];
  const studyDays = left != null && left > 0 ? Math.max(1, left - 14) : null; // last two weeks: mocks + review
  // vocab days
  const doneDays = [...new Set(S.allRounds.filter(r => dayOf(r.t) === td && /^v:d\d+$/.test(r.m) && !isRetry(r)).map(r => +r.m.slice(3)))];
  const remain = maxDay() - daysDone() + doneDays.length;
  const per = Math.max(doneDays.length ? 1 : 0, studyDays ? Math.min(3, Math.max(1, Math.ceil(remain / studyDays))) : 1);
  if (vocabBySet()) {
    const doneSets = [...new Set(S.allRounds.filter(r => dayOf(r.t) === td && /^v:s\d+$/.test(r.m) && !isRetry(r)).map(r => +r.m.slice(3)))];
    const perSet = Math.max(1, Math.ceil(per / 2)), sub = WSN[DB.local.wsub || 'c'];
    doneSets.slice(0, perSet).forEach(k => tasks.push({ id: 'vs' + k, set: k, label: `단어 ${setName(k)}`, sub: '50개 · 끝', done: true, act: () => openSet(k) }));
    for (let n = doneSets.length, order = setOrder(), j = 0; j < order.length && n < perSet; j++) {
      const k = order[j];
      if (setDone(k) || doneSets.includes(k)) continue;
      const kk = k; tasks.push({ id: 'vs' + k, set: k, label: `단어 ${setName(k)}`, sub: `50개 · ${sub}`, done: false, act: () => openSet(kk) }); n++;
    }
  } else {
    doneDays.slice(0, Math.max(per, 1)).forEach(d => tasks.push({ id: 'vd' + d, day: d, label: `단어 Day ${d}`, sub: '25개 · 끝', done: true, act: () => startVocab(d) }));
    for (let k = doneDays.length, order = dayOrder(), j = 0; j < order.length && k < per; j++) {
      const d = order[j];
      if (dayScore(d) || doneDays.includes(d)) continue;
      const dd = d; tasks.push({ id: 'vd' + d, day: d, label: `단어 Day ${d}`, sub: '25개 · 뜻 떠올리기', done: false, act: () => startVocab(dd) }); k++;
    }
  }
  const due = dueVocab().length;
  if (due) tasks.push({ id: 'rev', label: '다시 볼 단어', sub: `${due}개 · 틀린 단어와 전에 맞은 단어`, done: false, act: () => startReview() });
  else if ((S.todayM.rev || 0) > 0) tasks.push({ id: 'rev', label: '다시 볼 단어', sub: '오늘 몫 끝', done: true, act: () => startReview() });
  // part 5
  // new Part 5 questions are spread over every day up to the exam (words stop two weeks before it)
  const p5left = D.p5.filter(u => !seen(u.id)).length;
  let n5 = left != null && left > 0 ? Math.ceil(p5left / left) : 15; n5 = Math.max(10, Math.min(30, n5 || 10));
  tasks.push({ id: 'p5', label: 'Part 5', sub: `${n5}문항`, done: doneUnitsToday('p5') >= n5, act: () => startPart('p5', { n: n5 }) });
  // listening rotation
  const dn = Math.floor(new Date(td + 'T00:00:00').getTime() / 864e5);
  const lr = [['l2', 10, 'Part 2', '문항'], ['l3', 3, 'Part 3', '대화 '], ['l1', 6, 'Part 1', '문항'], ['l4', 3, 'Part 4', '담화 ']][dn % 4];
  const ln = partAmount(lr[0], lr[1], 4, left), lsub = lr[3] === '문항' ? ln + '문항' : lr[3] + ln + '개';
  tasks.push({ id: 'lc', label: '듣기 ' + lr[2], sub: lsub, done: doneUnitsToday(lr[0]) >= ln, act: () => startPart(lr[0], { n: ln }) });
  const rr = dn % 2 ? ['p6', 2, 'Part 6'] : ['p7', 2, 'Part 7'], rn = partAmount(rr[0], rr[1], 2, left);
  tasks.push({ id: 'rc', label: '읽기 ' + rr[2], sub: `지문 ${rn}개`, done: doneUnitsToday(rr[0]) >= rn, act: () => startPart(rr[0], { n: rn }) });
  // the last two weeks: a daily round of the weakest question types on top of the usual amount
  if (left != null && left >= 1 && left <= 14 && weakList().length) tasks.push({ id: 'weak', label: '약한 유형', sub: '15문제 · 시험 전 복습', done: (S.todayM.weak || 0) >= 15, act: () => startWeak() });
  const mk = mockTask(td, left);
  if (mk) tasks.push(mk);
  return { tasks, left };
}
// Listening and Part 6·7 come every 4 and 2 days. On a part's day the amount is its usual one, or less when the
// questions not seen yet would run out before the exam (never under two thirds of it), so new questions last.
function partN(base, unseen, days) { return Math.max(Math.ceil(base * 2 / 3), Math.min(base, Math.ceil(unseen / Math.max(1, days)))); }
function partAmount(k, base, every, left) {
  if (left == null || left <= 0) return base;
  const list = { p6: D.p6, p7: D.p7, l1: D.lc.p1, l2: D.lc.p2, l3: D.lc.p3, l4: D.lc.p4 }[k];
  return partN(base, list.filter(u => !qidsOf(u).some(seen)).length, Math.ceil(left / every));
}
// Mock tests on 오늘: the first on the first weekend day (to see where things stand now), the second in the last
// three weeks before the exam (or two weeks after the first when no exam date is set), at least a week apart.
// One a day, and none on the exam day or the day before it. A started one is offered again any day.
function mockTask(td, left) {
  const doneOn = k => (S.rounds['m' + k] || []).map(r => dayOf(r.t));
  const today1 = [1, 2].find(k => doneOn(k).includes(td));
  if (today1) return { id: 'mock', label: `모의고사 ${today1}회`, sub: '2시간 · 끝', done: true, act: () => go('mock') };
  if (left != null && left >= 0 && left <= 1) return null;
  const going = [1, 2].find(k => mockRun(k));
  if (going) return { id: 'mock', label: `모의고사 ${going}회`, sub: '이어서 풀기', done: false, act: () => go('mock', 'mockIntro', { k: going }) };
  const k = [1, 2].find(x => !doneOn(x).length);
  if (!k || ![0, 6].includes(new Date(td + 'T00:00:00').getDay())) return null;
  if (k === 2) {
    const first = doneOn(1).sort()[0], since = first ? diffDays(first, td) : 0;
    if (first && since < 7) return null;
    if (left != null ? left > 21 : since < 14) return null;
  }
  return { id: 'mock', label: `모의고사 ${k}회`, sub: '2시간 · 실전처럼', done: false, act: () => go('mock', 'mockIntro', { k }) };
}


/* ---------------- phone features ----------------
   Each one checks that the browser has it and stays quiet when it doesn't (the Claude app preview, older phones). */
// Back gesture and Android back button: screens go into the browser history.
const MAIN_TABS = ['today', 'practice', 'mock', 'stats'];
let navKey = null, navPopping = false;
function navState() { return sess ? { q: 1 } : { v: { tab: view.tab, screen: view.screen, opts: view.opts } }; }
function navTrack() {
  const key = sess ? 'quiz' : JSON.stringify([view.tab, view.screen, view.opts]);
  if (key === navKey) return;
  const prev = navKey; navKey = key;
  try {
    const sub = !sess && (view.screen || !MAIN_TABS.includes(view.tab));
    if (navPopping || prev == null || prev === 'quiz' || (!sess && !sub)) history.replaceState(navState(), '');
    else history.pushState(navState(), '');
  } catch (e) { }
}
window.addEventListener('popstate', e => {
  const st = e.state || {};
  if (!dataReady) return;
  if (sess) {
    if (sess.mock && !sess.result && !sess.review) {
      // a slip of the thumb must not end a mock test
      if (!confirm(MOCK_PAUSE_Q)) { try { history.pushState({ q: 1 }, ''); } catch (er) { } return; }
      mockPause();
    } else {
      if (sess.cards) commitPending();
      saveSetState();
      if (!sess.review && !sess.mock) { DB.run = sess.result ? null : sess; saveRun(); }
    }
    TTS.stop(); sess = null;
  } else if (st.q) { try { history.replaceState(navState(), ''); } catch (er) { } return; }
  if (st.v) Object.assign(view, { tab: st.v.tab || 'today', screen: st.v.screen || null, opts: st.v.opts || {} });
  navPopping = true; try { render(); } finally { navPopping = false; }
});
// Keep the screen on while listening, taking dictation or sitting a mock test.
let wakeLock = null, wakeAsking = false;
function wantWake() {
  if (!sess || sess.result || sess.review || document.visibilityState !== 'visible') return false;
  if (sess.mock) return true;
  return sess.units.some(u => (u.t === 'v' && u.sub === 'l') || (u.t === 'u' && byId[u.q] && /^(l[1-4]|dict)$/.test(byId[u.q].kind)));
}
function syncWake() {
  const want = wantWake();
  if (!want && wakeLock) { const w = wakeLock; wakeLock = null; w.release().catch(() => { }); return; }
  if (!want || wakeLock || wakeAsking || !(navigator.wakeLock && navigator.wakeLock.request)) return;
  wakeAsking = true;
  navigator.wakeLock.request('screen').then(w => {
    wakeAsking = false;
    if (!wantWake()) { w.release().catch(() => { }); return; }
    wakeLock = w; w.addEventListener('release', () => { if (wakeLock === w) wakeLock = null; });
  }).catch(() => { wakeAsking = false; });
}
// The home-screen icon shows how many words are due for review today.
let badgeLast = null;
function syncBadge() {
  if (!dataReady) return;
  const n = dueVocab().length;
  if (n === badgeLast) return;
  badgeLast = n;
  try {
    if (n && navigator.setAppBadge) navigator.setAppBadge(n).catch(() => { });
    else if (!n && navigator.clearAppBadge) navigator.clearAppBadge().catch(() => { });
  } catch (e) { }
  // the morning reminder has no data, so the service worker counts from these review dates
  // right words are capped per day, so the count for a later day starts again from the cap
  const v = Object.values(S.srs), badge = { w: v.filter(r => r.tr !== 'k').map(r => r.due), k: v.filter(r => r.tr === 'k').map(r => r.due), cap: RIGHT_PER_DAY, day: today(), left: Math.max(0, RIGHT_PER_DAY - S.kToday) };
  try { if (window.caches) caches.open('toeic-meta').then(c => c.put('badge', new Response(JSON.stringify(badge)))).catch(() => { }); } catch (e) { }
}
// Opening the morning reminder goes straight to today's study, unless a question is on screen.
function openToday() {
  if (!dataReady) { pendingToday = true; return; }
  pendingToday = false;
  if (sess && !sess.result && !sess.review) return toast('지금 푸는 것을 마치면 오늘 할 공부로 이어져요.');
  if (sess) { TTS.stop(); sess = null; }
  const t = plan().tasks.find(x => !x.done);
  if (t) return t.act();
  go('today');
}
let pendingToday = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.t === 'today') openToday(); });
try { if (new URLSearchParams(location.search).get('go') === 'today') { pendingToday = true; history.replaceState(null, '', location.pathname); } } catch (e) { }

/* ---------------- screens ---------------- */
function render() {
  const app = $('#app');
  if (!dataReady) { app.innerHTML = '<div class="main"><div class="muted" style="padding:40px 0;text-align:center">불러오는 중…</div></div>'; setTabs(false); return; }
  navTrack(); syncWake(); syncBadge();
  if (sess) { renderQuiz(); return; }
  if (updateReady) { updateReady = false; location.reload(); return; }
  setTabs(true);
  const fn = SCREENS[view.screen || view.tab];
  app.innerHTML = `<div class="main">${fn()}</div>`;
  fitBar();
  bindAfter && bindAfter(); bindAfter = null;
}
let bindAfter = null;
const SETN = 50;
const vocabSets = () => Math.ceil(D.vocab.length / SETN);
const setWords = k => D.vocab.slice((k - 1) * SETN, k * SETN);
const setName = k => `${(k - 1) * SETN + 1}~${Math.min(k * SETN, D.vocab.length)}`;
const SUBN = { m: '뜻 떠올리기', l: '듣고 떠올리기', r: '뜻 보고 쓰기' };
const POSN = { '명': '명사', '동': '동사', '형': '형용사', '부': '부사', '전': '전치사', '구': '구', '명·동': '명사·동사', '형·부': '형용사·부사' };
const posName = p => POSN[p] || p;
function weekStrip() {
  const td = today(), d0 = new Date(td + 'T00:00:00'), mon = addDays(td, -((d0.getDay() + 6) % 7));
  const active = new Set(DB.ev.filter(e => e.k === 'a').map(e => dayOf(e.t)));
  const days = Array.from({ length: 7 }, (_, k) => addDays(mon, k));
  const n = days.filter(d => active.has(d)).length;
  return { n, html: `<div class="week" role="img" aria-label="이번 주 ${n}일 공부">${days.map((d, k) => `<div class="${active.has(d) ? 'on' : ''} ${d === td ? 'today' : ''}"><i></i>${'월화수목금토일'[k]}</div>`).join('')}</div>` };
}
function hdBack(go, label) { return `<div class="hd"><button class="pill" data-go="${go}">${IC.l}${label}</button></div>`; }
const SCREENS = {
  today() {
    const { tasks, left } = plan();
    window._tasks = tasks;
    // the last thing worked on; if that was finished, the most recent other unfinished one
    const runs = openRuns().slice(0, 3);
    const nxt = tasks.find(t => !t.done);
    const done = tasks.filter(t => t.done).length;
    const pill = DB.st.exam ? (left > 0 ? `시험 D-${left}` : left === 0 ? '오늘 시험' : '시험일 지남') : '시험 날짜 정하기';
    let hero;
    // unfinished things, newest first: each carries on or can be dropped, and today's next step stays in the big card
    const cont = runs.length ? `<section class="cont" aria-label="하던 것">${runs.map(([k, run]) => `<div class="li"><button class="tx" data-a="resume" data-rk="${esc(k)}"><small>하던 것</small><b>${esc(run.label)}</b><small>${run.mock ? `${Object.keys(run.ans || {}).length} / 200 답함` : `${run.units.filter(isDone2(run)).length} / ${run.units.length} 했어요`}</small></button><button class="spk" data-a="resume" data-rk="${esc(k)}">이어서</button><button class="iconbtn" data-a="dropRun" data-rk="${esc(k)}" aria-label="${esc(run.label)} 지우기">${IC.x}</button></div>`).join('')}</section>` : '';
    if (nxt) {
      const i = tasks.indexOf(nxt);
      const pv = nxt.day ? VD[nxt.day] || [] : nxt.set ? setWords(nxt.set) : [];
      const words = pv.length ? pv.slice(0, 3).map(v => `<span>${esc(v.w)}</span>`).join('') + '<span>…</span>' : '';
      hero = `<section class="hero" aria-label="지금 할 것"><div class="lbl">지금 할 것</div><h2>${esc(nxt.label)}</h2><div class="meta">${esc(nxt.sub)}</div>${words ? `<div class="preview en">${words}</div>` : ''}<button class="btn" data-task="${i}">시작하기</button></section>`;
    } else hero = `<section class="hero"><div class="lbl">오늘 할 것</div><h2>오늘 몫을 다 했어요</h2><div class="meta">더 하고 싶으면 연습 탭에서 골라요.</div><button class="btn sec" data-go="practice">연습하러 가기</button></section>`;
    const wkS = weekStrip();
    const weak = weakList()[0];
    const voice = DB.local.ttsOk == null && TTS.ok ? `<div class="note warn"><b>듣기 음성을 먼저 확인해 주세요.</b> 듣기 문제는 이 기기 음성으로 읽어요. 무음 모드면 안 들릴 수 있어요.<div class="row"><button class="spk" data-a="ttstest">${IC.spk}들어 보기</button><button class="spk" data-a="ttsyes">잘 들려요</button><button class="spk" data-a="ttsno">안 들려요</button></div></div>`
      : !TTS.ok || DB.local.ttsOk === false ? `<div class="note warn"><b>이 기기에서는 음성이 안 나와요.</b> 듣기 문제는 대본을 보며 풀 수 있어요.<div class="row"><button class="spk" data-a="ttsreset">다시 확인</button></div></div>` : '';
    return `
    <div class="hd"><div><div class="date">${fmtDate(today())} ${wk(today())}요일</div><h1>오늘</h1></div><button class="pill" data-a="exam">${pill}</button></div>
    ${cont}${hero}${voice}
    <div class="sec-t">오늘 남은 것 <small>${tasks.length}개 중 ${done}개 끝</small></div>
    <div>${tasks.map((t, i) => `<button class="li" data-task="${i}"><span class="dot ${t.done ? 'on' : ''}">${t.done ? IC.check : ''}</span><span class="tx"><b>${esc(t.label)}</b><small>${esc(t.sub)}</small></span><span class="go">${t.done ? '다시 하기' : IC.r}</span></button>`).join('')}</div>
    <div class="sec-t">이번 주 <small>${wkS.n}일 공부</small></div>${wkS.html}
    <div style="margin-top:18px;border-top:1px solid var(--line)">
      <button class="li" data-go="words"><span class="lic">${IC.book}</span><span class="tx"><b>단어만 공부하기</b><small>50개씩 카드로 외우고 맞았는지 체크</small></span><span class="go">${IC.r}</span></button>
      <button class="li" data-go="mock"><span class="lic">${IC.timer}</span><span class="tx"><b>모의고사</b><small>${[1, 2].map(k => { const r = (S.rounds['m' + k] || []).slice(-1)[0]; return `${k}회 ${r ? r.ok + '/200' : '안 풂'}`; }).join(', ')}</small></span><span class="go">${IC.r}</span></button>
      <button class="li" data-a="weak"><span class="lic">${IC.chart}</span><span class="tx"><b>약한 유형</b><small>${weak ? `${esc(weak.cat)} ${Math.round(weak.acc * 100)}%` : '문제를 더 풀면 보여요'}</small></span><span class="go">${IC.r}</span></button>
    </div>`;
  },
  words() {
    const sub = DB.local.wsub || 'c', st = DB.local.setState || {}, key = k => sub === 'c' ? String(k) : sub + k;
    const due = dueVocab().length, wrong = D.vocab.filter(v => wrongNow(v.id)).length;
    const sets = [];
    for (let k = 1; k <= vocabSets(); k++) {
      // a set done as its two Days shows their combined score
      const a = dayScore(2 * k - 1), b = dayScore(2 * k), byDay = a && b && !a.fromSet && !b.fromSet ? { ok: a.ok + b.ok, tot: a.tot + b.tot, t: Math.max(a.t, b.t) } : null;
      const own = mainRounds('v:s' + k).slice(-1)[0], r = own && (!byDay || own.t >= byDay.t) ? own : byDay || own, p = st[key(k)], n = setWords(k).length;
      const done = p ? Object.keys(p.ans || {}).length : 0;
      const info = p && done ? `${done}/${n} 하는 중` : r ? `${r.ok}/${r.tot} 맞음` : '';
      sets.push(`<button class="set ${r ? 'done' : ''} ${p && done ? 'part' : ''}" data-wset="${k}" aria-label="${setName(k)}번 단어${info ? ', ' + info : ''}"><b>${setName(k)}</b><small>${info || '&nbsp;'}</small></button>`);
    }
    const WS = { c: '카드로 외우기', l: '듣고 떠올리기', r: '뜻 보고 쓰기' };
    return `${hdBack('today', '오늘')}<h1 class="ttl">단어만 공부하기</h1>
    <p class="muted" style="margin-bottom:16px">단어 ${D.vocab.length.toLocaleString('en-US')}개를 50개씩 묶었어요. 접속사·전치사·부사(${setName(21)}, ${setName(22)})가 Part 5에 자주 나와서 오늘 할 것에 먼저 나와요. ${sub === 'c' ? '카드를 뒤집어 뜻을 확인하고, 맞았는지 체크해요.' : sub === 'l' ? '발음을 듣고 뜻을 떠올린 뒤 체크해요.' : '뜻을 보고 영어 단어를 직접 써요.'} 틀린 단어는 1·3·7일 뒤에, 맞은 단어는 7·21·60일 뒤쯤 다시 나와요. 맞은 단어는 하루 ${RIGHT_PER_DAY}개까지만 나와요.</p>
    <div class="chips">${Object.entries(WS).map(([k, n]) => `<button class="chip ${sub === k ? 'on' : ''}" data-wsub="${k}">${n}</button>`).join('')}</div>
    <div class="setgrid">${sets.join('')}</div>
    <div class="list" style="margin-top:18px">
      <button class="li" data-a="wreview"><span class="tx"><b>복습할 단어만</b><small>${due ? `오늘 다시 볼 ${due}개` : '지금은 없어요'}</small></span><span class="go">${IC.r}</span></button>
      <button class="li" data-a="wwrong"><span class="tx"><b>틀린 단어 전부</b><small>${wrong}개</small></span><span class="go">${IC.r}</span></button>
    </div>`;
  },
  practice() {
    const sub = view.opts.vsub || DB.local.vsub || 'm';
    const nd = nextDay(), due = dueVocab().length;
    const days = []; for (let d = 1; d <= maxDay(); d++) { const r = dayScore(d); days.push(`<button class="day ${r ? 'done' : ''} ${d === nd ? 'next' : ''}" data-day="${d}" aria-label="Day ${d}${r ? ` ${r.ok}/${r.tot}` : ''}">${d}${r ? `<small>${r.ok}</small>` : ''}</button>`); }
    const cnt = list => `${seenCount(list)}/${list.length}`;
    return `
    <div class="hd"><h1>연습</h1></div>
    <div class="sec-t" style="margin-top:6px">단어 <small>${daysDone()} / ${maxDay()} Day</small></div>
    <div class="chips">${Object.entries(SUBN).map(([k, n]) => `<button class="chip ${sub === k ? 'on' : ''}" data-vsub="${k}">${n}</button>`).join('')}</div>
    <div class="daygrid">${days.join('')}</div>
    <div class="dlegend"><span><i style="background:var(--acc-soft)"></i>시험 봄</span><span><i style="background:var(--btn)"></i>다음 Day</span></div>
    <div style="margin-top:6px">
      <button class="li" data-a="review"><span class="tx"><b>다시 볼 단어</b><small>${due ? due + '개 복습할 때예요' : '지금은 없어요'}</small></span><span class="go">${IC.r}</span></button>
      <button class="li" data-a="cf"><span class="tx"><b>헷갈리는 단어</b><small>${D.cf.length}쌍, ${cnt(D.cf.flatMap(p => [byId[p.id + '#1'], byId[p.id + '#2']]))} 풂</small></span><span class="go">${IC.r}</span></button>
    </div>
    <div class="sec-t">듣기</div>
    <div>${li('l1', 'Part 1 사진 묘사', `장면 설명을 보고 들어요, ${cnt(D.lc.p1)}`)}${li('l2', 'Part 2 질문과 응답', cnt(D.lc.p2))}${li('l3', 'Part 3 대화', `대화 ${cnt(D.lc.p3)}`)}${li('l4', 'Part 4 담화', `담화 ${cnt(D.lc.p4)}`)}${li('dict', '받아쓰기', `듣고 빈칸 채우기, ${DICT.filter(x => seen(x.id)).length}/${DICT.length}`)}</div>
    <div class="sec-t">문법</div>
    <div><button class="li" data-scr="grammar"><span class="tx"><b>문법 공식</b><small>${D.gr.length}개 유형, 공식과 문장을 넣어 푸는 순서</small></span><span class="go">${IC.r}</span></button></div>
    <div class="sec-t">읽기</div>
    <div>${li('p5', 'Part 5 문법·어휘', cnt(D.p5))}${li('p6', 'Part 6 장문 빈칸', `지문 ${cnt(D.p6)}`)}${li('p7', 'Part 7 독해', `지문 ${cnt(D.p7)}`)}</div>
    <div class="sec-t">틀린 문제 다시</div>
    <div>${['p5', 'p6', 'p7', 'l1', 'l2', 'l3', 'l4'].map(k => { const n = wrongPool(k).length; return `<button class="li" data-wrong="${k}" ${n ? '' : 'disabled'}><span class="tx"><b>${PNAME[k]}</b><small>${n ? `마지막에 틀린 ${n}${k.match(/p5|l1|l2/) ? '문항' : '개 묶음'}` : '없어요'}</small></span><span class="go">${n ? IC.r : ''}</span></button>`; }).join('')}</div>`;
  },
  setup() {
    const k = view.opts.k, o = SETUP[k];
    const cats = k === 'p5' ? ['전체', '품사', '동사', '연결어', '대명사·관계사', '준동사·비교', '어휘'] : null;
    const cat = view.opts.cat || '전체', n = view.opts.n || o.n[1];
    return `${hdBack('practice', '연습')}<h1 class="ttl">${PNAME[k]}</h1>
    <p class="muted" style="margin-bottom:20px">${o.desc}</p>
    ${cats ? `<div class="t">유형</div><div class="chips">${cats.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>` : ''}
    <div class="t" style="margin-top:8px">${o.unit}</div>
    <div class="seg">${o.n.map(x => `<button class="${x === n ? 'on' : ''}" data-n="${x}">${x}${o.u}</button>`).join('')}</div>
    <p class="muted" style="margin-bottom:16px">안 푼 문제부터 섞어서 나와요.</p>
    ${(() => { const r = DB.runs[k]; if (!r || r.result) return '<button class="btn" data-a="startSetup">시작하기</button>'; const n = r.units.filter(isDone2(r)).length; return `<button class="btn" data-a="resumeSetup">하던 것 이어서 하기 (${n}/${r.units.length})</button><button class="btn sec" style="margin-top:10px" data-a="startSetup">새 문제로 시작하기</button>`; })()}
    ${roundsCard(k)}`;
  },
  mock() {
    return `<div class="hd"><h1>모의고사</h1></div>
    <p class="muted">실제 시험처럼 200문항을 풀어요. 듣기 100문항은 다시 듣기 없이 이어서 나오고, 읽기 100문항은 75분 안에 풀어요.</p>
    ${[1, 2].map(k => {
      const r = (S.rounds['m' + k] || []).slice(-1)[0], run = mockRun(k);
      if (run) return `<section class="hero" style="margin-top:16px"><div class="lbl">푸는 중</div><h2>모의고사 ${k}회</h2><div class="meta">${mockWhere(run)}</div><button class="btn" data-a="mockResume" data-k="${k}">이어서 풀기</button><button class="btn sec" style="margin-top:8px" data-mock="${k}">처음부터 새로 풀기</button></section>`;
      return `<section class="hero" style="margin-top:16px"><div class="lbl">${r ? `${fmtDate(dayOf(r.t))}에 ${r.ok}/200 (듣기 ${r.lc}, 읽기 ${r.rc}), 예상 ${estScore(r).lo}~${estScore(r).hi}점` : '아직 안 풀었어요'}</div><h2>모의고사 ${k}회</h2><div class="meta">듣기 100문항, 읽기 100문항</div><button class="btn ${r ? 'sec' : ''}" data-mock="${k}">${r ? '다시 풀기' : '시작하기'}</button>${r ? `<button class="btn sec" style="margin-top:8px" data-mreview="${r.i}">채점 다시 보기</button>` : ''}</section>`;
    }).join('')}
    <div class="note">이어폰을 끼고, 2시간을 비워 둔 때에 시작하세요. 중간에 나가도 푼 답과 남은 시간은 저장돼서 이어서 풀 수 있어요.</div>`;
  },
  mockIntro() {
    const k = view.opts.k;
    return `${hdBack('mock', '모의고사')}<h1 class="ttl">모의고사 ${k}회</h1>
    <div style="margin:10px 0 20px"><div class="li"><span class="tx"><b>듣기 Part 1~4, 100문항</b><small>음성이 끝나면 답할 시간이 지나고 다음 문제로 넘어가요. 다시 듣기는 없어요. 중간에 나갔다 오면 멈춘 문제의 음성부터 다시 나와요.</small></span></div>
    <div class="li"><span class="tx"><b>읽기 Part 5~7, 100문항</b><small>75분 타이머가 있고, 문제 사이를 자유롭게 오갈 수 있어요. 앱을 나가 있는 동안은 시간이 멈춰요.</small></span></div></div>
    ${noVoice() ? '<div class="note warn" style="margin-bottom:16px">이 기기에서 음성이 안 나와서, 듣기는 대본을 보며 풀게 돼요.</div>' : ''}
    ${mockRun(k) ? `<div class="note" style="margin-bottom:16px">풀던 것이 있어요. ${mockWhere(mockRun(k))}</div><button class="btn" data-a="mockResume" data-k="${k}">이어서 풀기</button><button class="btn sec" style="margin-top:10px" data-a="mockStart" data-k="${k}">처음부터 새로 풀기</button>` : `<button class="btn" data-a="mockStart" data-k="${k}">시작하기</button>`}`;
  },
  stats() {
    const wl = weakList();
    const rs = S.allRounds.slice().reverse().slice(0, 10);
    const left = DB.st.exam ? diffDays(today(), DB.st.exam) : null;
    const ans = liveEv().filter(e => e.k === 'a');
    const daysN = new Set(ans.map(e => dayOf(e.t))).size;
    const acc = ans.length ? Math.round(ans.filter(e => e.ok).length / ans.length * 100) : 0;
    const td = today(), last7 = Array.from({ length: 7 }, (_, k) => addDays(td, k - 6));
    const per = last7.map(d => ans.filter(e => dayOf(e.t) === d).length), mx = Math.max(1, ...per);
    const vd = daysDone(), p5s = D.p5.filter(u => seen(u.id)).length;
    const lcAll = [...D.lc.p1, ...D.lc.p2, ...D.lc.p3, ...D.lc.p4], lcs = seenCount(lcAll);
    const theme = DB.local.theme || 'system';
    return `<div class="hd"><h1>기록</h1></div>
    <div class="kpis"><div><b>${daysN}일</b><small>공부한 날</small></div><div><b>${ans.length}</b><small>푼 문제</small></div><div><b>${ans.length ? acc + '%' : '-'}</b><small>정답률</small></div></div>
    <div class="sec-t">최근 7일 푼 문제</div>
    <div class="chart" role="img" aria-label="최근 7일 하루별 푼 문제 수">${last7.map((d, k) => `<div class="${k === 6 ? 'on' : ''}"><b>${per[k] || ''}</b><i style="height:${Math.max(3, per[k] / mx * 80)}%"></i>${wk(d)}</div>`).join('')}</div>
    <div class="sec-t">전체 진도</div>
    ${prog('단어', `Day ${vd} / ${maxDay()}`, vd / maxDay())}${prog('Part 5', `${p5s} / ${D.p5.length}`, p5s / D.p5.length)}${prog('듣기 연습', `${lcs} / ${lcAll.length}`, lcs / lcAll.length)}
    <div class="sec-t">약한 유형 <small>5문항 넘게 푼 유형, 최근 ${WEAK_RECENT}문항으로 봐요</small></div>
    ${wl.length ? wl.slice(0, 8).map(w => `<div class="wkrow"><span>${esc(w.cat)}</span><div class="bar"><div class="${w.acc < .6 ? 'low' : ''}" style="width:${Math.round(w.acc * 100)}%"></div></div><b>${Math.round(w.acc * 100)}% <small>${w.n}</small></b></div>`).join('') + '<button class="btn" data-a="weak" style="margin-top:12px">약한 유형만 15문항 풀기</button>' : '<p class="muted">문제를 더 풀면 여기에 모여요.</p>'}
    <div class="sec-t">최근 회차</div>
    ${rs.length ? rs.map(r => `<div class="li"><span class="tx"><b>${esc(r.l)}</b><small>${fmtDate(dayOf(r.t))}, ${r.ok}/${r.tot}${r.sk ? `, 건너뜀 ${r.sk}` : ''}</small></span>${r.w && r.w.length && !/^m\d/.test(r.m) ? `<button class="spk" data-rwrong="${r.i}">틀린 ${r.w.length}개</button>` : ''}</div>`).join('') : '<p class="muted">아직 기록이 없어요.</p>'}
    <div class="sec-t">설정</div>
    <div class="list">
      <div class="field"><label>시험 날짜<small>${left != null ? (left > 0 ? `${left}일 남았어요. 오늘 할 분량이 여기에 맞춰져요.` : left === 0 ? '오늘이 시험일이에요.' : '지났어요. 새 날짜를 넣어 주세요.') : '비워 두면 하루 단어 Day 1개, Part 5 15문항이에요.'}</small></label><input type="date" class="inp" id="examIn" value="${esc(DB.st.exam)}">${DB.st.exam ? '<button class="spk" data-a="examClear">지우기</button>' : ''}</div>
      ${pushRow()}
      <div class="field"><label>자동으로 소리 내기<small>끄면 스피커 버튼을 누를 때만 읽어요. 모의고사는 늘 켜져요.</small></label><input type="checkbox" id="soundIn" ${DB.local.sound !== false ? 'checked' : ''}></div>
      <div class="field"><label>음성 속도</label><div class="seg">${[[0.8, '느리게'], [0.9, '보통'], [1.0, '실전']].map(([r, n]) => `<button class="${DB.st.rate === r ? 'on' : ''}" data-rate="${r}">${n}</button>`).join('')}</div></div>
      <div class="field"><label>음성 확인</label><button class="spk" data-a="ttstest">${IC.spk}들어 보기</button></div>
      <div class="field"><label>Part 1·2 보기 글자 보이기<small>실제 시험은 보기가 안 보여요</small></label><input type="checkbox" id="showOpts" ${DB.st.showOpts ? 'checked' : ''}></div>
      <div class="field"><label>화면 밝기</label><div class="seg">${[['system', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']].map(([k, n]) => `<button class="${theme === k ? 'on' : ''}" data-theme="${k}">${n}</button>`).join('')}</div></div>
    </div>
    ${syncCard()}
    <div class="sec-t">백업과 옮기기</div>
    <div class="card"><p class="muted" style="margin-bottom:12px">기록 전체를 글자로 복사해 두거나, 다른 곳에서 복사한 기록을 붙여 넣어요. 같은 기록은 두 번 들어가지 않아요.</p>
      <div class="row"><button class="spk" data-a="export">기록 복사하기</button><button class="spk" data-a="importShow">붙여 넣기</button></div>
      <div id="impBox" class="hide" style="margin-top:6px"><textarea class="inp" id="impTx" placeholder="여기에 붙여 넣기 (예전 토익 퀴즈에서 복사한 기록도 돼요)"></textarea><button class="btn" data-a="import" style="margin-top:10px">가져오기</button></div>
    </div>
    <p class="muted" style="text-align:center;margin:18px 0 0;font-size:13px">버전 ${VERSION}. 문제는 모두 새로 만든 연습용이에요(ETS 기출 아님).</p>`;
  }
};
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
function pushRow() {
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let small, ctl = '';
  if (isIOS() && !standalone()) small = 'iPhone은 홈 화면에 추가한 앱에서 켤 수 있어요.';
  else if (!can) small = '이 브라우저는 알림을 받을 수 없어요.';
  else if (!code()) small = '먼저 아래 폰·맥 기록 잇기에서 코드를 만들거나 넣어 주세요.';
  else if (Notification.permission === 'denied') small = '알림이 막혀 있어요. 기기 설정에서 이 앱의 알림을 허용해 주세요.';
  else if (DB.local.push) { small = '매일 오전 9시에 알려 드려요.'; ctl = '<button class="spk" data-a="pushTest">시험 알림</button><button class="spk" data-a="pushOff">끄기</button>'; }
  else { small = '매일 오전 9시에 오늘 할 공부를 알려 드려요.'; ctl = '<button class="spk" data-a="pushOn">켜기</button>'; }
  return `<div class="field"><label>아침 알림<small>${small}</small></label>${ctl}</div>`;
}
const fromB64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function pushCall(path, body) {
  const r = await fetch('api/push/' + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + code() }, body: JSON.stringify(body || {}) });
  if (r.status === 403) throw new Error('code');
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
}
async function pushOn() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('알림을 허용해야 받을 수 있어요.'); return render(); }
  try {
    const reg = await navigator.serviceWorker.ready;
    const kr = await fetch('api/push/key'); if (!kr.ok) throw new Error('key');
    const { key } = await kr.json();
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64u(key) });
    await pushCall('subscribe', { endpoint: sub.endpoint });
    DB.local.push = true; persist(); toast('매일 오전 9시에 알려 드릴게요.');
  } catch (e) { toast(e.message === 'code' ? '기록 잇기 코드가 서버에 등록되지 않았어요. 지금 합치기를 먼저 눌러 주세요.' : '알림을 켜지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'); }
  render();
}
async function pushOff() {
  try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { await pushCall('unsubscribe', { endpoint: sub.endpoint }).catch(() => { }); await sub.unsubscribe(); } } catch (e) { }
  DB.local.push = false; persist(); toast('아침 알림을 껐어요.'); render();
}
function prog(name, txt, f) { return `<div class="prog"><div class="row"><span>${name}</span><span class="sp"></span><b>${txt}</b></div><div class="bar"><div style="width:${Math.round(f * 100)}%"></div></div></div>`; }
function li(k, name, sub) { return `<button class="li" data-setup="${k}"><span class="tx"><b>${name}</b><small>${sub}</small></span><span class="go">${IC.r}</span></button>`; }
const PNAME = { p5: 'Part 5', p6: 'Part 6', p7: 'Part 7', l1: 'Part 1', l2: 'Part 2', l3: 'Part 3', l4: 'Part 4', dict: '받아쓰기', cf: '헷갈리는 단어', rev: '다시 볼 단어', weak: '약한 유형', wrong: '틀린 문제' };
const SETUP = {
  p5: { desc: '문장 하나의 빈칸에 맞는 말을 골라요. 한 문항 20초 안이 목표예요.', unit: '문항 수', n: [10, 20, 30], u: '문항' },
  p6: { desc: '지문 하나에 빈칸 4개, 그중 하나는 문장 넣기예요.', unit: '지문 수', n: [1, 2, 4], u: '개' },
  p7: { desc: '이메일·공지·기사 등을 읽고 2~5문항을 풀어요.', unit: '지문 수', n: [1, 2, 4], u: '개' },
  l1: { desc: '사진 대신 장면 설명을 보고, 들리는 4개 문장 중 맞는 걸 골라요.', unit: '문항 수', n: [6, 10, 20], u: '문항' },
  l2: { desc: '질문을 듣고 알맞은 대답 3개 중 하나를 골라요.', unit: '문항 수', n: [10, 20, 40], u: '문항' },
  l3: { desc: '두세 사람의 대화를 듣고 3문항을 풀어요. 질문과 보기는 화면에 보여요.', unit: '대화 수', n: [2, 3, 5], u: '개' },
  l4: { desc: '한 사람의 안내·광고·메시지를 듣고 3문항을 풀어요.', unit: '담화 수', n: [2, 3, 5], u: '개' },
  dict: { desc: '문장을 듣고 빈칸 2곳에 들린 단어를 써요. 들리는 단어가 늘어나요.', unit: '문장 수', n: [5, 10, 20], u: '개' }
};
function roundsCard(k) {
  const rs = (S.rounds[k] || []).slice().reverse().slice(0, 8);
  if (!rs.length) return '';
  return `<div class="sec-t">회차 기록</div>${rs.map(r => `<div class="li"><span class="tx"><b>${esc(r.l)}</b><small>${fmtDate(dayOf(r.t))}, ${r.ok}/${r.tot}</small></span>${r.w && r.w.length ? `<button class="spk" data-rwrong="${r.i}">틀린 ${r.w.length}개</button>` : ''}</div>`).join('')}`;
}
function syncCard() {
  const c = code();
  return `<div class="sec-t">폰·맥 기록 잇기</div><div class="card">
  ${ACCT.note ? `<p class="muted" style="margin-bottom:12px">${esc(ACCT.note)}</p>` : ''}
  ${c ? `<p class="muted" style="margin-bottom:12px">이 기기는 동기화 코드로 연결돼 있어요. 다른 기기에서 같은 코드를 넣으면 기록이 합쳐져요.${DB.local.lastSync ? ` 마지막으로 합친 때: ${new Date(DB.local.lastSync).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</p>
    ${DB.local.syncErr ? `<div class="err">${esc(DB.local.syncErr)}</div>` : ''}
    <div class="row"><button class="spk" data-a="syncNow">${IC.replay}지금 합치기</button><button class="spk" data-a="codeShow">코드 보기</button><button class="spk" data-a="codeOff">이 기기 연결 끊기</button></div>
    <div id="codeBox" class="hide" style="margin-top:12px"><div class="code">${esc(c)}</div><p class="muted" style="margin-top:8px">이 코드가 곧 열쇠예요. 다른 기기에 직접 옮겨 적고, 채팅이나 메모에는 남기지 마세요.</p></div>`
      : `<p class="muted" style="margin-bottom:12px">처음 쓰는 기기에서 코드를 만들고, 다른 기기에서 그 코드를 넣으면 두 기기 기록이 하나로 합쳐져요. 코드를 모르는 사람은 기록을 보거나 바꿀 수 없어요.</p>
    <div class="row"><button class="spk" data-a="codeNew">새 코드 만들기</button><button class="spk" data-a="codeEnterShow">다른 기기 코드 넣기</button></div>
    <div id="codeEnter" class="hide" style="margin-top:6px"><input class="inp" id="codeIn" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="동기화 코드"><button class="btn" data-a="codeSave" style="margin-top:10px">연결하기</button></div>`}
  </div>`;
}
// Weak types go by each type's last WEAK_RECENT answers, so old mistakes stop counting once the type is learned.
// 20 is about two sessions of one type: enough that one slip moves it by 5%, recent enough to show progress.
const WEAK_RECENT = 20;
function weakList() {
  return Object.entries(S.catRecent).filter(([k, r]) => r.length >= 5).map(([cat, r]) => ({ cat, n: r.length, acc: r.reduce((a, b) => a + b, 0) / r.length })).sort((a, b) => a.acc - b.acc);
}
function wrongPool(k) {
  const list = { p5: D.p5, p6: D.p6, p7: D.p7, l1: D.lc.p1, l2: D.lc.p2, l3: D.lc.p3, l4: D.lc.p4 }[k] || [];
  return list.filter(u => qidsOf(u).some(wrongNow)).map(u => u.id);
}

/* ---------------- session builders ---------------- */
let sess = null;
function pickUnits(list, n) {
  const un = shuffle(list.filter(u => !qidsOf(u).some(seen)));
  const wr = shuffle(list.filter(u => qidsOf(u).some(wrongNow) && !un.includes(u)));
  const rest = shuffle(list.filter(u => !un.includes(u) && !wr.includes(u)));
  return [...un, ...wr, ...rest].slice(0, n).map(u => u.id);
}
function vocabUnit(item, sub) { return { t: 'v', sub, q: item.id }; }
const isWordUnit = u => u.t === 'c' || u.t === 'v';
function reshuffleRest(r) {
  if (!r.units.every(isWordUnit) || r.pending) return r;
  const done = r.units.filter(u => r.ans[u.q] != null), rest = r.units.filter(u => r.ans[u.q] == null);
  if (!rest.length) return r;
  r.units = [...done, ...shuffle(rest)]; r.i = done.length;
  return r;
}
function openRun(r) {
  if (r.mock) return openMockRun(r);
  sess = reshuffleRest(r); sess.ut = Date.now(); sess._played = null; sess.flip = null; sess.peek = null; sess.lock = 0;
  DB.run = sess; saveRun(); window.scrollTo(0, 0); render();
}
// Unfinished sessions as [key, run], newest first. '_' is the current one when it has no kind of its own (a word set).
function openRuns() {
  const ok = r => r && Array.isArray(r.units) && r.units.length && !r.result;
  const out = Object.entries(DB.runs).filter(([k, r]) => ok(r));
  if (ok(DB.run) && !out.some(([k, r]) => r === DB.run || (DB.run.rkey && k === DB.run.rkey))) out.push(['_', DB.run]);
  return out.sort((a, b) => (b[1].saved || 0) - (a[1].saved || 0));
}
const runByKey = k => k === '_' ? DB.run : k ? DB.runs[k] : (openRuns()[0] || [])[1];
// 하던 것 지우기 on the home screen: answers already given stay in the records; the place is forgotten.
function dropRun(key) {
  const r = runByKey(key);
  if (!r) return render();
  if (!confirm(r.mock ? `${r.label}에서 푼 답은 아직 채점 전이라 지워져요. 지울까요?` : `${r.label}을 지울까요? 이미 푼 답은 기록에 남고, 다음에는 처음부터 시작해요.`)) return;
  if (r.rkey) dropRunKey(r.rkey);
  Object.keys(DB.runs).forEach(k => { if (DB.runs[k] === r) dropRunKey(k); });
  const k = setKey(r); if (k && DB.local.setState) { delete DB.local.setState[k]; markPl('s:' + k); persist(); }
  if (DB.run === r || (DB.run && r.rkey && DB.run.rkey === r.rkey)) DB.run = null;
  saveRun(); render();
}
function resumeRun(key) { const r = runByKey(key) || (openRuns()[0] || [])[1]; if (r) openRun(r); }
// Carry on with the same kind of session if one was left unfinished; otherwise start a new one.
function resumeOr(rkey, fresh) {
  const r = rkey && DB.runs[rkey];
  if (r && Array.isArray(r.units) && r.units.length && !r.result) { openRun(r); toast(`하던 곳부터 이어서 해요 (${r.units.filter(isDone2(r)).length}/${r.units.length})`); return; }
  fresh();
}
const isDone2 = r => u => unitQids(u).every(q => r.ans[q] != null);
function startSession(o) {
  TTS.stop();
  // a session with nothing to answer can't be shown; never open or save one
  if (!Array.isArray(o.units) || !o.units.length) { toast('풀 문제가 없어요.'); return; }
  if (o.rkey) dropRunKey(o.rkey);
  sess = Object.assign({ i: 0, ans: {}, t0: Date.now(), ut: Date.now(), mock: false, sec: {} }, o);
  DB.run = sess; saveRun();
  window.scrollTo(0, 0); render();
}
function startVocab(d, sub) {
  sub = sub || DB.local.vsub || 'm';
  return resumeOr('v:d' + d + ':' + sub, () => startVocabNew(d, sub));
}
function startVocabNew(d, sub) {
  const pool = VD[d] || [];
  startSession({ m: 'v:d' + d, rkey: 'v:d' + d + ':' + sub, label: `단어 Day ${d} · ${({ m: '뜻 떠올리기', l: '듣고 떠올리기', r: '뜻 보고 쓰기' })[sub]}`, units: shuffle(pool).map(x => vocabUnit(x, sub, pool)) });
}
function startCards(o) {
  // o: { ids, label, m, set }
  const saved = o.set ? (DB.local.setState || {})[o.set] : null;
  let ids = saved && saved.ids && saved.ids.length === o.ids.length ? saved.ids : shuffle(o.ids);
  if (!ids.length) return toast('볼 단어가 없어요.');
  startSession(maybeReshuffle(saved, { m: o.m, rkey: o.rkey || null, label: o.label, set: o.set || null, cards: true, units: ids.map(id => ({ t: 'c', q: id })), ans: saved ? Object.assign({}, saved.ans) : {}, evOf: saved ? Object.assign({}, saved.evOf) : {}, pending: saved ? saved.pending || null : null, i: saved ? Math.min(saved.i || 0, ids.length - 1) : 0 }));
}
const maybeReshuffle = (saved, o) => saved ? reshuffleRest(o) : o;
function startCardSet(k) { startCards({ ids: setWords(k).map(v => v.id), label: `단어 ${setName(k)} · 카드`, m: 'v:s' + k, set: k }); }
const setKey = s => !s || !s.set || s.review || s.result || String(s.m || '').includes(':re') ? null : s.cards ? String(s.set) : s.setSub ? s.setSub + s.set : null;
function saveSetState() {
  const k = setKey(sess); if (!k) return;
  DB.local.setState = DB.local.setState || {};
  DB.local.setState[k] = { ids: sess.units.map(u => u.q), i: sess.i, ans: sess.ans, evOf: sess.evOf || {}, pending: sess.pending || null };
  markPl('s:' + k);
  persist();
}
function commitPending() {
  const p = sess && sess.pending; if (!p) return;
  const e = { k: 'a', q: p.q, m: sess.m, ok: p.ok ? 1 : 0, s: p.s }; addEv(e);
  (sess.evOf = sess.evOf || {})[p.q] = e.i;
  sess.pending = null;
}
// Self-graded words (cards, and 뜻 떠올리기 / 듣고 떠올리기): a tap records the answer and moves on.
// Going back and choosing again records the new answer in place of the old one.
// a second tap right after a choice (a double tap) is ignored for this long
let MARK_LOCK = 350;
const selfGraded = un => un && (un.t === 'c' || (un.t === 'v' && un.sub !== 'r'));
function selfMark(ok) {
  if (Date.now() < (sess.lock || 0)) return;
  const un = sess.units[sess.i];
  if (!selfGraded(un)) return;
  commitPending();
  sess.evOf = sess.evOf || {};
  const prev = sess.ans[un.q];
  if (prev == null || !!prev.ok !== ok) {
    const e = { k: 'a', q: un.q, m: sess.m, ok: ok ? 1 : 0, s: Math.round((Date.now() - (sess.ut || Date.now())) / 1000) };
    if (prev != null && sess.evOf[un.q]) e.fix = sess.evOf[un.q];
    addEv(e); sess.evOf[un.q] = e.i;
  }
  sess.ans[un.q] = { ok, self: 1 };
  sess.lock = Date.now() + MARK_LOCK;
  DB.run = sess; saveRun();
  if (sess.i >= sess.units.length - 1) return finish();
  moveTo(sess.i + 1);
}
function startVocabSet(k, sub) {
  sub = sub || DB.local.vsub || 'm';
  const pool = setWords(k);
  const saved = (DB.local.setState || {})[sub + k];
  const ids = saved && saved.ids && saved.ids.length === pool.length ? saved.ids : shuffle(pool).map(x => x.id);
  startSession(maybeReshuffle(saved, { m: 'v:s' + k, label: `단어 ${setName(k)} · ${SUBN[sub]}`, set: k, setSub: sub, units: ids.map(id => vocabUnit(byId[id], sub)), ans: saved ? Object.assign({}, saved.ans) : {}, evOf: saved ? Object.assign({}, saved.evOf) : {}, i: saved ? Math.min(saved.i || 0, ids.length - 1) : 0 }));
}
function startReview() { return resumeOr('rev', startReviewNew); }
function startReviewNew() {
  const ids = shuffle(dueVocab()).slice(0, 40);
  if (!ids.length) return toast('지금 다시 볼 단어가 없어요.');
  startSession({ m: 'rev', rkey: 'rev', label: '다시 볼 단어', units: ids.map(id => { const it = byId[id]; return vocabUnit(it, 'm', VD[it.day]); }) });
}
function startCF() { return resumeOr('cf', startCFNew); }
function startCFNew() {
  const all = D.cf.flatMap(p => [p.id + '#1', p.id + '#2']).map(id => byId[id]);
  const un = shuffle(all.filter(x => !seen(x.id))), wr = shuffle(all.filter(x => wrongNow(x.id))), rest = shuffle(all.filter(x => seen(x.id) && !wrongNow(x.id)));
  startSession({ m: 'cf', rkey: 'cf', label: '헷갈리는 단어', units: [...new Set([...wr, ...un, ...rest])].slice(0, 16).map(x => ({ t: 'cf', q: x.id })) });
}
function startPart(k, o = {}) {
  const rkey = o.ids ? 'wrong:' + k : k;
  if (!o.fresh) return resumeOr(rkey, () => startPartNew(k, o, rkey));
  return startPartNew(k, o, rkey);
}
function startPartNew(k, o, rkey) {
  if (k === 'dict') {
    const un = shuffle(DICT.filter(x => !seen(x.id))), wr = shuffle(DICT.filter(x => wrongNow(x.id)));
    const ids = [...wr, ...un, ...shuffle(DICT)].map(x => x.id);
    return startSession({ m: 'dict', rkey, label: '받아쓰기', units: [...new Set(ids)].slice(0, o.n || 10).map(id => ({ t: 'u', q: id })) });
  }
  let list = { p5: D.p5, p6: D.p6, p7: D.p7, l1: D.lc.p1, l2: D.lc.p2, l3: D.lc.p3, l4: D.lc.p4 }[k];
  if (k === 'p5' && o.cat && o.cat !== '전체') list = list.filter(u => u.c === o.cat);
  const ids = o.ids || pickUnits(list, o.n || 10);
  if (!ids.length) return toast('풀 문제가 없어요.');
  startSession({ m: k, rkey, label: o.label || `${PNAME[k]}${o.cat && o.cat !== '전체' ? ' · ' + o.cat : ''} · ${ids.length}${k.match(/p5|l1|l2/) ? '문항' : '개'}`, units: ids.map(id => ({ t: 'u', q: id })) });
}
function startWeak() { return resumeOr('weak', startWeakNew); }
function startWeakNew() {
  const wl = weakList();
  if (!wl.length) return toast('문제를 조금 더 풀면 약한 유형이 보여요.');
  const cats = (wl.filter(w => w.acc < .8).length ? wl.filter(w => w.acc < .8) : wl).slice(0, 3).map(w => w.cat);
  const units = new Set();
  // every kind that weakList can name: Part 1~7, dictation and confusable words (which are cf units)
  const pools = [...D.p5, ...D.p6, ...D.p7, ...D.lc.p1, ...D.lc.p2, ...D.lc.p3, ...D.lc.p4, ...DICT, ...D.cf.flatMap(p => [byId[p.id + '#1'], byId[p.id + '#2']])];
  const byCat = {};
  pools.forEach(u => { const qs = u.kind === 'cf' || u.kind === 'dict' ? [u.id] : qidsOf(u); qs.forEach(q => { const c = Q[q] && Q[q].cat; if (cats.includes(c) && !(byCat[c] || []).includes(u)) (byCat[c] = byCat[c] || []).push(u); }); });
  const uq = u => u.kind === 'cf' || u.kind === 'dict' ? [u.id] : qidsOf(u);
  let guard = 0;
  while (units.size < 15 && guard++ < 200) {
    for (const c of cats) {
      const l = byCat[c] || []; if (!l.length) continue;
      const pref = l.filter(u => !units.has(u.id) && (uq(u).some(wrongNow) || !uq(u).some(seen)));
      const cand = pref.length ? pref : l.filter(u => !units.has(u.id));
      if (cand.length) units.add(cand[Math.random() * cand.length | 0].id);
      if (units.size >= 15) break;
    }
    if (cats.every(c => (byCat[c] || []).every(u => units.has(u.id)))) break;
  }
  if (!units.size) return toast('약한 유형에서 풀 문제를 찾지 못했어요.');
  startSession({ m: 'weak', rkey: 'weak', label: '약한 유형 · ' + cats.join(', '), units: shuffle([...units]).map(id => ({ t: byId[id].kind === 'cf' ? 'cf' : 'u', q: id })) });
}
function startWrongIds(qids, label, m, rkey) {
  const units = [], seenU = new Set();
  qids.forEach(q => {
    if (q.startsWith('v:')) { const it = byId[q]; if (it && !seenU.has(q)) { seenU.add(q); units.push(vocabUnit(it, 'm', VD[it.day])); } return; }
    if (q.startsWith('cf:')) { if (byId[q] && !seenU.has(q)) { seenU.add(q); units.push({ t: 'cf', q }); } return; }
    const info = Q[q]; if (!info) return;
    const u = info.unit; if (!seenU.has(u)) { seenU.add(u); units.push({ t: 'u', q: u }); }
  });
  if (!units.length) return toast('다시 풀 문제가 없어요.');
  startSession({ m: m || 'wrong', rkey: rkey || null, label, units: shuffle(units) });
}

/* ---------------- quiz rendering ---------------- */
let clockT = null;
function unitQids(un) {
  if (un.t === 'v' || un.t === 'cf' || un.t === 'c') return [un.q];
  const it = byId[un.q]; if (!it) return [];
  if (it.kind === 'dict') return [it.id];
  return qidsOf(it);
}
function isDone(un) { return unitQids(un).every(q => sess.ans[q] != null); }
function renderQuiz() {
  setTabs(false);
  clearInterval(clockT);
  const app = $('#app');
  const keep = sess._lastI === sess.i && !sess.result ? [...app.querySelectorAll('.qsbody,.fbbody')].map(e => e.scrollTop) : null;
  if (sess.result) { app.innerHTML = renderResult(); fitBar(); return; }
  if (sess.mock && !sess.review) return renderMock();
  const un = sess.units[sess.i];
  const it = un.t === 'u' ? byId[un.q] : null;
  const wide = it && (it.kind === 'p6' || it.kind === 'p7');
  const total = sess.units.length;
  const reveal = sess.review || isDone(un);
  let body = '';
  if (un.t === 'c') body = rCard(un, reveal);
  else if (un.t === 'v') body = rVocab(un, reveal);
  else if (un.t === 'cf') body = rCF(un, reveal);
  else if (it.kind === 'p5') body = rP5(it, reveal);
  else if (it.kind === 'p6') body = rP6(it, reveal);
  else if (it.kind === 'p7') body = rP7(it, reveal);
  else if (it.kind === 'l1' || it.kind === 'l2') body = rL12(it, reveal);
  else if (it.kind === 'l3' || it.kind === 'l4') body = rL34(it, reveal);
  else if (it.kind === 'dict') body = rDict(it, reveal);
  const audio = un.t === 'c' || un.t === 'v' || (it && /^(l[1-4]|dict)$/.test(it.kind));
  const soundOn = DB.local.sound !== false;
  const tools = (audio ? `<button class="iconbtn" data-q="sound" aria-pressed="${soundOn}" aria-label="${soundOn ? '자동 소리 끄기' : '자동 소리 켜기'}">${soundOn ? IC.spk : IC.spkoff}</button>` : '')
    + (it && it.kind === 'p5' && !sess.review ? `<button class="iconbtn" data-q="toggleHide" aria-pressed="${!!DB.local.hideOpts}" aria-label="${DB.local.hideOpts ? '보기 보이기' : '보기 가리기'}">${DB.local.hideOpts ? IC.eyeoff : IC.eye}</button>` : '');
  const pct = (sess.i + (reveal ? 1 : 0)) / total * 100;
  app.innerHTML = `<div class="qz ${wide ? 'wide' : ''} ${sess.review ? 'review' : ''}">
    <div class="qtop"><button class="iconbtn" data-q="quit" aria-label="나가기">${IC.x}</button><div class="pbar" role="progressbar" aria-label="진행" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><span class="cnt">${sess.i + 1}/${total}</span>${tools}</div>
    <div class="qlabel">${esc(sess.label)}</div>
    ${body}
  </div>${quizBar(un, it, reveal)}`;
  if (keep) app.querySelectorAll('.qsbody,.fbbody').forEach((e, k) => { if (keep[k] != null) e.scrollTop = keep[k]; });
  sess._lastI = sess.i;
  fitBar();
  if (!reveal && !sess.review) sess.ut = sess.ut || Date.now();
  if (sess._played === sess.i || DB.local.sound === false) return;
  if (it && /^l[1-4]$/.test(it.kind) && !reveal) { sess._played = sess.i; playUnit(it); }
  else if ((un.t === 'c' && !reveal) || (un.t === 'v' && un.sub === 'l' && !reveal)) { sess._played = sess.i; TTS.play([{ s: 'N', t: byId[un.q].w }]); }
  else if (it && it.kind === 'dict' && !reveal) { sess._played = sess.i; TTS.play([{ s: 'N', t: it.s }]); }
}
function fitBar() {
  const b = document.querySelector('.qbar');
  document.documentElement.style.setProperty('--qbar-h', (b ? b.offsetHeight : 0) + 'px');
}
function isOkQ(q, un) { const a = sess.ans[q]; if (a == null) return false; if (typeof a === 'object') return !!a.ok; return a === correctOf(q, un); }
function quizBar(un, it, reveal) {
  const total = sess.units.length, last = sess.i === total - 1;
  const answeredAll = sess.units.every(isDone);
  const next = (cls, label) => last ? `<button class="btn ${cls}" data-q="finish">${sess.review ? '닫기' : answeredAll ? '결과 보기' : '끝내기'}</button>` : `<button class="btn ${cls}" data-q="next">${label}</button>`;
  const prev = `<button class="btn sec narrow" data-q="prev" ${sess.i === 0 ? 'disabled' : ''} aria-label="이전">${IC.l}</button>`;
  const bar = (inner, cls = '') => `<div class="qbar ${cls}"><div class="in">${inner}</div></div>`;
  if (selfGraded(un) && !sess.review) {
    const c = un.t === 'c', a = sess.ans[un.q], shown = a != null || (c ? sess.flip === sess.i : sess.peek === sess.i);
    if (!shown) return bar(prev + (c ? '<button class="btn" data-q="flip">뜻 보기</button>' : '<button class="btn" data-q="peek">정답 보기</button>'));
    const pick = (ok, cls, label) => `<button class="btn ${cls}${a && !!a.ok === ok ? ' on' : ''}" data-q="${c ? 'c' : 'v'}${ok ? 'ok' : 'ng'}" ${a ? `aria-pressed="${!!a.ok === ok}"` : ''}>${label}</button>`;
    const fwd = a && !last ? `<button class="btn sec narrow fwd" data-q="next" aria-label="다음">${IC.r}</button>` : '';
    return `<div class="qbar"><p class="self">${a ? `전에 ${a.ok ? '맞았어요' : '틀렸어요'}를 골랐어요. 바꾸려면 다시 누르세요.` : '떠올린 뜻이 맞았나요?'}</p><div class="in">${prev}${pick(false, 'ng', '틀렸어요')}${pick(true, 'ok', '맞았어요')}${fwd}</div></div>`;
  }
  if (sess.review) return bar(prev + next('', '다음'), 'lined');
  if (!reveal) {
    if (un.t === 'v') {
      if (un.sub === 'r') return bar(prev + '<button class="btn sec" data-q="vgiveup">모르겠어요</button><button class="btn" data-q="vcheck">확인</button>');
    }
    if (it && it.kind === 'dict') return bar(`<button class="btn sec narrow" data-q="next" ${last ? 'disabled' : ''}>건너뛰기</button><button class="btn" data-q="dictCheck">확인</button>`);
    const qids = unitQids(un);
    if (qids.length === 1) { const s = (sess.sel || {})[qids[0]]; return bar(`<button class="btn sec narrow" data-q="next" ${last ? 'disabled' : ''}>건너뛰기</button><button class="btn" data-q="confirm" ${s == null ? 'disabled' : ''}>정답 확인</button>`); }
    return bar(prev + next('sec', '건너뛰기'), 'lined');
  }
  const qids = unitQids(un), okN = qids.filter(q => isOkQ(q, un)).length, allOk = okN === qids.length;
  const head = qids.length === 1 ? (allOk ? '맞았어요' : '틀렸어요') : `${qids.length}문제 중 ${okN}개 맞았어요`;
  const chip = it && it.kind === 'p5' ? `<span class="tag">${esc(it.c)}</span>` : '';
  const body = bandBody(un, it);
  return `<div class="qbar fb ${allOk ? 'r' : 'w'}" role="status"><div class="fbhead">${allOk ? IC.check : IC.x}<b>${head}</b>${chip}</div>${body ? `<div class="fbbody">${body}</div>` : ''}<div class="in">${prev}${next(allOk ? 'ok' : 'bad', '다음 문제')}</div></div>`;
}
function bandBody(un, it) {
  if (un.t === 'cf') return exCF(byId[un.q]);
  // 뜻 보고 쓰기 marked wrong: the learner can count it as right (for a spelling variant or a fitting word)
  if (un.t === 'v' && un.sub === 'r') { const a = sess.ans[un.q]; return a && !a.ok && a.v && !sess.review ? `<p class="muted">쓴 단어도 이 뜻으로 맞다면 맞은 걸로 바꿀 수 있어요.</p><button class="spk" data-q="vfix">맞은 걸로 바꾸기</button>` : ''; }
  if (!it) return '';
  if (it.kind === 'p5') return exP5(it);
  if (it.kind === 'l1' || it.kind === 'l2') return exL12(it);
  if (it.kind === 'dict') { const a = sess.ans[it.id]; return `<p class="en" style="font-size:17px">${esc(it.s)}</p>${a && !a.ok ? `<p class="muted">내가 쓴 답: ${esc((a.v || []).join(', ') || '(비움)')}</p>` : ''}`; }
  return '';
}
function optBtn(qid, i, text, ans, correct, reveal, extraCls = '') {
  let cls = 'o ' + extraCls;
  if (reveal) { if (i === correct) cls += ' ok'; else if (ans === i) cls += ' ng'; }
  else if (ans === i || (sess && sess.sel && sess.sel[qid] === i)) cls += ' sel';
  const mark = reveal && i === correct ? IC.check : reveal && ans === i ? IC.x : '';
  return `<button class="${cls}" data-ans="${esc(qid)}" data-i="${i}" ${reveal ? 'disabled' : ''} aria-pressed="${!reveal && (ans === i || (sess && sess.sel && sess.sel[qid] === i))}"><b>${LET[i]}</b><span>${text}</span>${mark}</button>`;
}
function head(ok) { return ok ? '<div class="h ok">맞았어요</div>' : '<div class="h ng">틀렸어요</div>'; }
const sayBtn = (t, label = '발음 듣기', cls = '') => `<button class="say ${cls}" data-say="${esc(t)}" aria-label="${label}">${IC.spk}</button>`;
function hl(ex, w) {
  const base = String(w).split(/[\/(]/)[0].trim().replace(/[.*+?^${}|[\]\\]/g, '').replace(/-/g, '[- ]?').replace(/\s+/g, '\\s+');
  if (!base) return esc(ex);
  const stem = base.length > 5 && !/\\s/.test(base) ? base.slice(0, Math.max(4, base.length - 2)) : base;
  try { const re = new RegExp('\\b(' + stem + '[a-z]*)', 'i'); return esc(ex).replace(re, '<b>$1</b>'); } catch (e) { return esc(ex); }
}
function vocabBack(it) {
  return `<div class="mean">${meanHTML(it.m)}</div>
    <div class="exs"><div class="exrow"><p>${hl(it.ex, it.w)}</p>${sayBtn(it.ex, '예문 듣기', 'sm')}</div><p class="ko">${esc(it.exk)}</p></div>
    ${it.col ? `<div class="note"><b>함께 쓰는 말</b><br><span class="en">${esc(it.col).replace(/ · /g, '<br>')}</span></div>` : ''}
    ${it.der ? `<div class="note"><b>관련어</b> ${esc(it.der)}</div>` : ''}${it.tip ? `<div class="note">${esc(it.tip)}</div>` : ''}`;
}
function vocabDetail(it) { return `<div class="wline">${wordEl(it.w)}${sayBtn(it.w)}</div><div class="wordhead"><span class="tag">${esc(posName(it.p))}</span></div>${vocabBack(it)}`; }
function rCard(un, reveal) {
  const it = byId[un.q], f = reveal || sess.flip === sess.i, a = sess.ans[un.q];
  const tag = reveal && a ? `<span class="tag ${a.ok ? 'acc' : ''}" style="${a.ok ? '' : 'background:var(--bad-soft);color:var(--bad)'}">${a.ok ? '맞았어요' : '틀렸어요'} 고름</span>` : '';
  return `<div class="wcard ${f ? 'open' : ''}" id="wcard" ${f ? '' : 'data-q="flip"'} role="button" tabindex="0" aria-expanded="${f}" aria-label="${f ? esc(it.w) : '눌러서 뜻 보기'}">
    <div class="wordhead"><span class="tag">${f ? esc(posName(it.p)) : '카드'}</span>${tag}</div>
    <div class="wline">${wordEl(it.w)}${sayBtn(it.w)}</div>
    ${f ? `<div class="flipin">${vocabBack(it)}</div>${sess.review ? '' : '<p class="swipehint"><span>왼쪽으로 밀면 틀렸어요</span><span>오른쪽으로 밀면 맞았어요</span></p>'}` : '<p class="tap">뜻을 떠올린 뒤 눌러서 확인<br><span>뒤집은 뒤 옆으로 밀어서 체크할 수 있어요</span></p>'}
  </div>`;
}
const NOAUTO = 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"';
function rVocab(un, reveal) {
  const it = byId[un.q], a = sess.ans[un.q];
  const memo = (sess.memo || {})[un.q] || '';
  if (un.sub === 'r') {
    const top = `<div class="wordhead"><span class="tag">뜻 보고 쓰기</span></div><div class="mean big">${meanHTML(it.m)}</div>`;
    const syn = sess.syn && sess.syn.i === sess.i ? sess.syn.v : '';
    if (!reveal) return top + (syn ? `<div class="note" style="margin:12px 0"><b>${esc(syn)}</b>도 이 뜻이 맞아요. 여기서 외울 단어는 다른 단어예요. 한 번 더 써 보세요.</div>` : `<p class="hint">이 뜻의 영어 단어를 써 보세요.</p>`) + `<input class="inp en" id="vin" ${NOAUTO} enterkeyhint="done" placeholder="영어로 쓰기" aria-label="영어 단어">`;
    const typed = a && a.v != null ? a.v : '';
    return top + `${typed ? `<p class="hint">내가 쓴 답: <span class="en ${a.ok ? '' : 'strike'}">${esc(typed)}</span></p>` : ''}<div class="reveal" style="margin-top:10px">${vocabDetail(it)}</div>`;
  }
  const peek = reveal || sess.peek === sess.i;
  const tag = `<div class="wordhead"><span class="tag">${peek ? esc(posName(it.p)) : SUBN[un.sub]}</span></div>`;
  const top = un.sub === 'm'
    ? `<div ${peek ? '' : 'data-q="peek" class="tapzone"'}>${tag}<div class="wline">${wordEl(it.w)}${sayBtn(it.w)}</div></div>`
    : `${tag}<div class="listen"><button class="playbtn" data-say="${esc(it.w)}" aria-label="다시 듣기">${IC.play}</button>${peek ? `${wordEl(it.w)}` : '<p class="hint">들리는 단어의 뜻을 떠올려요</p>'}</div>`;
  if (!peek) return top + `${un.sub === 'm' ? '<p class="hint">뜻을 떠올린 뒤 단어나 정답 보기를 누르세요.</p>' : ''}<input class="inp" id="vmemo" ${NOAUTO} enterkeyhint="done" placeholder="떠올린 뜻 적어 두기 (안 적어도 돼요)" value="${esc(memo)}" aria-label="떠올린 뜻">`;
  return top + `<div class="reveal">${memo ? `<p class="hint" style="margin-top:14px">내가 적은 뜻: ${esc(memo)}</p>` : ''}${vocabBack(it)}</div>`;
}
const vnorm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[’`]/g, "'").replace(/[^a-z'\s-]/g, ' ').replace(/[-\s]+/g, ' ').trim();
function vocabCorrect(it, typed) {
  const t = vnorm(typed); if (!t) return false;
  const forms = String(it.w).split(/[\/,]/).map(vnorm).filter(Boolean);
  return forms.some(f => f === t || f.replace(/^be /, '') === t || f.replace(/ sb| sth| someone| something/g, '') === t);
}
// Another word from the list whose meaning shares a sense with this one (submit / hand in, approve / authorize).
const senses = m => String(m || '').replace(/\(.*?\)|\[.*?\]/g, '').split(/[,;·\/]/).map(x => x.trim()).filter(Boolean);
function sameMeaningWord(it, typed) {
  const mine = senses(it.m);
  return D.vocab.find(o => o !== it && vocabCorrect(o, typed) && senses(o.m).some(x => mine.includes(x))) || null;
}
function vocabCheck(giveup) {
  const un = sess.units[sess.i], it = byId[un.q];
  if (sess.ans[un.q] != null) return;
  const v = giveup ? '' : ($('#vin') ? $('#vin').value.trim() : '');
  if (!giveup && !v) return toast('영어 단어를 써 주세요. 모르면 "모르겠어요"를 눌러요.');
  const ok = !giveup && vocabCorrect(it, v);
  // a word with the same meaning is right too, but it's not the one being learned: ask once more, record nothing
  if (!giveup && !ok && sameMeaningWord(it, v)) { sess.syn = { i: sess.i, v }; return render(); }
  sess.syn = null;
  sess.ans[un.q] = { v, ok };
  const e = { k: 'a', q: un.q, m: sess.m, ok: ok ? 1 : 0, s: Math.round((Date.now() - sess.ut) / 1000) };
  addEv(e); (sess.evOf = sess.evOf || {})[un.q] = e.i;
  DB.run = sess; saveRun();
  if (ok && !sess.review) { toast('맞았어요'); sess.lock = Date.now() + MARK_LOCK; return sess.i >= sess.units.length - 1 ? finish() : moveTo(sess.i + 1); }
  render();
}
function exCF(it) { const p = it.pair; return `<p>${esc(it.q.k)}</p><p><span class="lbl">구별법</span>${esc(p.tip)}</p>`; }
function rCF(un, reveal) {
  const it = byId[un.q], p = it.pair, ans = sess.ans[un.q], correct = it.q.ans === 'a' ? 0 : 1;
  const s = esc(it.q.s).replace('-------', reveal ? `<span class="blank fill">${esc(correct ? p.b : p.a)}</span>` : '<span class="blank" aria-label="빈칸">&nbsp;</span>');
  return `<div class="wordhead"><span class="tag">헷갈리는 단어</span></div><div class="q">${s}</div>
  ${[p.a, p.b].map((w, i) => optBtn(un.q, i, esc(w) + (reveal ? ` <span class="muted">${esc(i ? p.bm : p.am)}</span>` : ''), ans, correct, reveal)).join('')}
  ${reveal && sess.review ? `<div class="ex">${ans != null ? head(ans === correct) : ''}${exCF(it)}</div>` : ''}`;
}
function exP5(it) {
  const ans = sess.ans[it.id];
  return `${ans != null && ans !== it.a ? `<p><b>정답 <span class="en">${LET[it.a]}. ${esc(it.o[it.a])}</span></b></p>` : ''}<p><span class="lbl">단서</span>${esc(it.clue)}</p><p>${esc(it.why)}</p>
  <details class="more"><summary>해석과 다른 보기 ${IC.r}</summary><p class="muted">${esc(it.k)}</p><div class="nos">${it.no.map((n, i) => n ? `<div><b>${esc(it.o[i])}</b>${esc(n)}</div>` : '').join('')}</div>${timeNote(it.id)}</details>`;
}
function rP5(it, reveal) {
  const ans = sess.ans[it.id];
  const s = esc(it.q).replace('-------', reveal ? `<span class="blank fill">${esc(it.o[it.a])}</span>` : '<span class="blank" aria-label="빈칸">&nbsp;</span>');
  const hidden = !reveal && DB.local.hideOpts && !(sess.open || {})[it.id];
  return `<div class="wordhead"><span class="tag">Part 5</span>${reveal ? `<span class="tag acc">${esc(it.c)}</span>` : ''}</div><div class="q">${s}</div>
  ${hidden ? `<div class="hidden-opts">보기를 가렸어요. 빈칸에 들어갈 말을 먼저 떠올려 보세요.<button class="btn sec" data-q="openOpts">보기 열기</button></div>` : it.o.map((o, i) => optBtn(it.id, i, esc(o), ans, it.a, reveal)).join('')}
  ${reveal && sess.review ? `<div class="ex">${ans != null ? head(ans === it.a) : ''}${exP5(it)}</div>` : ''}`;
}
function timeNote(qid) { const s = sess.sec[qid]; return s != null ? `<p class="muted">걸린 시간 ${s}초${s > 30 ? ', 목표는 20초 안이에요' : ''}</p>` : ''; }
function passageHTML(text, fill) {
  let h = esc(text);
  h = h.replace(/\n\n---\n\n/g, '<hr>');
  if (fill) h = h.replace(/\{\{(\d)\}\}/g, (m, n) => fill(+n));
  return h;
}
function sentenceHTML(it, evs) {
  const ul = (sess.ul || {})[it.id] || {};
  let n = 0;
  return it.text.split(/\n\n---\n\n/).map(part => part.split(/(\n+)/).map(chunk => {
    if (/^\n+$/.test(chunk) || !chunk) return chunk;
    return chunk.split(/(?<=[.!?]["\u201d']?(?: \[\d\])?)\s+(?=[A-Z"\u201c(\[])/).map(t => {
      const k = n++, ev = evs.some(e => e && (t.includes(e) || e.includes(t.trim())) && t.trim().length > 3);
      return `<span class="sn ${ul[k] ? 'ul' : ''} ${ev ? 'ev' : ''}" data-ul="${k}">${esc(t)}</span>`;
    }).join(' ');
  }).join('')).join('<hr>');
}
function qSide(it, qh, nq) {
  const nd = Array.from({ length: nq }, (_, j) => sess.ans[it.id + '#' + (j + 1)]).filter(a => a != null).length;
  return `<div class="qside ${sess.sheetOpen ? 'open' : ''}"><button class="grab" data-q="sheet" aria-expanded="${!!sess.sheetOpen}"><i></i><span>문제 ${nq}개${nd ? `, ${nd}개 답함` : ''}. ${sess.sheetOpen ? '눌러서 접기' : '눌러서 펼치기'}</span></button><div class="qsbody">${qh}</div></div>`;
}
function rP6(it, reveal) {
  const qs = it.qs;
  const fill = n => { const q = qs[n - 1], qid = it.id + '#' + n, a = sess.ans[qid]; const r = reveal || a != null; const txt = r ? (q.c === '문장 넣기' ? '[' + n + '] ' + esc(q.o[q.a]) : esc(q.o[q.a])) : a != null ? esc(q.o[a]) : `&nbsp;(${n})&nbsp;`; return `<span class="blank ${r ? 'fill' : ''}">${txt}</span>`; };
  const qh = qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">빈칸 (${j + 1})${r ? ' · ' + esc(q.c) : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}
    ${r ? `<div class="ex ${a === q.a ? 'r' : 'w'}">${head(a === q.a)}<p>${esc(q.why)}</p><div class="nos">${q.no.map((n, i) => n ? `<div><b>${LET[i]}</b>${esc(n)}</div>` : '').join('')}</div></div>` : ''}`;
  }).join('');
  return `<div class="split"><div class="passage"><div class="ptype"><span>Part 6 · ${esc(it.type)}${it.title ? ' · ' + esc(it.title) : ''}</span></div>${passageHTML(it.text, fill)}${reveal ? `<hr><div class="tr">${esc(it.k)}</div>` : ''}</div>${qSide(it, qh, qs.length)}</div>`;
}
function rP7(it, reveal) {
  const evs = it.qs.map((q, j) => (reveal || sess.ans[it.id + '#' + (j + 1)] != null) ? q.ev : null).filter(Boolean);
  const qh = it.qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}${r ? `<br><span class="muted">${esc(q.qk)}</span>` : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}
    ${r ? `<div class="ex ${a === q.a ? 'r' : 'w'}">${head(a === q.a)}<p>${esc(q.why)}</p>${q.ev ? '<p class="muted">근거 문장은 지문에 표시했어요.</p>' : ''}</div>` : ''}`;
  }).join('');
  return `<div class="split"><div class="passage"><div class="ptype"><span>Part 7 · ${esc(it.type)}${it.title ? ' · ' + esc(it.title) : ''}</span><span class="h">문장을 누르면 밑줄</span></div>${sentenceHTML(it, evs)}${reveal ? `<hr><div class="tr">${esc(it.k)}</div>` : ''}</div>${qSide(it, qh, it.qs.length)}</div>`;
}
function linesFor(it) {
  if (it.kind === 'l1') return it.st.map((s, i) => ({ s: 'N', t: `${LET[i]}. ${s}`, gap: 700 }));
  // the question's id picks who asks, so replaying it keeps the same voices
  if (it.kind === 'l2') { const a = parseInt(hash(it.id), 36) % 2 ? 'W' : 'M', b = a === 'W' ? 'M' : 'W'; return [{ s: a, t: it.q, gap: 900 }, ...it.r.map((r, i) => ({ s: b, t: `${LET[i]}. ${r}`, gap: 600 }))]; }
  return it.lines.map(l => ({ s: l.s, t: l.t, gap: 400 }));
}
function playUnit(it) {
  if (!TTS.ok || DB.local.ttsOk === false) return Promise.resolve(false);
  const st = $('#playst'); if (st) st.textContent = '듣는 중';
  return TTS.play(linesFor(it)).then(r => { const s = $('#playst'); if (s) s.textContent = r ? '다 들었어요' : ''; return r; });
}
function player(title) { return `<div class="player"><button class="playbtn" data-play="1" aria-label="듣기">${IC.play}</button><div class="ps"><b>${title}</b><span id="playst">${DB.local.sound === false ? '재생 버튼을 눌러 들어요' : ''}</span></div><button class="spk" data-play="1">${IC.replay}다시</button></div>`; }
function tableHTML(t) {
  if (!t) return '';
  const rows = t.split('\n').map(r => r.split('|').map(c => c.trim()));
  return `<table class="tbl"><tr>${rows[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
}
function scriptHTML(it) {
  if (it.kind === 'l1') return `<div class="script">${it.st.map((s, i) => `<div><b>${LET[i]}</b>${esc(s)}<span class="muted">${esc(it.sk[i])}</span></div>`).join('')}</div>`;
  if (it.kind === 'l2') return `<div class="script"><div><b>Q</b>${esc(it.q)}<span class="muted">${esc(it.k)}</span></div>${it.r.map((s, i) => `<div><b>${LET[i]}</b>${esc(s)}<span class="muted">${esc(it.rk[i])}</span></div>`).join('')}</div>`;
  const ks = (it.k || '').split('\n');
  return `<div class="script">${it.lines.map((l, i) => `<div>${l.s === 'N' ? '' : `<b>${esc(l.s[0])}</b>`}${esc(l.t)}${ks[i] ? `<span class="muted">${esc(ks[i])}</span>` : ''}</div>`).join('')}</div>`;
}
const noVoice = () => !TTS.ok || DB.local.ttsOk === false;
function exL12(it) { return `<p>${esc(it.why)}</p>${it.no ? `<div class="nos">${it.no.map((n, i) => n ? `<div><b>${LET[i]}</b>${esc(n)}</div>` : '').join('')}</div>` : ''}<details class="more"><summary>대본 ${IC.r}</summary>${scriptHTML(it)}</details>`; }
function rL12(it, reveal) {
  const ans = sess.ans[it.id];
  const opts = it.kind === 'l1' ? it.st : it.r;
  const showTx = reveal || DB.st.showOpts || noVoice();
  const top = it.kind === 'l1' ? `<div class="scene"><small>사진 대신 장면 설명</small>${esc(it.scene)}</div>` : (noVoice() ? `<div class="q">${esc(it.q)}</div>` : '');
  return `<div class="wordhead"><span class="tag">${it.kind === 'l1' ? 'Part 1 사진 묘사' : 'Part 2 질문과 응답'}</span></div>${top}
  ${player(it.kind === 'l1' ? '네 문장을 듣고 맞는 것을 골라요' : '질문을 듣고 알맞은 대답을 골라요')}
  ${opts.map((o, i) => optBtn(it.id, i, showTx ? esc(o) : '<span class="muted">듣고 고르기</span>', ans, it.a, reveal)).join('')}
  ${reveal && sess.review ? `<div class="ex">${ans != null ? head(ans === it.a) : ''}${exL12(it)}</div>` : ''}`;
}
function rL34(it, reveal) {
  const qh = it.qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}${r ? `<br><span class="muted">${esc(q.qk)}</span>` : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}${r ? `<div class="ex ${a === q.a ? 'r' : 'w'}">${head(a === q.a)}<p>${esc(q.why)}</p></div>` : ''}`;
  }).join('');
  const all = reveal || it.qs.every((q, j) => sess.ans[it.id + '#' + (j + 1)] != null);
  return `<div class="wordhead"><span class="tag">${it.kind === 'l3' ? 'Part 3 대화' : 'Part 4 담화'}</span>${it.title && all ? `<span class="tag acc">${esc(it.title)}</span>` : ''}</div>
  ${player(it.kind === 'l3' ? '대화를 듣고 문제를 풀어요' : '담화를 듣고 문제를 풀어요')}
  ${tableHTML(it.table)}${noVoice() && !all ? scriptHTML(it).replace(/<span class="muted">.*?<\/span>/g, '') : ''}${qh}${all ? `<div class="sec-t">대본</div>${scriptHTML(it)}` : ''}`;
}
function rDict(it, reveal) {
  const w = it.s.split(/\s+/);
  const a = sess.ans[it.id];
  const inputs = w.map((x, i) => {
    if (!it.gaps.includes(i)) return esc(x);
    const k = it.gaps.indexOf(i), m = x.match(/^([^A-Za-z']*)([A-Za-z'-]+)([^A-Za-z']*)$/) || ['', '', x, ''];
    if (reveal) { const got = a && a.v ? a.v[k] : ''; const ok = norm(got) === norm(m[2]); return `${esc(m[1])}<b style="color:${ok ? 'var(--acc-ink)' : 'var(--bad)'}">${esc(m[2])}</b>${!ok && got ? ` <s class="muted">${esc(got)}</s>` : ''}${esc(m[3])}`; }
    return `${esc(m[1])}<input class="gap" style="width:${Math.max(5, m[2].length + 2)}ch" data-gap="${k}" ${NOAUTO} enterkeyhint="done" aria-label="빈칸 ${k + 1}">${esc(m[3])}`;
  }).join(' ');
  return `<div class="wordhead"><span class="tag">받아쓰기</span></div><p class="hint" style="margin-top:12px">들린 단어를 빈칸에 써요.</p>
  <div class="row" style="margin:14px 0"><button class="spk" data-say="${esc(it.s)}">${IC.play}다시 듣기</button><button class="spk" data-slow="${esc(it.s)}">천천히</button></div>
  <div class="q dict">${inputs}</div>
  ${reveal && sess.review ? `<div class="ex">${a ? head(a.ok) : ''}<p>${esc(it.s)}</p></div>` : ''}`;
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z']/g, '');

/* ---------------- answering ---------------- */
function correctOf(qid, un) {
  if (un && un.t === 'v') return -1;
  const it = byId[qid];
  if (it && it.kind === 'cf') return it.q.ans === 'a' ? 0 : 1;
  if (it && (it.kind === 'p5' || it.kind === 'l1' || it.kind === 'l2')) return it.a;
  const info = Q[qid]; const u = byId[info.unit]; const j = +qid.split('#')[1] - 1; return u.qs[j].a;
}
function answer(qid, i) {
  if (sess.ans[qid] != null || sess.review) return;
  const un = sess.units[sess.i];
  if (sess.mock) { sess.ans[qid] = i; DB.run = sess; saveRun(); render(); return; }
  const ok = i === correctOf(qid, un);
  sess.ans[qid] = i;
  const secs = Math.round((Date.now() - (sess.ut || Date.now())) / 1000);
  sess.sec[qid] = secs;
  addEv({ k: 'a', q: qid, m: sess.m, ok: ok ? 1 : 0, s: secs });
  if (isDone(un)) TTS.stop();
  DB.run = sess; saveRun();
  render();
}
function pick(qid, i) {
  if (sess.review || sess.ans[qid] != null) return;
  const un = sess.units[sess.i];
  if (!sess.mock && un.t !== 'v' && unitQids(un).length === 1) { sess.sel = sess.sel || {}; sess.sel[qid] = i; return render(); }
  answer(qid, i);
}
function dictCheck() {
  const un = sess.units[sess.i], it = byId[un.q];
  const vals = [...document.querySelectorAll('[data-gap]')].sort((a, b) => a.dataset.gap - b.dataset.gap).map(x => x.value.trim());
  const words = it.gaps.map(g => (it.s.split(/\s+/)[g].match(/[A-Za-z'-]+/) || [''])[0]);
  const ok = words.every((w, k) => norm(w) === norm(vals[k]));
  sess.ans[it.id] = { v: vals, ok };
  addEv({ k: 'a', q: it.id, m: sess.m, ok: ok ? 1 : 0 });
  DB.run = sess; saveRun(); render();
}
function moveTo(i) {
  TTS.stop(); sess.i = Math.max(0, Math.min(sess.units.length - 1, i)); sess.ut = Date.now(); sess._played = null; sess.peek = null; sess.flip = null; sess.sheetOpen = false;
  DB.run = sess; saveRun();
  saveSetState();
  window.scrollTo(0, 0); render();
}
function finish() {
  TTS.stop();
  if (sess.review) { sess = null; render(); return; }
  commitPending();
  { const k = setKey(sess); if (k && DB.local.setState && DB.local.setState[k]) { delete DB.local.setState[k]; markPl('s:' + k); persist(); } }
  const qids = sess.units.flatMap(unitQids);
  const answered = qids.filter(q => sess.ans[q] != null);
  const isOk = q => { const a = sess.ans[q]; if (a && typeof a === 'object') return a.ok; const un = sess.units.find(u => unitQids(u).includes(q)); return a === correctOf(q, un); };
  const w = answered.filter(q => !isOk(q));
  const ok = answered.length - w.length;
  if (answered.length) { const e = { k: 'r', m: sess.m, l: sess.label, ok, tot: answered.length, sk: qids.length - answered.length, w }; if (sess.resEv) e.fix = sess.resEv; addEv(e); sess.resEv = e.i; }
  sess.result = { ok, tot: answered.length, sk: qids.length - answered.length, w };
  dropRunKey(sess.rkey);
  DB.run = null; saveRun(); render(); if (code()) sync();
}
function renderResult() {
  const r = sess.result;
  const pct = r.tot ? Math.round(r.ok / r.tot * 100) : 0;
  const wrongs = r.w.slice(0, 30).map(q => { const it = byId[q]; return it && it.kind === 'v' ? `<div class="wrow"><span class="en">${esc(it.w)}</span> <span class="muted">${esc(it.m)}</span></div>` : `<div class="wrow">${esc(shortQ(q))}</div>`; }).join('');
  const words = sess.cards || view.tab === 'words';
  return `<div class="qz"><div class="qtop"><button class="iconbtn" data-q="${words ? 'wordsHome' : 'home'}" aria-label="닫기">${IC.x}</button></div>
  <div class="res"><div class="big">${r.ok}<small> / ${r.tot}</small></div><div class="cap">${esc(sess.label)}</div><div class="sub">${pct}% 맞혔어요${r.sk ? `. 건너뛴 ${r.sk}문항은 기록에 안 넣었어요` : ''}${r.w.length && sess.units.some(u => u.t === 'v' || u.t === 'c') ? '. 틀린 단어는 내일 다시 나와요' : ''}</div></div>
  ${r.tot ? `<div class="split2" aria-hidden="true"><i style="flex:${r.ok || 0.001}"></i><em style="flex:${r.w.length || 0.001}"></em></div><div class="legend"><span>맞음 ${r.ok}</span><span>틀림 ${r.w.length}</span></div>` : ''}
  ${r.w.length ? `<div class="sec-t">틀린 문제 ${r.w.length}개</div>${wrongs}` : r.tot ? '<p class="muted" style="text-align:center;margin-top:20px">전부 맞았어요.</p>' : ''}
  <div class="stack">${r.w.length && !sess.cards ? '<button class="btn sec" data-q="reviewAll">해설 다시 보기</button>' : ''}${sess.units.every(selfGraded) && !sess.review ? '<button class="btn sec" data-q="backLast">마지막 단어 다시 고르기</button>' : ''}${words ? '<button class="btn sec" data-q="wordsHome">단어 목록으로</button>' : ''}</div></div>
  <div class="qbar lined"><div class="in">${r.w.length ? `<button class="btn" data-q="retryWrong">틀린 ${r.w.length}개만 다시</button>` : `<button class="btn" data-q="${words ? 'wordsHome' : 'home'}">${words ? '단어 목록으로' : '오늘로 돌아가기'}</button>`}</div></div>`;
}
function shortQ(q) {
  const it = byId[q];
  if (it && it.kind === 'v') return `${it.w} · ${it.m}`;
  if (it && it.kind === 'cf') return `${it.pair.a} / ${it.pair.b}`;
  if (it && it.kind === 'p5') return it.q;
  if (it && it.kind === 'l1') return 'Part 1 · ' + it.st[it.a];
  if (it && it.kind === 'l2') return 'Part 2 · ' + it.q;
  if (it && it.kind === 'dict') return it.s;
  const info = Q[q]; if (!info) return q;
  const u = byId[info.unit], j = +q.split('#')[1] - 1;
  return `${info.part} · ${u.qs[j].q || '빈칸 (' + (j + 1) + ')'}`;
}

/* ---------------- mock test ---------------- */
function startMock(k) {
  const m = D['m' + k];
  const lc = [...m.p1, ...m.p2, ...m.p3, ...m.p4].map(u => ({ t: 'u', q: u.id }));
  const rc = [...m.p5, ...m.p6, ...m.p7].map(u => ({ t: 'u', q: u.id }));
  startSession({ m: 'm' + k, rkey: 'm' + k, label: `모의고사 ${k}회`, units: [...lc, ...rc], mock: true, lcN: lc.length, phase: 'lc', i: 0 });
  sess.lcStart = Date.now();
  mockLC();
}
let mockTimer = null;
function mockLC() {
  clearTimeout(mockTimer);
  if (!sess || !sess.mock || sess.phase !== 'lc') return;
  const un = sess.units[sess.i], it = byId[un.q];
  render();
  const wait = it.kind === 'l1' || it.kind === 'l2' ? 6000 : 9000 * it.qs.length;
  const idx = sess.i;
  const after = () => { if (!sess || sess.i !== idx || sess.phase !== 'lc') return; sess.lcWait = Date.now() + wait; render(); mockTimer = setTimeout(() => { if (sess && sess.i === idx && sess.phase === 'lc') mockNextLC(); }, wait); };
  if (noVoice()) { sess.lcWait = Date.now() + wait + (it.kind === 'l3' || it.kind === 'l4' ? 30000 : 8000); render(); mockTimer = setTimeout(() => { if (sess && sess.i === idx) mockNextLC(); }, sess.lcWait - Date.now()); return; }
  sess.lcWait = null;
  TTS.play(linesFor(it)).then(okk => { if (okk) after(); });
}
function mockNextLC() {
  TTS.stop(); clearTimeout(mockTimer);
  if (sess.i + 1 >= sess.lcN) { sess.phase = 'rc'; sess.i = sess.lcN; sess.rcEnd = Date.now() + 75 * 60000; DB.run = sess; saveRun(); render(); return; }
  sess.i++; DB.run = sess; saveRun(); mockLC();
}
function renderMock() {
  const app = $('#app');
  const un = sess.units[sess.i], it = byId[un.q];
  const inLC = sess.phase === 'lc';
  let body = '';
  const qbtns = (qid, opts, showTx) => opts.map((o, i) => optBtn(qid, i, showTx ? esc(o) : '', sess.ans[qid], -1, false)).join('');
  if (it.kind === 'l1') body = `<div class="scene"><small>사진 대신 장면 설명</small>${esc(it.scene)}</div>${qbtns(it.id, it.st, noVoice())}`;
  else if (it.kind === 'l2') body = `${noVoice() ? `<div class="q">${esc(it.q)}</div>` : '<div class="t">질문과 대답을 듣고 골라요</div>'}${qbtns(it.id, it.r, noVoice())}`;
  else if (it.kind === 'l3' || it.kind === 'l4') body = `${tableHTML(it.table)}${noVoice() ? scriptHTML(it).replace(/<br><span class="muted">.*?<\/span>/g, '') : ''}${it.qs.map((q, j) => `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}</div>${qbtns(it.id + '#' + (j + 1), q.o, true)}`).join('')}`;
  else if (it.kind === 'p5') body = `<div class="q">${esc(it.q).replace('-------', '<span class="blank">&nbsp;</span>')}</div>${qbtns(it.id, it.o, true)}`;
  else if (it.kind === 'p6') body = `<div class="split"><div class="passage">${passageHTML(it.text, n => `<span class="blank">&nbsp;(${n})&nbsp;</span>`)}</div>${qSide(it, it.qs.map((q, j) => `<div class="qn">빈칸 (${j + 1})</div>${qbtns(it.id + '#' + (j + 1), q.o, true)}`).join(''), it.qs.length)}</div>`;
  else if (it.kind === 'p7') body = `<div class="split"><div class="passage">${sentenceHTML(it, [])}</div>${qSide(it, it.qs.map((q, j) => `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}</div>${qbtns(it.id + '#' + (j + 1), q.o, true)}`).join(''), it.qs.length)}</div>`;
  const qnum = sess.units.slice(0, sess.i).reduce((n, u) => n + unitQids(u).length, 0) + 1;
  const nq = unitQids(un).length;
  const partName = { l1: 'Part 1', l2: 'Part 2', l3: 'Part 3', l4: 'Part 4', p5: 'Part 5', p6: 'Part 6', p7: 'Part 7' }[it.kind];
  const rcUnits = sess.units.slice(sess.lcN);
  const nav = !inLC ? `<details class="nav"><summary>문제 목록 · ${sess.units.slice(sess.lcN).flatMap(unitQids).filter(q => sess.ans[q] != null).length}/100 답함</summary><div class="navgrid">${rcUnits.map((u, k) => { const idx = sess.lcN + k; const qs = unitQids(u); const done = qs.every(q => sess.ans[q] != null); return `<button class="${done ? 'a' : ''} ${idx === sess.i ? 'cur' : ''}" data-mj="${idx}">${sess.units.slice(0, idx).reduce((n, x) => n + unitQids(x).length, 0) + 1}</button>`; }).join('')}</div></details>` : '';
  app.innerHTML = `<div class="qz ${it.kind === 'p6' || it.kind === 'p7' ? 'wide' : ''}">
    <div class="qtop"><button class="iconbtn" data-q="mquit" aria-label="그만두기">${IC.x}</button><div class="pbar" role="progressbar" aria-label="진행" aria-valuenow="${qnum - 1}" aria-valuemin="0" aria-valuemax="200"><i style="width:${(qnum - 1) / 200 * 100}%"></i></div><span class="clk" id="clk"></span></div>
    <div class="qlabel">${esc(sess.label)}, ${inLC ? '듣기' : '읽기'} ${partName}, ${qnum}${nq > 1 ? '~' + (qnum + nq - 1) : ''}번</div>
    ${inLC ? `<div class="player"><span class="playbtn" aria-hidden="true">${IC.play}</span><div class="ps"><b id="lcst">${sess.lcWait ? '답할 시간이에요' : '듣는 중'}</b>다시 듣기 없이 이어서 나와요</div></div>` : nav}
    ${body}
  </div>
  <div class="qbar lined"><div class="in">${inLC ? `<button class="btn" data-q="mnext">다음 문제로</button>` : `<button class="btn sec narrow" data-q="mprev" ${sess.i <= sess.lcN ? 'disabled' : ''} aria-label="이전">${IC.l}</button>${sess.i < sess.units.length - 1 ? '<button class="btn" data-q="mfwd">다음</button>' : ''}<button class="btn sec narrow" data-q="msubmit">제출</button>`}</div></div>`;
  fitBar();
  const tick = () => {
    const c = $('#clk'); if (!c || !sess) return;
    if (inLC) { if (sess.lcWait) { const s = Math.max(0, Math.ceil((sess.lcWait - Date.now()) / 1000)); c.textContent = s + '초'; } else c.textContent = ''; }
    else { const s = Math.max(0, Math.round((sess.paused ? sess.rcLeft : sess.rcEnd - Date.now()) / 1000)); c.textContent = `${Math.floor(s / 60)}:${pad2(s % 60)}`; c.style.color = s < 300 ? 'var(--bad)' : ''; if (s <= 0 && !sess.paused) { clearInterval(clockT); mockSubmit(true); } }
  };
  tick(); clockT = setInterval(tick, 1000);
}
function mockSubmit(timeUp) {
  TTS.stop(); clearTimeout(mockTimer); clearInterval(clockT);
  const qids = sess.units.flatMap(unitQids);
  const lcQ = sess.units.slice(0, sess.lcN).flatMap(unitQids);
  const now = Date.now();
  let ok = 0, lc = 0, rc = 0; const w = []; const parts = {};
  qids.forEach((q, n) => {
    const a = sess.ans[q]; const c = correctOf(q); const good = a === c;
    const pn = Q[q].part; parts[pn] = parts[pn] || { ok: 0, n: 0 }; parts[pn].n++;
    if (good) { ok++; parts[pn].ok++; if (lcQ.includes(q)) lc++; else rc++; } else w.push(q);
    if (a != null) addEvQuiet({ k: 'a', q, m: sess.m, ok: good ? 1 : 0, t: now + n });
  });
  const r = { k: 'r', m: sess.m, l: sess.label, ok, tot: 200, sk: qids.filter(q => sess.ans[q] == null).length, w, lc, rc, parts, ans: sess.ans, t: now + qids.length + 1 };
  addEv(r);
  dropRunKey(sess.rkey); DB.run = null; saveRun();
  sess.mock = true; sess.review = false;
  sess.result = null;
  const label = sess.label;
  sess = null;
  view.tab = 'mock'; view.screen = 'mockResult'; view.opts = { rid: r.i, timeUp };
  render();
}
// Leaving a mock test (나가기, back, closing or hiding the app) keeps its answers and place.
// Listening starts the stopped question's audio again; reading keeps the time that was left.
const MOCK_PAUSE_Q = '모의고사를 멈출까요? 푼 답과 남은 시간은 저장돼서 나중에 이어서 풀 수 있어요.';
// Estimated TOEIC score. ETS publishes no conversion table (each test form is equated on its own) and gives the
// measurement error as about 25 points per section, so this is a range: the middle follows a widely shared
// unofficial table (number right -> section score, the same for listening and reading), widened by 25 each way.
const EST_PTS = [[0, 5], [20, 65], [30, 110], [40, 155], [50, 205], [60, 255], [70, 310], [75, 340], [80, 370], [85, 400], [90, 430], [95, 465], [100, 495]];
// Two reviewers judged this app's mock tests easier than the real test (listening by about 30~60 points, reading
// by about 30~80), so from 1.3.0 the middle is moved down by 45 for listening (the middle) and 60 for
// reading, and the low end of the range decides the 700 goal. Stored results keep their counts; only this
// reading of them changed.
const EST_SHIFT = { lc: 45, rc: 60 };
function estSection(n, shift = 0) {
  n = Math.max(0, Math.min(100, n || 0));
  let c = 495; for (let j = 1; j < EST_PTS.length; j++) { const [x0, y0] = EST_PTS[j - 1], [x1, y1] = EST_PTS[j]; if (n <= x1) { c = y0 + (y1 - y0) * (n - x0) / (x1 - x0); break; } }
  c -= shift;
  const r5 = x => Math.round(Math.max(5, Math.min(495, x)) / 5) * 5;
  return { lo: r5(c - 25), hi: r5(c + 25) };
}
function estScore(r) { const l = estSection(r.lc, EST_SHIFT.lc), q = estSection(r.rc, EST_SHIFT.rc); return { l, r: q, lo: l.lo + q.lo, hi: l.hi + q.hi }; }
// The goal counts as met only when the low end of the range reaches 700, so a good day doesn't read as safe.
const GOAL = 700;
function goalLine(e) {
  if (e.lo >= GOAL) return `범위의 낮은 쪽도 ${GOAL}점을 넘어서 목표를 채운 걸로 봐요.`;
  const more = `낮은 쪽이 ${GOAL}점이 되려면 약 ${GOAL - e.lo}점 더 필요해요.`;
  if (e.hi >= GOAL) return `${GOAL}점에 걸쳐 있어요. ${more}`;
  return `${GOAL}점보다 아래예요. ${more}${e.lo >= 600 ? ' 필요한 600점은 넘는 범위예요.' : ''}`;
}
function mockRun(k) { const r = DB.runs['m' + k]; return r && r.mock && Array.isArray(r.units) && r.units.length && !r.result ? r : null; }
function mockWhere(r) {
  const n = Object.keys(r.ans || {}).length;
  if (r.phase === 'rc') { const m = Math.max(0, Math.round((r.rcLeft != null ? r.rcLeft : 75 * 60000) / 60000)); return `${n} / 200 답함, 읽기 남은 시간 ${m}분`; }
  const q = r.units.slice(0, r.i || 0).reduce((t, u) => t + unitQids(u).length, 0) + 1;
  return `${n} / 200 답함, 듣기 ${q}번부터`;
}
function mockPause() {
  if (!sess || !sess.mock || sess.review || sess.result) return;
  TTS.stop(); clearTimeout(mockTimer); clearInterval(clockT);
  if (sess.phase === 'rc' && sess.rcEnd && !sess.paused) sess.rcLeft = Math.max(0, sess.rcEnd - Date.now());
  sess.paused = true; sess.lcWait = null;
  DB.run = sess; saveRun();
}
function mockWake() {
  if (!sess || !sess.mock || !sess.paused || sess.review || sess.result || document.visibilityState === 'hidden') return;
  sess.paused = false;
  if (sess.phase === 'rc') { sess.rcEnd = Date.now() + (sess.rcLeft != null ? sess.rcLeft : 75 * 60000); DB.run = sess; saveRun(); render(); }
  else mockLC();
}
function openMockRun(r) {
  TTS.stop(); clearTimeout(mockTimer);
  sess = r; sess.paused = true; sess.lcWait = null; sess.ut = Date.now();
  if (sess.phase === 'rc' && sess.rcLeft == null) sess.rcLeft = 75 * 60000;
  DB.run = sess; saveRun(); window.scrollTo(0, 0);
  mockWake();
  if (sess && sess.paused) render();
}
function addEvQuiet(e) { e.i = uid(); if (evIds.has(e.i)) return; DB.ev.push(e); evIds.add(e.i); DB.pend.add(e.i); }
SCREENS.mockResult = function () {
  const r = DB.ev.find(e => e.i === view.opts.rid); if (!r) return '';
  const order = ['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7'];
  return `${hdBack('mock', '모의고사')}
  ${view.opts.timeUp ? '<div class="note warn">75분이 지나서 자동으로 제출했어요.</div>' : ''}
  <div class="res"><div class="big">${r.ok}<small> / 200</small></div><div class="cap">${esc(r.l)}</div><div class="sub">듣기 ${r.lc}/100, 읽기 ${r.rc}/100</div></div>
  ${(() => { const e = estScore(r); return `<div class="sec-t">예상 점수</div><div class="li"><span class="tx"><b>${e.lo}~${e.hi}점</b><small>듣기 ${e.l.lo}~${e.l.hi}, 읽기 ${e.r.lo}~${e.r.hi}</small></span></div><p class="muted" style="margin:10px 0 4px">${goalLine(e)}</p><p class="muted" style="margin-bottom:6px">공식 환산표는 공개되지 않아서, 여러 곳에 도는 비공식 환산표와 ETS가 밝힌 오차(영역마다 약 25점)로 잡은 추정이에요. 이 앱 모의고사는 실제 시험보다 쉬운 편이라 듣기는 45점, 읽기는 60점 낮춰 잡았어요. 새로 만든 연습 문제라 실제 점수와 다를 수 있어요.</p>`; })()}
  <div class="sec-t">파트별</div>${order.filter(p => r.parts[p]).map(p => { const x = r.parts[p]; return `<div class="wkrow"><span>${p}</span><div class="bar"><div class="${x.ok / x.n < .6 ? 'low' : ''}" style="width:${x.ok / x.n * 100}%"></div></div><b>${x.ok}/${x.n}</b></div>`; }).join('')}
  <p class="muted" style="margin:14px 0 20px">파트별로 약한 곳을 찾는 데 쓰세요.</p>
  <div class="stack"><button class="btn" data-mreview="${r.i}">채점과 해설 보기</button>${r.w.length ? `<button class="btn sec" data-rwrong="${r.i}">틀린 ${r.w.length}문항 연습으로 풀기</button>` : ''}</div>`;
};
// Grammar: one page per type. Formula first, then worked sentences put into the formula (opened after trying),
// then the usual mistakes. Brackets in the data mark the slot the formula fills.
const GCATS = ['품사', '동사', '연결어', '대명사·관계사', '준동사·비교', '어휘'];
const gmark = t => esc(t).replace(/\[([^\]]+)\]/g, '<b class="gk">$1</b>');
const gblank = t => esc(t).replace(/-{4,}/, '<span class="blank">&nbsp;</span>');
SCREENS.grammar = function () {
  const groups = GCATS.map(c => [c, D.gr.filter(t => t.cat === c)]).filter(([, l]) => l.length);
  return `${hdBack('practice', '연습')}<h1 class="ttl">문법 공식</h1>
  <p class="muted" style="margin-bottom:6px">Part 5·6에 나오는 문법을 유형마다 한 장씩 정리했어요. 공식, 실제 문장을 공식에 넣어 푸는 순서, 자주 틀리는 것 순서예요.</p>
  ${groups.map(([c, l]) => `<div class="sec-t">${esc(c)}</div><div>${l.map(t => `<button class="li" data-scr="gtopic" data-gid="${t.id}"><span class="tx"><b>${esc(t.title)}</b><small>공식 ${t.rules.length}개, 풀어 보기 ${t.steps.length}문장</small></span><span class="go">${IC.r}</span></button>`).join('')}</div>`).join('')}`;
};
SCREENS.gtopic = function () {
  const t = D.gr.find(x => x.id === view.opts.id); if (!t) return SCREENS.grammar();
  const nx = D.gr[D.gr.indexOf(t) + 1];
  return `<div class="hd"><button class="pill" data-scr="grammar">${IC.l}문법 공식</button></div>
  <span class="tag">${esc(t.cat)}</span>
  <h1 class="ttl" style="margin-top:10px">${esc(t.title)}</h1>
  <p class="muted">${esc(t.lead)}</p>
  <div class="sec-t">공식</div>
  ${t.rules.map(r => `<div class="gr"><b>${esc(r.name)}</b><div class="gf">${gmark(r.formula)}</div><p class="en gex">${gmark(r.ex)}</p>${r.note ? `<p class="muted">${gmark(r.note)}</p>` : ''}</div>`).join('')}
  <div class="sec-t">공식에 넣어 풀기 <small>먼저 풀어 보고 열어요</small></div>
  ${t.steps.map(st => { const opt = /^보기/.test(st.s[0] || '') ? st.s[0] : '', rest = opt ? st.s.slice(1) : st.s;
    return `<div class="gq"><p class="en">${gblank(st.q)}</p>${opt ? `<p class="muted gopt">${esc(opt)}</p>` : ''}<details class="more"><summary>${IC.r}풀이 보기</summary><ol class="gsl">${rest.map(x => `<li>${gmark(x)}</li>`).join('')}</ol><p class="gans"><b>답</b> <span class="en">${esc(st.a)}</span></p><p class="muted">${esc(st.k)}</p></details></div>`; }).join('')}
  <div class="sec-t">자주 틀리는 것</div>
  <ul class="gtrap">${t.traps.map(x => `<li>${gmark(x)}</li>`).join('')}</ul>
  <button class="btn" style="margin-top:20px" data-gcat="${esc(t.cat)}">Part 5 ${esc(t.cat)} 문제 풀기</button>
  ${nx ? `<div style="margin-top:8px"><button class="li" data-scr="gtopic" data-gid="${nx.id}"><span class="tx"><small>다음 유형</small><b>${esc(nx.title)}</b></span><span class="go">${IC.r}</span></button></div>` : ''}`;
};
function mockReview(rid) {
  const r = DB.ev.find(e => e.i === rid); if (!r) return;
  const k = +r.m.slice(1), m = D['m' + k];
  const units = [...m.p1, ...m.p2, ...m.p3, ...m.p4, ...m.p5, ...m.p6, ...m.p7].map(u => ({ t: 'u', q: u.id }));
  sess = { m: r.m, label: r.l + ' 채점', units, i: 0, ans: r.ans || {}, review: true, mock: false, sec: {} };
  window.scrollTo(0, 0); render();
}

/* ---------------- import / export ---------------- */
function exportText() { return JSON.stringify({ app: 'toeic-app', v: 1, ev: DB.ev, st: DB.st }); }
function importText(tx) {
  let o; try { o = JSON.parse(tx.trim()); } catch (e) { toast('읽을 수 없는 글이에요. 전체를 그대로 붙여 넣어 주세요.'); return; }
  let added = 0;
  if (o.app === 'toeic-app') {
    (o.ev || []).forEach(e => { if (e && e.i && !evIds.has(e.i)) { DB.ev.push(e); evIds.add(e.i); DB.pend.add(e.i); added++; } });
    if (o.st && (o.st.t || 0) > (DB.st.t || 0)) DB.st = Object.assign(DB.st, o.st);
  } else if (o.app === 'toeic-quiz') {
    // records from the earlier artifact quiz (tq-* keys)
    const d = o.data || {};
    const base = Date.parse('2026-12-17T00:00:00Z');
    let n = 0;
    [['tq-v', 'v:d1', '단어'], ['tq-5', 'p5', 'Part 5']].forEach(([k, m, name]) => {
      let rounds = [], wrong = {};
      try { rounds = JSON.parse(d[k + '-rounds'] || '[]'); } catch (e) { }
      try { wrong = JSON.parse(d[k + '-wrong'] || '{}'); } catch (e) { }
      rounds.forEach(r => {
        const id = 'old:' + k + ':' + (r.n || n++);
        if (evIds.has(id)) return;
        const t = r.d ? Date.parse(r.d) || base : base;
        const w = (r.w || []).filter(q => Q[q]);
        const e = { i: id, k: 'r', m: m === 'v:d1' ? 'old-v' : m, l: `이전 퀴즈 ${name} ${r.n || ''}회차${r.label ? ' · ' + r.label : ''}`, ok: r.ok || 0, tot: r.tot || 0, sk: r.sk || 0, w, t };
        DB.ev.push(e); evIds.add(id); DB.pend.add(id); added++;
      });
      Object.entries(wrong).forEach(([q, c]) => {
        if (!Q[q]) return;
        const id = 'old:w:' + q;
        if (evIds.has(id)) return;
        const e = { i: id, k: 'a', q, m: 'old', ok: 0, t: base };
        DB.ev.push(e); evIds.add(id); DB.pend.add(id); added++;
      });
    });
  } else { toast('이 앱이나 예전 토익 퀴즈에서 복사한 기록이 아니에요.'); return; }
  persist(); derive(); scheduleSync();
  toast(added ? `기록 ${added}개를 가져왔어요.` : '새로 가져올 기록이 없어요(이미 들어 있어요).');
  render();
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('복사했어요. 원하는 곳에 붙여 넣으세요.'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('복사했어요.'); } catch (e2) { toast('복사하지 못했어요.'); } ta.remove(); }
}

/* ---------------- events ---------------- */
document.addEventListener('click', e => {
  if (swipeEat) { swipeEat = false; return; }
  const b = e.target.closest('button,[data-task],[data-q],[data-ul]'); if (!b) return;
  const d = b.dataset;
  if (b.closest('#tabs')) { if (d.tab) { go(d.tab); } return; }
  if (d.ans != null && sess) return pick(d.ans, +d.i);
  if (d.ul != null && sess) { const id = sess.units[sess.i].q; sess.ul = sess.ul || {}; const m = sess.ul[id] = sess.ul[id] || {}; m[d.ul] = !m[d.ul]; return render(); }
  if (d.say) return TTS.play([{ s: 'N', t: d.say }]);
  if (d.slow) { const r = DB.st.rate; DB.st.rate = 0.65; TTS.play([{ s: 'N', t: d.slow }]).then(() => { DB.st.rate = r; }); setTimeout(() => { DB.st.rate = r; }, 200); return; }
  if (d.play && sess) { const it = byId[sess.units[sess.i].q]; return playUnit(it); }
  if (d.q) return quizAct(d.q, b);
  if (d.mj != null && sess) { sess.i = +d.mj; DB.run = sess; saveRun(); window.scrollTo(0, 0); return render(); }
  if (d.task != null) { const t = window._tasks[+d.task]; return t && t.act(); }
  if (d.go) return go(d.go);
  if (d.setup) return go('practice', 'setup', { k: d.setup });
  if (d.scr) return go('practice', d.scr, d.gid ? { id: d.gid } : {});
  if (d.gcat) return go('practice', 'setup', { k: 'p5', cat: d.gcat });
  if (d.cat) { view.opts.cat = d.cat; return render(); }
  if (d.n) { view.opts.n = +d.n; return render(); }
  if (d.vsub) { DB.local.vsub = d.vsub; persist(); view.opts.vsub = d.vsub; return render(); }
  if (d.day) return startVocab(+d.day, DB.local.vsub || 'm');
  if (d.wset) { view.tab = 'words'; const ws = DB.local.wsub || 'c'; return ws === 'c' ? startCardSet(+d.wset) : startVocabSet(+d.wset, ws); }
  if (d.theme) { DB.local.theme = d.theme; persist(); applyTheme(); return render(); }
  if (d.wsub) { DB.local.wsub = d.wsub; persist(); return render(); }
  if (d.wrong) { const ids = wrongPool(d.wrong); return startPart(d.wrong, { ids: shuffle(ids).slice(0, 15), label: `${PNAME[d.wrong]} 틀린 문제` }); }
  if (d.rwrong) {
    const r = DB.ev.find(x => x.i === d.rwrong);
    // word retries are kept apart (':re') so the Day's or set's own score stays as it was
    if (r) resumeOr('rw:' + r.i, () => startWrongIds(r.w, `${r.l.replace(/ · 틀린 것만$/, '')} · 틀린 것만`, r.m.startsWith('v:') ? r.m.replace(/:re$/, '') + ':re' : 'wrong', 'rw:' + r.i));
    return;
  }
  if (d.mock) return go('mock', 'mockIntro', { k: +d.mock });
  if (d.mreview) return mockReview(d.mreview);
  if (d.rate) { setSt({ rate: +d.rate }); TTS.play([{ s: 'N', t: 'This is the listening speed.' }]); return render(); }
  if (d.a) return act(d.a, b);
});
document.addEventListener('change', e => {
  if (e.target.id === 'examIn') { setSt({ exam: e.target.value || '' }); render(); }
  if (e.target.id === 'showOpts') { setSt({ showOpts: e.target.checked }); }
  if (e.target.id === 'soundIn') { DB.local.sound = e.target.checked; persist(); }
});
document.addEventListener('keydown', e => {
  if (!sess || sess.result || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') { if (sess && e.key === 'Enter' && e.target.dataset.gap != null) dictCheck(); if (sess && e.key === 'Enter' && e.target.id === 'vin') vocabCheck(false); if (sess && e.key === 'Enter' && e.target.id === 'vmemo') quizAct('peek'); return; }
  const k = e.key.toLowerCase();
  if ((k === ' ' || k === 'enter') && document.querySelector('.qbar [data-q="flip"]')) { e.preventDefault(); return quizAct('flip'); }
  if (k === ' ' && document.querySelector('[data-q="peek"]')) { e.preventDefault(); return quizAct('peek'); }
  if (k === 'enter' && document.querySelector('[data-q="confirm"]:not([disabled])')) return quizAct('confirm');
  if (document.querySelector('[data-q="vok"]') && (k === '1' || k === '2')) return quizAct(k === '1' ? 'vok' : 'vng');
  if (document.querySelector('[data-q="cok"]') && (k === '1' || k === '2' || k === 'arrowright' || k === 'arrowleft')) return quizAct(k === '1' || k === 'arrowright' ? 'cok' : 'cng');
  if (k === 'z' && document.querySelector('.qbar [data-q="prev"]:not([disabled])')) return quizAct('prev');
  const idx = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k);
  if (idx >= 0) {
    const un = sess.units[sess.i]; const q = unitQids(un).find(q => sess.ans[q] == null);
    if (q) { const btn = document.querySelector(`[data-ans="${CSS.escape(q)}"][data-i="${idx}"]`); if (btn) btn.click(); }
  } else if (k === 'arrowright' || k === 'enter') { const n = document.querySelector('[data-q="next"],[data-q="mfwd"]'); if (n) n.click(); }
  else if (k === 'arrowleft') { const p = document.querySelector('[data-q="prev"],[data-q="mprev"]'); if (p && !p.disabled) p.click(); }
});
function quizAct(a) {
  if (!sess && !['home'].includes(a)) return;
  if (a === 'prev') return moveTo(sess.i - 1);
  if (a === 'next') return moveTo(sess.i + 1);
  if (a === 'finish') return finish();
  if (a === 'quit') { TTS.stop(); if (sess.cards) commitPending(); saveSetState(); const st = sess.cards || (sess.m || '').startsWith('v:') || sess.m === 'rev'; if (!sess.review) { DB.run = sess.result ? null : sess; saveRun(); } sess = null; return st && view.tab === 'words' ? go('words') : render(); }
  if (a === 'dictCheck') return dictCheck();
  if (a === 'cok' || a === 'vok') return selfMark(true);
  if (a === 'cng' || a === 'vng') return selfMark(false);
  if (a === 'backLast') { sess.result = null; sess.i = sess.units.length - 1; sess.flip = sess.i; sess.peek = sess.i; sess.lock = Date.now() + MARK_LOCK; DB.run = sess; saveRun(); window.scrollTo(0, 0); return render(); }
  if (a === 'flip') { if (Date.now() < (sess.lock || 0)) return; sess.flip = sess.flip === sess.i ? null : sess.i; return render(); }
  if (a === 'sheet') { sess.sheetOpen = !sess.sheetOpen; return render(); }
  if (a === 'sound') { DB.local.sound = DB.local.sound === false; persist(); if (DB.local.sound === false) TTS.stop(); toast(DB.local.sound ? '자동으로 소리를 내요' : '자동 소리를 껐어요. 스피커를 누르면 들려요.'); return render(); }
  if (a === 'confirm') { const q = unitQids(sess.units[sess.i])[0]; const v = (sess.sel || {})[q]; if (v != null) answer(q, v); return; }
  if (a === 'wordsHome') { const w = view.tab === 'words'; sess = null; return go(w ? 'words' : 'today'); }
  if (a === 'peek') { if (Date.now() < (sess.lock || 0)) return; const m = $('#vmemo'); sess.memo = sess.memo || {}; if (m) sess.memo[sess.units[sess.i].q] = m.value.trim(); sess.peek = sess.i; return render(); }
  if (a === 'vcheck') return vocabCheck(false);
  if (a === 'vgiveup') return vocabCheck(true);
  if (a === 'vfix') {
    const un = sess.units[sess.i], an = sess.ans[un.q];
    if (!an || an.ok || un.t !== 'v') return;
    const e = { k: 'a', q: un.q, m: sess.m, ok: 1, s: 0 }; if ((sess.evOf || {})[un.q]) e.fix = sess.evOf[un.q];
    addEv(e); (sess.evOf = sess.evOf || {})[un.q] = e.i; an.ok = true; an.fixed = 1;
    DB.run = sess; saveRun(); return render();
  }
  if (a === 'toggleHide') { DB.local.hideOpts = !DB.local.hideOpts; persist(); return render(); }
  if (a === 'openOpts') { sess.open = sess.open || {}; sess.open[sess.units[sess.i].q] = 1; return render(); }
  if (a === 'retryWrong') {
    const r = sess.result, label = sess.label.replace(/ · 틀린 것만$/, '') + ' · 틀린 것만', cards = sess.cards;
    // retries of a word set are kept apart, so the set's own last result stays as it was
    const m = /^v:[sd]\d+$/.test(sess.m) ? sess.m + ':re' : sess.m, rkey = 're:' + String(sess.rkey || sess.m).replace(/^re:/, ''); sess = null;
    return cards ? startCards({ ids: r.w, label, m, rkey }) : startWrongIds(r.w, label, m, rkey);
  }
  if (a === 'reviewAll') { sess.review = true; sess.result = null; sess.i = 0; return render(); }
  if (a === 'home') { sess = null; return go('today'); }
  if (a === 'mnext') return mockNextLC();
  if (a === 'mprev') { sess.i = Math.max(sess.lcN, sess.i - 1); DB.run = sess; saveRun(); window.scrollTo(0, 0); return render(); }
  if (a === 'mfwd') { sess.i = Math.min(sess.units.length - 1, sess.i + 1); DB.run = sess; saveRun(); window.scrollTo(0, 0); return render(); }
  if (a === 'msubmit') { const left = sess.units.slice(sess.lcN).flatMap(unitQids).filter(q => sess.ans[q] == null).length; if (left && !confirm(`안 푼 문제가 ${left}개 있어요. 제출할까요?`)) return; return mockSubmit(false); }
  if (a === 'mquit') { if (confirm(MOCK_PAUSE_Q)) { mockPause(); sess = null; go('mock'); } return; }
}
function act(a, b) {
  switch (a) {
    case 'exam': return go('stats');
    case 'examClear': setSt({ exam: '' }); return render();
    case 'resume': return resumeRun(b.dataset.rk);
    case 'dropRun': return dropRun(b.dataset.rk);
    case 'weak': return startWeak();
    case 'review': return startReview();
    case 'cf': return startCF();
    case 'wreview': view.tab = 'words'; return resumeOr('wrev', () => { const ids = dueVocab(); if (!ids.length) return toast('지금 복습할 단어가 없어요.'); startCards({ ids: shuffle(ids).slice(0, 40), label: '복습할 단어 · 카드', m: 'rev', rkey: 'wrev' }); });
    case 'wwrong': view.tab = 'words'; return resumeOr('wwrong', () => { const ids = D.vocab.filter(v => wrongNow(v.id)).map(v => v.id); if (!ids.length) return toast('틀린 단어가 없어요.'); startCards({ ids: shuffle(ids).slice(0, 40), label: '틀린 단어 · 카드', m: 'v:wrong', rkey: 'wwrong' }); });
    case 'startSetup': return startPart(view.opts.k, { n: view.opts.n || SETUP[view.opts.k].n[1], cat: view.opts.cat, fresh: true });
    case 'resumeSetup': return startPart(view.opts.k, {});
    case 'mockStart': { const k = +b.dataset.k, r = mockRun(k); if (r && Object.keys(r.ans || {}).length && !confirm(`풀던 답 ${Object.keys(r.ans).length}개를 지우고 처음부터 풀까요?`)) return; return startMock(k); }
    case 'mockResume': { const r = mockRun(+b.dataset.k); if (r) openMockRun(r); else go('mock'); return; }
    case 'ttstest': TTS.play([{ s: 'W', t: 'Hello. This is the listening test.' }, { s: 'M', t: 'If you can hear both of us, you are ready.' }]); if (DB.local.ttsOk === false) { DB.local.ttsOk = null; persist(); } return;
    case 'ttsyes': DB.local.ttsOk = true; persist(); return render();
    case 'ttsno': DB.local.ttsOk = false; persist(); return render();
    case 'ttsreset': DB.local.ttsOk = null; persist(); return render();
    case 'pushOn': return pushOn();
    case 'pushOff': return pushOff();
    case 'pushTest': return pushCall('test').then(r => toast(r.sent ? '시험 알림을 보냈어요.' : '보낼 기기가 없어요. 끄고 다시 켜 주세요.')).catch(() => toast('시험 알림을 보내지 못했어요.'));
    case 'export': return copyText(exportText());
    case 'importShow': $('#impBox').classList.toggle('hide'); return;
    case 'import': return importText($('#impTx').value);
    case 'syncNow': return sync(true);
    case 'codeShow': $('#codeBox').classList.toggle('hide'); return;
    case 'codeOff': if (confirm('이 기기의 연결을 끊을까요? 이 기기 기록은 그대로 남아요.')) { setCode(''); render(); } return;
    case 'codeNew': { const c = newCode(); setCode(c); DB.ev.forEach(e => DB.pend.add(e.i)); persist(); render(); const cb = $('#codeBox'); if (cb) cb.classList.remove('hide'); sync(true); return; }
    case 'codeEnterShow': $('#codeEnter').classList.toggle('hide'); return;
    case 'codeSave': { const c = $('#codeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?!$)/g, '$1-'); if (c.replace(/-/g, '').length !== 24) return toast('코드 24자를 모두 넣어 주세요.'); setCode(c); DB.ev.forEach(e => DB.pend.add(e.i)); persist(); render(); return sync(true); }
  }
}

/* ---------------- boot ---------------- */
window.addEventListener('online', () => scheduleSync());
document.addEventListener('visibilitychange', () => { if (!code()) return; if (document.visibilityState === 'visible') { derive(); if (!sess) render(); sync(); } else if (DB.pend.size) sync(); });
// When a new version's service worker takes over, reload once so the new files are used.
// During a quiz the reload waits until the quiz screen is closed.
let updateReady = false;
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => { });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadCtl || updateReady) return; updateReady = true; if (!sess) location.reload(); });
}
function applyTheme() { const t = DB.local.theme || 'system'; if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }
applyTheme();
/* word cards: tap to flip, swipe to move on */
let swipeX = null, swipeY = 0, swipeEat = false;
document.addEventListener('touchstart', e => { const x = e.touches[0].clientX, edge = x < 24 || x > (window.innerWidth || 9999) - 24; swipeX = sess && !sess.result && !edge && e.target.closest('#wcard') ? x : null; swipeY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchmove', e => {
  if (swipeX == null) return; const dx = e.touches[0].clientX - swipeX;
  if (Math.abs(dx) < Math.abs(e.touches[0].clientY - swipeY)) return;
  const c = $('#wcard'); if (!c) return;
  if (!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) c.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
  const un = sess && sess.units[sess.i];
  c.dataset.dir = un && un.t === 'c' && (sess.flip === sess.i || sess.ans[un.q] != null) && Math.abs(dx) > 30 ? (dx > 0 ? 'r' : 'l') : '';
}, { passive: true });
document.addEventListener('touchend', e => {
  if (swipeX == null) return; const dx = e.changedTouches[0].clientX - swipeX; swipeX = null;
  const c = $('#wcard'); if (c) { c.style.transform = ''; c.dataset.dir = ''; }
  if (Math.abs(dx) > 70 && sess) {
    swipeEat = true; setTimeout(() => { swipeEat = false; }, 400);
    const un = sess.units[sess.i];
    if (un.t === 'c' && !sess.review) { if (sess.flip !== sess.i && sess.ans[un.q] == null) { sess.flip = sess.i; return render(); } return selfMark(dx > 0); }
    if (dx < 0) { if (sess.i < sess.units.length - 1) moveTo(sess.i + 1); else finish(); } else if (sess.i > 0) moveTo(sess.i - 1);
  }
  else if (Math.abs(dx) > 10) { swipeEat = true; setTimeout(() => { swipeEat = false; }, 400); }
}, { passive: true });
/* keep the bottom buttons above the on-screen keyboard */
if (window.visualViewport) {
  const lift = () => { const b = document.querySelector('.qbar'); if (!b) return; const off = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop); b.style.transform = off > 40 ? `translateY(${-off}px)` : ''; };
  visualViewport.addEventListener('resize', lift); visualViewport.addEventListener('scroll', lift);
}
TTS.init();
if (ACCT.loading) $('#app').innerHTML = '<div class="main"><div class="card" role="status">기록을 불러오는 중이에요…</div></div>';
else { derive(); render(); }
Promise.all([loadData(), acctInit()]).then(() => { dropBrokenRun(); derive(); render(); if (pendingToday) openToday(); if (code()) sync(); }).catch(err => { $('#app').innerHTML = `<div class="main"><div class="card">문제를 불러오지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.<br><small class="muted">${esc(err.message)}</small></div></div>`; });
