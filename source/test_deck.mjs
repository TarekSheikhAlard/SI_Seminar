// Tests for the built deck. Run: node build.mjs && node test_deck.mjs
import fs from 'node:fs';

const root = new URL('.', import.meta.url);
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '   [' + detail + ']' : ''));
  if (!ok) failed++;
}
function readOr(p) {
  try { return fs.readFileSync(new URL(p, root), 'utf8'); } catch (e) { return null; }
}
function end() {
  console.log(failed ? '\n' + failed + ' TEST(S) FAILED' : '\nALL DECK TESTS PASSED');
  process.exit(failed ? 1 : 0);
}

const html = readOr('dist/index.html');
const enRaw = readOr('src/i18n.en.json'), arRaw = readOr('src/i18n.ar.json');
check('the build output exists', html !== null);
check('both dictionaries exist', enRaw !== null && arRaw !== null);
if (html === null || enRaw === null || arRaw === null) end();
const en = JSON.parse(enRaw), ar = JSON.parse(arRaw);

// ---- structure of the page
check('the page starts with a doctype', /^<!DOCTYPE html>/i.test(html));
check('the page has a title', /<title>[^<]+<\/title>/.test(html));
const parts = html.split('<section class="slide').slice(1);
check('the deck has 12 slides', parts.length === 12, parts.length + ' found');
const kb = Math.round(Buffer.byteLength(html) / 1024);
check('the page is one file under 400 KB', kb < 400, kb + ' KB');
check('no script or image comes from another host', !/<script[^>]+src=/i.test(html) && !/<img[^>]+src=["']https?:/i.test(html));
check('style sheets come only from Google Fonts', [...html.matchAll(/<link[^>]+href="([^"]+)"/g)].every((m) => m[1].startsWith('https://fonts.googleapis.com/')));
// A <link rel="stylesheet"> in the page blocks the first paint and the scripts. On a network that hangs
// (venue Wi-Fi without internet), the screen stays white. A script adds the font link instead.
check('no style sheet link blocks the page', !/<link[^>]+rel="stylesheet"/i.test(html), (html.match(/<link[^>]+rel="stylesheet"[^>]*>/i) || [''])[0].slice(0, 60));
check('a script still loads the web fonts', /createElement\('link'\)[\s\S]{0,300}fonts\.googleapis\.com\/css2/.test(html));

let scriptsOk = true, scriptErr = '';
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  try { new Function(m[1]); } catch (e) { scriptsOk = false; scriptErr = e.message; }
}
check('every script parses', scriptsOk, scriptErr);

// ---- click steps: a slide with data-steps="n" has the steps 1..n
let stepsOk = true, stepsDetail = [];
parts.forEach((p, i) => {
  const n = +((p.match(/^[^>]*data-steps="(\d+)"/) || [])[1] || 0);
  const found = [...new Set([...p.matchAll(/data-step="(\d+)"/g)].map((m) => +m[1]))].sort((a, b) => a - b);
  const want = Array.from({ length: n }, (_, k) => k + 1);
  if (found.join() !== want.join()) { stepsOk = false; stepsDetail.push('slide ' + (i + 1) + ': has ' + found.join() + ', needs ' + want.join()); }
});
check('click steps are complete on every slide', stepsOk, stepsDetail.join('; '));

const canv = [...html.matchAll(/<canvas[^>]*>/g)].map((m) => m[0]);
check('every canvas has a text label or is marked as decoration', canv.every((c) => /data-t-label=|aria-hidden="true"/.test(c)), canv.length + ' canvases');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
check('every id is used once', dup.length === 0, dup.join(', '));

// ---- text keys
const used = new Set();
for (const m of html.matchAll(/data-t(?:-label)?="([^"]+)"/g)) used.add(m[1]);
for (const m of html.matchAll(/\bT\('([^']+)'\)/g)) used.add(m[1]);
// A key built from a prefix and a number, for example T('s11.v' + SIM.verdict(ans)), uses every key "<prefix><number>".
for (const m of html.matchAll(/\bT\('([^']+)' \+/g)) for (const k of Object.keys(en)) if (k.startsWith(m[1]) && /^\d+$/.test(k.slice(m[1].length))) used.add(k);
const ke = Object.keys(en).sort(), ka = Object.keys(ar).sort();
const missEn = [...used].filter((k) => !(k in en)), missAr = [...used].filter((k) => !(k in ar));
check('every text key exists in English', missEn.length === 0, missEn.join(', '));
check('every text key exists in Arabic', missAr.length === 0, missAr.join(', '));
check('English and Arabic have the same keys', ke.join('|') === ka.join('|'), ke.filter((k) => !(k in ar)).concat(ka.filter((k) => !(k in en))).join(', '));
check('no text is empty', ke.every((k) => String(en[k]).trim()) && ka.every((k) => String(ar[k]).trim()));
const unused = ke.filter((k) => !used.has(k));
check('no dictionary key is unused', unused.length === 0, unused.join(', '));
check('English text is filled into the page before any script runs', !/data-t="[^"]+"[^>]*><\//.test(html.split('<script>')[0]));

// ---- Arabic
const latinOk = (k) => k.endsWith('.src') || k === 'ui.lang';
const noArabic = ka.filter((k) => /[A-Za-z]/.test(ar[k]) && !/[؀-ۿ]/.test(ar[k]) && !latinOk(k));
check('Arabic texts are written in Arabic', noArabic.length === 0, noArabic.join(', '));
check('Arabic texts use Western digits', ka.every((k) => !/[٠-٩۰-۹]/.test(ar[k])));
// "1 million" is "مليون" in Arabic, so these two texts may differ by the digit 1.
const numOk = new Set(['s9.b.t']);
const nums = (s) => (String(s).replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []).sort().join(' ');
const diff = ke.filter((k) => k in ar && nums(en[k]) !== nums(ar[k]) && !numOk.has(k));
check('each text has the same numbers in English and Arabic', diff.length === 0, diff.map((k) => k + ' (' + nums(en[k]) + ' / ' + nums(ar[k]) + ')').join('; '));

// ---- the verified facts are on the slides
const allEn = ke.map((k) => en[k]).join('\n');
for (const f of ['8.4 million', '26%']) {
  check('fact on a slide: ' + f, allEn.includes(f));
}

// ---- facts keep the context of their source (final review)
check('slide 8: about 400 queries are "for one decision", as the paper says, not "in one step"', /one decision/.test(en['s8.eng'] || '') && !/step/i.test(en['s8.eng'] || '') && /قرار واحد/.test(ar['s8.eng'] || '') && !/الخطوة/.test(ar['s8.eng'] || ''));

// ---- slide 4: how one AI ant works inside the 2025 study (the paper's Figure 1, its prompt and its answer)
const s4 = parts[3] || '';
check('slide 4 is the toolchain slide', /^[^>]*id="s4"[^>]*data-n="4"/.test(s4) && s4.includes('data-t="s4.title"'));
const fig = (s4.match(/<img[^>]*>/) || [''])[0];
check('slide 4 shows the paper\'s Figure 1 as an image inside the page (works offline)', /src="data:image\/png;base64,[A-Za-z0-9+\/=]{20000,}"/.test(fig), fig.slice(0, 60));
check('the Figure 1 image has a text label in both languages', /data-t-label="s4\.fig"/.test(fig) && /NetLogo/.test(en['s4.fig'] || '') && /GPT/.test(en['s4.fig'] || '') && /[؀-ۿ]/.test(ar['s4.fig'] || ''));
const marks = [...s4.matchAll(/class="mk[^"]*" data-step="(\d)"/g)].map((m) => +m[1]);
check('each click step on slide 4 marks a part of the figure', [1, 2, 3, 4].every((k) => marks.includes(k)), marks.join());
check('slide 4 shows the real prompt and the real answer from the paper, left to right', /dir="ltr"[^>]*>[\s\S]*Highest Pheromone Concentration[\s\S]*Carrying Food Status/.test(s4) && /"drop-pheromone"/.test(s4) && /"move-forward"/.test(s4));
check('slide 4 shows only the figure: the speaker says the points', !/class="steps"/.test(s4) && !/data-t="s4\.(st|q)/.test(s4));
const srcSlides = readOr('src/slides.html') || '';
check('slide 4 uses the copy of Figure 1 without the text inside the boxes', /<img src="fig1_toolchain_plain\.png"/.test(srcSlides) && !/fig1_toolchain\.png/.test(srcSlides));
const figW = +((readOr('src/styles.css') || '').match(/\.fig\{[^}]*?width:(\d+)px/) || [])[1] || 0;
check('slide 4: the figure is big (at least 1100px wide on the 1920px stage)', figW >= 1100, figW + 'px');

// ---- slide 5: the results of the ant study, only numbers that the paper states
const s5 = parts[4] || '';
check('slide 5 is the results slide', /^[^>]*id="s5"[^>]*data-n="5"/.test(s5) && s5.includes('data-t="s5.title"'));
const bars = [...s5.matchAll(/class="rb[^"]*"[^>]*data-v="(\d+)" data-sd="(\d+)"/g)].map((m) => m[1] + '±' + m[2]).join(' ');
check('slide 5 compares only the original rules (85±20) and GPT-4o (85±7): no bar for the mix', bars === '85±20 85±7' && !s5.includes('s5.b3'), bars);
const t5 = Object.keys(en).filter((k) => k.startsWith('s5.')).map((k) => en[k]).join(' ');
for (const f of ['10 ants', '3 food sources', '1000 steps', '5 runs']) check('slide 5 states the setup or result: ' + f, t5.includes(f));
check('slide 5 says "about the same", not "exactly"', /about/i.test(en['s5.title'] + en['s5.f2.t']) && !/exact/i.test(t5));
check('slide 5 cites the paper', en['s5.src'] === en['s3.src'] && s5.includes('data-t="s5.src"'));
check('slide 4 cites the paper', en['s4.src'] === en['s3.src'] && s4.includes('data-t="s4.src"'));

// ---- slide 9: inside the New York study (Figure 1 of the paper and its real prompt template)
const s9 = parts[8] || '';
check('slide 9 is the new ABM slide, right after slide 8', /^[^>]*id="s8b"[^>]*data-n="9"/.test(s9) && /^[^>]*id="s8"[^>]*data-n="8"/.test(parts[7] || ''));
check('slide 9 shows the figure as an image inside the page (works offline)', /<img src="data:image\/jpeg;base64,[A-Za-z0-9+\/=]{20000,}"[^>]*data-t-label="s8b\.fig"/.test(s9));
check('slide 9 shows the real prompt template of the paper, left to right',
  /<pre dir="ltr">You are a <b class="ph">\{gender\}<\/b> of age/.test(s9) && /do you choose to isolate at home\? \(isolation behavior\)/.test(s9) && /Give one sentence explaining your choice\.<\/pre>/.test(s9));
const words = (s) => String(s).replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
const shortKeys = ['s8.a.t', 's8.b.t', 's8.c.t', 's8b.t1', 's8b.t2', 's8b.t3', 's8b.t4'];
check('slides 8 and 9: each bold heading has a short line of at most 6 words (English)', shortKeys.every((k) => words(en[k]) <= 6), shortKeys.map((k) => k + '=' + words(en[k])).join(' '));
check('slide 9: 3 queries per archetype, as the paper says (M = 3)', /3 times per archetype/.test(en['s8b.eng'] || ''));
check('slide 9 cites the same paper as slide 8', (en['s8b.src'] || '').startsWith(en['s8.src'].replace(/\.$/, '')));

// ---- slides 10 and 11: a light conclusion, then Thank you (the short version of the deck)
const s9r = parts[9] || '', s10 = parts[10] || '', s11 = parts[11] || '';
check('slide 10 is the information slide (fake news), right after the New York slides, with its rumour demo', /^[^>]*id="s9"[^>]*data-n="10"/.test(s9r) && s9r.includes('id="cv-rumour"') && s9r.includes('id="u-bots"'));
check('slide 11 is the conclusion, with three points revealed by clicks', /^[^>]*id="s10"[^>]*data-n="11"[^>]*data-steps="3"/.test(s10) && ['s10.t1', 's10.t2', 's10.t3'].every((k) => s10.includes('data-t="' + k + '"')));
check('slide 12 is the last slide and says Thank you', /^[^>]*id="s11"[^>]*data-n="12"/.test(s11) && en['s11.title'] === 'Thank you' && /شكراً/.test(ar['s11.title'] || '') && parts.length === 12);
check('the other slides of the long version are gone (norms, evidence, mixed swarms, checklist)', !/data-t="s(1[2-4])./.test(html) && !/cv-norms|v-score/.test(html));
check('slide 11 repeats only what the slides showed: the 8.4 million agents and one real deployment', /8\.4 million/.test(en['s10.t3']) && /only one is a real deployment/.test(en['s10.t2']));
check('the title slide does not promise a number of minutes', !/\d/.test(en['s1.kicker']) && !/\d/.test(ar['s1.kicker']) && !/minute|دقيقة/.test(en['s1.kicker'] + ar['s1.kicker']));

// ---- every demo is bound to the slide that holds its canvas
const bind = [...html.matchAll(/make\(\{ slide: (\d+), canvas: '([^']+)'/g)];
const wrong = bind.filter((m) => !(parts[+m[1] - 1] || '').includes('id="' + m[2] + '"')).map((m) => m[2] + ' on slide ' + m[1]);
check('every demo runs on the slide that shows its canvas', bind.length >= 6 && wrong.length === 0, bind.length + ' demos; ' + wrong.join(', '));

// ---- demos use the settings that test_sims.mjs checks
check('the slide 6 road is drawn with SIM.roadView (a straight highway, tested), not as a ring', /slide: 6, canvas: 'cv-road'/.test(html) && /SIM\.roadView\(/.test(html) && !/ctx\.arc\(X1, CY, RR/.test(html));
check('the slide 6 picture is described as a highway, not a ring road', /highway/i.test(en['s6.alt']) && !/ring/i.test(en['s6.alt']) && !/دائري/.test(ar['s6.alt']));
check('slide 6: the highway has no side roads (the user asked to remove them)',
  !/ramp|RAMP|ROUNDABOUTS|CROSSROADS|var SIDE|onRamp|lanePath/.test(html));
check('slide 6: the text does not mention side roads', !/side road|exit|cross street/i.test(en['s6.alt']) && !/طريق جانبي|مخرج|تقاطع|دوّار/.test(ar['s6.alt']));
check('slide 6: switching the agents on also starts a paused demo (otherwise the sign numbers cannot change)',
  /agents: function \(v\) \{ s\.agents = v; if \(v\) d\.play\(\);/.test(html) && /d\.play = function \(\)/.test(html));
check('the slide 3 demo starts from SIM.viewInit (tested settings)', /slide: 3[\s\S]{0,40}canvas: 'cv-view'/.test(html) && /s = SIM\.viewInit\(\)/.test(html));

// ---- text size inside the slides (the control bar below the slides is not a slide)
const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
const stageCss = css.split('/* == chrome == */')[0];
check('the style sheet marks where the control bar starts', css.includes('/* == chrome == */'));
const small = [...stageCss.matchAll(/font(?:-size)?:[^;{}]*?(\d+(?:\.\d+)?)px/g)].map((m) => +m[1]).filter((x) => x < 22);
check('no text in a slide is smaller than 22px', small.length === 0, small.join(', '));
const canvasFonts = [...html.matchAll(/ctx\.font\s*=\s*'[^']*?(\d+)px/g)].map((m) => +m[1]).filter((x) => x < 22);
check('no text drawn in a demo is smaller than 22px', canvasFonts.length === 0, canvasFonts.join(', '));

// ---- several browsers kept in step (src/sync.js and serve.mjs)
const serve = readOr('serve.mjs') || '';
const demoIds = [...html.matchAll(/make\(\{ slide: (\d+), canvas: '[^']+', id: '(\w+)'/g)];
check('the six demos with controls have an id, so that they can be kept in step', demoIds.length === 6, demoIds.map((m) => m[2]).join());
check('every demo with an id can be built again and has actions or only a play button',
  demoIds.every((m) => new RegExp("id: '" + m[2] + "'[\\s\\S]{0,400}?reset: function").test(html)));
check('the page has the sync module and works alone when it has no server', /Deck\.net = \{\}/.test(html) && /\^https\?:\$/.test(html) && /function live\(\) \{ return !!\(Deck\.net && Deck\.net\.live\(\)\); \}/.test(html));
check('the server relays events with a time a little in the future, never earlier than the one before', /\/sync\/stream/.test(serve) && /\/sync\/send/.test(serve) && /Math\.max\(Date\.now\(\) \+ LEAD, lastT\)/.test(serve));
check('no demo uses Math.random or the clock inside its simulation (the same events give the same picture)', !/Math\.random/.test(readOr('src/sims.js') || '') && !/Math\.random|Date\.now/.test((readOr('src/demos.js') || '').replace(/\/\*[\s\S]*?\*\//g, '')));
check('the timer, slide moves and every control go through the server in a synced session',
  /Deck\.net\.nav\(/.test(html) && /Deck\.net\.timer\(/.test(html) && /Deck\.net\.act\(/.test(html) && /Deck\.net\.play\(/.test(html));

end();
