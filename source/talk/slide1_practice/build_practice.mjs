#!/usr/bin/env node
/**
 * build_talk.mjs
 *
 * Renders a "talk script" JSON file as a Word document (.docx).
 *
 *   node build_talk.mjs <input.json> <output.docx>
 *
 * The page look follows Swarm_Intelligence_Talk_Easy_Version_9.docx and its Arabic copy:
 * A4, 1-inch margins, Calibri 11.5 pt (Arial for Arabic letters), a centred footer with the
 * page number, a four-column cheat sheet, and one block per slide in the script.
 * Only the accent colours are different: they follow the new deck (indigo and violet).
 *
 * Inline markup in every string: **bold**. Nothing else.
 *
 * "lang": "ar" gives a right-to-left document. Latin words and numbers inside Arabic text are
 * written as separate left-to-right runs, so Word shows them exactly as they were typed.
 *
 * Extra optional fields (not in the first schema):
 *   cheat.outro   small grey note under the cheat-sheet table (the reference has one: "Total: about 14:55 ...")
 *   footer        footer text before the page number; default "<title> · easy version"
 *                 (Arabic: "<title> · النسخة السهلة")
 *   author        document author in the file properties; default empty
 *   intro, outro  accepted in every section (the first schema names them only for some sections)
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

// ---------------------------------------------------------------------------------------------
// Look: sizes are half-points, distances are twentieths of a point (as in the reference file).
// ---------------------------------------------------------------------------------------------
const C = {
  heading: '30157E', // title, section headings, accent text
  accent: '8071EC', // second accent: the bar beside the "Remember" box (not used for small text)
  body: '0F0823', // body text
  grey: '6B7280', // subtitle, small notes, footer (same as the reference)
  white: 'FFFFFF',
  headFill: '30157E', // table header row
  light: 'E6E3FB', // "Remember" box
  zebra: 'F3F1FD', // every second table row (a lighter tint of the light fill)
  cellLine: 'E5E7EB', // table lines (same as the reference)
};
const SIZE = { body: 23, title: 48, subtitle: 22, h1: 30, h2: 26, tableHead: 18, table: 19, meta: 18, note: 20, footer: 16 };
const PAGE = { width: 11906, height: 16838, margin: 1440, header: 708, footer: 708 }; // A4
const TABLE_WIDTH = PAGE.width - 2 * PAGE.margin; // 9026
const CHEAT_WIDTHS = [500, 2900, 4560, 1066]; // "#", "Slide", "Remember this", "Start"

// ---------------------------------------------------------------------------------------------
// Inline markup
// ---------------------------------------------------------------------------------------------

/** "a **b** c" -> [{text:"a ",bold:false},{text:"b",bold:true},{text:" c",bold:false}] */
export function parseBold(str) {
  const out = [];
  const re = /\*\*([\s\S]+?)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(str))) {
    if (m.index > last) out.push({ text: str.slice(last, m.index), bold: false });
    out.push({ text: m[1], bold: true });
    last = re.lastIndex;
  }
  if (last < str.length) out.push({ text: str.slice(last), bold: false });
  return out;
}

/** The text without the ** markers. */
export function plain(str) {
  return parseBold(String(str ?? ''))
    .map((p) => p.text)
    .join('');
}

// ---------------------------------------------------------------------------------------------
// Direction of each character in a right-to-left paragraph.
//
// Word decides the direction of spaces and punctuation from the run they are in: a run with
// <w:rtl/> is right-to-left, a run without it is left-to-right. So the script must decide, for
// each character, which kind of run it goes into. The rules below are a small version of the
// Unicode bidirectional algorithm (the one browsers use), with one deliberate change: a number
// keeps its own sign and unit, so "−26%", "93.2%", "0:40" and "3–10×" appear exactly as typed.
// ---------------------------------------------------------------------------------------------
const RE_RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/; // Hebrew and Arabic blocks
const RE_LATIN = /[A-Za-zªµºÀ-ÖØ-öø-ʯͰ-ϿЀ-ԯḀ-῿]/;
const RE_SPACE = /\s/;
const SIGNS = '+-−±~≈<>≤≥$€£#'; // + - − ± ~ ≈ < > ≤ ≥ $ € £ #
const UNITS = '%‰°×'; // % ‰ ° ×
const OPEN = '([{';
const CLOSE = ')]}';

