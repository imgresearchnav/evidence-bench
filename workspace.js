/* Evidence Bench: the review workspace (analysis.html).
   A review holds comparisons, each comparison holds outcomes, and an outcome holds study rows,
   optionally grouped in subgroups: the structure of a Cochrane review. review.js does the
   analysis (tests/review-check.js compares it with RevMan 5.4.1) and figure.js draws the figures.
   The review stays in this browser (localStorage); files are read and written on this device. */
(function (root) {
'use strict';
const R = root.Review || require('./review.js'), F = root.Figure || require('./figure.js'), M = root.RM5 || require('./rm5.js');
const ws = typeof document !== 'undefined' && document.getElementById('ws');
const KEY = 'evidence-bench-review-1';
const $ = (s, el = ws) => el.querySelector(s), $$ = (s, el = ws) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const uid = () => Math.random().toString(36).slice(2, 10);
const f2 = R.f2, eff = (e, lo, hi) => `${f2(e)} [${f2(lo)}, ${f2(hi)}]`;
const ICON = {
  x: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  up: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  dl: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
};

/* ---------- outcome types and settings ---------- */
const TYPE_NAMES = { DICH: 'Dichotomous', CONT: 'Continuous', OE: 'O − E and variance', IV: 'Generic inverse variance' };
const DICH_KEY = { 'Odds Ratio': 'OR', 'Risk Ratio': 'RR', 'Risk Difference': 'RD', 'Peto Odds Ratio': 'PETO_OR' };
const IV_NAMES = ['Hazard Ratio', 'Odds Ratio', 'Risk Ratio', 'Rate Ratio', 'Peto Odds Ratio', 'Risk Difference', 'Mean Difference', 'Std. Mean Difference'];
const SORTS = [['STUDY', 'Study name'], ['YEAR', 'Year of study'], ['WEIGHT', 'Weight'], ['EFFECT_SIZE', 'Effect size'], ['USER', 'Order entered']];
const TOTALS = [['YES', 'Totals and subtotals'], ['SUB', 'Subtotals only'], ['NO', 'No totals']];
const NUM_KEYS = ['e1', 'n1', 'e2', 'n2', 'm1', 'sd1', 'm2', 'sd2', 'est', 'se', 'oe', 'v'];
const KIND = { e1: 'count', e2: 'count', n1: 'total', n2: 'total', m1: 'real', m2: 'real', est: 'real', oe: 'real', sd1: 'sd', sd2: 'sd', se: 'pos', v: 'pos' };
const nameOf = m => R.DICH_NAMES[m] || R.CONT_NAMES[m] || m || '';

const blankRow = () => ({ id: uid(), study: '', include: true });
function newOutcome(type = 'DICH', name = 'New outcome') {
  const o = { id: uid(), name, type, measure: '', method: 'MH', random: false, ciStudy: 95, ciTotal: 95, totals: 'YES', subgroupTest: true, swap: false,
    scale: null, sortBy: 'STUDY', label1: 'Experimental', label2: 'Control', graph1: 'Favours [experimental]', graph2: 'Favours [control]',
    logData: false, showParticipants: true, rows: [blankRow()] };
  setType(o, type);
  return o;
}
/* Switch data type, carrying the effect measure over where it has an equivalent. */
function setType(o, type, keep) {
  const name = nameOf(o.measure);
  o.type = type;
  if (type === 'DICH') { o.measure = R.DICH_NAMES[o.measure] ? o.measure : DICH_KEY[name] || 'RR'; o.method = o.measure === 'PETO_OR' ? 'PETO' : o.method === 'IV' ? 'IV' : 'MH'; }
  else if (type === 'CONT') { o.measure = R.CONT_NAMES[o.measure] ? o.measure : name === 'Std. Mean Difference' ? 'SMD' : 'MD'; o.method = 'IV'; }
  else if (type === 'IV') { o.measure = name || 'Hazard Ratio'; o.method = 'IV'; if (!keep) o.logData = /ratio/i.test(o.measure); }
  else { o.measure = keep && name ? name : /^(Peto Odds Ratio|Hazard Ratio)$/.test(name) ? name : 'Peto Odds Ratio'; o.method = 'OE'; o.random = false; }
  if (type === 'DICH' && o.method === 'PETO') o.random = false;
}

/* The example: 13 BCG vaccine trials (Colditz et al. 1994), in subgroups by how
   participants were allocated, as recorded in that dataset. */
function example() {
  const BCG = [['Aronson 1948', 4, 123, 11, 139, 'r'], ['Ferguson & Simes 1949', 6, 306, 29, 303, 'r'], ['Rosenthal 1960', 3, 231, 11, 220, 'r'], ['Hart & Sutherland 1977', 62, 13598, 248, 12867, 'r'],
    ['Frimodt-Moller 1973', 33, 5069, 47, 5808, 'a'], ['Stein & Aronson 1953', 180, 1541, 372, 1451, 'a'], ['Vandiviere 1973', 8, 2545, 10, 629, 'r'], ['TPT Madras 1980', 505, 88391, 499, 88391, 'r'],
    ['Coetzee & Berjak 1968', 29, 7499, 45, 7277, 'r'], ['Rosenthal 1961', 17, 1716, 65, 1665, 's'], ['Comstock 1974', 186, 50634, 141, 27338, 's'], ['Comstock & Webster 1969', 5, 2498, 3, 2341, 's'], ['Comstock 1976', 27, 16913, 29, 17854, 's']];
  const row = ([study, a, n1, c, n2]) => ({ id: uid(), study, e1: String(a), n1: String(n1), e2: String(c), n2: String(n2), include: true });
  const o = newOutcome('DICH', 'Tuberculosis');
  Object.assign(o, { measure: 'RR', method: 'MH', random: true, label1: 'BCG vaccine', label2: 'No vaccine', graph1: 'Favours vaccine', graph2: 'Favours no vaccine', rows: [] });
  o.subgroups = [['Random allocation', 'r'], ['Alternate allocation', 'a'], ['Systematic allocation', 's']].map(([name, k]) => ({ id: uid(), name, include: true, rows: BCG.filter(b => b[5] === k).map(row) }));
  return { title: 'BCG vaccine for preventing tuberculosis (example)', comparisons: [{ id: uid(), name: 'BCG vaccine versus no vaccine', outcomes: [o] }] };
}

/* Make any loaded or imported review safe to use: known fields only, strings in cells. */
const cellText = v => v === undefined || v === null || (typeof v === 'number' && !Number.isFinite(v)) ? '' : String(v);
const rowsOf = rows => (Array.isArray(rows) ? rows : []).map(r => {
  const x = { id: uid(), study: cellText(r && r.study), include: !r || r.include !== false };
  if (r && r.year) x.year = cellText(r.year);
  for (const k of NUM_KEYS) if (r && cellText(r[k]) !== '') x[k] = cellText(r[k]);
  return x;
});
function tidy(d) {
  const out = { title: cellText(d && d.title), comparisons: [] };
  for (const c of Array.isArray(d && d.comparisons) ? d.comparisons : []) {
    const cc = { id: uid(), name: cellText(c && c.name), outcomes: [] };
    for (const o of Array.isArray(c && c.outcomes) ? c.outcomes : []) {
      if (!o || !TYPE_NAMES[o.type]) continue;
      const n = newOutcome(o.type, cellText(o.name));
      for (const k of ['measure', 'method', 'label1', 'label2', 'graph1', 'graph2', 'sortBy', 'totals', 'units']) if (typeof o[k] === 'string') n[k] = o[k];
      for (const k of ['random', 'swap', 'logData', 'showParticipants', 'subgroupTest']) if (typeof o[k] === 'boolean') n[k] = o[k];
      for (const k of ['ciStudy', 'ciTotal']) if ([90, 95, 99].includes(Number(o[k]))) n[k] = Number(o[k]);
      n.scale = Number(o.scale) > 0 ? Number(o.scale) : null;
      if (!TOTALS.some(t => t[0] === n.totals)) n.totals = 'YES';
      if (!SORTS.some(t => t[0] === n.sortBy)) n.sortBy = 'STUDY';
      if (!['MH', 'IV', 'PETO', 'OE'].includes(n.method)) n.method = 'MH';
      setType(n, n.type, true);
      if (Array.isArray(o.subgroups) && o.subgroups.length) { n.subgroups = o.subgroups.map(g => ({ id: uid(), name: cellText(g && g.name), include: !g || g.include !== false, rows: rowsOf(g && g.rows) })); n.rows = []; }
      else n.rows = rowsOf(o.rows);
      cc.outcomes.push(n);
    }
    out.comparisons.push(cc);
  }
  return out;
}

/* ---------- cell checks and the analysis input ---------- */
function parse(s) {
  s = String(s ?? '').trim().replace(/[−–]/g, '-');
  if (s === '') return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
}
function problem(r, k) {
  const v = parse(r[k]);
  if (v === null) return '';
  if (Number.isNaN(v)) return /\d,\d/.test(r[k]) ? 'Use a point for decimals and no thousands separators.' : 'Enter a number.';
  const kind = KIND[k];
  if ((kind === 'count' || kind === 'total') && !Number.isInteger(v)) return 'Enter a whole number.';
  if (kind === 'total' && v <= 0) return 'Enter a number above 0.';
  if (kind !== 'real' && v < 0) return 'Cannot be negative.';
  if (kind === 'count') { const n = parse(r[k === 'e1' ? 'n1' : 'n2']); if (Number.isFinite(n) && v > n) return 'More events than participants.'; }
  return '';
}
const yearOf = s => (String(s).match(/\b(1[89]\d\d|20\d\d)[a-z]?\b/) || [])[1] || '';
/* A copy of the outcome for review.js: checked numbers (a cell with a problem counts as empty,
   so the study shows as not estimable), years for sorting and the order entered. */
function prep(o) {
  const fix = (r, i) => {
    const x = { study: r.study.trim(), year: r.year || yearOf(r.study), include: r.include !== false, order: i + 1 };
    for (const k of NUM_KEYS) { const v = parse(r[k]); x[k] = v === null || problem(r, k) ? '' : v; }
    return x;
  };
  const p = { ...o };
  if (o.subgroups && o.subgroups.length) { p.subgroups = o.subgroups.map(g => ({ name: g.name.trim(), include: g.include !== false, rows: g.rows.map(fix) })); delete p.rows; }
  else { p.rows = o.rows.map(fix); delete p.subgroups; }
  return p;
}
const hasData = (o, r) => NUM_KEYS.some(k => String(r[k] ?? '').trim() !== '');

/* The review as rm5.js exportReview() takes it: checked cells, and each outcome with the
   scale its forest plot uses, so RevMan draws the same axis. */
function forRevMan(d) {
  return { title: d.title, comparisons: d.comparisons.map(c => ({ name: c.name, outcomes: c.outcomes.map(o => { const p = prep(o); p.scale = F.scaleUsed(p, R.analyse(p)); return p; }) })) };
}

/* The parts without a page, for tests/workspace-check.js */
const api = { tidy, prep, problem, parse, example, newOutcome, setType, forRevMan };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Workspace = api;
if (!ws) return;

/* ---------- state, saving and undo ---------- */
let doc, sel = { c: -1, o: -1 }, view = 'forest', propsOpen = false, last = null, fig = null;
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.doc) { doc = tidy(d.doc); if (d.sel) sel = { c: Number(d.sel.c), o: Number(d.sel.o) }; if (d.view === 'funnel') view = 'funnel'; } } catch {}
if (!doc) { doc = example(); sel = { c: 0, o: 0 }; }
let saveT = 0;
const write = () => { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify({ doc, sel, view })); } catch {} };
const save = () => { clearTimeout(saveT); saveT = setTimeout(write, 250); };
addEventListener('pagehide', write);
const undo = []; let lastPush = 0;
function push(typing) {
  const now = Date.now(), burst = typing && now - lastPush < 1500;
  lastPush = typing ? now : 0;
  if (burst) return;
  const j = JSON.stringify({ doc, sel });
  if (undo.at(-1) !== j) undo.push(j);
  if (undo.length > 80) undo.shift();
  const b = $('[data-act="undo"]'); if (b) b.disabled = false;
}
function doUndo() {
  const j = undo.pop();
  if (!j) return toast('Nothing to undo.');
  const d = JSON.parse(j); doc = d.doc; sel = d.sel; lastPush = 0;
  save(); draw(); toast('Undone.');
}
function toast(m) { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); }

