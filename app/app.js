'use strict';
/* 토익 앱 — 단어 1,000 · Part 1~7 · 모의고사 · 기록(폰·맥 동기화) */
const VERSION = '1.0.0';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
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

/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('저장 공간이 부족해요. 기록 탭에서 백업을 받아 주세요.'); } }
};
const DB = {
  ev: LS.get('tk-ev', []),
  st: Object.assign({ t: 0, exam: '', rate: 0.9, showOpts: false }, LS.get('tk-st', {})),
  pend: new Set(LS.get('tk-pend', [])),
  run: LS.get('tk-run', null),
  local: Object.assign({ ttsOk: null, lastSync: 0, syncErr: '' }, LS.get('tk-local', {}))
};
const evIds = new Set(DB.ev.map(e => e.i));
function persist() {
  LS.set('tk-ev', DB.ev); LS.set('tk-st', DB.st); LS.set('tk-pend', [...DB.pend]); LS.set('tk-local', DB.local);
}
function saveRun() { LS.set('tk-run', DB.run); }
function addEv(e) {
  e.i = e.i || uid(); e.t = e.t || Date.now();
  if (evIds.has(e.i)) return;
  DB.ev.push(e); evIds.add(e.i); DB.pend.add(e.i);
  persist(); derive(); scheduleSync();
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
  const [vocab, p5, p6, p7, lc, cf, m1, m2] = await Promise.all(['vocab.json', 'p5.json', 'p6.json', 'p7.json', 'lc.json', 'cf.json', 'mock1.json', 'mock2.json'].map(get));
  Object.assign(D, { vocab, p5, p6, p7, lc, cf, m1, m2 });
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
  const s = { item: {}, srs: {}, rounds: {}, todayM: {}, todayQ: new Set(), cat: {}, allRounds: [] };
  const evs = DB.ev.slice().sort((a, b) => a.t - b.t);
  const td = today();
  for (const e of evs) {
    if (e.k === 'a') {
      const it = s.item[e.q] || (s.item[e.q] = { n: 0, c: 0, last: 0, lok: 0 });
      it.n++; if (e.ok) it.c++; it.last = e.t; it.lok = e.ok ? 1 : 0;
      const d = dayOf(e.t);
      if (e.q.startsWith('v:')) {
        const r = s.srs[e.q];
        if (!e.ok) s.srs[e.q] = { step: 0, due: addDays(d, 1) };
        else if (r && r.due <= d) { r.step++; if (r.step >= 3) delete s.srs[e.q]; else r.due = addDays(d, [1, 3, 7][r.step]); }
      }
      if (d === td) { s.todayM[e.m] = (s.todayM[e.m] || 0) + 1; s.todayQ.add(e.q); }
      const q = Q[e.q];
      if (q && q.cat !== '단어') { const c = s.cat[q.cat] || (s.cat[q.cat] = { n: 0, c: 0 }); c.n++; if (e.ok) c.c++; }
    } else if (e.k === 'r') {
      (s.rounds[e.m] = s.rounds[e.m] || []).push(e); s.allRounds.push(e);
      if (dayOf(e.t) === td) s.todayM['r:' + e.m] = (s.todayM['r:' + e.m] || 0) + 1;
    }
  }
  S = s;
}
const seen = id => S.item[id] && S.item[id].n > 0;
const wrongNow = id => S.item[id] && S.item[id].n > 0 && !S.item[id].lok;
function dueVocab() { const td = today(); return Object.entries(S.srs).filter(([k, v]) => v.due <= td && byId[k]).map(([k]) => k); }
function dayScore(d) { const r = S.rounds['v:d' + d]; if (!r || !r.length) return null; const x = r[r.length - 1]; return x; }
function daysDone() { let n = 0; for (let d = 1; d <= 40; d++) if (dayScore(d)) n++; return n; }
function nextDay() { for (let d = 1; d <= 40; d++) if (!dayScore(d)) return d; return null; }
function seenCount(list) { return list.filter(u => qidsOf(u).some(seen)).length; }

/* ---------------- speech ---------------- */
const TTS = {
  ok: 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window,
  voices: [], v: {}, token: 0,
  init() {
    if (!this.ok) return;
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
    const body = { ev: DB.ev.filter(e => DB.pend.has(e.i)), st: DB.st, v: VERSION };
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + code() }, body: JSON.stringify(body) });
    if (r.status === 401) throw new Error('code');
    if (r.status === 403) throw new Error('other');
    if (!r.ok) throw new Error('http ' + r.status);
    const data = await r.json();
    let added = 0;
    for (const e of data.ev || []) if (e && e.i && !evIds.has(e.i)) { DB.ev.push(e); evIds.add(e.i); added++; }
    if (data.st && (data.st.t || 0) > (DB.st.t || 0)) DB.st = Object.assign(DB.st, data.st);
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
  const doneDays = [...new Set(S.allRounds.filter(r => dayOf(r.t) === td && /^v:d\d+$/.test(r.m)).map(r => +r.m.slice(3)))];
  const remain = 40 - daysDone() + doneDays.length;
  const per = Math.max(doneDays.length ? 1 : 0, studyDays ? Math.min(3, Math.max(1, Math.ceil(remain / studyDays))) : 1);
  doneDays.slice(0, Math.max(per, 1)).forEach(d => tasks.push({ id: 'vd' + d, label: `단어 Day ${d}`, sub: '25개 · 끝', done: true, act: () => startVocab(d) }));
  for (let d = 1, k = doneDays.length; d <= 40 && k < per; d++) {
    if (dayScore(d) || doneDays.includes(d)) continue;
    const dd = d; tasks.push({ id: 'vd' + d, label: `단어 Day ${d}`, sub: '25개 · 뜻 떠올리기', done: false, act: () => startVocab(dd) }); k++;
  }
  const due = dueVocab().length;
  if (due) tasks.push({ id: 'rev', label: '다시 볼 단어', sub: `${due}개 · 틀린 지 1·3·7일 된 단어`, done: false, act: () => startReview() });
  else if ((S.todayM.rev || 0) > 0) tasks.push({ id: 'rev', label: '다시 볼 단어', sub: '오늘 몫 끝', done: true, act: () => startReview() });
  // part 5
  const p5left = D.p5.filter(u => !seen(u.id)).length;
  let n5 = studyDays ? Math.ceil(p5left / studyDays) : 15; n5 = Math.max(10, Math.min(30, n5 || 10));
  tasks.push({ id: 'p5', label: 'Part 5', sub: `${n5}문항`, done: (S.todayM.p5 || 0) >= n5, act: () => startPart('p5', { n: n5 }) });
  // listening rotation
  const dn = Math.floor(new Date(td + 'T00:00:00').getTime() / 864e5);
  const lrot = [['l2', 10, 'Part 2', '10문항'], ['l3', 3, 'Part 3', '대화 3개'], ['l1', 6, 'Part 1', '6문항'], ['l4', 3, 'Part 4', '담화 3개']][dn % 4];
  tasks.push({ id: 'lc', label: '듣기 ' + lrot[2], sub: lrot[3], done: (S.todayM[lrot[0]] || 0) >= (lrot[0] === 'l3' || lrot[0] === 'l4' ? lrot[1] * 3 : lrot[1]), act: () => startPart(lrot[0], { n: lrot[1] }) });
  const rrot = dn % 2 ? ['p6', 2, 'Part 6', '지문 2개', 8] : ['p7', 2, 'Part 7', '지문 2개', 6];
  tasks.push({ id: 'rc', label: '읽기 ' + rrot[2], sub: rrot[3], done: (S.todayM[rrot[0]] || 0) >= rrot[4], act: () => startPart(rrot[0], { n: rrot[1] }) });
  if (left != null && left <= 21 && left >= 0) {
    const md = [1, 2].filter(k => !(S.rounds['m' + k] || []).length);
    if (md.length && [0, 6].includes(new Date(td + 'T00:00:00').getDay())) tasks.push({ id: 'mock', label: `모의고사 ${md[0]}회`, sub: '2시간 · 실전처럼', done: false, act: () => go('mock', 'mockIntro', { k: md[0] }) });
  }
  return { tasks, left };
}