const isRtlChar = (c) => RE_RTL.test(c);
const isLatin = (c) => RE_LATIN.test(c);
const isDigit = (c) => c >= '0' && c <= '9';
const isSpace = (c) => RE_SPACE.test(c);
const count = (s, ch) => s.split(ch).length - 1;

/**
 * Marks the strong part of one chunk (a piece of text with no space and no Arabic letter).
 * "GPT-4o." -> L L L L L L n      "(2025)." -> n N N N N n n      "−26%" -> N N N N
 */
function markChunk(text, a, b, cls) {
  let hasLatin = false;
  let hasDigit = false;
  for (let k = a; k < b; k++) {
    if (isLatin(text[k])) hasLatin = true;
    else if (isDigit(text[k])) hasDigit = true;
  }
  if (!hasLatin && !hasDigit) return; // punctuation only: stays neutral
  const strong = (ch) => isLatin(ch) || isDigit(ch);
  let s = a;
  while (!strong(text[s])) s++;
  let e = b;
  while (!strong(text[e - 1])) e--;
  // a sign directly before the first digit, and a unit sign directly after the last digit
  if (isDigit(text[s]) && s > a && SIGNS.includes(text[s - 1])) s--;
  if (isDigit(text[e - 1])) while (e < b && UNITS.includes(text[e])) e++;
  // keep brackets together: "11(20)" keeps its ")", "(2025)" does not take the outer pair
  for (let again = true; again; ) {
    again = false;
    const core = text.slice(s, e);
    if (e < b && CLOSE.includes(text[e])) {
      const opener = OPEN[CLOSE.indexOf(text[e])];
      if (count(core, opener) > count(core, text[e])) {
        e++;
        again = true;
        continue;
      }
    }
    if (s > a && OPEN.includes(text[s - 1])) {
      const closer = CLOSE[OPEN.indexOf(text[s - 1])];
      if (count(core, closer) > count(core, text[s - 1])) {
        s--;
        again = true;
      }
    }
  }
  const mark = hasLatin ? 'L' : 'N';
  for (let k = s; k < e; k++) cls[k] = mark;
}

/**
 * For a paragraph in an Arabic document: true where the character belongs in a right-to-left run.
 * A paragraph with no Arabic letter at all is left-to-right as a whole.
 */
export function rtlFlags(text) {
  const n = text.length;
  const cls = new Array(n).fill('n'); // R = Arabic, L = Latin, N = number, n = neutral
  let anyRtl = false;
  for (let i = 0; i < n; ) {
    const c = text[i];
    if (isRtlChar(c)) {
      cls[i++] = 'R';
      anyRtl = true;
      continue;
    }
    if (isSpace(c)) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !isSpace(text[j]) && !isRtlChar(text[j])) j++;
    markChunk(text, i, j, cls);
    i = j;
  }
  if (!anyRtl) return new Array(n).fill(false);

  // A number that follows Latin text belongs to that text ("Slide 12", "arXiv:2503.01017 (2025)").
  let lastStrong = 'R';
  for (let i = 0; i < n; i++) {
    if (cls[i] === 'R' || cls[i] === 'L') lastStrong = cls[i];
    else if (cls[i] === 'N' && lastStrong === 'L') cls[i] = 'L';
  }

  // Bracket pairs: right-to-left if they hold Arabic text or a number, else they follow the text before them.
  const stack = [];
  const pairs = [];
  for (let i = 0; i < n; i++) {
    if (cls[i] !== 'n') continue;
    const o = OPEN.indexOf(text[i]);
    const c = CLOSE.indexOf(text[i]);
    if (o >= 0) stack.push({ i, type: o });
    else if (c >= 0 && stack.length && stack[stack.length - 1].type === c) pairs.push([stack.pop().i, i]);
  }
  pairs.sort((p, q) => p[0] - q[0]);
  for (const [o, c] of pairs) {
    let inR = false;
    let inL = false;
    for (let k = o + 1; k < c; k++) {
      if (cls[k] === 'R' || cls[k] === 'N') inR = true;
      else if (cls[k] === 'L') inL = true;
    }
    if (inR) cls[o] = cls[c] = 'R';
    else if (inL) {
      let before = 'R';
      for (let k = o - 1; k >= 0; k--) {
        if (cls[k] !== 'n') {
          before = cls[k] === 'L' ? 'L' : 'R';
          break;
        }
      }
      cls[o] = cls[c] = before;
    }
  }

  // Spaces and punctuation: left-to-right only between two left-to-right neighbours.
  for (let i = 0; i < n; ) {
    if (cls[i] !== 'n') {
      i++;
      continue;
    }
    let j = i;
    while (j < n && cls[j] === 'n') j++;
    const left = i > 0 && cls[i - 1] === 'L' ? 'L' : 'R';
    const right = j < n && cls[j] === 'L' ? 'L' : 'R';
    const dir = left === 'L' && right === 'L' ? 'L' : 'R';
    for (let k = i; k < j; k++) cls[k] = dir;
    i = j;
  }
  return cls.map((x) => x === 'R');
}