const cur = () => { const c = doc.comparisons[sel.c] || null; return { c, o: c && c.outcomes[sel.o] || null }; };
function fixSel() {
  if (!(sel.c >= 0 && sel.c < doc.comparisons.length)) sel = { c: -1, o: -1 };
  else if (!(sel.o >= 0 && sel.o < doc.comparisons[sel.c].outcomes.length)) sel.o = -1;
}

/* ---------- drawing ---------- */
ws.innerHTML = `<div class="wsbar">
  <div class="set"><button type="button" data-act="new">New review</button><button type="button" data-act="open">Open file</button><button type="button" data-act="save">Save file</button><button type="button" data-act="rm5">Save for RevMan</button><button type="button" data-act="example">Load example</button><button type="button" data-act="undo" disabled>Undo</button></div>
  <p class="tip">Saved in this browser as you go. Opens RevMan 5 files (.rm5) and files saved here (.json). Save for RevMan writes a .rm5 file that RevMan 5 opens.</p>
  <input type="file" id="wsfile" accept=".rm5,.json,application/json,text/xml" hidden>
</div>
<div class="wsnote" role="status" hidden></div>
<div class="wsgrid"><nav class="tree" aria-label="Review outline"></nav><div class="pane" aria-live="off"></div></div>`;
const treeEl = $('.tree'), pane = $('.pane'), noteEl = $('.wsnote');