/* ---------------- screens ---------------- */
function render() {
  const app = $('#app');
  if (!dataReady) { app.innerHTML = '<div class="main"><div class="muted" style="padding:40px 0;text-align:center">불러오는 중…</div></div>'; setTabs(false); return; }
  if (sess) { renderQuiz(); return; }
  setTabs(true);
  const fn = SCREENS[view.screen || view.tab];
  app.innerHTML = `<div class="main">${fn()}</div>`;
  bindAfter && bindAfter(); bindAfter = null;
}
let bindAfter = null;
const SCREENS = {
  today() {
    const { tasks, left } = plan();
    const done = tasks.filter(t => t.done).length;
    const pill = DB.st.exam ? (left > 0 ? `시험 D-${left}` : left === 0 ? '오늘 시험' : '시험일 지남') : '시험일 넣기';
    window._tasks = tasks;
    const run = DB.run && DB.run.units && DB.run.units.length ? DB.run : null;
    const vd = daysDone(), p5s = D.p5.filter(u => seen(u.id)).length;
    const lcAll = [...D.lc.p1, ...D.lc.p2, ...D.lc.p3, ...D.lc.p4], lcs = seenCount(lcAll);
    const weak = weakList()[0];
    return `
    <div class="hd"><h1>오늘 할 것</h1><button class="pill" data-a="exam">${pill}</button></div>
    ${DB.local.ttsOk == null && TTS.ok ? `<div class="card" style="background:var(--warns)"><div style="font-weight:600;margin-bottom:4px">듣기 음성 먼저 확인해 주세요</div><div class="muted" style="margin-bottom:10px">듣기 문제는 이 기기의 음성으로 읽어요. 무음 모드면 안 들릴 수 있어요.</div><div class="row"><button class="btn sm" data-a="ttstest">음성 들어 보기</button><button class="btn sm sec" data-a="ttsyes">잘 들려요</button><button class="btn sm sec" data-a="ttsno">안 들려요</button></div></div>` : ''}
    ${!TTS.ok || DB.local.ttsOk === false ? `<div class="card" style="background:var(--ngs)"><div style="font-weight:600">이 기기에서는 음성이 안 나와요</div><div class="muted">듣기 문제는 대본을 보며 풀 수 있어요. 무음 모드를 끄거나 다른 기기에서 다시 해 보세요. <button class="spk" data-a="ttsreset" style="margin-top:6px">다시 확인</button></div></div>` : ''}
    <div class="card"><div class="t">${fmtDate(today())} (${wk(today())}) · ${tasks.length}개 중 ${done}개 끝</div>
      ${tasks.map((t, i) => `<button class="task" data-task="${i}"><span class="ck ${t.done ? 'on' : ''}">${t.done ? '✓' : ''}</span><span class="tx">${esc(t.label)}<small>${esc(t.sub)}</small></span><i>${t.done ? '끝' : '시작 ›'}</i></button>`).join('')}
    </div>
    ${run ? `<button class="btn" data-a="resume" style="margin-bottom:12px">이어서 하기 · ${esc(run.label)} (${(run.i || 0) + 1}/${run.units.length})</button>` : ''}
    <button class="btn sec" data-go="words" style="margin-bottom:12px;text-align:left;display:flex;align-items:center"><span class="sp">단어만 공부하기<small class="muted" style="display:block;font-weight:400">외우기 · 시험 보기 · Day 고르기</small></span><span style="color:var(--acc)">›</span></button>
    <div class="card"><div class="t">전체 진도</div>
      ${prog('단어', `Day ${vd} / 40`, vd / 40)}${prog('Part 5', `${p5s} / ${D.p5.length}`, p5s / D.p5.length)}${prog('듣기 연습', `${lcs} / ${lcAll.length}`, lcs / lcAll.length)}
    </div>
    <div class="grid2">
      <button class="tile" data-go="mock">모의고사<small>${[1, 2].map(k => { const r = (S.rounds['m' + k] || []).slice(-1)[0]; return `${k}회 ${r ? r.ok + '/200' : '안 풂'}`; }).join(' · ')}</small></button>
      <button class="tile" data-a="weak">약한 유형<small>${weak ? `${esc(weak.cat)} ${Math.round(weak.acc * 100)}%` : '문제를 더 풀면 보여요'}</small></button>
    </div>`;
  },
  words() {
    const mode = DB.local.wmode || 'study';
    const sub = DB.local.vsub || 'm';
    const pos = DB.local.studyPos || {};
    const nd = nextDay(), due = dueVocab().length;
    const days = []; for (let d = 1; d <= 40; d++) { const r = dayScore(d); const p = pos[d]; days.push(`<button class="day ${r ? 'done' : ''} ${d === nd ? 'next' : ''}" data-wday="${d}"><b>${d}</b><small>${mode === 'study' ? (p != null ? `${p + 1}/25` : (r ? '시험 ' + r.ok : 'Day')) : (r ? r.ok + '/' + r.tot : 'Day')}</small></button>`); }
    return `<div class="hd"><h1>단어 공부</h1><button class="pill" data-go="today">‹ 오늘</button></div>
    <div class="seg">${[['study', '외우기'], ['test', '시험 보기']].map(([k, n]) => `<button class="${mode === k ? 'on' : ''}" data-wmode="${k}">${n}</button>`).join('')}</div>
    ${mode === 'study' ? '<div class="muted" style="margin:-4px 2px 12px">단어·뜻·예문을 보며 넘기고 발음을 들어요. 외우기는 기록에 넣지 않아요.</div>'
      : `<div class="seg">${[['m', '뜻 떠올리기'], ['l', '듣고 떠올리기'], ['r', '뜻 보고 쓰기']].map(([k, n]) => `<button class="${sub === k ? 'on' : ''}" data-vsub="${k}">${n}</button>`).join('')}</div>`}
    <div class="t">Day를 골라요${mode === 'study' ? ' (외우던 Day는 이어서 시작해요)' : ''}</div>
    <div class="daygrid">${days.join('')}</div>
    <div class="grid2" style="margin-top:10px">
      <button class="tile" data-a="wreview">복습할 단어만<small>${due ? due + '개' : '지금은 없어요'}</small></button>
      <button class="tile" data-a="wwrong">틀린 단어 전부<small>${D.vocab.filter(v => wrongNow(v.id)).length}개</small></button>
    </div>
    <div class="sec-t">Day별 기록</div>
    <div class="card"><div class="muted">${daysDone()}/40 Day 시험을 봤어요. 외우기만 한 Day는 진도에 안 들어가요.</div></div>`;
  },
  practice() {
    const sub = view.opts.vsub || DB.local.vsub || 'm';
    const nd = nextDay();
    const due = dueVocab().length;
    const days = []; for (let d = 1; d <= 40; d++) { const r = dayScore(d); days.push(`<button class="day ${r ? 'done' : ''} ${d === nd ? 'next' : ''}" data-day="${d}"><b>${d}</b><small>${r ? r.ok + '/' + r.tot : 'Day'}</small></button>`); }
    const cnt = (list) => `${seenCount(list)}/${list.length}`;
    const wrongN = k => wrongPool(k).length;
    return `
    <div class="hd"><h1>연습</h1></div>
    <div class="sec-t">단어 1,000개 · Day 40</div>
    <div class="seg">${[['m', '뜻 떠올리기'], ['l', '듣고 떠올리기'], ['r', '뜻 보고 쓰기']].map(([k, n]) => `<button class="${sub === k ? 'on' : ''}" data-vsub="${k}">${n}</button>`).join('')}</div>
    <div class="daygrid">${days.join('')}</div>
    <div class="grid2" style="margin-top:10px">
      <button class="tile" data-a="review">다시 볼 단어<small>${due ? due + '개 복습할 때' : '지금은 없어요'}</small></button>
      <button class="tile" data-a="cf">헷갈리는 단어<small>${D.cf.length}쌍 · ${cnt(D.cf.flatMap(p => [byId[p.id + '#1'], byId[p.id + '#2']]))}</small></button>
    </div>
    <div class="sec-t">듣기 (LC)</div>
    <div class="card list">
      ${li('l1', 'Part 1 사진 묘사', `장면 설명을 보고 들어요 · ${cnt(D.lc.p1)}`)}
      ${li('l2', 'Part 2 질의응답', `${cnt(D.lc.p2)}`)}
      ${li('l3', 'Part 3 대화', `대화 ${cnt(D.lc.p3)}`)}
      ${li('l4', 'Part 4 담화', `담화 ${cnt(D.lc.p4)}`)}
      ${li('dict', '받아쓰기', `듣고 빈칸 채우기 · ${DICT.filter(x => seen(x.id)).length}/${DICT.length}`)}
    </div>
    <div class="sec-t">읽기 (RC)</div>
    <div class="card list">
      ${li('p5', 'Part 5 문법·어휘', `${cnt(D.p5)}`)}
      ${li('p6', 'Part 6 장문 빈칸', `지문 ${cnt(D.p6)}`)}
      ${li('p7', 'Part 7 독해', `지문 ${cnt(D.p7)}`)}
    </div>
    <div class="sec-t">틀린 문제 다시</div>
    <div class="card list">
      ${['p5', 'p6', 'p7', 'l1', 'l2', 'l3', 'l4'].map(k => { const n = wrongN(k); return `<button class="li" data-wrong="${k}" ${n ? '' : 'disabled'}><span class="tx">${PNAME[k]}<small>${n ? `마지막에 틀린 ${n}${k.match(/p5|l1|l2/) ? '문항' : '개 묶음'}` : '없어요'}</small></span><span class="go">${n ? '풀기 ›' : ''}</span></button>`; }).join('')}
    </div>`;
  },
  setup() {
    const k = view.opts.k, o = SETUP[k];
    const cats = k === 'p5' ? ['전체', '품사', '동사', '연결어', '대명사·관계사', '준동사·비교', '어휘'] : null;
    const cat = view.opts.cat || '전체', n = view.opts.n || o.n[1];
    return `
    <div class="hd"><button class="pill" data-go="practice">‹ 연습</button></div>
    <h1 style="font-size:22px;margin-bottom:6px">${PNAME[k]}</h1>
    <div class="muted" style="margin-bottom:14px">${o.desc}</div>
    ${cats ? `<div class="t">유형</div><div class="chips">${cats.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>` : ''}
    <div class="t">${o.unit}</div>
    <div class="seg">${o.n.map(x => `<button class="${x === n ? 'on' : ''}" data-n="${x}">${x}${o.u}</button>`).join('')}</div>
    <div class="muted" style="margin-bottom:12px">안 푼 문제부터 섞어서 나와요.</div>
    <button class="btn" data-a="startSetup">시작</button>
    ${roundsCard(k)}`;
  },
  mock() {
    return `<div class="hd"><h1>모의고사</h1></div>
    <div class="muted" style="margin-bottom:12px">실제 시험처럼 200문항이에요. 듣기 100문항은 다시 듣기 없이 이어서 나오고, 읽기 100문항은 75분 안에 풀어요.</div>
    ${[1, 2].map(k => { const rs = S.rounds['m' + k] || []; const r = rs.slice(-1)[0]; return `<div class="card"><div class="row"><div class="sp"><div style="font-weight:700;font-size:17px">모의고사 ${k}회</div><div class="muted">${r ? `${fmtDate(dayOf(r.t))} · ${r.ok}/200 (듣기 ${r.lc}, 읽기 ${r.rc})` : '아직 안 풀었어요'}</div></div><button class="btn sm" data-mock="${k}">${r ? '다시 풀기' : '시작'}</button></div>${r ? `<div class="row" style="margin-top:10px"><button class="btn sm sec" data-mreview="${r.i}">채점 다시 보기</button></div>` : ''}</div>`; }).join('')}
    <div class="card"><div class="t">팁</div><div class="muted">이어폰을 끼고, 2시간을 비워 둔 때에 시작하세요. 중간에 나가면 처음부터 다시 풀어야 해요.</div></div>`;
  },
  mockIntro() {
    const k = view.opts.k;
    return `<div class="hd"><button class="pill" data-go="mock">‹ 모의고사</button></div>
    <h1 style="font-size:22px;margin-bottom:10px">모의고사 ${k}회</h1>
    <div class="card"><div class="task"><span class="tx">듣기 Part 1~4 · 100문항<small>음성이 끝나면 답할 시간이 지나고 다음 문제로 넘어가요. 다시 듣기는 없어요.</small></span></div>
    <div class="task"><span class="tx">읽기 Part 5~7 · 100문항<small>75분 타이머. 문제 사이를 자유롭게 오갈 수 있어요.</small></span></div></div>
    ${!TTS.ok || DB.local.ttsOk === false ? '<div class="card" style="background:var(--ngs)">이 기기에서 음성이 안 나와서, 듣기는 대본을 보며 풀게 돼요.</div>' : ''}
    <button class="btn" data-a="mockStart" data-k="${k}">시작</button>`;
  },
  stats() {
    const wl = weakList();
    const rs = S.allRounds.slice().reverse().slice(0, 12);
    const left = DB.st.exam ? diffDays(today(), DB.st.exam) : null;
    return `<div class="hd"><h1>기록</h1></div>
    <div class="card"><div class="t">약한 유형 (정답률 낮은 순, 5문항 이상 푼 유형)</div>
      ${wl.length ? wl.slice(0, 8).map(w => `<div class="wkrow"><span>${esc(w.cat)}</span><div class="bar"><div style="width:${Math.round(w.acc * 100)}%;background:${w.acc < .6 ? 'var(--ng)' : w.acc < .8 ? '#f59e0b' : 'var(--ok)'}"></div></div><b>${Math.round(w.acc * 100)}% <small>${w.n}</small></b></div>`).join('') : '<div class="muted">문제를 더 풀면 여기에 모여요.</div>'}
      ${wl.length ? '<button class="btn" data-a="weak" style="margin-top:12px">약한 유형만 15문항 풀기</button>' : ''}
    </div>
    <div class="card"><div class="t">최근 회차</div>
      ${rs.length ? rs.map(r => `<div class="li" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--soft)"><span class="tx" style="flex:1">${esc(r.l)}<small style="display:block;color:var(--sub);font-size:12px">${fmtDate(dayOf(r.t))} · ${r.ok}/${r.tot}${r.sk ? ` · 건너뜀 ${r.sk}` : ''}</small></span>${r.w && r.w.length && !/^m\d/.test(r.m) ? `<button class="spk" data-rwrong="${r.i}">틀린 ${r.w.length}개 다시</button>` : ''}</div>`).join('') : '<div class="muted">아직 기록이 없어요.</div>'}
    </div>
    <div class="card"><div class="t">설정</div>
      <div class="field"><label>시험일</label><input type="date" class="inp" style="width:auto" id="examIn" value="${esc(DB.st.exam)}">${DB.st.exam ? '<button class="spk" data-a="examClear">지우기</button>' : ''}</div>
      ${left != null ? `<div class="muted" style="padding:0 0 8px">${left > 0 ? `시험까지 ${left}일 남았어요. 오늘 할 분량이 이 날짜에 맞춰 정해져요.` : left === 0 ? '오늘이 시험일이에요.' : '시험일이 지났어요. 새 날짜를 넣어 주세요.'}</div>` : '<div class="muted" style="padding:0 0 8px">비워 두면 하루 단어 Day 1개, Part 5 15문항으로 정해져요.</div>'}
      <div class="field"><label>음성 속도</label><div class="seg" style="margin:0">${[[0.8, '느리게'], [0.9, '보통'], [1.0, '실전']].map(([r, n]) => `<button class="${DB.st.rate === r ? 'on' : ''}" data-rate="${r}">${n}</button>`).join('')}</div></div>
      <div class="field"><label>음성 확인</label><button class="spk" data-a="ttstest">들어 보기</button></div>
      <div class="field"><label>Part 1·2 보기 글자 보이기<br><small class="muted">실제 시험은 보기가 안 보여요</small></label><input type="checkbox" id="showOpts" ${DB.st.showOpts ? 'checked' : ''} style="width:22px;height:22px"></div>
    </div>
    ${syncCard()}
    <div class="card"><div class="t">백업 · 옮기기</div>
      <div class="muted" style="margin-bottom:10px">기록 전체를 글자로 복사해 두거나, 다른 곳에서 복사한 기록을 붙여 넣어요. 같은 기록은 두 번 들어가지 않아요.</div>
      <div class="row"><button class="btn sm sec" data-a="export">기록 복사하기</button><button class="btn sm sec" data-a="importShow">붙여 넣기</button></div>
      <div id="impBox" class="hide" style="margin-top:10px"><textarea class="inp" id="impTx" placeholder="여기에 붙여 넣기 (예전 토익 퀴즈에서 복사한 기록도 돼요)"></textarea><button class="btn" data-a="import" style="margin-top:8px">가져오기</button></div>
    </div>
    <div class="muted" style="text-align:center;margin:10px 0">버전 ${VERSION} · 문제는 모두 새로 만든 연습용이에요(ETS 기출 아님).</div>`;
  }
};
function prog(name, txt, f) { return `<div style="margin:8px 0"><div class="row" style="font-size:13px"><span>${name}</span><span class="sp"></span><b>${txt}</b></div><div class="bar"><div style="width:${Math.round(f * 100)}%"></div></div></div>`; }
function li(k, name, sub) { return `<button class="li" data-setup="${k}"><span class="tx">${name}<small>${sub}</small></span><span class="go">›</span></button>`; }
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
  return `<div class="card" style="margin-top:14px"><div class="t">회차 기록</div>${rs.map(r => `<div class="row" style="padding:8px 0;border-top:1px solid var(--soft)"><span class="sp">${esc(r.l)} <small class="muted">· ${fmtDate(dayOf(r.t))} · ${r.ok}/${r.tot}</small></span>${r.w && r.w.length ? `<button class="spk" data-rwrong="${r.i}">틀린 ${r.w.length}개</button>` : ''}</div>`).join('')}</div>`;
}
function syncCard() {
  const c = code();
  return `<div class="card"><div class="t">폰·맥 기록 잇기</div>
  ${c ? `<div class="muted" style="margin-bottom:8px">이 기기는 동기화 코드로 연결돼 있어요. 다른 기기에서 같은 코드를 넣으면 기록이 합쳐져요.${DB.local.lastSync ? ` 마지막 동기화: ${new Date(DB.local.lastSync).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</div>
    ${DB.local.syncErr ? `<div style="color:var(--ng);font-size:13px;margin-bottom:8px">${esc(DB.local.syncErr)}</div>` : ''}
    <div class="row"><button class="btn sm" data-a="syncNow">지금 합치기</button><button class="btn sm sec" data-a="codeShow">코드 보기</button><button class="btn sm sec" data-a="codeOff">이 기기 연결 끊기</button></div>
    <div id="codeBox" class="hide" style="margin-top:10px"><div class="code">${esc(c)}</div><div class="muted" style="margin-top:6px">이 코드가 곧 열쇠예요. 다른 기기에 직접 옮겨 적고, 채팅이나 메모에는 남기지 마세요.</div></div>`
      : `<div class="muted" style="margin-bottom:10px">처음 쓰는 기기에서 코드를 만들고, 다른 기기에서 그 코드를 넣으면 두 기기 기록이 하나로 합쳐져요. 코드를 모르는 사람은 기록을 보거나 바꿀 수 없어요.</div>
    <div class="row"><button class="btn sm" data-a="codeNew">새 코드 만들기</button><button class="btn sm sec" data-a="codeEnterShow">다른 기기 코드 넣기</button></div>
    <div id="codeEnter" class="hide" style="margin-top:10px"><input class="inp" id="codeIn" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"><button class="btn" data-a="codeSave" style="margin-top:8px">연결하기</button></div>`}
  </div>`;
}
function weakList() {
  return Object.entries(S.cat).filter(([k, v]) => v.n >= 5).map(([cat, v]) => ({ cat, n: v.n, acc: v.c / v.n })).sort((a, b) => a.acc - b.acc);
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
function startSession(o) {
  TTS.stop();
  sess = Object.assign({ i: 0, ans: {}, t0: Date.now(), ut: Date.now(), mock: false, sec: {} }, o);
  DB.run = sess.mock ? null : sess; saveRun();
  window.scrollTo(0, 0); render();
}
function startVocab(d, sub) {
  sub = sub || DB.local.vsub || 'm';
  const pool = VD[d] || [];
  startSession({ m: 'v:d' + d, label: `단어 Day ${d} · ${({ m: '뜻 떠올리기', l: '듣고 떠올리기', r: '뜻 보고 쓰기' })[sub]}`, units: shuffle(pool).map(x => vocabUnit(x, sub, pool)) });
}
function startStudy(d, ids, label) {
  const list = ids ? ids.map(id => byId[id]).filter(Boolean) : (VD[d] || []);
  if (!list.length) return toast('외울 단어가 없어요.');
  const pos = (DB.local.studyPos || {});
  const start = d && pos[d] != null ? Math.min(pos[d], list.length - 1) : 0;
  startSession({ m: d ? 'study:d' + d : 'study', label: label || `단어 Day ${d} · 외우기`, study: true, day: d || null, units: list.map(x => ({ t: 's', q: x.id })), i: start });
}
function startReview() {
  const ids = shuffle(dueVocab()).slice(0, 40);
  if (!ids.length) return toast('지금 다시 볼 단어가 없어요.');
  startSession({ m: 'rev', label: '다시 볼 단어', units: ids.map(id => { const it = byId[id]; return vocabUnit(it, 'm', VD[it.day]); }) });
}
function startCF() {
  const all = D.cf.flatMap(p => [p.id + '#1', p.id + '#2']).map(id => byId[id]);
  const un = shuffle(all.filter(x => !seen(x.id))), wr = shuffle(all.filter(x => wrongNow(x.id))), rest = shuffle(all.filter(x => seen(x.id) && !wrongNow(x.id)));
  startSession({ m: 'cf', label: '헷갈리는 단어', units: [...new Set([...wr, ...un, ...rest])].slice(0, 16).map(x => ({ t: 'cf', q: x.id })) });
}
function startPart(k, o = {}) {
  if (k === 'dict') {
    const un = shuffle(DICT.filter(x => !seen(x.id))), wr = shuffle(DICT.filter(x => wrongNow(x.id)));
    const ids = [...wr, ...un, ...shuffle(DICT)].map(x => x.id);
    return startSession({ m: 'dict', label: '받아쓰기', units: [...new Set(ids)].slice(0, o.n || 10).map(id => ({ t: 'u', q: id })) });
  }
  let list = { p5: D.p5, p6: D.p6, p7: D.p7, l1: D.lc.p1, l2: D.lc.p2, l3: D.lc.p3, l4: D.lc.p4 }[k];
  if (k === 'p5' && o.cat && o.cat !== '전체') list = list.filter(u => u.c === o.cat);
  const ids = o.ids || pickUnits(list, o.n || 10);
  if (!ids.length) return toast('풀 문제가 없어요.');
  startSession({ m: k, label: o.label || `${PNAME[k]}${o.cat && o.cat !== '전체' ? ' · ' + o.cat : ''} · ${ids.length}${k.match(/p5|l1|l2/) ? '문항' : '개'}`, units: ids.map(id => ({ t: 'u', q: id })) });
}
function startWeak() {
  const wl = weakList();
  if (!wl.length) return toast('문제를 조금 더 풀면 약한 유형이 보여요.');
  const cats = (wl.filter(w => w.acc < .8).length ? wl.filter(w => w.acc < .8) : wl).slice(0, 3).map(w => w.cat);
  const units = new Set();
  const pools = [...D.p5, ...D.p6, ...D.p7, ...D.lc.p1, ...D.lc.p2, ...D.lc.p3, ...D.lc.p4];
  const byCat = {};
  pools.forEach(u => qidsOf(u).forEach(q => { const c = Q[q].cat; if (cats.includes(c)) (byCat[c] = byCat[c] || []).push(u); }));
  let guard = 0;
  while (units.size < 15 && guard++ < 200) {
    for (const c of cats) {
      const l = byCat[c] || []; if (!l.length) continue;
      const pref = l.filter(u => !units.has(u.id) && (qidsOf(u).some(wrongNow) || !qidsOf(u).some(seen)));
      const cand = pref.length ? pref : l.filter(u => !units.has(u.id));
      if (cand.length) units.add(cand[Math.random() * cand.length | 0].id);
      if (units.size >= 15) break;
    }
    if (cats.every(c => (byCat[c] || []).every(u => units.has(u.id)))) break;
  }
  startSession({ m: 'weak', label: '약한 유형 · ' + cats.join(', '), units: shuffle([...units]).map(id => ({ t: 'u', q: id })) });
}
function startWrongIds(qids, label, m) {
  const units = [], seenU = new Set();
  qids.forEach(q => {
    if (q.startsWith('v:')) { const it = byId[q]; if (it && !seenU.has(q)) { seenU.add(q); units.push(vocabUnit(it, 'm', VD[it.day])); } return; }
    if (q.startsWith('cf:')) { if (byId[q] && !seenU.has(q)) { seenU.add(q); units.push({ t: 'cf', q }); } return; }
    const info = Q[q]; if (!info) return;
    const u = info.unit; if (!seenU.has(u)) { seenU.add(u); units.push({ t: 'u', q: u }); }
  });
  if (!units.length) return toast('다시 풀 문제가 없어요.');
  startSession({ m: m || 'wrong', label, units: shuffle(units) });
}

/* ---------------- quiz rendering ---------------- */
let clockT = null;
function unitQids(un) {
  if (un.t === 's') return [];
  if (un.t === 'v' || un.t === 'cf') return [un.q];
  const it = byId[un.q]; if (!it) return [];
  if (it.kind === 'dict') return [it.id];
  return qidsOf(it);
}
function isDone(un) { return unitQids(un).every(q => sess.ans[q] != null); }
function renderQuiz() {
  setTabs(false);
  clearInterval(clockT);
  const app = $('#app');
  if (sess.result) { app.innerHTML = renderResult(); return; }
  if (sess.mock && !sess.review) return renderMock();
  const un = sess.units[sess.i];
  const it = un.t === 'u' ? byId[un.q] : null;
  const wide = it && (it.kind === 'p6' || it.kind === 'p7');
  const total = sess.units.length;
  const reveal = sess.review || isDone(un);
  let body = '';
  if (un.t === 's') body = rStudy(un);
  else if (un.t === 'v') body = rVocab(un, reveal);
  else if (un.t === 'cf') body = rCF(un, reveal);
  else if (it.kind === 'p5') body = rP5(it, reveal);
  else if (it.kind === 'p6') body = rP6(it, reveal);
  else if (it.kind === 'p7') body = rP7(it, reveal);
  else if (it.kind === 'l1' || it.kind === 'l2') body = rL12(it, reveal);
  else if (it.kind === 'l3' || it.kind === 'l4') body = rL34(it, reveal);
  else if (it.kind === 'dict') body = rDict(it, reveal);
  const answeredAll = sess.units.every(isDone);
  app.innerHTML = `<div class="qz ${wide ? 'wide' : ''}">
    <div class="qtop"><button class="x" data-q="quit" aria-label="나가기">✕</button><span class="ttl">${esc(sess.label)} · ${sess.i + 1}/${total}</span><span class="clk" id="clk"></span></div>
    <div class="prog"><div style="width:${(sess.i + (reveal ? 1 : 0)) / total * 100}%"></div></div>
    ${body}
  </div>
  <div class="qbar"><div class="in">
    <button data-q="prev" ${sess.i === 0 ? 'disabled' : ''}>← 이전</button>
    ${sess.i < total - 1 ? `<button class="${reveal ? 'pri' : ''}" data-q="next">${reveal ? '다음 →' : '건너뛰기 →'}</button>` : `<button class="pri" data-q="finish">${sess.review ? '닫기' : sess.study ? '다 봤어요' : answeredAll ? '결과 보기' : '끝내기'}</button>`}
  </div></div>`;
  if (!reveal && !sess.review) {
    sess.ut = sess.ut || Date.now();
    const show = () => { const c = $('#clk'); if (c) c.textContent = Math.floor((Date.now() - sess.ut) / 1000) + '초'; };
    show(); clockT = setInterval(show, 1000);
  }
  // autoplay listening once per unit visit
  if (it && /^l[1-4]$/.test(it.kind) && !reveal && sess._played !== sess.i) { sess._played = sess.i; playUnit(it); }
  if (un.t === 's' && sess._played !== sess.i) { sess._played = sess.i; TTS.play([{ s: 'N', t: byId[un.q].w }]); }
  if (un.t === 'v' && un.sub === 'l' && !reveal && sess._played !== sess.i) { sess._played = sess.i; TTS.play([{ s: 'N', t: byId[un.q].w }]); }
  if (it && it.kind === 'dict' && !reveal && sess._played !== sess.i) { sess._played = sess.i; TTS.play([{ s: 'N', t: it.s }]); }
}
function optBtn(qid, i, text, ans, correct, reveal, extraCls = '') {
  let cls = 'o ' + extraCls;
  if (reveal) { if (i === correct) cls += ' ok'; else if (ans === i) cls += ' ng'; }
  else if (ans === i) cls += ' sel';
  return `<button class="${cls}" data-ans="${esc(qid)}" data-i="${i}" ${reveal ? 'disabled' : ''}><b>${LET[i]}</b><span>${text}</span></button>`;
}
function head(ok) { return ok ? '<div class="h ok">정답이에요</div>' : '<div class="h ng">틀렸어요</div>'; }
function rStudy(un) {
  const it = byId[un.q];
  return `<div class="wordcard"><div class="w">${esc(it.w)}</div><div class="p"><button class="spk" data-say="${esc(it.w)}">🔊 발음</button></div></div>
  <div class="ex">${vocabDetail(it)}</div>`;
}
function vocabDetail(it) {
  return `<p><b style="font-size:18px">${esc(it.w)}</b> <span class="muted">${esc(it.p)}</span> <button class="spk" data-say="${esc(it.w)}">🔊</button></p>
    <p style="font-size:16px;font-weight:600">${esc(it.m)}</p>
    <p>${esc(it.ex)} <button class="spk" data-say="${esc(it.ex)}">🔊</button><br><span class="muted">${esc(it.exk)}</span></p>
    ${it.col ? `<p><span class="lbl">함께 쓰는 말</span>${esc(it.col)}</p>` : ''}${it.der ? `<p><span class="lbl">관련어</span>${esc(it.der)}</p>` : ''}${it.tip ? `<p><span class="lbl">주의</span>${esc(it.tip)}</p>` : ''}`;
}
const NOAUTO = 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"';
function rVocab(un, reveal) {
  const it = byId[un.q], a = sess.ans[un.q];
  const memo = (sess.memo || {})[un.q] || '';
  if (un.sub === 'r') {
    const top = `<div class="wordcard"><div class="w" style="font-size:22px">${esc(it.m)}</div><div class="p">이 뜻의 영어를 써요</div></div>`;
    if (!reveal) return top + `<input class="inp" id="vin" ${NOAUTO} enterkeyhint="done" placeholder="영어로 쓰기"><button class="btn" data-q="vcheck" style="margin-top:10px">확인</button>
      <button class="btn sec" data-q="vgiveup" style="margin-top:8px">모르겠어요</button>`;
    const typed = a && a.v != null ? a.v : '';
    return top + `<div class="ex">${a ? head(a.ok) : ''}${typed ? `<p><span class="lbl">쓴 답</span>${a.ok ? '' : '<s>'}${esc(typed)}${a.ok ? '' : '</s>'}</p>` : ''}${vocabDetail(it)}</div>`;
  }
  const peek = reveal || sess.peek === sess.i;
  let top;
  if (un.sub === 'm') top = `<div class="wordcard"><div class="w">${esc(it.w)}</div><div class="p"><button class="spk" data-say="${esc(it.w)}">🔊 듣기</button></div></div>`;
  else top = `<div class="wordcard"><button class="spk big" data-say="${esc(it.w)}">▶ 다시 듣기</button>${peek ? `<div class="w" style="margin-top:12px">${esc(it.w)}</div>` : '<div class="p" style="margin-top:8px">들리는 단어의 뜻을 떠올려요</div>'}</div>`;
  if (!peek) return top + `<input class="inp" id="vmemo" ${NOAUTO} placeholder="뜻을 적어 봐도 돼요 (안 적어도 돼요)" value="${esc(memo)}"><button class="btn" data-q="peek" style="margin-top:10px">정답 보기</button>`;
  const mine = memo ? `<p><span class="lbl">내가 쓴 뜻</span>${esc(memo)}</p>` : '';
  if (!reveal) return top + `<div class="ex">${mine}${vocabDetail(it)}</div>
    <div class="row" style="margin-top:10px"><button class="btn" data-q="vok" style="flex:1;background:var(--ok)">맞았어요</button><button class="btn" data-q="vng" style="flex:1;background:var(--ng)">틀렸어요</button></div>`;
  return top + `<div class="ex">${a ? head(a.ok) : ''}${mine}${vocabDetail(it)}</div>`;
}
const vnorm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[’`]/g, "'").replace(/[^a-z'\s-]/g, ' ').replace(/[-\s]+/g, ' ').trim();
function vocabCorrect(it, typed) {
  const t = vnorm(typed); if (!t) return false;
  const forms = String(it.w).split(/[\/,]/).map(vnorm).filter(Boolean);
  return forms.some(f => f === t || f.replace(/^be /, '') === t || f.replace(/ sb| sth| someone| something/g, '') === t);
}
function vocabSelf(ok) {
  const un = sess.units[sess.i];
  if (sess.ans[un.q] != null) return;
  sess.ans[un.q] = { ok, self: 1 };
  addEv({ k: 'a', q: un.q, m: sess.m, ok: ok ? 1 : 0, s: Math.round((Date.now() - sess.ut) / 1000) });
  DB.run = sess; saveRun(); render();
}
function vocabCheck(giveup) {
  const un = sess.units[sess.i], it = byId[un.q];
  if (sess.ans[un.q] != null) return;
  const v = giveup ? '' : ($('#vin') ? $('#vin').value.trim() : '');
  if (!giveup && !v) return toast('영어 단어를 써 주세요. 모르면 "모르겠어요"를 눌러요.');
  const ok = !giveup && vocabCorrect(it, v);
  sess.ans[un.q] = { v, ok };
  addEv({ k: 'a', q: un.q, m: sess.m, ok: ok ? 1 : 0, s: Math.round((Date.now() - sess.ut) / 1000) });
  DB.run = sess; saveRun(); render();
}
function rCF(un, reveal) {
  const it = byId[un.q], p = it.pair, ans = sess.ans[un.q], correct = it.q.ans === 'a' ? 0 : 1;
  const s = esc(it.q.s).replace('-------', '<span class="blank">&nbsp;?&nbsp;</span>');
  return `<div class="t">헷갈리는 단어 · ${esc(p.a)} vs ${esc(p.b)}</div><div class="q">${s}</div>
  ${[p.a, p.b].map((w, i) => optBtn(un.q, i, esc(w) + (reveal ? ` <span class="muted">(${esc(i ? p.bm : p.am)})</span>` : ''), ans, correct, reveal)).join('')}
  ${reveal ? `<div class="ex">${ans != null ? head(ans === correct) : ''}<p>${esc(it.q.k)}</p><p><span class="lbl">구별법</span>${esc(p.tip)}</p></div>` : ''}`;
}
function rP5(it, reveal) {
  const ans = sess.ans[it.id];
  const s = esc(it.q).replace('-------', `<span class="blank">${reveal ? esc(it.o[it.a]) : '&nbsp;'}</span>`);
  const hidden = !reveal && DB.local.hideOpts && !(sess.open || {})[it.id];
  const tog = sess.review ? '' : `<button class="spk" data-q="toggleHide" style="float:right">보기 가리기 ${DB.local.hideOpts ? '켜짐' : '꺼짐'}</button>`;
  return `<div class="t">${tog}Part 5${reveal ? ' · ' + esc(it.c) : ''}</div><div class="q" style="clear:both">${s}</div>
  ${hidden ? `<div class="card muted" style="text-align:center">빈칸에 들어갈 말을 먼저 떠올려 보세요.</div><button class="btn sec" data-q="openOpts">보기 열기</button>` : it.o.map((o, i) => optBtn(it.id, i, esc(o), ans, it.a, reveal)).join('')}
  ${reveal ? `<div class="ex">${ans != null ? head(ans === it.a) : ''}<p><span class="lbl">단서</span>${esc(it.clue)}</p><p>${esc(it.why)}</p><p class="muted">${esc(it.k)}</p>
   <div class="nos">${it.no.map((n, i) => n ? `<div>${LET[i]} ${esc(it.o[i])}: ${esc(n)}</div>` : '').join('')}</div>${timeNote(it.id)}</div>` : ''}`;
}
function timeNote(qid) { const s = sess.sec[qid]; return s != null ? `<p class="muted">걸린 시간 ${s}초${s > 30 ? ' · 목표는 20초 안이에요' : ''}</p>` : ''; }
function passageHTML(text, fill) {
  let h = esc(text);
  h = h.replace(/\n\n---\n\n/g, '<hr>');
  if (fill) h = h.replace(/\{\{(\d)\}\}/g, (m, n) => fill(+n));
  return h;
}
function rP6(it, reveal) {
  const qs = it.qs;
  const fill = n => { const q = qs[n - 1], qid = it.id + '#' + n, a = sess.ans[qid]; const r = reveal || a != null; const txt = r ? (q.c === '문장 넣기' ? '[' + n + '] ' + esc(q.o[q.a]) : esc(q.o[q.a])) : a != null ? esc(q.o[a]) : `&nbsp;(${n})&nbsp;`; return `<span class="blank" style="${r ? 'color:var(--ok)' : ''}">${txt}</span>`; };
  const qh = qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">빈칸 (${j + 1})${r ? ' · ' + esc(q.c) : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}
    ${r ? `<div class="ex">${a != null ? head(a === q.a) : ''}<p>${esc(q.why)}</p><div class="nos">${q.no.map((n, i) => n ? `<div>${LET[i]}: ${esc(n)}</div>` : '').join('')}</div></div>` : ''}`;
  }).join('');
  return `<div class="split"><div class="passage"><div class="ptype">Part 6 · ${esc(it.type)}${it.title ? ' · ' + esc(it.title) : ''}</div>${passageHTML(it.text, fill)}${reveal ? `<hr><div class="muted" style="white-space:pre-wrap">${esc(it.k)}</div>` : ''}</div><div>${qh}</div></div>`;
}
function rP7(it, reveal) {
  const qh = it.qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}${r ? `<br><span class="muted">${esc(q.qk)}</span>` : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}
    ${r ? `<div class="ex">${a != null ? head(a === q.a) : ''}<p>${esc(q.why)}</p>${q.ev ? `<p><span class="lbl">근거</span><i>${esc(q.ev)}</i></p>` : ''}</div>` : ''}`;
  }).join('');
  return `<div class="split"><div class="passage"><div class="ptype">Part 7 · ${esc(it.type)}${it.title ? ' · ' + esc(it.title) : ''}</div>${passageHTML(it.text)}${reveal ? `<hr><div class="muted" style="white-space:pre-wrap">${esc(it.k)}</div>` : ''}</div><div>${qh}</div></div>`;
}
function linesFor(it) {
  if (it.kind === 'l1') return it.st.map((s, i) => ({ s: 'N', t: `${LET[i]}. ${s}`, gap: 700 }));
  if (it.kind === 'l2') { const a = Math.random() < .5 ? 'W' : 'M', b = a === 'W' ? 'M' : 'W'; return [{ s: a, t: it.q, gap: 900 }, ...it.r.map((r, i) => ({ s: b, t: `${LET[i]}. ${r}`, gap: 600 }))]; }
  return it.lines.map(l => ({ s: l.s, t: l.t, gap: 400 }));
}
function playUnit(it) {
  if (!TTS.ok || DB.local.ttsOk === false) return Promise.resolve(false);
  const st = $('#playst'); if (st) st.textContent = '듣는 중…';
  return TTS.play(linesFor(it)).then(r => { const s = $('#playst'); if (s) s.textContent = r ? '다 들었어요' : ''; return r; });
}
function tableHTML(t) {
  if (!t) return '';
  const rows = t.split('\n').map(r => r.split('|').map(c => c.trim()));
  return `<table class="tbl"><tr>${rows[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
}
function scriptHTML(it) {
  if (it.kind === 'l1') return `<div class="script">${it.st.map((s, i) => `<div><b>${LET[i]}</b> ${esc(s)} <span class="muted">${esc(it.sk[i])}</span></div>`).join('')}</div>`;
  if (it.kind === 'l2') return `<div class="script"><div><b>Q</b> ${esc(it.q)} <span class="muted">${esc(it.k)}</span></div>${it.r.map((s, i) => `<div><b>${LET[i]}</b> ${esc(s)} <span class="muted">${esc(it.rk[i])}</span></div>`).join('')}</div>`;
  const ks = (it.k || '').split('\n');
  return `<div class="script">${it.lines.map((l, i) => `<div><b>${esc(l.s === 'N' ? '' : l.s)}</b> ${esc(l.t)}${ks[i] ? `<br><span class="muted">${esc(ks[i])}</span>` : ''}</div>`).join('')}</div>`;
}
const noVoice = () => !TTS.ok || DB.local.ttsOk === false;
function rL12(it, reveal) {
  const ans = sess.ans[it.id];
  const opts = it.kind === 'l1' ? it.st : it.r;
  const showTx = reveal || DB.st.showOpts || noVoice();
  const top = it.kind === 'l1' ? `<div class="scene"><small>사진 대신 장면 설명</small>${esc(it.scene)}</div>` : `<div class="t">질문을 듣고 알맞은 대답을 골라요</div>${noVoice() ? `<div class="q">${esc(it.q)}</div>` : ''}`;
  return `<div class="t">${it.kind === 'l1' ? 'Part 1' : 'Part 2'}</div>${top}
  <div class="row" style="margin-bottom:12px"><button class="spk" data-play="1">▶ 다시 듣기</button><span class="muted" id="playst"></span></div>
  ${opts.map((o, i) => optBtn(it.id, i, showTx ? esc(o) : '<span class="muted">(듣고 고르기)</span>', ans, it.a, reveal)).join('')}
  ${reveal ? `<div class="ex">${ans != null ? head(ans === it.a) : ''}<p>${esc(it.why)}</p>${it.no ? `<div class="nos">${it.no.map((n, i) => n ? `<div>${LET[i]}: ${esc(n)}</div>` : '').join('')}</div>` : ''}${scriptHTML(it)}</div>` : ''}`;
}
function rL34(it, reveal) {
  const qh = it.qs.map((q, j) => {
    const qid = it.id + '#' + (j + 1), a = sess.ans[qid], r = reveal || a != null;
    return `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}${r ? `<br><span class="muted">${esc(q.qk)}</span>` : ''}</div>${q.o.map((o, i) => optBtn(qid, i, esc(o), a, q.a, r)).join('')}${r ? `<div class="ex">${a != null ? head(a === q.a) : ''}<p>${esc(q.why)}</p></div>` : ''}`;
  }).join('');
  const all = reveal || it.qs.every((q, j) => sess.ans[it.id + '#' + (j + 1)] != null);
  return `<div class="t">${it.kind === 'l3' ? 'Part 3 대화' : 'Part 4 담화'}${it.title && all ? ' · ' + esc(it.title) : ''}</div>
  <div class="row" style="margin-bottom:10px"><button class="spk" data-play="1">▶ 다시 듣기</button><span class="muted" id="playst"></span></div>
  ${tableHTML(it.table)}${noVoice() && !all ? scriptHTML(it).replace(/<br><span class="muted">.*?<\/span>/g, '') : ''}${qh}${all ? `<div class="sec-t">대본</div>${scriptHTML(it)}` : ''}`;
}
function rDict(it, reveal) {
  const w = it.s.split(/\s+/);
  const a = sess.ans[it.id];
  const inputs = w.map((x, i) => {
    if (!it.gaps.includes(i)) return esc(x);
    const k = it.gaps.indexOf(i), m = x.match(/^([^A-Za-z']*)([A-Za-z'-]+)([^A-Za-z']*)$/) || ['', '', x, ''];
    if (reveal) { const got = a && a.v ? a.v[k] : ''; const ok = norm(got) === norm(m[2]); return `${esc(m[1])}<b style="color:${ok ? 'var(--ok)' : 'var(--ng)'}">${esc(m[2])}</b>${!ok && got ? ` <s class="muted">${esc(got)}</s>` : ''}${esc(m[3])}`; }
    return `${esc(m[1])}<input class="inp" style="display:inline-block;width:${Math.max(5, m[2].length + 2)}ch;padding:4px 6px;font-size:15px" data-gap="${k}" autocapitalize="off" autocomplete="off" spellcheck="false">${esc(m[3])}`;
  }).join(' ');
  return `<div class="t">받아쓰기 · 들린 단어를 빈칸에 써요</div>
  <div class="row" style="margin-bottom:12px"><button class="spk" data-say="${esc(it.s)}">▶ 다시 듣기</button><button class="spk" data-slow="${esc(it.s)}">천천히</button></div>
  <div class="q dict" style="line-height:2.2">${inputs}</div>
  ${reveal ? `<div class="ex">${a ? head(a.ok) : ''}<p>${esc(it.s)}</p></div>` : '<button class="btn" data-q="dictCheck">확인</button>'}`;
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
  if (sess.mock) { sess.ans[qid] = i; render(); return; }
  const ok = i === correctOf(qid, un);
  sess.ans[qid] = i;
  const secs = Math.round((Date.now() - (sess.ut || Date.now())) / 1000);
  sess.sec[qid] = secs;
  addEv({ k: 'a', q: qid, m: sess.m, ok: ok ? 1 : 0, s: secs });
  if (isDone(un)) TTS.stop();
  DB.run = sess; saveRun();
  render();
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
  TTS.stop(); sess.i = Math.max(0, Math.min(sess.units.length - 1, i)); sess.ut = Date.now(); sess._played = null; sess.peek = null;
  if (!sess.mock) { DB.run = sess; saveRun(); }
  if (sess.study && sess.day) { DB.local.studyPos = DB.local.studyPos || {}; DB.local.studyPos[sess.day] = sess.i; persist(); }
  window.scrollTo(0, 0); render();
}
function finish() {
  TTS.stop();
  if (sess.review) { sess = null; render(); return; }
  if (sess.study) { if (sess.day && DB.local.studyPos) { delete DB.local.studyPos[sess.day]; persist(); } sess.result = { study: true, n: sess.units.length }; DB.run = null; saveRun(); render(); return; }
  const qids = sess.units.flatMap(unitQids);
  const answered = qids.filter(q => sess.ans[q] != null);
  const isOk = q => { const a = sess.ans[q]; if (a && typeof a === 'object') return a.ok; const un = sess.units.find(u => unitQids(u).includes(q)); return a === correctOf(q, un); };
  const w = answered.filter(q => !isOk(q));
  const ok = answered.length - w.length;
  if (answered.length) addEv({ k: 'r', m: sess.m, l: sess.label, ok, tot: answered.length, sk: qids.length - answered.length, w });
  sess.result = { ok, tot: answered.length, sk: qids.length - answered.length, w };
  DB.run = null; saveRun(); render(); if (code()) sync();
}
function renderResult() {
  const r = sess.result;
  if (r.study) return `<div class="qz"><div class="res"><div class="sub">${esc(sess.label)}</div><div class="big">${r.n}개</div><div class="sub">다 넘겨 봤어요</div></div>
  <div style="display:grid;gap:8px">${sess.day ? `<button class="btn" data-q="studyTest">Day ${sess.day} 시험 보기</button>` : ''}<button class="btn sec" data-q="studyAgain">처음부터 다시 외우기</button><button class="btn sec" data-q="wordsHome">단어 공부로</button></div></div>`;
  const pct = r.tot ? Math.round(r.ok / r.tot * 100) : 0;
  return `<div class="qz"><div class="res"><div class="sub">${esc(sess.label)}</div><div class="big">${r.ok} / ${r.tot}</div><div class="sub">${pct}%${r.sk ? ` · 건너뛴 ${r.sk}문항은 기록에 안 넣었어요` : ''}</div></div>
  ${r.w.length ? `<div class="card"><div class="t">틀린 문제 ${r.w.length}개</div>${r.w.slice(0, 30).map(q => `<div style="padding:6px 0;border-top:1px solid var(--soft);font-size:14px">${esc(shortQ(q))}</div>`).join('')}</div>` : '<div class="card" style="text-align:center">전부 맞았어요.</div>'}
  <div style="display:grid;gap:8px">
    ${r.w.length ? `<button class="btn" data-q="retryWrong">틀린 ${r.w.length}개만 다시</button>` : ''}
    <button class="btn sec" data-q="reviewAll">해설 다시 보기</button>
    <button class="btn sec" data-q="home">처음으로</button>
  </div></div>`;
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
  startSession({ m: 'm' + k, label: `모의고사 ${k}회`, units: [...lc, ...rc], mock: true, lcN: lc.length, phase: 'lc', i: 0 });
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
  if (sess.i + 1 >= sess.lcN) { sess.phase = 'rc'; sess.i = sess.lcN; sess.rcEnd = Date.now() + 75 * 60000; render(); return; }
  sess.i++; mockLC();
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
  else if (it.kind === 'p6') body = `<div class="split"><div class="passage">${passageHTML(it.text, n => `<span class="blank">&nbsp;(${n})&nbsp;</span>`)}</div><div>${it.qs.map((q, j) => `<div class="qn">빈칸 (${j + 1})</div>${qbtns(it.id + '#' + (j + 1), q.o, true)}`).join('')}</div></div>`;
  else if (it.kind === 'p7') body = `<div class="split"><div class="passage">${passageHTML(it.text)}</div><div>${it.qs.map((q, j) => `<div class="qn">${j + 1}번</div><div class="qq">${esc(q.q)}</div>${qbtns(it.id + '#' + (j + 1), q.o, true)}`).join('')}</div></div>`;
  const qnum = sess.units.slice(0, sess.i).reduce((n, u) => n + unitQids(u).length, 0) + 1;
  const nq = unitQids(un).length;
  const partName = { l1: 'Part 1', l2: 'Part 2', l3: 'Part 3', l4: 'Part 4', p5: 'Part 5', p6: 'Part 6', p7: 'Part 7' }[it.kind];
  const rcUnits = sess.units.slice(sess.lcN);
  const nav = !inLC ? `<details style="margin:6px 0 10px"><summary class="muted">문제 목록 · ${sess.units.slice(sess.lcN).flatMap(unitQids).filter(q => sess.ans[q] != null).length}/100 답함</summary><div class="navgrid">${rcUnits.map((u, k) => { const idx = sess.lcN + k; const qs = unitQids(u); const done = qs.every(q => sess.ans[q] != null); return `<button class="${done ? 'a' : ''} ${idx === sess.i ? 'cur' : ''}" data-mj="${idx}">${sess.units.slice(0, idx).reduce((n, x) => n + unitQids(x).length, 0) + 1}</button>`; }).join('')}</div></details>` : '';
  app.innerHTML = `<div class="qz ${it.kind === 'p6' || it.kind === 'p7' ? 'wide' : ''}">
    <div class="qtop"><button class="x" data-q="mquit">✕</button><span class="ttl">${esc(sess.label)} · ${inLC ? '듣기' : '읽기'} · ${partName} · ${qnum}${nq > 1 ? '–' + (qnum + nq - 1) : ''}번</span><span class="clk" id="clk"></span></div>
    <div class="prog"><div style="width:${(qnum - 1) / 200 * 100}%"></div></div>
    ${inLC ? `<div class="muted" id="lcst" style="margin-bottom:10px">${sess.lcWait ? '답할 시간' : '듣는 중…'}</div>` : nav}
    ${body}
  </div>
  <div class="qbar"><div class="in">${inLC ? `<button class="pri" data-q="mnext">다음 문제로 →</button>` : `<button data-q="mprev" ${sess.i <= sess.lcN ? 'disabled' : ''}>← 이전</button>${sess.i < sess.units.length - 1 ? '<button class="pri" data-q="mfwd">다음 →</button>' : ''}<button data-q="msubmit">제출</button>`}</div></div>`;
  const tick = () => {
    const c = $('#clk'); if (!c || !sess) return;
    if (inLC) { if (sess.lcWait) { const s = Math.max(0, Math.ceil((sess.lcWait - Date.now()) / 1000)); c.textContent = s + '초'; } else c.textContent = ''; }
    else { const s = Math.max(0, Math.round((sess.rcEnd - Date.now()) / 1000)); c.textContent = `${Math.floor(s / 60)}:${pad2(s % 60)}`; c.style.color = s < 300 ? 'var(--ng)' : ''; if (s <= 0) { clearInterval(clockT); mockSubmit(true); } }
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
  sess.mock = true; sess.review = false;
  sess.result = null;
  const label = sess.label;
  sess = null;
  view.tab = 'mock'; view.screen = 'mockResult'; view.opts = { rid: r.i, timeUp };
  render();
}
function addEvQuiet(e) { e.i = uid(); if (evIds.has(e.i)) return; DB.ev.push(e); evIds.add(e.i); DB.pend.add(e.i); }
SCREENS.mockResult = function () {
  const r = DB.ev.find(e => e.i === view.opts.rid); if (!r) return '';
  const order = ['Part 1', 'Part 2', 'Part 3', 'Part 4', 'Part 5', 'Part 6', 'Part 7'];
  return `<div class="hd"><button class="pill" data-go="mock">‹ 모의고사</button></div>
  ${view.opts.timeUp ? '<div class="card" style="background:var(--warns)">75분이 지나서 자동으로 제출했어요.</div>' : ''}
  <div class="res"><div class="sub">${esc(r.l)}</div><div class="big">${r.ok} / 200</div><div class="sub">듣기 ${r.lc}/100 · 읽기 ${r.rc}/100</div></div>
  <div class="card"><div class="t">파트별</div>${order.filter(p => r.parts[p]).map(p => { const x = r.parts[p]; return `<div class="wkrow"><span>${p}</span><div class="bar"><div style="width:${x.ok / x.n * 100}%"></div></div><b>${x.ok}/${x.n}</b></div>`; }).join('')}</div>
  <div class="muted" style="margin:0 2px 12px">새로 만든 연습 문제라 실제 점수와는 다를 수 있어요. 파트별로 약한 곳을 찾는 데 쓰세요.</div>
  <div style="display:grid;gap:8px"><button class="btn" data-mreview="${r.i}">채점·해설 보기</button>${r.w.length ? `<button class="btn sec" data-rwrong="${r.i}">틀린 ${r.w.length}문항 연습으로 풀기</button>` : ''}</div>`;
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
  const b = e.target.closest('button,[data-task]'); if (!b) return;
  const d = b.dataset;
  if (b.closest('#tabs')) { if (d.tab) { go(d.tab); } return; }
  if (d.ans != null && sess) return answer(d.ans, +d.i);
  if (d.say) return TTS.play([{ s: 'N', t: d.say }]);
  if (d.slow) { const r = DB.st.rate; DB.st.rate = 0.65; TTS.play([{ s: 'N', t: d.slow }]).then(() => { DB.st.rate = r; }); setTimeout(() => { DB.st.rate = r; }, 200); return; }
  if (d.play && sess) { const it = byId[sess.units[sess.i].q]; return playUnit(it); }
  if (d.q) return quizAct(d.q, b);
  if (d.mj != null && sess) { sess.i = +d.mj; window.scrollTo(0, 0); return render(); }
  if (d.task != null) { const t = window._tasks[+d.task]; return t && t.act(); }
  if (d.go) return go(d.go);
  if (d.setup) return go('practice', 'setup', { k: d.setup });
  if (d.cat) { view.opts.cat = d.cat; return render(); }
  if (d.n) { view.opts.n = +d.n; return render(); }
  if (d.vsub) { DB.local.vsub = d.vsub; persist(); view.opts.vsub = d.vsub; return render(); }
  if (d.day) return startVocab(+d.day, DB.local.vsub || 'm');
  if (d.wday) { view.tab = 'words'; return (DB.local.wmode || 'study') === 'study' ? startStudy(+d.wday) : startVocab(+d.wday, DB.local.vsub || 'm'); }
  if (d.wmode) { DB.local.wmode = d.wmode; persist(); return render(); }
  if (d.wrong) { const ids = wrongPool(d.wrong); return startPart(d.wrong, { ids: shuffle(ids).slice(0, 15), label: `${PNAME[d.wrong]} 틀린 문제` }); }
  if (d.rwrong) { const r = DB.ev.find(x => x.i === d.rwrong); if (r) startWrongIds(r.w, `${r.l} · 틀린 것만`, r.m.startsWith('v:') ? r.m : 'wrong'); return; }
  if (d.mock) return go('mock', 'mockIntro', { k: +d.mock });
  if (d.mreview) return mockReview(d.mreview);
  if (d.rate) { setSt({ rate: +d.rate }); TTS.play([{ s: 'N', t: 'This is the listening speed.' }]); return render(); }
  if (d.a) return act(d.a, b);
});
document.addEventListener('change', e => {
  if (e.target.id === 'examIn') { setSt({ exam: e.target.value || '' }); render(); }
  if (e.target.id === 'showOpts') { setSt({ showOpts: e.target.checked }); }
});
document.addEventListener('keydown', e => {
  if (!sess || sess.result || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') { if (sess && e.key === 'Enter' && e.target.dataset.gap != null) dictCheck(); if (sess && e.key === 'Enter' && e.target.id === 'vin') vocabCheck(false); if (sess && e.key === 'Enter' && e.target.id === 'vmemo') quizAct('peek'); return; }
  const k = e.key.toLowerCase();
  if (k === ' ' && document.querySelector('[data-q="peek"]')) { e.preventDefault(); return quizAct('peek'); }
  if (document.querySelector('[data-q="vok"]') && (k === '1' || k === '2')) return quizAct(k === '1' ? 'vok' : 'vng');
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
  if (a === 'quit') { TTS.stop(); const st = sess.study || (sess.m || '').startsWith('v:') || sess.m === 'rev'; if (!sess.review) { DB.run = sess.result ? null : sess; saveRun(); } sess = null; return st && view.tab === 'words' ? go('words') : render(); }
  if (a === 'dictCheck') return dictCheck();
  if (a === 'studyTest') { const d = sess.day; sess = null; return startVocab(d); }
  if (a === 'studyAgain') { const d = sess.day, ids = sess.units.map(u => u.q), l = sess.label; sess = null; return d ? startStudy(d) : startStudy(null, ids, l); }
  if (a === 'wordsHome') { sess = null; return go('words'); }
  if (a === 'peek') { const m = $('#vmemo'); sess.memo = sess.memo || {}; if (m) sess.memo[sess.units[sess.i].q] = m.value.trim(); sess.peek = sess.i; return render(); }
  if (a === 'vok') return vocabSelf(true);
  if (a === 'vng') return vocabSelf(false);
  if (a === 'vcheck') return vocabCheck(false);
  if (a === 'vgiveup') return vocabCheck(true);
  if (a === 'toggleHide') { DB.local.hideOpts = !DB.local.hideOpts; persist(); return render(); }
  if (a === 'openOpts') { sess.open = sess.open || {}; sess.open[sess.units[sess.i].q] = 1; return render(); }
  if (a === 'retryWrong') { const r = sess.result; const label = sess.label.replace(/ · 틀린 것만$/, '') + ' · 틀린 것만'; const m = sess.m; sess = null; return startWrongIds(r.w, label, m); }
  if (a === 'reviewAll') { sess.review = true; sess.result = null; sess.i = 0; return render(); }
  if (a === 'home') { sess = null; return go('today'); }
  if (a === 'mnext') return mockNextLC();
  if (a === 'mprev') { sess.i = Math.max(sess.lcN, sess.i - 1); window.scrollTo(0, 0); return render(); }
  if (a === 'mfwd') { sess.i = Math.min(sess.units.length - 1, sess.i + 1); window.scrollTo(0, 0); return render(); }
  if (a === 'msubmit') { const left = sess.units.slice(sess.lcN).flatMap(unitQids).filter(q => sess.ans[q] == null).length; if (left && !confirm(`안 푼 문제가 ${left}개 있어요. 제출할까요?`)) return; return mockSubmit(false); }
  if (a === 'mquit') { if (confirm('모의고사를 그만둘까요? 지금까지 푼 답은 저장되지 않아요.')) { TTS.stop(); clearTimeout(mockTimer); sess = null; go('mock'); } return; }
}
function act(a, b) {
  switch (a) {
    case 'exam': return go('stats');
    case 'examClear': setSt({ exam: '' }); return render();
    case 'resume': if (DB.run) { sess = DB.run; sess.ut = Date.now(); sess._played = null; render(); } return;
    case 'weak': return startWeak();
    case 'review': return startReview();
    case 'cf': return startCF();
    case 'wreview': { view.tab = 'words'; const ids = dueVocab(); if (!ids.length) return toast('지금 복습할 단어가 없어요.'); return (DB.local.wmode || 'study') === 'study' ? startStudy(null, shuffle(ids).slice(0, 40), '복습할 단어 · 외우기') : startReview(); }
    case 'wwrong': { view.tab = 'words'; const ids = D.vocab.filter(v => wrongNow(v.id)).map(v => v.id); if (!ids.length) return toast('틀린 단어가 없어요.'); return (DB.local.wmode || 'study') === 'study' ? startStudy(null, shuffle(ids).slice(0, 40), '틀린 단어 · 외우기') : startWrongIds(shuffle(ids).slice(0, 40), '틀린 단어 다시', 'rev'); }
    case 'startSetup': return startPart(view.opts.k, { n: view.opts.n || SETUP[view.opts.k].n[1], cat: view.opts.cat });
    case 'mockStart': return startMock(+b.dataset.k);
    case 'ttstest': TTS.play([{ s: 'W', t: 'Hello. This is the listening test.' }, { s: 'M', t: 'If you can hear both of us, you are ready.' }]); if (DB.local.ttsOk === false) { DB.local.ttsOk = null; persist(); } return;
    case 'ttsyes': DB.local.ttsOk = true; persist(); return render();
    case 'ttsno': DB.local.ttsOk = false; persist(); return render();
    case 'ttsreset': DB.local.ttsOk = null; persist(); return render();
    case 'export': return copyText(exportText());
    case 'importShow': $('#impBox').classList.toggle('hide'); return;
    case 'import': return importText($('#impTx').value);
    case 'syncNow': return sync(true);
    case 'codeShow': $('#codeBox').classList.toggle('hide'); return;
    case 'codeOff': if (confirm('이 기기의 연결을 끊을까요? 이 기기 기록은 그대로 남아요.')) { localStorage.removeItem('tk-code'); render(); } return;
    case 'codeNew': { const c = newCode(); localStorage.setItem('tk-code', c); DB.ev.forEach(e => DB.pend.add(e.i)); persist(); render(); const cb = $('#codeBox'); if (cb) cb.classList.remove('hide'); sync(true); return; }
    case 'codeEnterShow': $('#codeEnter').classList.toggle('hide'); return;
    case 'codeSave': { const c = $('#codeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?!$)/g, '$1-'); if (c.replace(/-/g, '').length !== 24) return toast('코드 24자를 모두 넣어 주세요.'); localStorage.setItem('tk-code', c); DB.ev.forEach(e => DB.pend.add(e.i)); persist(); render(); return sync(true); }
  }
}

/* ---------------- boot ---------------- */
window.addEventListener('online', () => scheduleSync());
document.addEventListener('visibilitychange', () => { if (!code()) return; if (document.visibilityState === 'visible') { derive(); if (!sess) render(); sync(); } else if (DB.pend.size) sync(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
TTS.init();
derive(); render();
loadData().then(() => { derive(); render(); if (code()) sync(); }).catch(err => { $('#app').innerHTML = `<div class="main"><div class="card">문제를 불러오지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.<br><small class="muted">${esc(err.message)}</small></div></div>`; });
