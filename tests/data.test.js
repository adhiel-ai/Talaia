/*
 * Talaia · proves sense dependències (Node ≥ 18):  node --test tests/
 * Comprova la integritat del banc, la sintaxi de tots els scripts d'index.html i la lògica del nucli
 * (repàs espaiat i còpia de seguretat) dins d'un entorn aïllat amb un localStorage fals.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function litSpan(src, name) {
  const re = new RegExp('[,;\\s]' + name + '=([\\[{])', 'g'), m = re.exec(src); if (!m) throw new Error('no trobo ' + name);
  let i = m.index + m[0].length - 1, d = 0, s = null;
  for (let j = i; j < src.length; j++) { const c = src[j]; if (s) { if (c === '\\') { j++; continue; } if (c === s) s = null; continue; } if (c === '"' || c === "'" || c === '`') { s = c; continue; } if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') { d--; if (d === 0) return [i, j + 1]; } }
  throw new Error('literal sense tancar ' + name);
}
const get = n => { const [a, b] = litSpan(html, n); return Function('return ' + html.slice(a, b))(); };
const Tc = get('Tc'), Fc = get('Fc'), PeriodTema = get('PeriodTema');
const scripts = [...html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => ({ attrs: m[1] || '', body: m[2] }));

test('tots els scripts d\'index.html tenen sintaxi vàlida', () => {
  assert.ok(scripts.length >= 15);
  for (const s of scripts) { if (/application\/json/.test(s.attrs)) JSON.parse(s.body); else new vm.Script(s.body); }
});

test('banc de preguntes: 4 opcions, una correcta, sense duplicats ni camps buits', () => {
  const ids = new Set();
  for (const q of Tc) {
    assert.ok(!ids.has(q.id), 'id duplicat ' + q.id); ids.add(q.id);
    assert.strictEqual(q.o.length, 4, q.id + ': opcions');
    assert.ok(Number.isInteger(q.c) && q.c >= 0 && q.c < 4, q.id + ': correcta');
    assert.strictEqual(new Set(q.o.map(x => String(x).trim().toLowerCase())).size, 4, q.id + ': opcions repetides');
    assert.ok(q.q && q.q.trim() && q.o.every(x => String(x).trim()), q.id + ': text buit');
    assert.ok(q.p in PeriodTema, q.id + ': període desconegut ' + q.p);
    if (q.oe) assert.strictEqual(q.oe.length, 4, q.id + ': traducció de les opcions');
  }
  assert.ok(Tc.length >= 1890);
});

test('targetes i proves oficials ben formades', () => {
  const ids = new Set();
  for (const f of Fc) { assert.ok(!ids.has(f.id), 'id duplicat ' + f.id); ids.add(f.id); assert.ok(f.front && f.back && f.p in PeriodTema, f.id); }
  const of = JSON.parse(scripts.find(s => /id="tl-oficials"/.test(s.attrs)).body).exams;
  assert.strictEqual(of.length, 9);
  for (const e of of) for (const q of e.q) assert.ok(q.o.length >= 3 && q.c >= 0 && q.c < q.o.length, e.k + '#' + q.n);
});

/* nucli (repàs espaiat + còpia de seguretat) en un entorn aïllat */
function core(initial, opts) {
  const store = new Map(Object.entries(initial || {})), toasts = [];
  const localStorage = {
    get length() { return store.size; }, key: i => [...store.keys()][i], getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => { if (opts && opts.full && opts.full(k, store)) throw new Error('QuotaExceededError'); store.set(k, String(v)); }, removeItem: k => { store.delete(k); }
  };
  const el = { setAttribute() {}, set textContent(v) { toasts.push(v); }, className: '' };
  const win = { addEventListener() {}, dispatchEvent() {}, localStorage };
  const ctx = vm.createContext({ window: win, localStorage, document: { getElementById: () => null, createElement: () => el, body: { appendChild() {} } }, CustomEvent: function () {}, setTimeout, clearTimeout, Date, JSON, Math, Object, Array, Error });
  vm.runInContext(scripts.find(s => s.body.includes('window.TlSRS =')).body, ctx);
  return { S: win.TlSRS, B: win.TlBackup, shuf: win.TlShufQ, store, toasts, put: win.TlStore.set };
}