function keepFocus(fn) {
  const a = document.activeElement;
  let q = null;
  if (a && ws.contains(a)) {
    if (a.dataset.sel !== undefined) q = `[data-sel="${a.dataset.sel}"]`;
    else if (a.dataset.f) q = `[data-f="${a.dataset.f}"]`;
    else if (a.dataset.act) q = `[data-act="${a.dataset.act}"]${a.dataset.v !== undefined ? `[data-v="${a.dataset.v}"]` : ''}`;
  }
  fn();
  if (q) { const b = $(q); if (b) b.focus({ preventScroll: true }); }
}
function draw() { fixSel(); keepFocus(() => { drawTree(); drawPane(); }); const b = $('[data-act="undo"]'); if (b) b.disabled = !undo.length; save(); }

function drawTree() {
  const item = (key, num, text, current) => `<button type="button" data-sel="${key}"${current ? ' aria-current="true"' : ''}>${num ? `<b>${num}</b>` : ''}<span>${esc(text)}</span></button>`;
  let h = `<ul><li>${item('-1', '', doc.title || 'Untitled review', sel.c < 0)}<ul>`;
  doc.comparisons.forEach((c, ci) => {
    h += `<li>${item(String(ci), ci + 1, c.name || 'Untitled comparison', sel.c === ci && sel.o < 0)}`;
    if (c.outcomes.length) {
      h += '<ul>';
      c.outcomes.forEach((o, oi) => {
        h += `<li>${item(`${ci}.${oi}`, `${ci + 1}.${oi + 1}`, o.name || 'Untitled outcome', sel.c === ci && sel.o === oi)}`;
        if (o.subgroups && o.subgroups.length) h += `<ul class="sgs">${o.subgroups.map((g, gi) => `<li><b>${ci + 1}.${oi + 1}.${gi + 1}</b> ${esc(g.name || 'Untitled subgroup')}</li>`).join('')}</ul>`;
        h += '</li>';
      });
      h += '</ul>';
    }
    h += '</li>';
  });
  h += `</ul></li></ul><button type="button" class="soft add" data-act="add-cmp">${ICON.plus}Add comparison</button>`;
  treeEl.innerHTML = h;
}
/* Keep the selected item in view inside the outline, without moving the page. */
function showCurrent() {
  const b = $('[aria-current]', treeEl); if (!b) return;
  const t = treeEl.getBoundingClientRect(), r = b.getBoundingClientRect();
  if (r.top < t.top + 8 || r.bottom > t.bottom - 8) treeEl.scrollTop += r.top - t.top - t.height / 3;
}

const opt = (v, label, now) => `<option value="${esc(v)}"${String(v) === String(now) ? ' selected' : ''}>${esc(label)}</option>`;
const moves = (what, i, n) => `<button type="button" data-act="up" data-v="${what}"${i === 0 ? ' disabled' : ''}>${ICON.up}Move up</button><button type="button" data-act="down" data-v="${what}"${i >= n - 1 ? ' disabled' : ''}>${ICON.down}Move down</button>`;

function drawPane() {
  const { c, o } = cur();
  last = null; fig = null;
  if (o) pane.innerHTML = outcomePane(c, o);
  else if (c) pane.innerHTML = comparisonPane(c);
  else pane.innerHTML = reviewPane();
  if (o) refresh();
}

function reviewPane() {
  const n = doc.comparisons.length;
  return `<section class="card">
    <p class="kick">Review</p>
    <label class="name"><span class="sr">Review title</span><input data-f="title" value="${esc(doc.title)}" placeholder="Title of the review"></label>
    ${n ? '' : '<p class="tip">Start with a comparison, such as “Drug A versus placebo”, then add its outcomes. Or open a RevMan 5 file, or load the example.</p>'}
    <div class="acts"><button type="button" class="hot" data-act="add-cmp">${ICON.plus}Add comparison</button></div>
  </section>
  ${n ? `<section class="card"><div class="cardhead"><h2>Data and analyses</h2><button type="button" data-act="copy-sum">Copy table</button></div><div class="scroll">${summary(doc.comparisons.map((x, i) => i))}</div></section>` : ''}`;
}

function comparisonPane(c) {
  const ci = sel.c, types = Object.entries(TYPE_NAMES).map(([k, v]) => opt(k, v, 'DICH')).join('');
  const first = c.outcomes[0] || newOutcome();
  return `<section class="card">
    <p class="kick">Comparison ${ci + 1}</p>
    <label class="name"><span class="sr">Comparison name</span><input data-f="cname" value="${esc(c.name)}" placeholder="For example, Drug A versus placebo"></label>
    <div class="acts">
      <label class="inline">New outcome with <select data-f="newtype">${types}</select> data</label>
      <button type="button" class="hot" data-act="add-out">${ICON.plus}Add outcome</button>
    </div>
    <div class="acts small">${moves('cmp', ci, doc.comparisons.length)}<button type="button" class="danger" data-act="del-cmp">${ICON.x}Delete comparison</button></div>
  </section>
  ${c.outcomes.length ? `<section class="card"><div class="cardhead"><h2>Outcomes</h2><button type="button" data-act="copy-sum">Copy table</button></div><div class="scroll">${summary([ci])}</div></section>
  <section class="card">
    <h2>Labels for every outcome</h2>
    <p class="tip">Sets the group and graph labels of all ${c.outcomes.length} outcome${c.outcomes.length > 1 ? 's' : ''} in this comparison at once.</p>
    <div class="grid">
      <label>Group label 1<input data-l="label1" value="${esc(first.label1)}"></label>
      <label>Group label 2<input data-l="label2" value="${esc(first.label2)}"></label>
      <label>Left graph label<input data-l="graph1" value="${esc(first.graph1)}"></label>
      <label>Right graph label<input data-l="graph2" value="${esc(first.graph2)}"></label>
    </div>
    <div class="acts"><button type="button" data-act="apply-labels">Apply to all outcomes</button></div>
  </section>` : ''}`;
}

