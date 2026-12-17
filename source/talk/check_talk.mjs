// Checks the talk files against each other and against the deck text.
// Run: node check_talk.mjs   (from seminar_agents_swarm/source/talk)
import fs from 'node:fs';
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const en = read('talk.en.json'), ar = read('talk.ar.json');
const deckEn = Object.values(read('../src/i18n.en.json')).join('\n');
// "1 million" is "مليون" in Arabic, without the digit 1.
const nums = (s) => (String(s).replace(/\*\*/g, '').replace(/\b1 million\b/g, 'million').match(/\d+(?:[.,:]\d+)*/g) || []);
let problems = 0;
// 1. the same slides, start times and numbers in both languages
en.script.slides.forEach((s, i) => {
  const a = ar.script.slides[i];
  const ne = nums(s.paragraphs.join(' ')).sort().join(' '), na = nums(a.paragraphs.join(' ')).sort().join(' ');
  const me = nums(s.meta).filter((x) => x.includes(':')).join(' '), ma = nums(a.meta).filter((x) => x.includes(':')).join(' ');
  if (ne !== na) { problems++; console.log(`slide ${i + 1}: numbers differ\n  EN ${ne}\n  AR ${na}`); }
  if (me !== ma) { problems++; console.log(`slide ${i + 1}: times differ: EN ${me} / AR ${ma}`); }
  if (en.cheat.rows[i][3] !== ar.cheat.rows[i][3] || !s.meta.includes(en.cheat.rows[i][3])) { problems++; console.log(`slide ${i + 1}: start time not the same in the cheat sheet and the script`); }
});
// 2. the start times add up
const sec = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
let t = 0;
en.script.slides.forEach((s, i) => {
  const [start, dur] = nums(s.meta).filter((x) => x.includes(':'));
  if (sec(start) !== t) { problems++; console.log(`slide ${i + 1}: starts at ${start}, expected ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); }
  t += sec(dur);
});
console.log(`talk length from the times: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
if (t > 15 * 60) { problems++; console.log('the talk is longer than 15 minutes'); }
// 2b. one script block and one cheat row per slide, numbered 1..13, in both languages
const N = 14;
for (const [name, d, word] of [['EN', en, 'Slide'], ['AR', ar, 'الشريحة']]) {
  const heads = d.script.slides.map((x) => (x.heading.match(new RegExp('^' + word + ' (\\d+)')) || [])[1]).join();
  const want = Array.from({ length: N }, (_, k) => k + 1).join();
  if (heads !== want) { problems++; console.log(`${name}: script headings are ${heads}, expected ${want}`); }
  const rows = d.cheat.rows.map((r) => r[0]).join();
  if (rows !== want) { problems++; console.log(`${name}: cheat sheet rows are ${rows}, expected ${want}`); }
  const walk = d.walk.items.join(' ');
  const refs = [...JSON.stringify(d).matchAll(/(?:[Ss]lides?|الشريحتين|الشريحة) (\d+)/g)].map((m) => +m[1]).filter((n) => n > N);
  if (refs.length) { problems++; console.log(`${name}: refers to a slide that does not exist: ${refs.join(', ')}`); }
  if (!new RegExp('\\(' + (name === 'EN' ? 'Slide' : 'الشريحة') + ' 4\\)').test(walk)) { problems++; console.log(`${name}: the walk-through has no item for slide 4`); }
}
// 3. numbers in the English script that the deck does not show (for a person to read)
const known = new Set(nums(deckEn));
const extra = new Set();
for (const s of en.script.slides) for (const x of nums(s.paragraphs.join(' '))) if (!known.has(x) && !deckEn.includes(x)) extra.add(x);
console.log('numbers in the script that are not on the slides: ' + ([...extra].join(', ') || 'none'));
// 4. facts keep the context of their source (final review)
// Find a slide by the number in its heading, not by its place in the list.
const said = (t, n) => { const x = t.script.slides.find((q) => new RegExp('^(Slide|الشريحة) ' + n + ' ').test(q.heading)); return x ? x.paragraphs.join(' ') : ''; };
// slide 4: the toolchain of the 2025 ant study, and how the ants work together
if (!/GPT-4o/.test(said(en, 4)) || !/Python/.test(said(en, 4)) || !/pheromone/i.test(said(en, 4)) || !/never/i.test(said(en, 4))) { problems++; console.log('slide 4 (EN): must explain the loop through Python and GPT-4o, and that ants never message each other but share pheromone'); }
if (!/GPT-4o/.test(said(ar, 4)) || !/Python/.test(said(ar, 4)) || !/فيرومون/.test(said(ar, 4))) { problems++; console.log('slide 4 (AR): must explain the loop through Python and GPT-4o, and the pheromone'); }
// slide 5: the results, as the paper states them (about the same food, not exactly the same)
for (const [name, d] of [['EN', en], ['AR', ar]]) {
  const t = said(d, 5);
  if (!/\b85\b/.test(t) || !/\b7\b/.test(t) || !/\b20\b/.test(t)) { problems++; console.log(`slide 5 (${name}): must give 85 and the spread 7 against 20`); }
}
if (/exact/i.test(said(en, 5))) { problems++; console.log('slide 5 (EN): the paper says "about" the same, not "exactly"'); }
if (/step/i.test(said(en, 8)) || /خطوة/.test(said(ar, 8))) { problems++; console.log('slide 8: about 400 queries are "for one decision" in the paper, not per step'); }
if (!/\b48\b/.test(said(en, 10)) || !/48/.test(said(ar, 10))) { problems++; console.log('slide 10: the 2 percent result must name its group of 48'); }
if (/small committed group/i.test(said(en, 10)) || /مجموعة صغيرة ثابتة/.test(said(ar, 10))) { problems++; console.log('slide 10: a group of 67 percent is not small'); }
const words = (list) => list.join(' ').replace(/\*\*|\[[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length;
console.log('spoken words: EN ' + words(en.script.slides.flatMap((s) => s.paragraphs)) + ', AR ' + words(ar.script.slides.flatMap((s) => s.paragraphs)));
console.log(problems ? problems + ' PROBLEM(S)' : 'TALK CHECKS PASSED');
process.exit(problems ? 1 : 0);