// ---------------------------------------------------------------------------------------------
// Small text helpers
// ---------------------------------------------------------------------------------------------

/** "Slide 1  Title" -> prefix "Slide 1  " (coloured) and rest "Title". */
export function splitSlideHeading(heading) {
  const m = /^(.*?\S)(\s{2,})(\S.*)$/s.exec(heading) || /^(\S+\s+\d+)([\s:.\-–—]+)(\S.*)$/s.exec(heading);
  return m ? { prefix: m[1] + m[2], rest: m[3] } : { prefix: '', rest: heading };
}

/** "Remember: text" -> label "Remember: " (coloured) and rest "text". */
export function splitLabel(str) {
  const m = /^([^:：]{1,24}[:：]\s*)(\S[\s\S]*)$/.exec(str);
  return m ? { label: m[1], rest: m[2] } : { label: '', rest: str };
}

// ---------------------------------------------------------------------------------------------
// Input checks
// ---------------------------------------------------------------------------------------------
function checkInput(data) {
  const errors = [];
  const warnings = [];
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  const need = (ok, msg) => {
    if (!ok) errors.push(msg);
  };
  const textList = (v, where, required = true) => {
    if (v === undefined && !required) return;
    need(Array.isArray(v) && v.every(isText), `${where} must be a list of non-empty strings`);
  };

  need(data && typeof data === 'object' && !Array.isArray(data), 'the file must hold one JSON object');
  if (errors.length) return { errors, warnings };
  need(data.lang === 'en' || data.lang === 'ar', '"lang" must be "en" or "ar"');
  need(isText(data.title), '"title" is missing');
  need(isText(data.subtitle), '"subtitle" is missing');
  for (const key of ['thirty', 'walk', 'tricks', 'cheat', 'script', 'questions', 'sources']) {
    const sec = data[key];
    if (sec === undefined) {
      if (key !== 'sources') warnings.push(`section "${key}" is missing, so it is left out`);
      continue;
    }
    need(sec && typeof sec === 'object' && !Array.isArray(sec), `"${key}" must be an object`);
    if (!sec || typeof sec !== 'object') continue;
    need(isText(sec.heading), `"${key}.heading" is missing`);
    for (const opt of ['intro', 'outro']) need(sec[opt] === undefined || isText(sec[opt]), `"${key}.${opt}" must be a non-empty string when it is given`);
  }
  if (data.thirty) textList(data.thirty.paragraphs, '"thirty.paragraphs"');
  if (data.walk) textList(data.walk.items, '"walk.items"');
  if (data.tricks) textList(data.tricks.items, '"tricks.items"');
  if (data.practice) textList(data.practice.items, '"practice.items"');
  if (data.sources) textList(data.sources.items, '"sources.items"');
  if (data.cheat) {
    const { columns, rows } = data.cheat;
    textList(columns, '"cheat.columns"');
    need(Array.isArray(rows) && rows.length > 0, '"cheat.rows" must be a list of rows');
    if (Array.isArray(columns) && Array.isArray(rows)) {
      rows.forEach((row, i) => {
        need(Array.isArray(row) && row.length === columns.length && row.every((x) => typeof x === 'string'), `"cheat.rows[${i}]" must have ${columns.length} strings, one for each column`);
      });
    }
  }
  if (data.script) {
    const { slides } = data.script;
    need(Array.isArray(slides) && slides.length > 0, '"script.slides" must be a list of slides');
    (Array.isArray(slides) ? slides : []).forEach((s, i) => {
      const at = `"script.slides[${i}]`;
      need(s && typeof s === 'object', `${at}" must be an object`);
      if (!s || typeof s !== 'object') return;
      need(isText(s.heading), `${at}.heading" is missing`);
      need(s.meta === undefined || isText(s.meta), `${at}.meta" must be a non-empty string when it is given`);
      need(s.remember === undefined || isText(s.remember), `${at}.remember" must be a non-empty string when it is given`);
      textList(s.paragraphs, `${at}.paragraphs"`);
    });
  }
  if (data.questions) {
    const { items } = data.questions;
    need(Array.isArray(items) && items.length > 0, '"questions.items" must be a list');
    (Array.isArray(items) ? items : []).forEach((it, i) => {
      need(it && isText(it.q) && isText(it.a), `"questions.items[${i}]" needs "q" and "a"`);
    });
  }
  for (const opt of ['footer', 'author']) need(data[opt] === undefined || typeof data[opt] === 'string', `"${opt}" must be a string when it is given`);
  return { errors, warnings };
}