function toolbar(o) {
  const seg = (f, items, now, off) => `<div class="seg" role="group">${items.map(([v, label, dis]) => `<button type="button" data-act="set" data-f="${f}" data-v="${v}" aria-pressed="${String(v) === String(now)}"${off || dis ? ' disabled' : ''}>${label}</button>`).join('')}</div>`;
  const peto = o.type === 'DICH' && o.method === 'PETO';
  let h = '';
  if (o.type === 'DICH') h += seg('measure', [['OR', 'OR'], ['RR', 'RR'], ['RD', 'RD'], ['PETO_OR', 'Peto OR']], o.measure) + seg('method', [['MH', 'M-H'], ['IV', 'IV']], peto ? '' : o.method, peto);
  if (o.type === 'CONT') h += seg('measure', [['MD', 'MD'], ['SMD', 'SMD']], o.measure);
  if (o.type === 'OE') h += '<span class="note">Fixed effect, O − E method</span>';
  else h += seg('random', [['false', 'Fixed'], ['true', 'Random']], String(!!o.random && !peto), peto);
  return h;
}

function props(o) {
  const sel_ = (f, items, now) => `<select data-f="${f}">${items.map(([v, l]) => opt(v, l, now)).join('')}</select>`;
  const cis = [[90, '90%'], [95, '95%'], [99, '99%']];
  const box = (f, label, on) => `<label class="check"><input type="checkbox" data-f="${f}"${on ? ' checked' : ''}> ${label}</label>`;
  return `<details class="props"${propsOpen ? ' open' : ''}><summary>Outcome properties</summary><div class="grid">
    <label>Data type${sel_('type', Object.entries(TYPE_NAMES), o.type)}</label>
    ${o.type === 'IV' || o.type === 'OE' ? `<label>Effect measure<input data-f="mname" list="ivnames" value="${esc(o.measure)}"><datalist id="ivnames">${IV_NAMES.map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>` : ''}
    <label>Totals${sel_('totals', TOTALS, o.totals)}</label>
    <label>Study confidence interval${sel_('ciStudy', cis, o.ciStudy)}</label>
    <label>Total confidence interval${sel_('ciTotal', cis, o.ciTotal)}</label>
    <label>Sort studies by${sel_('sortBy', SORTS, o.sortBy)}</label>
    <label>Group label 1<input data-f="label1" value="${esc(o.label1)}"></label>
    <label>Group label 2<input data-f="label2" value="${esc(o.label2)}"></label>
    <label>Left graph label<input data-f="graph1" value="${esc(o.graph1)}"></label>
    <label>Right graph label<input data-f="graph2" value="${esc(o.graph2)}"></label>
    <label>Scale of the forest plot<input data-f="scale" inputmode="decimal" value="${o.scale ? esc(o.scale) : ''}" placeholder="${R.isRatio(o) ? '100' : o.type === 'DICH' ? '1' : 'Automatic'}"></label>
    <div class="boxes">
      ${box('subgroupTest', 'Test for subgroup differences', o.subgroupTest !== false)}
      ${o.type === 'DICH' ? box('swap', 'Swap events and non-events', o.swap) : ''}
      ${o.type === 'IV' ? box('logData', 'Data are on the log scale (ratio measures)', o.logData) + box('showParticipants', 'Show participant totals', o.showParticipants !== false) : ''}
    </div>
  </div></details>`;
}

function outcomePane(c, o) {
  const ci = sel.c, oi = sel.o, num = `${ci + 1}.${oi + 1}`;
  return `<section class="card">
    <p class="kick">Outcome ${num} · ${TYPE_NAMES[o.type]} data</p>
    <label class="name"><span class="sr">Outcome name</span><input data-f="oname" value="${esc(o.name)}" placeholder="Outcome name"></label>
    <div class="tools">${toolbar(o)}</div>
    ${props(o)}
    <div class="acts small">${moves('out', oi, c.outcomes.length)}<button type="button" data-act="dup-out">Duplicate</button><button type="button" class="danger" data-act="del-out">${ICON.x}Delete outcome</button></div>
  </section>
  <section class="card">
    <div class="scroll">${table(o)}</div>
    <div class="acts">${o.subgroups && o.subgroups.length ? '' : `<button type="button" data-act="add-row" data-v="-1">${ICON.plus}Add study</button>`}<button type="button" data-act="add-sg">${ICON.plus}Add subgroup</button></div>
    <ul class="probs" data-o="probs"></ul>
    <p class="tip">Type or paste rows from a spreadsheet, starting in any cell. Enter moves down a row.${o.type === 'IV' ? ' Have a ratio with its CI? <a href="log-se.html">Convert it to a log effect and SE</a> first.' : ''}</p>
  </section>
  <section class="card figcard">
    <div class="cardhead">
      <div class="seg" role="group" aria-label="Figure"><button type="button" data-act="view" data-v="forest" aria-pressed="${view === 'forest'}">Forest plot</button><button type="button" data-act="view" data-v="funnel" aria-pressed="${view === 'funnel'}">Funnel plot</button></div>
      <div class="set">${view === 'forest' ? `<label class="inline">Scale <select data-f="scaleq">${scaleOptions(o)}</select></label>` : ''}<button type="button" data-act="dl" data-v="svg">${ICON.dl}SVG</button><button type="button" data-act="dl" data-v="png">${ICON.dl}PNG</button></div>
    </div>
    <div class="plot" id="fig"></div>
    <p class="cap" data-o="cap"></p>
  </section>`;
}

function scaleOptions(o) {
  /* the figure's default when no scale is set: 100 for ratios, 1 for risk differences, otherwise fitted to the data */
  const ratio = R.isRatio(o), def = ratio ? 100 : o.type === 'DICH' ? 1 : '', now = o.scale || def;
  const list = ratio ? [2, 5, 10, 100, 1000] : [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  if (now && !list.includes(Number(now))) list.push(Number(now));
  list.sort((a, b) => a - b);
  return (def === '' ? opt('', 'Automatic', now) : '') + list.map(v => opt(v, ratio ? `${Number((1 / v).toPrecision(3))} to ${v}` : `−${v} to ${v}`, now)).join('');
}

/* ---------- the data table ---------- */
function table(o) {
  const mode = o.subgroups && o.subgroups.length ? o.totals : o.totals === 'SUB' ? 'YES' : o.totals;
  const groups = F.columns(o, mode).filter(g => !g.cols.some(c => c.key === 'w'));
  const cols = groups.flatMap(g => g.cols), ciT = Number(o.ciTotal) || 95, d = R.describe(o);
  const showW = mode !== 'NO', NC = 1 + cols.length + (showW ? 1 : 0) + 3;
  const lab = (g, i) => g.label ? `<span data-o="lab${i}">${esc(g.label)}</span>` : '';
  let top = '<tr><th rowspan="2" class="stc" scope="col">Study or subgroup</th>', second = '<tr>';
  let li = 0;
  for (const g of groups) {
    if (g.label) { li++; top += `<th colspan="${g.cols.length}" class="gh" scope="colgroup">${lab(g, li)}</th>`; second += g.cols.map(c => `<th scope="col">${esc(c.head)}</th>`).join(''); }
    else top += g.cols.map(c => `<th rowspan="2" scope="col"${c.key === 'est' ? ' data-o="ch:est"' : ''}>${esc(c.head)}</th>`).join('');
  }
  top += `${showW ? '<th rowspan="2" class="o" scope="col">Weight</th>' : ''}<th rowspan="2" class="o eff" scope="col"><span data-o="mh">${esc(d.measure)}</span><small data-o="ms">${esc(d.study)}</small></th><th rowspan="2" class="inc" scope="col"><span title="Include in the analysis">Use</span></th><th rowspan="2" class="x"><span class="sr">Delete</span></th></tr>`;
  second += '</tr>';
  const rowHtml = (r, gi, ri) => {
    const who = r.study.trim() || `row ${ri + 1}`;
    return `<tr data-g="${gi}" data-r="${ri}"><td class="tx"><input data-k="study" value="${esc(r.study)}" placeholder="Author year" aria-label="Study, row ${ri + 1}"></td>` +
      cols.map(c => { const bad = problem(r, c.key); return `<td class="in"><input data-k="${c.key}" value="${esc(r[c.key] ?? '')}" inputmode="decimal" autocomplete="off" aria-label="${esc((c.key.endsWith('1') ? o.label1 + ' ' : c.key.endsWith('2') ? o.label2 + ' ' : '') + c.head)}, ${esc(who)}"${bad ? ` aria-invalid="true" title="${esc(bad)}"` : ''}></td>`; }).join('') +
      `${showW ? `<td class="o" data-o="w:${gi}:${ri}"></td>` : ''}<td class="o eff" data-o="e:${gi}:${ri}"></td>` +
      `<td class="inc"><input type="checkbox" data-k="include"${r.include !== false ? ' checked' : ''} aria-label="Include ${esc(who)}"></td>` +
      `<td class="x"><button type="button" data-act="del-row" aria-label="Delete ${esc(who)}">${ICON.x}</button></td></tr>`;
  };
  const sumCells = gi => cols.map(c => `<td class="o" data-o="sc:${gi}:${c.key}"></td>`).join('') + (showW ? `<td class="o" data-o="sw:${gi}"></td>` : '') + `<td class="o eff" data-o="se:${gi}"></td><td></td><td></td>`;
  let body = '';
  const num = `${sel.c + 1}.${sel.o + 1}`;
  if (o.subgroups && o.subgroups.length) {
    o.subgroups.forEach((g, gi) => {
      body += `<tbody class="sg${g.include === false ? ' off' : ''}"><tr class="sgh"><td colspan="${NC}"><div><b>${num}.${gi + 1}</b><input data-k="sgname" data-g="${gi}" value="${esc(g.name)}" placeholder="Subgroup name" aria-label="Name of subgroup ${num}.${gi + 1}">` +
        `<label class="check"><input type="checkbox" data-k="sginclude" data-g="${gi}"${g.include !== false ? ' checked' : ''}> Include</label>` +
        `<button type="button" data-act="add-row" data-v="${gi}">${ICON.plus}Add study</button><button type="button" class="danger" data-act="del-sg" data-v="${gi}">${ICON.x}Delete subgroup</button></div></td></tr>`;
      body += g.rows.map((r, ri) => rowHtml(r, gi, ri)).join('');
      if (mode !== 'NO') body += `<tr class="sum"><td>Subtotal (${ciT}% CI)</td>${sumCells(gi)}</tr><tr class="stat"><td colspan="${NC}" data-o="st:${gi}"></td></tr>`;
      body += '</tbody>';
    });
  } else body += `<tbody>${o.rows.map((r, ri) => rowHtml(r, -1, ri)).join('')}</tbody>`;
  let foot = '';
  if (mode === 'YES') foot = `<tfoot><tr class="sum tot"><td>Total (${ciT}% CI)</td>${sumCells('t')}</tr><tr class="stat"><td colspan="${NC}" data-o="st:t"></td></tr></tfoot>`;
  else if (mode === 'SUB' && o.subgroups && o.subgroups.length && o.subgroupTest !== false) foot = `<tfoot><tr class="stat"><td colspan="${NC}" data-o="st:t"></td></tr></tfoot>`;
  return `<table class="sheet rv"><thead>${top}${second}</thead>${body}${foot}</table>`;
}

/* Recalculate and fill every computed cell, then redraw the figure. Inputs are left alone. */
function refresh() {
  const { c, o } = cur();
  if (!o) return;
  const p = prep(o), r = R.analyse(p), d = R.describe(p), w = F.words(p, r);
  last = { p, r };
  const set = (k, t) => { for (const el of $$(`[data-o="${k}"]`, pane)) el.textContent = t; };
  set('lab1', o.label1 || 'Experimental'); set('lab2', o.label2 || 'Control');
  set('mh', d.measure); set('ms', d.study);
  if (o.type === 'IV') set('ch:est', o.logData ? `log[${o.measure || 'Effect'}]` : (o.measure || 'Effect'));
  const plain = !p.subgroups, mode = r.totals, probs = [];
  r.groups.forEach((g, gi) => {
    const gk = plain ? -1 : gi, src = plain ? o.rows : o.subgroups[gi].rows;
    g.rows.forEach((x, ri) => {
      const ok = x.estimable && x.included, raw = src[ri];
      set(`w:${gk}:${ri}`, ok && mode !== 'NO' ? R.fmtW(x.weight) : '');
      set(`e:${gk}:${ri}`, x.estimable ? eff(x.est, x.ciLo, x.ciHi) : hasData(o, raw) ? 'Not estimable' : '');
      const tr = $(`tr[data-g="${gk}"][data-r="${ri}"]`, pane); if (tr) tr.classList.toggle('off', !x.included);
      for (const k of NUM_KEYS) { const m = raw[k] !== undefined && problem(raw, k); if (m) probs.push(`${raw.study.trim() || `Row ${ri + 1}`}: ${m}`); }
    });
    if (!plain && mode !== 'NO') {
      for (const k of ['e1', 'n1', 'e2', 'n2']) set(`sc:${gi}:${k}`, String(k[0] === 'e' ? g[k === 'e1' ? 'events1' : 'events2'] : g[k === 'n1' ? 'total1' : 'total2']));
      set(`sw:${gi}`, g.res ? R.fmtW(g.weight) : ''); set(`se:${gi}`, g.res ? eff(g.res.est, g.res.ciLo, g.res.ciHi) : 'Not estimable');
      set(`st:${gi}`, `${w.hetero(g.res)}. ${w.overall(g.res)}.`);
    }
  });
  if (mode === 'YES') {
    for (const k of ['e1', 'n1', 'e2', 'n2']) set(`sc:t:${k}`, String(r[{ e1: 'events1', n1: 'total1', e2: 'events2', n2: 'total2' }[k]]));
    set('sw:t', r.total ? '100.0%' : ''); set('se:t', r.total ? eff(r.total.est, r.total.ciLo, r.total.ciHi) : 'Not estimable');
    set('st:t', `${w.hetero(r.total)}. ${w.overall(r.total)}.${!plain && o.subgroupTest !== false ? ` ${w.subText()}.` : ''}`);
  } else if (mode === 'SUB' && !plain) set('st:t', `${w.subText()}.`);
  const pl = $('[data-o="probs"]', pane);
  if (pl) pl.innerHTML = probs.map(m => `<li>${esc(m)}</li>`).join('');
  set('cap', `${view === 'forest' ? 'Forest' : 'Funnel'} plot of comparison: ${sel.c + 1} ${c.name.trim() || 'Untitled comparison'}, outcome: ${sel.c + 1}.${sel.o + 1} ${o.name.trim() || 'Untitled outcome'}.`);
  drawFigure();
}

let figT = 0;
function drawFigure() {
  cancelAnimationFrame(figT);
  figT = requestAnimationFrame(() => {
    const box = $('#fig', pane);
    if (!box || !last) return;
    const { p, r } = last;
    const n = r.groups.reduce((a, g) => a + g.rows.filter(x => x.estimable && x.included).length, 0);
    if (view === 'funnel' && !n) { fig = null; box.innerHTML = '<p class="empty">The funnel plot appears once a study has a result.</p>'; return; }
    fig = view === 'funnel' ? F.funnel(p, r) : F.forest(p, r, { number: `${sel.c + 1}.${sel.o + 1}` });
    box.innerHTML = fig.svg;
    const svg = box.firstElementChild; if (svg) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', `${view === 'forest' ? 'Forest' : 'Funnel'} plot`); }
  });
}

/* ---------- summary table (as in the Data and analyses section of a review) ---------- */
function summary(list) {
  let h = '<table class="sumtab"><thead><tr><th scope="col">Outcome or subgroup</th><th scope="col">Studies</th><th scope="col">Participants</th><th scope="col">Statistical method</th><th scope="col">Effect estimate</th></tr></thead><tbody>';
  for (const ci of list) {
    const c = doc.comparisons[ci];
    h += `<tr class="cmp"><th colspan="5" scope="rowgroup">${ci + 1} ${esc(c.name || 'Untitled comparison')}</th></tr>`;
    if (!c.outcomes.length) h += '<tr><td colspan="5" class="tip">No outcomes yet.</td></tr>';
    c.outcomes.forEach((o, oi) => {
      const p = prep(o), r = R.analyse(p), d = R.describe(p);
      const est = (res, sub) => r.totals === 'NO' ? 'Totals not selected' : r.totals === 'SUB' && !sub ? 'Subtotals only' : res ? eff(res.est, res.ciLo, res.ciHi) : 'Not estimable';
      const people = g => g.total1 + g.total2 || '';
      h += `<tr class="out"><td><button type="button" class="lnk" data-sel="${ci}.${oi}">${ci + 1}.${oi + 1} ${esc(o.name || 'Untitled outcome')}</button></td><td>${r.studies}</td><td>${people(r)}</td><td>${esc(d.short)}</td><td>${est(r.total)}</td></tr>`;
      if (p.subgroups) r.groups.forEach((g, gi) => { h += `<tr class="sgr"><td>${ci + 1}.${oi + 1}.${gi + 1} ${esc(g.name || 'Untitled subgroup')}</td><td>${g.studies}</td><td>${people(g)}</td><td>${esc(d.short)}</td><td>${est(g.res, true)}</td></tr>`; });
    });
  }
  return h + '</tbody></table>';
}

/* ---------- files ---------- */
function dl(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function openText(text, name) {
  let d, note = '';
  if (/^\s*</.test(text)) {
    const rv = M.importReview(text);
    d = { title: rv.title, comparisons: rv.comparisons };
    if (rv.skipped) note = ` ${rv.skipped} outcome${rv.skipped > 1 ? 's' : ''} of “other data” type ${rv.skipped > 1 ? 'were' : 'was'} left out, as they have no analysis.`;
  } else {
    const j = JSON.parse(text);
    d = j && j.format === 'evidence-bench-review' ? j.doc : j;
    if (!d || !Array.isArray(d.comparisons)) throw new Error('This file is not a review saved by Evidence Bench.');
  }
  push();
  doc = tidy(d);
  const ci = doc.comparisons.findIndex(c => c.outcomes.length);
  sel = ci >= 0 ? { c: ci, o: 0 } : { c: -1, o: -1 };
  draw(); treeEl.scrollTop = 0;
  const no = doc.comparisons.reduce((a, c) => a + c.outcomes.length, 0), nc = doc.comparisons.length;
  toast(`Opened ${name}: ${nc} comparison${nc === 1 ? '' : 's'}, ${no} outcome${no === 1 ? '' : 's'}.${note}`);
}
function readFile(file) {
  if (!file) return;
  if (file.size > 30e6) return toast('That file is too large to open here.');
  file.arrayBuffer().then(b => openText(M.decode(b), file.name)).catch(e => toast(e && e.message && !/JSON/.test(e.message) ? e.message : 'That file could not be read. Choose a .rm5 file from RevMan 5 or a .json file saved here.'));
}
function download(kind) {
  if (!fig) return toast('There is no figure to save yet.');
  const name = `${view === 'forest' ? 'forest' : 'funnel'}-plot-${sel.c + 1}.${sel.o + 1}`;
  const svg = '<?xml version="1.0" encoding="UTF-8"?>\n' + fig.svg;
  if (kind === 'svg') return dl(name + '.svg', new Blob([svg], { type: 'image/svg+xml' }));
  const k = 3, img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = fig.width * k; cv.height = fig.height * k;
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    cv.toBlob(b => b ? dl(name + '.png', b) : toast('This browser could not make a PNG. Save the SVG instead.'), 'image/png');
  };
  img.onerror = () => toast('This browser could not make a PNG. Save the SVG instead.');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fig.svg);
}
function saveRevMan() {
  let res;
  try { res = M.exportReview(forRevMan(doc)); } catch (e) { return toast('The RevMan file could not be made: ' + (e && e.message || 'unknown error') + '.'); }
  const name = `${slug(doc.title) || 'review'}.rm5`;
  dl(name, new Blob([res.text], { type: 'application/xml' }));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const said = `Saved ${name} with ${plural(res.studies, 'study').replace(/ys$/, 'ies')} and ${plural(res.outcomes, 'outcome')}. In RevMan 5, choose File, then Open.`;
  const notes = [];
  if (res.filledIn.length) {
    const list = res.filledIn.slice(0, 8).map(x => `${x.where} ${x.study}`).join('; ');
    notes.push(`RevMan has no empty cells, so empty or unusable cells were saved as 0 in ${plural(res.filledIn.length, 'study row')}. RevMan will analyse them with that 0, so fill them in before you use its results: ${esc(list)}${res.filledIn.length > 8 ? `, and ${res.filledIn.length - 8} more` : ''}.`);
  }
  if (res.renamed.length) notes.push(`RevMan study names hold at most 45 characters and no " &lt; or &gt;, so ${plural(res.renamed.length, 'name')} ${res.renamed.length === 1 ? 'was' : 'were'} shortened or tidied: ${esc(res.renamed.slice(0, 6).map(x => `${x.from} → ${x.to}`).join('; '))}${res.renamed.length > 6 ? `, and ${res.renamed.length - 6} more` : ''}.`);
  if (res.unnamed) notes.push(`${plural(res.unnamed, 'row')} without a study name ${res.unnamed === 1 ? 'was' : 'were'} saved as “Unnamed study”.`);
  if (!notes.length) { noteEl.hidden = true; return toast(said); }
  noteEl.innerHTML = `<p><b>${esc(said)}</b></p>${notes.map(n => `<p>${n}</p>`).join('')}<button type="button" data-act="note-x">Close</button>`;
  noteEl.hidden = false; noteEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function copySummary() {
  const t = $('.sumtab', pane); if (!t) return;
  const text = [...t.rows].map(tr => [...tr.cells].map(td => td.textContent.trim()).join('\t')).join('\n');
  try { await navigator.clipboard.writeText(text); toast('Table copied. Paste it into your document or spreadsheet.'); } catch { toast('Copying was blocked. Select the table and copy it by hand.'); }
}

/* ---------- actions ---------- */
const rowsOfGroup = (o, gi) => gi < 0 ? o.rows : o.subgroups[gi].rows;
function focusCell(gi, ri, k) { const el = $(`tr[data-g="${gi}"][data-r="${ri}"] [data-k="${k}"]`, pane); if (el) { el.focus(); if (el.select) el.select(); } }
function act(a, v, el) {
  const { c, o } = cur();
  switch (a) {
    case 'new': push(); doc = { title: '', comparisons: [] }; sel = { c: -1, o: -1 }; draw(); toast('Started a new review. Undo brings the old one back.'); $('[data-f="title"]')?.focus(); break;
    case 'open': $('#wsfile').click(); break;
    case 'save': { const blob = new Blob([JSON.stringify({ format: 'evidence-bench-review', version: 1, doc }, null, 1)], { type: 'application/json' }); dl(`${slug(doc.title) || 'review'}.json`, blob); toast('Saved. Open the file here later to carry on.'); break; }
    case 'rm5': saveRevMan(); break;
    case 'note-x': noteEl.hidden = true; break;
    case 'example': push(); doc = example(); sel = { c: 0, o: 0 }; draw(); toast('Loaded the BCG vaccine example. Undo brings your review back.'); break;
    case 'undo': doUndo(); break;
    case 'add-cmp': push(); doc.comparisons.push({ id: uid(), name: '', outcomes: [] }); sel = { c: doc.comparisons.length - 1, o: -1 }; draw(); $('[data-f="cname"]')?.focus(); break;
    case 'add-out': { push(); const t = $('[data-f="newtype"]')?.value || 'DICH'; const n = newOutcome(t, ''); const prev = c.outcomes[c.outcomes.length - 1]; if (prev) for (const k of ['label1', 'label2', 'graph1', 'graph2']) n[k] = prev[k]; c.outcomes.push(n); sel.o = c.outcomes.length - 1; draw(); $('[data-f="oname"]')?.focus(); break; }
    case 'del-cmp': push(); doc.comparisons.splice(sel.c, 1); sel = { c: -1, o: -1 }; draw(); toast('Comparison deleted. Undo brings it back.'); break;
    case 'del-out': push(); c.outcomes.splice(sel.o, 1); sel.o = -1; draw(); toast('Outcome deleted. Undo brings it back.'); break;
    case 'dup-out': { push(); const n = tidy({ comparisons: [{ outcomes: [JSON.parse(JSON.stringify(o))] }] }).comparisons[0].outcomes[0]; n.name = `${o.name} (copy)`; c.outcomes.splice(sel.o + 1, 0, n); sel.o++; draw(); toast('Outcome duplicated.'); break; }
    case 'up': case 'down': {
      push(); const d = a === 'up' ? -1 : 1, list = v === 'cmp' ? doc.comparisons : c.outcomes, i = v === 'cmp' ? sel.c : sel.o, j = i + d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      if (v === 'cmp') sel.c = j; else sel.o = j;
      draw(); break;
    }
    case 'set': {
      push();
      if (v === 'true' || v === 'false') o.random = v === 'true';
      else if (el.dataset.f === 'measure') { o.measure = v; if (v === 'PETO_OR') { o.method = 'PETO'; o.random = false; } else if (o.method === 'PETO') o.method = 'MH'; }
      else if (el.dataset.f === 'method') o.method = v;
      if (el.dataset.f === 'measure' && o.type === 'DICH') o.scale = v === 'RD' ? (o.scale && o.scale <= 1 ? o.scale : null) : (o.scale && o.scale > 1 ? o.scale : null);
      if (el.dataset.f === 'measure' && o.type === 'CONT') o.scale = null;
      draw(); break;
    }
    case 'add-row': { push(); const gi = Number(v); rowsOfGroup(o, gi).push(blankRow()); drawPane(); save(); focusCell(gi, rowsOfGroup(o, gi).length - 1, 'study'); break; }
    case 'del-row': { push(); const tr = el.closest('tr'); const gi = Number(tr.dataset.g), ri = Number(tr.dataset.r); rowsOfGroup(o, gi).splice(ri, 1); drawPane(); drawTree(); save(); toast('Study deleted. Undo brings it back.'); break; }
    case 'add-sg': {
      push();
      if (!o.subgroups || !o.subgroups.length) { o.subgroups = [{ id: uid(), name: '', include: true, rows: o.rows.length ? o.rows : [blankRow()] }]; o.rows = []; }
      else o.subgroups.push({ id: uid(), name: '', include: true, rows: [blankRow()] });
      draw(); const ins = $$('[data-k="sgname"]', pane); ins[ins.length - 1]?.focus(); break;
    }
    case 'del-sg': {
      push(); const gi = Number(v);
      if (o.subgroups.length === 1) { o.rows = o.subgroups[0].rows; delete o.subgroups; toast('Subgroup removed. Its studies stay in the outcome.'); }
      else { o.subgroups.splice(gi, 1); toast('Subgroup deleted. Undo brings it back.'); }
      draw(); break;
    }
    case 'apply-labels': { push(); const vals = {}; for (const i of $$('[data-l]', pane)) vals[i.dataset.l] = i.value; c.outcomes.forEach(x => Object.assign(x, vals)); save(); toast(`Labels applied to ${c.outcomes.length} outcome${c.outcomes.length > 1 ? 's' : ''}.`); break; }
    case 'view': view = v; drawPane(); save(); break;
    case 'dl': download(v); break;
    case 'copy-sum': copySummary(); break;
  }
}

ws.addEventListener('click', e => {
  const s = e.target.closest('[data-sel]');
  if (s && ws.contains(s)) { const [ci, oi] = s.dataset.sel.split('.').map(Number); sel = { c: ci, o: oi >= 0 ? oi : -1 }; draw(); showCurrent(); if (!treeEl.contains(s)) pane.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  const b = e.target.closest('[data-act]');
  if (b && ws.contains(b) && !b.disabled) act(b.dataset.act, b.dataset.v, b);
});
ws.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('props')) propsOpen = e.target.open; }, true);

