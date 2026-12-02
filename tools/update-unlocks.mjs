#!/usr/bin/env node
// Daily sync of the Set 19 unlock list from https://mobalytics.gg/tft/unlocks.
//
// Policy (intentionally conservative):
//   * nothing changed            -> nothing is touched
//   * only numbers changed       -> the same Thai sentence is kept and only the numbers are replaced (no AI)
//   * wording / new champion     -> Gemini translates that single row; the result must keep every number,
//                                   otherwise the English text is used for that row (never a wrong translation)
//   * only the unlock level      -> only the "(เลเวล N+)" suffix changes
//   * page layout looks broken   -> abort without writing anything
//
// Usage: node tools/update-unlocks.mjs [--text file.txt] [--dry]
//   --text  read the page text from a file instead of opening the site (used for tests)
//   --dry   print what would change, write nothing
// Env: GEMINI_API_KEY (optional), GEMINI_MODEL (default gemini-3.5-flash-lite)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'data', 'unlocks-source.json');
const UNLOCKS_JS = path.join(ROOT, 'unlocks.js');
const INDEX_HTML = path.join(ROOT, 'index.html');
const URL = 'https://mobalytics.gg/tft/unlocks';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const textFile = args.includes('--text') ? args[args.indexOf('--text') + 1] : null;