test('repàs espaiat: primer encert torna demà, error torna a la caixa 1 i surt de «Errades» amb 3 encerts seguits', () => {
  const { S } = core();
  S.rec('a', true); assert.strictEqual(S.get('a').b, 1); assert.deepStrictEqual([...S.due()], []);
  S.rec('a', true); assert.strictEqual(S.get('a').b, 2);
  S.rec('a', false); assert.strictEqual(S.get('a').b, 1); assert.deepStrictEqual([...S.due()], ['a']); assert.deepStrictEqual([...S.errs()], ['a']);
  S.rec('a', true); S.rec('a', true); assert.deepStrictEqual([...S.errs()], ['a']);
  S.rec('a', true); assert.deepStrictEqual([...S.errs()], []);
});

test('barreja d\'opcions: la resposta correcta segueix sent la mateixa', () => {
  const { shuf } = core(), q = { id: 'x', q: '?', o: ['a', 'b', 'c', 'd'], oe: ['A', 'B', 'C', 'D'], c: 2 };
  for (let i = 0; i < 50; i++) { const r = shuf(q); assert.strictEqual(r.o[r.c], 'c'); assert.strictEqual(r.oe[r.c], 'C'); assert.deepStrictEqual([...r.o].sort(), ['a', 'b', 'c', 'd']); }
});

test('còpia de seguretat: exporta sense memòries cau ni exàmens en curs i rebutja fitxers no vàlids sense tocar res', () => {
  const init = { 'talaia:v1': '{"quiz":{"answered":3}}', 'talaia:srs:v1': '{"q1":{"b":2,"d":0,"w":0,"k":0,"n":2}}', 'talaia:tr:es:v1': '{"a":"b"}', 'talaia:run:sim': '{}', 'altra': 'x' };
  const { B, store } = core(init), d = B.dump();
  assert.deepStrictEqual(Object.keys(d.data).sort(), ['talaia:srs:v1', 'talaia:v1']);
  for (const bad of [null, {}, { app: 'Talaia' }, { app: 'Altra', data: {} }, { app: 'Talaia', data: {} }, { app: 'Talaia', data: { 'talaia:v1': { a: 1 } } }, { app: 'Talaia', data: { 'talaia:v1': 'no és json' } }, { app: 'Talaia', data: { 'talaia:srs:v1': '[1,2]' } }]) {
    assert.throws(() => B.restore(bad)); assert.strictEqual(store.get('talaia:v1'), init['talaia:v1']);
  }
  B.restore({ app: 'Talaia', data: { 'talaia:v1': '{"quiz":{"answered":9}}', 'altra': 'no' } });
  assert.strictEqual(store.get('talaia:v1'), '{"quiz":{"answered":9}}'); assert.strictEqual(store.get('altra'), 'x');
});

test('restauració: si el dispositiu és ple es desfà tot', () => {
  const init = { 'talaia:v1': '{"a":1}', 'talaia:srs:v1': '{}' };
  const { B, store } = core(init, { full: (k, st) => k === 'talaia:srs:v1' && st.get('talaia:v1') === '{"a":2}' });
  assert.throws(() => B.restore({ app: 'Talaia', data: { 'talaia:v1': '{"a":2}', 'talaia:srs:v1': '{"x":{"b":1}}' } }), /espai/);
  assert.strictEqual(store.get('talaia:v1'), '{"a":1}');
});

test('emmagatzematge ple: allibera les memòries cau i, si no n\'hi ha prou, avisa', () => {
  let blocked = true;
  const a = core({ 'talaia:tr:es:v1': 'x'.repeat(100) }, { full: (k, st) => st.has('talaia:tr:es:v1') });
  assert.strictEqual(a.put('talaia:v1', '{}'), true); assert.ok(!a.store.has('talaia:tr:es:v1')); assert.strictEqual(a.toasts.length, 0);
  const b = core({}, { full: () => blocked });
  assert.strictEqual(b.put('talaia:v1', '{}'), false); assert.strictEqual(b.toasts.length, 1);
});

test('PWA: manifest i service worker', () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.strictEqual(man.start_url, './');
  for (const i of man.icons) assert.ok(fs.existsSync(path.join(ROOT, i.src)), i.src);
  assert.ok(/<link rel="manifest" href="manifest\.webmanifest"/.test(html));
  new vm.Script(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'));
});