/* Text typed into fields that change only names or labels: no rebuild, so the cursor stays. */
ws.addEventListener('input', e => {
  const el = e.target, { c, o } = cur();
  if (el.type === 'checkbox' || el.tagName === 'SELECT') return;
  const k = el.dataset.k, f = el.dataset.f;
  if (k) {
    push(true);
    if (k === 'sgname') { o.subgroups[Number(el.dataset.g)].name = el.value; drawTree(); refresh(); save(); return; }
    const tr = el.closest('tr[data-r]'), gi = Number(tr.dataset.g), ri = Number(tr.dataset.r), row = rowsOfGroup(o, gi)[ri];
    row[k] = el.value;
    if (k !== 'study') for (const inp of $$('input[data-k]', tr)) { if (!KIND[inp.dataset.k]) continue; const m = problem(row, inp.dataset.k); if (m) { inp.setAttribute('aria-invalid', 'true'); inp.title = m; } else { inp.removeAttribute('aria-invalid'); inp.removeAttribute('title'); } }
    refresh(); save(); return;
  }
  if (!f) return;
  push(true);
  if (f === 'title') { doc.title = el.value; drawTree(); }
  else if (f === 'cname') { c.name = el.value; drawTree(); if (o) refresh(); }
  else if (f === 'oname') { o.name = el.value; drawTree(); refresh(); }
  else if (['label1', 'label2', 'graph1', 'graph2'].includes(f)) { o[f] = el.value; refresh(); }
  else if (f === 'mname') { o.measure = el.value; refresh(); }
  else if (f === 'scale') { const s = parse(el.value); o.scale = s > 0 ? s : null; const q = $('[data-f="scaleq"]', pane); if (q) q.innerHTML = scaleOptions(o); refresh(); }
  save();
});
/* Choices that change the layout of the table or the analysis: rebuild. */
ws.addEventListener('change', e => {
  const el = e.target, { o } = cur(), k = el.dataset.k, f = el.dataset.f;
  if (el.id === 'wsfile') { readFile(el.files[0]); el.value = ''; return; }
  if (k === 'include') { push(); const tr = el.closest('tr[data-r]'); rowsOfGroup(o, Number(tr.dataset.g))[Number(tr.dataset.r)].include = el.checked; refresh(); save(); return; }
  if (k === 'sginclude') { push(); o.subgroups[Number(el.dataset.g)].include = el.checked; el.closest('tbody').classList.toggle('off', !el.checked); refresh(); save(); return; }
  if (!f || f === 'newtype' || !o) return;
  if (el.tagName !== 'SELECT' && el.type !== 'checkbox') { if (f === 'mname' || f === 'scale') { const q = $('[data-f="scaleq"]', pane); if (q) q.innerHTML = scaleOptions(o); } return; }
  push();
  if (f === 'type') { setType(o, el.value); o.scale = null; }
  else if (f === 'scaleq') o.scale = el.value === '' ? null : Number(el.value);
  else if (el.type === 'checkbox') { o[f] = el.checked; if (f === 'logData') o.scale = null; }
  else o[f] = ['ciStudy', 'ciTotal'].includes(f) ? Number(el.value) : el.value;
  if (f === 'scaleq') { const s = $('[data-f="scale"]', pane); if (s) s.value = o.scale || ''; refresh(); save(); return; }
  draw();
});