// ---------- number helpers ----------
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const WORD_RE = new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b`, 'gi');
const NUM_RE = /\d[\d,]*/g;
/** numbers in a string as plain digit strings, in order (words like "two" count; thousands commas removed) */
function numbers(s) {
  const out = [];
  const re = new RegExp(`${NUM_RE.source}|\\b(?:${Object.keys(WORDS).join('|')})\\b`, 'gi');
  for (const m of s.matchAll(re)) out.push(/^\d/.test(m[0]) ? m[0].replace(/,/g, '') : String(WORDS[m[0].toLowerCase()]));
  return out;
}
/** wording of an English condition with every number blanked, to tell "numbers only" from "wording changed" */
const skeleton = s => s.toLowerCase().replace(NUM_RE, '#').replace(WORD_RE, '#').replace(/[.\s]+/g, ' ').trim();
const fmt = n => (Number(n) >= 1000 ? Number(n).toLocaleString('en-US') : String(n));
const levelSuffix = lvl => (lvl && lvl !== '-' ? ` (เลเวล ${lvl}+)` : '');
const stripLevel = th => th.replace(/\s*\(เลเวล \d+\+\)\s*$/, '');

/** Thai sentence -> template with {i} where it contains the i-th English number; null when not every number can be located */
function makeTemplate(th, en) {
  const enNums = numbers(en);
  const toks = [...th.matchAll(NUM_RE)].map(m => ({ i: m.index, len: m[0].length, v: m[0].replace(/,/g, ''), used: false }));
  const slots = [];
  for (let k = 0; k < enNums.length; k++) {
    const t = toks.find(x => !x.used && x.v === enNums[k]);
    if (!t) return null;
    t.used = true;
    slots.push({ ...t, k });
  }
  let out = '', pos = 0;
  for (const s of slots.sort((a, b) => a.i - b.i)) { out += th.slice(pos, s.i) + `{${s.k}}`; pos = s.i + s.len; }
  return out + th.slice(pos);
}
const fillTemplate = (tpl, nums) => tpl.replace(/\{(\d+)\}/g, (_, i) => fmt(nums[+i]));

// ---------- reading the page ----------
async function pageText() {
  if (textFile) return fs.readFileSync(textFile, 'utf8');
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const resp = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    try {
      await page.waitForFunction(() => document.body.innerText.includes('Unlock Level'), null, { timeout: 45000 });
    } catch {
      const snippet = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 200);
      throw new Error(`unlock table did not load (HTTP ${resp?.status()}, title "${await page.title()}", text "${snippet}") - the site may be blocking automated access; not working around it`);
    }
    return await page.evaluate(() => (document.querySelector('main') || document.body).innerText);
  } finally { await browser.close(); }
}

function parseRows(text) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  let i = lines.findIndex((l, k) => l === 'Unlock Level' && lines[k - 1] === 'Unlock Condition');
  if (i < 0) throw new Error('table header not found - page layout changed?');
  i++;
  const rows = [];
  while (i < lines.length) {
    const name = lines[i], cost = lines[i + 1];
    if (!/^\d$/.test(cost || '')) break;
    i += 2;
    const cond = [];
    while (i < lines.length && !/^(-|\d{1,2})$/.test(lines[i])) cond.push(lines[i++]);
    const level = lines[i++];
    if (!cond.length || level === undefined) throw new Error('could not parse row for ' + name);
    rows.push({ name, cost: +cost, en: cond.join(' ').replace(/\s+/g, ' ').trim(), level });
  }
  return rows;
}

// ---------- ids ----------
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8'));
const byName = new Map();
for (const c of data.champions) if (!byName.has(c.name)) byName.set(c.name, c.id);
const SPECIAL = { 'Akali (K/DA)': 'DA_AkaliKDA19', 'Akali (True Damage)': 'DA_Akali_TrueDamage19' };
const labelOf = n => (n === 'Akali (K/DA)' ? 'K/DA Akali' : n === 'Akali (True Damage)' ? 'True Damage Akali' : n);
const idOf = n => SPECIAL[n] || byName.get(n);

// ---------- Gemini ----------
const PROMPT = `You translate one Teamfight Tactics (TFT) Set 19 unlock-quest condition from English into short, natural Thai for a game-guide card.
Rules:
- Keep champion names, trait names (Hyperpop, Beach Pop, K/DA, Ionic Spark, ...), item names and "cost" exactly in English. Keep every number exactly as digits.
- Glossary: champion = ตัว, team/allies = ทีม, hex = ช่อง, unique = ต่างกัน, star levels = ดาว, combat = ไฟต์, gold = ทอง, interest = ดอกเบี้ย, cast = ร่ายสกิล, item = ไอเทม, unlocked = ปลดล็อก, "non-unique traits" = Trait ที่ไม่ใช่ Unique.
- Put a space between phrases (the card wraps text at spaces).
- Do NOT mention the required player level; it is added separately.
- Be concise.
- If a previous English/Thai pair is given, keep the Thai wording and style as close as possible and change only what the new English requires.
Return ONLY the Thai sentence, no quotes.`;

async function translate(en, prev) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const input = `${PROMPT}\n\n${prev ? `Previous English: ${prev.en}\nPrevious Thai: ${prev.th}\n` : ''}New English: ${en}`;
  const body = { contents: [{ parts: [{ text: input }] }], generationConfig: { temperature: 0.1 } };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const t = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim().replace(/^["'`]+|["'`]+$/g, '');
      if (t) return t;
    } catch (e) { console.warn('gemini attempt', attempt + 1, 'failed:', e.message); }
  }
  return null;
}
const sameNumbers = (en, th) => JSON.stringify(numbers(en).sort()) === JSON.stringify([...th.matchAll(NUM_RE)].map(m => m[0].replace(/,/g, '')).sort());

// ---------- main ----------
const text = await pageText();
const rows = parseRows(text);
if (rows.length < 28) throw new Error(`only ${rows.length} rows parsed - refusing to write (expected ~32)`);