// ---------------------------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------------------------
export function buildDocument(data) {
  const rtl = data.lang === 'ar';
  const font = { ascii: 'Calibri', hAnsi: 'Calibri', eastAsia: 'Calibri', cs: rtl ? 'Arial' : 'Calibri' };
  const bidi = rtl ? { bidirectional: true } : {};

  /** Text with **bold** markup -> runs. `spans` is a string or a list of { text, ...run options }. */
  const inline = (spans, base = {}) => {
    const list = (typeof spans === 'string' ? [{ text: spans }] : spans).filter((s) => s && s.text);
    const pieces = [];
    for (const { text, ...props } of list) {
      for (const part of parseBold(text)) pieces.push({ text: part.text, props: { ...base, ...props, ...(part.bold ? { bold: true } : {}) } });
    }
    const flags = rtl ? rtlFlags(pieces.map((p) => p.text).join('')) : null;
    const runs = [];
    let pos = 0;
    for (const { text, props } of pieces) {
      let start = 0;
      for (let i = 1; i <= text.length; i++) {
        if (i < text.length && (!flags || flags[pos + i] === flags[pos + start])) continue;
        const isRtl = flags ? flags[pos + start] : false;
        runs.push(new TextRun({ ...props, text: text.slice(start, i), ...(isRtl ? { rightToLeft: true } : {}) }));
        start = i;
      }
      pos += text.length;
    }
    return runs;
  };
  const para = (children, options = {}) => new Paragraph({ ...bidi, ...options, children });
  const h1 = (text, breakBefore = false) => para(inline(text), { heading: HeadingLevel.HEADING_1, ...(breakBefore ? { pageBreakBefore: true } : {}) });
  const listItem = (text, reference) => para(inline(text), { numbering: { reference, level: 0 }, spacing: { after: 80 } });
  const greyNote = { italics: true, color: C.grey };

  const kids = [];

  // Title block
  kids.push(para(inline(data.title, { bold: true, size: SIZE.title, color: C.heading }), { spacing: { after: 60 } }));
  kids.push(para(inline(data.subtitle, { ...greyNote, size: SIZE.subtitle }), { spacing: { after: 240 } }));

  // The whole talk in 30 seconds
  if (data.thirty) {
    kids.push(h1(data.thirty.heading));
    if (data.thirty.intro) kids.push(para(inline(data.thirty.intro)));
    for (const p of data.thirty.paragraphs) kids.push(para(inline(p)));
    if (data.thirty.outro) kids.push(para(inline(data.thirty.outro, greyNote), { spacing: { before: 120 } }));
  }

  // The memory walk: a numbered list
  if (data.walk) {
    kids.push(h1(data.walk.heading));
    if (data.walk.intro) kids.push(para(inline(data.walk.intro)));
    for (const item of data.walk.items) kids.push(listItem(item, 'walk'));
    if (data.walk.outro) kids.push(para(inline(data.walk.outro, greyNote), { spacing: { before: 120 } }));
  }

  // Memory tricks: a bullet list and a grey closing line
  if (data.tricks) {
    kids.push(h1(data.tricks.heading));
    if (data.tricks.intro) kids.push(para(inline(data.tricks.intro)));
    for (const item of data.tricks.items) kids.push(listItem(item, 'dots'));
    if (data.tricks.outro) kids.push(para(inline(data.tricks.outro, greyNote), { spacing: { before: 120 } }));
  }

  // One-page cheat sheet: starts on a new page
  if (data.cheat) {
    const { columns, rows } = data.cheat;
    const widths = columns.length === CHEAT_WIDTHS.length ? CHEAT_WIDTHS : columns.map((_, i) => Math.floor(TABLE_WIDTH / columns.length) + (i === 0 ? TABLE_WIDTH % columns.length : 0));
    const line = { style: BorderStyle.SINGLE, size: 4, color: C.cellLine };
    const cell = (text, width, runOptions, fill) =>
      new TableCell({
        width: { size: width, type: WidthType.DXA },
        borders: { top: line, bottom: line, left: line, right: line },
        ...(fill ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill } } : {}),
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [para(inline(text, runOptions), { spacing: { after: 0 } })],
      });
    const tableRows = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: columns.map((text, i) => cell(text, widths[i], { bold: true, color: C.white, size: SIZE.tableHead }, C.headFill)),
      }),
      ...rows.map(
        (row, r) =>
          new TableRow({
            cantSplit: true,
            children: row.map((text, i) => cell(text, widths[i], { size: SIZE.table, ...(i === 0 ? { bold: true } : {}) }, r % 2 === 1 ? C.zebra : undefined)),
          }),
      ),
    ];
    kids.push(h1(data.cheat.heading, true));
    if (data.cheat.intro) kids.push(para(inline(data.cheat.intro, greyNote)));
    kids.push(
      new Table({
        width: { size: TABLE_WIDTH, type: WidthType.DXA },
        columnWidths: widths,
        ...(rtl ? { visuallyRightToLeft: true } : {}),
        borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
        rows: tableRows,
      }),
    );
    if (data.cheat.outro) kids.push(para(inline(data.cheat.outro, { color: C.grey, size: SIZE.note }), { spacing: { before: 160 } }));
  }

  // The script: starts on a new page; one block per slide
  if (data.script) {
    kids.push(h1(data.script.heading, true));
    if (data.script.intro) kids.push(para(inline(data.script.intro, greyNote)));
    for (const slide of data.script.slides) {
      const { prefix, rest } = splitSlideHeading(slide.heading);
      kids.push(para(inline([{ text: prefix, color: C.heading }, { text: rest }]), { heading: HeadingLevel.HEADING_2, keepNext: true }));
      if (slide.meta) kids.push(para(inline(slide.meta, { color: C.grey, size: SIZE.meta }), { keepNext: true, spacing: { after: 40 } }));
      if (slide.remember) {
        const { label, rest: text } = splitLabel(slide.remember);
        const bar = { style: BorderStyle.SINGLE, size: 24, space: 8, color: C.accent };
        kids.push(
          para(inline([{ text: label, color: C.heading }, { text }], { bold: true }), {
            keepNext: true,
            border: rtl ? { right: bar } : { left: bar },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.light },
            spacing: { before: 80, after: 160 },
            indent: { left: 160 },
          }),
        );
      }
      for (const p of slide.paragraphs) kids.push(para(inline(p), { spacing: { after: 140 } }));
    }
    if (data.script.outro) kids.push(para(inline(data.script.outro, greyNote), { spacing: { before: 120 } }));
  }

  // Practice notes: a bullet list and a grey closing line
  if (data.practice) {
    kids.push(h1(data.practice.heading));
    if (data.practice.intro) kids.push(para(inline(data.practice.intro)));
    for (const item of data.practice.items) kids.push(listItem(item, 'dots'));
    if (data.practice.outro) kids.push(para(inline(data.practice.outro, greyNote), { spacing: { before: 120 } }));
  }

  // Questions you may get: a bold question, then the answer
  if (data.questions) {
    kids.push(h1(data.questions.heading));
    if (data.questions.intro) kids.push(para(inline(data.questions.intro)));
    for (const { q, a } of data.questions.items) {
      kids.push(para(inline(q, { bold: true }), { keepNext: true, spacing: { before: 120, after: 40 } }));
      kids.push(para(inline(a)));
    }
    if (data.questions.outro) kids.push(para(inline(data.questions.outro, greyNote), { spacing: { before: 120 } }));
  }

  // Sources (not in the reference file): a bullet list
  if (data.sources) {
    kids.push(h1(data.sources.heading));
    if (data.sources.intro) kids.push(para(inline(data.sources.intro)));
    for (const item of data.sources.items) kids.push(listItem(item, 'dots'));
    if (data.sources.outro) kids.push(para(inline(data.sources.outro, greyNote), { spacing: { before: 120 } }));
  }

  // Footer: "<title> · easy version · <page number>", centred
  const footerLabel = data.footer ?? `${plain(data.title)} · ${rtl ? 'النسخة السهلة' : 'easy version'}`;
  const footerRun = { color: C.grey, size: SIZE.footer };
  const footer = new Footer({
    children: [para([...inline(footerLabel ? `${footerLabel} · ` : '', footerRun), new TextRun({ ...footerRun, children: [PageNumber.CURRENT] })], { alignment: AlignmentType.CENTER })],
  });

  const headingRun = { font, bold: true };
  return new Document({
    creator: data.author ?? '',
    lastModifiedBy: data.author ?? '',
    title: plain(data.title),
    description: plain(data.subtitle),
    compatabilityModeVersion: 15,
    styles: {
      default: {
        document: {
          run: { font, size: SIZE.body, color: C.body, language: { value: 'en-GB', eastAsia: 'en-GB', bidirectional: 'ar-SA' } },
          paragraph: { spacing: { after: 120, line: 300 } },
        },
        heading1: { run: { ...headingRun, size: SIZE.h1, color: C.heading }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true } },
        heading2: { run: { ...headingRun, size: SIZE.h2, color: C.body }, paragraph: { spacing: { before: 320, after: 40 }, keepNext: true } },
      },
    },
    numbering: {
      config: [
        { reference: 'walk', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 300 } } } }] },
        { reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: { top: PAGE.margin, right: PAGE.margin, bottom: PAGE.margin, left: PAGE.margin, header: PAGE.header, footer: PAGE.footer },
          },
        },
        footers: { default: footer },
        children: kids,
      },
    ],
  });
}