/* Enter moves down a row, as in a spreadsheet; a new row is added at the end. */
ws.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && el.dataset && el.dataset.k && el.type !== 'checkbox' && el.dataset.k !== 'sgname') {
    e.preventDefault();
    const rows = $$('tr[data-r]', pane), tr = el.closest('tr'), i = rows.indexOf(tr), next = rows[i + (e.shiftKey ? -1 : 1)];
    if (next) { const t = $(`[data-k="${el.dataset.k}"]`, next); t.focus(); t.select(); }
    else if (!e.shiftKey) { const { o } = cur(); const gi = Number(tr.dataset.g); push(); rowsOfGroup(o, gi).push(blankRow()); drawPane(); save(); focusCell(gi, rowsOfGroup(o, gi).length - 1, el.dataset.k); }
  }
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); doUndo(); }
});

/* Paste a block of cells from a spreadsheet, starting at the cell pasted into. */
ws.addEventListener('paste', e => {
  const el = e.target, k = el.dataset && el.dataset.k;
  if (!k || k === 'include' || k === 'sgname') return;
  const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
  if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return;
  e.preventDefault();
  const { o } = cur(), tr = el.closest('tr[data-r]'), gi = Number(tr.dataset.g), ri = Number(tr.dataset.r);
  const keys = $$('input[data-k]', tr).map(i => i.dataset.k).filter(x => x !== 'include'), start = keys.indexOf(k);
  const grid = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split('\t'));
  push();
  const rows = rowsOfGroup(o, gi);
  grid.forEach((line, i) => {
    if (!rows[ri + i]) rows.push(blankRow());
    line.forEach((val, j) => { const key = keys[start + j]; if (key) rows[ri + i][key] = val.trim(); });
  });
  drawPane(); drawTree(); save();
  const over = Math.max(0, ...grid.map(l => start + l.length - keys.length));
  toast(`Pasted ${grid.length} row${grid.length > 1 ? 's' : ''}.${over ? ` ${over} extra column${over > 1 ? 's were' : ' was'} left out.` : ''}`);
});

/* Drop a file anywhere on the workspace to open it. */
ws.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); ws.classList.add('drop'); } });
ws.addEventListener('dragleave', e => { if (!ws.contains(e.relatedTarget)) ws.classList.remove('drop'); });
ws.addEventListener('drop', e => { ws.classList.remove('drop'); const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); readFile(f); } });

draw(); showCurrent();
})(typeof window !== 'undefined' ? window : globalThis);