const source = fs.existsSync(SOURCE) ? JSON.parse(fs.readFileSync(SOURCE, 'utf8')) : {};
// seed Thai text from the current unlocks.js for entries not tracked yet
const existingTh = {};
if (fs.existsSync(UNLOCKS_JS)) for (const m of fs.readFileSync(UNLOCKS_JS, 'utf8').matchAll(/(DA_\w+):\[(?:"[^"]*"|'[^']*'),(?:"([^"]*)"|'([^']*)')\]/g)) existingTh[m[1]] = m[2] ?? m[3];

const next = {};
const log = [];
const seen = new Set();
for (const r of rows) {
  const id = idOf(r.name);
  if (!id) { if (!/^Sona \(/.test(r.name)) log.push(`SKIP ${r.name}: no matching champion id in data.json`); continue; }
  if (seen.has(id)) continue; // e.g. Sona variants share one card
  seen.add(id);
  const old = source[id];
  const entry = { name: labelOf(r.name), cost: r.cost, level: r.level, en: r.en, th: old?.th };
  if (!old) {
    if (existingTh[id]) { entry.th = stripLevel(existingTh[id]); log.push(`SEED ${entry.name}: adopted existing Thai`); }
    else {
      const t = await translate(r.en, null);
      if (t && sameNumbers(r.en, t)) { entry.th = t; log.push(`NEW  ${entry.name}: translated -> ${t}`); }
      else { entry.th = r.en; log.push(`NEW  ${entry.name}: kept English (translation unavailable or failed number check)`); }
    }
  } else if (old.en !== r.en) {
    if (skeleton(old.en) === skeleton(r.en)) {
      const tpl = makeTemplate(old.th, old.en);
      if (tpl) { entry.th = fillTemplate(tpl, numbers(r.en)); log.push(`NUM  ${entry.name}: numbers ${numbers(old.en)} -> ${numbers(r.en)}  =>  ${entry.th}`); }
      else {
        const t = await translate(r.en, old);
        if (t && sameNumbers(r.en, t)) { entry.th = t; log.push(`TEXT ${entry.name}: (no number template) translated -> ${t}`); }
        else { entry.th = r.en; log.push(`TEXT ${entry.name}: kept English (translation failed)`); }
      }
    } else {
      const t = await translate(r.en, old);
      if (t && sameNumbers(r.en, t)) { entry.th = t; log.push(`TEXT ${entry.name}: wording changed -> ${t}`); }
      else { entry.th = r.en; log.push(`TEXT ${entry.name}: wording changed, kept English (translation unavailable or failed number check)`); }
    }
  } else if (old.level !== r.level || old.cost !== r.cost) {
    log.push(`META ${entry.name}: level ${old.level} -> ${r.level}, cost ${old.cost} -> ${r.cost}`);
  }
  next[id] = entry;
}
for (const id of Object.keys(source)) if (!next[id]) log.push(`GONE ${source[id].name}: no longer in the Mobalytics list -> removed`);

const render = () => '// Set 19 unlock quests (source: mobalytics.gg/tft/unlocks). Generated by tools/update-unlocks.mjs - edit data/unlocks-source.json instead.\nwindow.UNLOCKS={\n' +
  Object.entries(next).map(([id, e]) => `${id}:${JSON.stringify([e.name, e.th + levelSuffix(e.level)])}`).join(',\n') + '\n};\n';
const newSource = JSON.stringify(next, null, 1) + '\n';
const newJs = render();
const changedSource = newSource !== (fs.existsSync(SOURCE) ? fs.readFileSync(SOURCE, 'utf8') : '');
const changedJs = newJs !== (fs.existsSync(UNLOCKS_JS) ? fs.readFileSync(UNLOCKS_JS, 'utf8') : '');

console.log(log.length ? log.join('\n') : 'No changes in the Mobalytics list.');
if (!changedSource && !changedJs) { console.log('Nothing to write.'); process.exit(0); }
if (DRY) { console.log('(dry run: not writing)'); process.exit(0); }
fs.mkdirSync(path.dirname(SOURCE), { recursive: true });
fs.writeFileSync(SOURCE, newSource);
if (changedJs) {
  fs.writeFileSync(UNLOCKS_JS, newJs);
  const html = fs.readFileSync(INDEX_HTML, 'utf8');
  const bumped = html.replace(/unlocks\.js\?v=(\d+)/, (_, n) => `unlocks.js?v=${+n + 1}`);
  fs.writeFileSync(INDEX_HTML, bumped);
}
console.log('Updated.');
