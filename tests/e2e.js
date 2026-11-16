#!/usr/bin/env node
/*
 * Talaia · proves d'extrem a extrem (opcional; cal Playwright: `npm i -D playwright` o NODE_PATH cap a una instal·lació)
 *   node tests/e2e.js
 * Arrenca un servidor local, obre l'app a 390 px i comprova els fluxos principals i els errors corregits.
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP: Playwright no està instal·lat.'); process.exit(0); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let fails = 0; const errors = [];
function ok(cond, name) { console.log((cond ? '  ok   ' : '  FAIL ') + name); if (!cond) fails++; }

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const URL = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ca-ES' });
  await ctx.route(/fonts\.(googleapis|gstatic)|translate\.googleapis|mymemory|wikipedia/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console: ' + m.text()); });
  let dialogs = []; let accept = true;
  page.on('dialog', d => { dialogs.push(d.message()); accept ? d.accept() : d.dismiss(); });
  const home = async () => { await page.goto(URL); await page.waitForSelector('.nav-btn'); };
  const nav = t => page.locator('.nav-btn', { hasText: t }).click();
  const main = () => page.evaluate(() => document.querySelector('main').innerText);
  const ls = k => page.evaluate(k => localStorage.getItem(k), k);

  console.log('Inici');
  await home();
  ok(/Talaia/.test(await page.title()), 'títol');
  ok(await page.locator('.tool').count() >= 10, 'eines a l\'inici');
  ok(await page.locator('.nav-btn[aria-current="page"]').count() === 1, 'navegació amb aria-current');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sense desbordament horitzontal');

  console.log('Tocs ràpids');
  await nav('Test');
  await page.locator('.pill', { hasText: 'Bàsic' }).tap(); await page.waitForTimeout(100); await page.locator('.pill', { hasText: /^20$/ }).tap();
  await page.waitForTimeout(200);
  ok(await page.locator('.pill.on', { hasText: /^20$/ }).count() === 1, 'dos tocs seguits en botons diferents compten tots dos');
  await page.locator('.pill', { hasText: 'Tots' }).nth(1).tap(); await page.locator('.pill', { hasText: /^5$/ }).tap();

  console.log('Test');
  await page.locator('button', { hasText: 'Comença el test' }).click();
  for (let i = 0; i < 5; i++) {
    const show = page.locator('button', { hasText: 'Mostra les opcions' }); if (await show.count()) await show.click();
    await page.locator('.opt').first().click();
    if (i === 1) { /* les estadístiques es desen a cada resposta */ const st = JSON.parse(await ls('talaia:v1')); ok(st.quiz.answered === 2, 'estadístiques desades a cada resposta'); }
    ok(await page.locator('.explain').count() === 1 || i > 0, 'explicació després de respondre');
    await page.locator('main button.btn-gold').last().click();
  }
  ok(/Resultat del test/i.test(await main()), 'pantalla de resultat');
  ok(JSON.parse(await ls('talaia:v1')).quiz.answered === 5, 'total de respostes correcte (sense comptar dues vegades)');

  console.log('Simulacre: es desa i es reprèn');
  await nav('Simulacre');
  await page.locator('button', { hasText: 'Comença el simulacre' }).click();
  await page.locator('.opt').nth(1).click();
  await page.locator('.tl-qn').nth(4).click(); await page.locator('.opt').nth(2).click();
  ok(!!(await ls('talaia:run:sim')), 'examen en curs desat');
  accept = false; dialogs = [];
  await nav('Inici'); await page.waitForTimeout(150);
  ok(dialogs.length === 1 && await page.locator('.tl-qn').count() === 30, 'avís en sortir d\'un examen en curs');
  accept = true;
  await page.reload(); await page.waitForSelector('.nav-btn');
  ok(/a mig fer/.test(await main()), 'l\'inici avisa que hi ha un examen a mig fer');
  await nav('Simulacre');
  ok(await page.locator('.tl-resume').count() === 1, 'targeta per reprendre');
  await page.locator('.tl-resume button', { hasText: 'Reprèn-lo' }).click();
  ok(await page.locator('.tl-qn.ans').count() === 2, 'les respostes es conserven en reprendre');
  ok(await page.locator('.tl-qn.cur').innerText() === '5', 'es reprèn a la mateixa pregunta');
  const clock = await page.locator('.tl-clock').innerText(); ok(/^3[45]:\d\d$/.test(clock.trim()), 'rellotge en marxa (' + clock.trim() + ')');
  dialogs = []; await page.locator('button', { hasText: 'Lliura l\'examen' }).click();
  ok(/Resultat del simulacre/i.test(await main()), 'resultat del simulacre');
  ok((await ls('talaia:run:sim')) === null, 'l\'examen desat s\'esborra en lliurar');
  ok(JSON.parse(await ls('talaia:v1')).exams.length === 1, 'un sol resultat desat');

  console.log('Proves oficials: pràctica sense doble registre');
  await nav('Més'); await page.locator('main button', { hasText: 'Proves oficials' }).click();
  await page.locator('button', { hasText: 'Pràctica' }).first().click();
  const qid = await page.evaluate(() => JSON.parse(localStorage.getItem('talaia:run:of')).qs[0].id);
  await page.locator('.opt').first().click();
  const n1 = await page.evaluate(id => JSON.parse(localStorage.getItem('talaia:srs:v1'))[id].n, qid);
  for (let i = 0; i < 29; i++) await page.locator('main .row .btn', { hasText: 'Següent' }).click();
  await page.locator('button', { hasText: 'Acaba' }).click();
  const n2 = await page.evaluate(id => JSON.parse(localStorage.getItem('talaia:srs:v1'))[id].n, qid);
  ok(n1 === 1 && n2 === 1, 'cada resposta es registra una sola vegada (' + n1 + ' → ' + n2 + ')');

  console.log('Còpia de seguretat');
  const dump = await page.evaluate(() => window.TlBackup.dump());
  ok(dump.app === 'Talaia' && dump.data['talaia:v1'] && !Object.keys(dump.data).some(k => /^talaia:(tr|run):/.test(k)), 'exportació sense memòries cau ni exàmens en curs');
  const bad = await page.evaluate(() => { const before = localStorage.getItem('talaia:v1'); try { window.TlBackup.restore({ app: 'Talaia', data: { 'talaia:v1': { quiz: 1 } } }); return 'acceptat'; } catch (e) { return localStorage.getItem('talaia:v1') === before ? 'rebutjat' : 'corromput'; } });
  ok(bad === 'rebutjat', 'un fitxer no vàlid es rebutja sense tocar el progrés');
  const good = await page.evaluate(d => { try { window.TlBackup.restore(d); return true; } catch (e) { return false; } }, dump);
  ok(good, 'una còpia vàlida es restaura');

  console.log('Pantalles');
  for (const t of ['Repàs', 'Més']) { await home(); await nav(t); ok((await main()).length > 50, 'pantalla ' + t); }
  await home();
  for (const t of ['Targetes', 'Cronologia', 'Dates bessones', 'Patrons de les proves', 'Jocs d\'associació', 'Veritat o fals', 'Completa', 'Psicotècnic', 'Les meves dificultats']) {
    await home(); await page.locator('.tool', { hasText: t }).first().click(); await page.waitForTimeout(150);
    ok((await main()).length > 50, 'pantalla ' + t);
  }
  await home(); await page.locator('#tle-fab').click(); ok(await page.locator('#tle[role="dialog"]').isVisible(), 'Estatut s\'obre com a diàleg');
  await page.keyboard.press('Escape'); ok(!(await page.locator('#tle').isVisible()), 'Escape tanca l\'Estatut');
  await page.locator('#tlv-fab').click(); ok(await page.locator('#tlv[role="dialog"]').isVisible(), 'Examen per veu s\'obre com a diàleg');
  await page.keyboard.press('Escape'); ok(!(await page.locator('#tlv').isVisible()), 'Escape tanca l\'Examen per veu');

  console.log('Castellà');
  await home(); await page.locator('.langsw-b', { hasText: 'ES' }).click(); await page.waitForTimeout(300);
  ok(/Inicio/.test(await page.locator('.nav').innerText()), 'interfície en castellà');
  await page.locator('.langsw-b', { hasText: 'CA' }).click();

  console.log('Teclat i amplades');
  await home(); await nav('Test'); await page.locator('button', { hasText: 'Comença el test' }).click();
  await page.keyboard.press('Enter'); ok(await page.locator('.opt').count() === 4, 'Retorn mostra les opcions');
  await page.keyboard.press('b'); ok(await page.locator('.explain').count() === 1, 'la tecla B tria la segona opció');
  ok(await page.locator('.opt').nth(1).evaluate(e => /correct|wrong/.test(e.className)), 'l\'opció triada queda marcada');
  for (const [w, h] of [[768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h }); await home();
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'sense desbordament a ' + w + ' px');
    if (w >= 1024) ok(await page.locator('.nav').evaluate(e => e.getBoundingClientRect().width < 120 && e.getBoundingClientRect().height > 500), 'barra lateral a l\'escriptori');
  }
  await page.setViewportSize({ width: 390, height: 844 });

  ok(errors.length === 0, 'cap error de consola' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); server.close();
  console.log(fails ? '\n' + fails + ' proves fallades' : '\nTot correcte');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
