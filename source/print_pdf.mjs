// Print the HTML deck to PDF, one 1920x1080 page per slide, with headless Chrome over CDP (no extra packages).
// Usage (from the seminar folder): node source/print_pdf.mjs Agents_with_Swarm_Intelligence.html . <scratch dir>
// Writes Agents_with_Swarm_Intelligence_EN.pdf and _AR.pdf, and pictures of each printed page in <scratch dir>.
// The device scale factor is 1.5 on purpose: at 2, Chrome 158 never finishes Page.printToPDF for this deck (too many big canvases).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [deckFile, outDir, checkDir] = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const profile = path.join(checkDir, 'chrome-profile');
fs.mkdirSync(checkDir, { recursive: true });

const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === 'page');
      if (p) return p.webSocketDebuggerUrl;
    } catch (e) { /* Chrome is still starting */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

let ws, seq = 0;
const waiting = new Map(), events = [];
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => { waiting.set(id, { res, rej, method }); setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); rej(new Error('no answer in 60 s: ' + method)); } }, 60000); });
}
function waitEvent(name, ms = 30000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout: ' + name)), ms);
    events.push({ name, fn: (p) => { clearTimeout(t); res(p); } });
  });
}
async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('page error: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}

async function printLang(lang) {
  const url = pathToFileURL(path.resolve(deckFile)).href + '?pdf=' + lang + '#' + lang;
  log(lang, 'loading');
  const loaded = waitEvent('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
  await js('document.fonts.ready.then(() => 1)');
  await sleep(1500);                                                    // the web fonts are added by the page script
  await js('document.fonts.ready.then(() => 1)');
  // The control bar takes some height under the deck. Make the window taller by that much, so the stage is drawn at scale 1.
  const extra = await js('window.innerHeight - document.getElementById("deck").clientHeight');
  if (extra > 0) {
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080 + extra, deviceScaleFactor: 1.5, mobile: false });
    await sleep(800);
  }
  const info = await js(`({ lang: Deck.lang, n: Deck.count, scale: Deck.scale, reduce: Deck.reduce,
    plex: document.fonts.check('600 24px "IBM Plex Sans Arabic"'), inter: document.fonts.check('600 24px Inter') })`);
  log(lang, JSON.stringify(info));
  if (info.lang !== lang || info.n !== 11 || info.scale !== 1) throw new Error('unexpected deck state');
  // Visit every slide, so that each moving picture runs for a while and keeps a natural frame.
  for (let i = 0; i < info.n; i++) {
    log(lang, 'slide', i + 1);
    await js(`Deck.go(${i}), 1`);
    await sleep(2600);
  }
  await js('Deck.go(0), 1');
  await sleep(300);
  // A printed page shows every step. No step is "current", so the marking frames on slide 4 stay hidden.
  await js(`document.querySelectorAll('[data-step]').forEach(function (e) { e.classList.add('is-on'); e.classList.remove('is-now'); }), 1`);
  // The keyboard hint on slide 1 means nothing on paper.
  await js('document.querySelectorAll(".s-title .hint").forEach(function (e) { e.style.visibility = "hidden"; }), 1');
  await sleep(500);                                                     // the step transitions take 0.3 s
  log(lang, 'printing');
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, paperWidth: 20, paperHeight: 11.25,
    marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, displayHeaderFooter: false, generateTaggedPDF: true });
  const out = path.join(outDir, 'Agents_with_Swarm_Intelligence_' + lang.toUpperCase() + '.pdf');
  fs.writeFileSync(out, Buffer.from(pdf.data, 'base64'));
  log(lang, 'pdf done');
  // Pictures of the print layout, 4 slides per sheet, for checking by eye.
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(300);
  for (let i = 0; i < info.n; i++) {
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: i * 1080, width: 1920, height: 1080, scale: 0.5 } });
    fs.writeFileSync(path.join(checkDir, `${lang}_${String(i + 1).padStart(2, '0')}.png`), Buffer.from(shot.data, 'base64'));
  }
  const h = await js('document.documentElement.scrollHeight');
  await send('Emulation.setEmulatedMedia', { media: '' });
  console.log(lang, 'written', out, fs.statSync(out).size, 'bytes; print layout height', h);
}

try {
  ws = new WebSocket(await target());
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) {
      const w = waiting.get(d.id); waiting.delete(d.id);
      if (d.error) w.rej(new Error(w.method + ': ' + d.error.message)); else w.res(d.result);
    } else if (d.method) {
      for (let i = events.length - 1; i >= 0; i--) if (events[i].name === d.method) { events[i].fn(d.params); events.splice(i, 1); }
      if (d.method === 'Runtime.exceptionThrown') console.log('PAGE EXCEPTION', JSON.stringify(d.params).slice(0, 300));
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1.5, mobile: false });
  for (const lang of ['en', 'ar']) await printLang(lang);
} finally {
  try { ws && ws.close(); } catch (e) { /* closing */ }
  chrome.kill();
}