// ---------------------------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------------------------
async function main(argv) {
  const [inFile, outFile] = argv;
  if (!inFile || !outFile) {
    console.error('Usage: node build_talk.mjs <input.json> <output.docx>');
    return 2;
  }
  let data;
  try {
    data = JSON.parse(fs.readFileSync(inFile, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    console.error(`Cannot read ${inFile}: ${err.message}`);
    return 1;
  }
  const { errors, warnings } = checkInput(data);
  for (const w of warnings) console.error(`Warning: ${w}`);
  if (errors.length) {
    console.error(`${inFile} has ${errors.length} problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    return 1;
  }
  const buffer = await Packer.toBuffer(buildDocument(data));
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  try {
    fs.writeFileSync(outFile, buffer);
  } catch (err) {
    console.error(`Cannot write ${outFile}: ${err.message}${err.code === 'EBUSY' || err.code === 'EPERM' ? ' (is the file open in Word?)' : ''}`);
    return 1;
  }
  const words = (list) => list.reduce((sum, s) => sum + plain(s).split(/\s+/).filter(Boolean).length, 0);
  const scriptWords = data.script ? words(data.script.slides.flatMap((s) => s.paragraphs)) : 0;
  console.log(`Wrote ${outFile} (${buffer.length} bytes, lang ${data.lang}, ${data.script ? data.script.slides.length : 0} slides, ${scriptWords} words in the script paragraphs)`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err);
      process.exit(1);
    },
  );
}
