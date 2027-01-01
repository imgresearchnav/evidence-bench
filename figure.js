/* Evidence Bench: forest and funnel plots in the layout of Cochrane review figures
   (the format RevMan 5 produces): Arial 12 px, 16 px rows, squares of 2 + 0.16 x weight %,
   diamonds 14 px tall, a 290 px log or 300 px linear graph. Measurements were taken from
   figures exported by RevMan 5.4.1; tests/figure-check.js compares the geometry.
   Pure functions that return SVG text, so they run in the browser and in Node. */
(function (root) {
'use strict';
const R = root.Review || require('./review.js');

/* ---------- text widths: Arial / Helvetica advance widths, 1/1000 em ---------- */
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const FONT = 12;
function width(text, bold) {
  const t = bold ? W_BOLD : W_REG; let w = 0;
  for (const ch of String(text)) { const c = ch.codePointAt(0); w += c >= 32 && c <= 126 ? t[c - 32] : c === 0xB2 || c === 0xB3 ? 333 : 556; }
  return w * FONT / 1000;
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = v => Math.round(v * 100) / 100;

/* ---------- scales ---------- */
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); for (const m of [5, 2, 1]) if (m * p <= x + 1e-12) return m * p; return p; }
const tickText = v => { const a = Math.abs(v) < 1e-12 ? 0 : v; return String(Number(a.toPrecision(10))); };
function scaleOf(o, log) {
  let s = Number(o.scale);
  if (!(s > 0)) s = log ? 100 : (o.type === 'DICH' ? 1 : 0);
  if (log && s <= 1) s = 100;
  return s;
}
/* Default span for a difference measure when none is set: the smallest 1-2-5 value that holds every CI, at most 1000 */
function autoScale(r) {
  let m = 0; for (const g of r.groups) for (const x of g.rows) if (x.estimable) m = Math.max(m, Math.abs(x.lo), Math.abs(x.hi));
  if (r.total) m = Math.max(m, Math.abs(r.total.lo), Math.abs(r.total.hi));
  for (let e = -3; e <= 3; e++) for (const k of [1, 2, 5]) { const v = k * Math.pow(10, e); if (v >= m) return v; }
  return 1000;
}
/* The scale a forest plot of this outcome uses: RevMan stores it with the outcome (SCALE) */
function scaleUsed(o, r) { const log = R.isRatio(o); let S = scaleOf(o, log); if (!log && !(S > 0)) S = autoScale(r); return S; }
function axis(o, r, gx0, gw) {
  const log = R.isRatio(o);
  let S = scaleOf(o, log); if (!log && !(S > 0)) S = autoScale(r);
  const lo = log ? Math.log(1 / S) : -S, hi = log ? Math.log(S) : S;
  const x = v => gx0 + (v - lo) / (hi - lo) * gw;      // v on the analysis scale (log for ratios)
  let ticks;
  if (log) {
    const dec = Math.log10(S);
    if (dec <= 1 + 1e-9) { ticks = []; for (let e = -1; e <= 1; e++) for (const k of [1, 2, 5]) { const v = k * Math.pow(10, e); if (v >= 1 / S - 1e-12 && v <= S + 1e-12) ticks.push(v); } ticks = [...new Set(ticks.map(v => +v.toPrecision(6)))].sort((a, b) => a - b); if (!ticks.includes(1 / S)) ticks.unshift(1 / S); if (!ticks.includes(S)) ticks.push(S); }
    else { ticks = [1 / S]; for (let e = Math.ceil(-dec); e <= Math.floor(dec); e++) ticks.push(Math.pow(10, e)); ticks.push(S); ticks = [...new Set(ticks.map(v => +v.toPrecision(6)))].sort((a, b) => a - b); }
    return { log, S, lo, hi, x, ticks: ticks.map(v => ({ at: x(Math.log(v)), text: tickText(v) })), nul: x(0) };
  }
  const st = niceStep(S / 2), n = Math.floor(S / st + 1e-9);
  ticks = []; for (let i = -n; i <= n; i++) ticks.push(i * st);
  return { log, S, lo, hi, x, ticks: ticks.map(v => ({ at: x(v), text: tickText(v) })), nul: x(0) };
}

/* ---------- row order ---------- */
function sorted(rows, how) {
  const a = rows.slice(), k = x => (x.name || '').toLowerCase();
  if (how === 'YEAR') a.sort((p, q) => (parseInt(p.year, 10) || 0) - (parseInt(q.year, 10) || 0) || k(p).localeCompare(k(q)));
  else if (how === 'WEIGHT') a.sort((p, q) => (q.weight || 0) - (p.weight || 0));
  else if (how === 'EFFECT_SIZE') a.sort((p, q) => (p.estimable ? p.y : Infinity) - (q.estimable ? q.y : Infinity));
  else if (how === 'USER') a.sort((p, q) => (p.row.order || 0) - (q.row.order || 0));
  else a.sort((p, q) => k(p).localeCompare(k(q), 'en', { numeric: true }));
  return a;
}

/* ---------- columns per data type ---------- */
const raw = v => (v === undefined || v === null) ? '' : String(v).trim();
function columns(o, totals) {
  const L1 = o.label1 || 'Experimental', L2 = o.label2 || 'Control';
  const c = (head, key, kind) => ({ head, key, kind });
  let groups;
  if (o.type === 'DICH') groups = [{ label: L1, cols: [c('Events', 'e1', 'ev'), c('Total', 'n1', 'n')] }, { label: L2, cols: [c('Events', 'e2', 'ev'), c('Total', 'n2', 'n')] }];
  else if (o.type === 'CONT') groups = [{ label: L1, cols: [c('Mean', 'm1'), c('SD', 'sd1'), c('Total', 'n1', 'n')] }, { label: L2, cols: [c('Mean', 'm2'), c('SD', 'sd2'), c('Total', 'n2', 'n')] }];
  else if (o.type === 'IV') {
    const m = o.measure || 'Effect';
    groups = [{ label: '', cols: [c(o.logData ? `log[${m}]` : m, 'est'), c('SE', 'se')] }];
    if (o.showParticipants !== false) groups.push({ label: L1, cols: [c('Total', 'n1', 'n')] }, { label: L2, cols: [c('Total', 'n2', 'n')] });
  } else groups = [{ label: L1, cols: [c('Events', 'e1', 'ev'), c('Total', 'n1', 'n')] }, { label: L2, cols: [c('Events', 'e2', 'ev'), c('Total', 'n2', 'n')] }, { label: '', cols: [c('O-E', 'oe'), c('Variance', 'v')] }];
  if (totals !== 'NO') groups.push({ label: '', cols: [c('Weight', 'w', 'w')] });
  return groups;
}
const COLOUR = { DICH: '#0000c0', OE: '#0000c0', CONT: '#00c000', IV: '#c00000' };

/* ---------- the statistics lines, worded as in Cochrane figures ---------- */
function words(o, r) {
  const f2 = R.f2, P = R.fmtP;
  const hetero = p => !p || p.k < 2 ? 'Heterogeneity: Not applicable'
    : `Heterogeneity: ${R.random(o) ? `Tau² = ${f2(p.tau2)}; ` : ''}Chi² = ${f2(p.q)}, df = ${p.df} (${P(p.pq)}); I² = ${Math.round(p.i2)}%`;
  const overall = p => p ? `Test for overall effect: Z = ${f2(p.z)} (${P(p.p)})` : 'Test for overall effect: Not applicable';
  const subText = () => r.test && r.test.df > 0
    ? `Test for subgroup differences: Chi² = ${f2(r.test.q)}, df = ${r.test.df} (${P(r.test.p)}), I² = ${r.test.i2 > 0 ? r.test.i2.toFixed(1) : '0'}%`
    : 'Test for subgroup differences: Not applicable';
  return { hetero, overall, subText };
}

/* ---------- the forest plot ---------- */
function forest(o, res, opt = {}) {
  const r = res || R.analyse(o);
  const mode = r.totals, d = R.describe(o), f2 = R.f2, P = R.fmtP;
  const num = opt.number ? opt.number + '.' : '';
  const ciT = r.ciTotal, events = o.type === 'DICH' || o.type === 'OE';
  const eff = (e, lo, hi) => `${f2(e)} [${f2(lo)}, ${f2(hi)}]`;
  const { hetero, overall, subText } = words(o, r);
  const groups = columns(o, mode), cols = groups.flatMap(g => g.cols);

  /* rows: { kind, cells: {key: [text, bold]}, label: [text, bold], mark } */
  const rows = [];
  const studyRow = x => {
    const cells = {};
    for (const c of cols) if (c.key !== 'w') cells[c.key] = [raw(x.row[c.key]), false];
    const ok = x.estimable && x.included;
    if (mode !== 'NO') cells.w = [ok && Number.isFinite(x.weight) ? x.weight.toFixed(1) + '%' : '', false];
    rows.push({ kind: 'study', label: [x.name, false], cells, effect: [ok ? eff(x.est, x.ciLo, x.ciHi) : 'Not estimable', false], x: ok ? x : null });
  };
  const sumRow = (label, g, res, weight) => {
    const cells = {};
    for (const c of cols) if (c.kind === 'n') cells[c.key] = [String(c.key === 'n1' ? g.total1 : g.total2), true];
    if (mode !== 'NO') cells.w = [res ? weight.toFixed(1) + '%' : '', true];
    rows.push({ kind: 'sum', label: [label, true], cells, effect: [res ? eff(res.est, res.ciLo, res.ciHi) : 'Not estimable', true], res });
  };
  const evRow = g => { if (!events) return; const cells = {}; for (const c of cols) if (c.kind === 'ev') cells[c.key] = [String(c.key === 'e1' ? g.events1 : g.events2), false]; rows.push({ kind: 'events', label: ['Total events', false], cells }); };
  const line = t => rows.push({ kind: 'line', label: [t, false], cells: {} });
  const blank = () => rows.push({ kind: 'blank', label: ['', false], cells: {} });
  const plain = r.groups[0].plain;
  let axisRow;
  r.groups.forEach((g, gi) => {
    if (!plain) { if (gi) blank(); rows.push({ kind: 'title', label: [`${num}${gi + 1} ${g.name}`.trim(), true], cells: {} }); }
    sorted(g.rows, o.sortBy).forEach(studyRow);
    if (!plain && mode !== 'NO') { sumRow(`Subtotal (${ciT}% CI)`, g, g.res, g.weight); evRow(g); line(hetero(g.res)); line(overall(g.res)); }
  });
  blank();
  if (mode === 'YES') {
    const all = { total1: r.total1, total2: r.total2, events1: r.events1, events2: r.events2 };
    sumRow(`Total (${ciT}% CI)`, all, r.total, 100); evRow(all);
    axisRow = rows.length; line(hetero(r.total)); line(overall(r.total));
    if (!plain && o.subgroupTest !== false) line(subText());
  } else {
    axisRow = rows.length; blank();
    if (mode === 'SUB' && !plain && o.subgroupTest !== false) { blank(); line(subText()); }
  }

  /* column layout, from the measured figures */
  const studyCol = Math.max(width('Study or Subgroup', true), ...rows.filter(x => x.kind === 'study' || x.kind === 'sum').map(x => width(x.label[0], x.label[1])));
  let xr = 10 + studyCol + 9;
  const layout = [];
  for (const g of groups) {
    /* RevMan sizes the Weight column from its heading alone */
    const start = xr, ws = g.cols.map(c => 10 + Math.max(width(c.head, true), ...(c.kind === 'w' ? [] : rows.map(x => x.cells[c.key] ? width(x.cells[c.key][0], x.cells[c.key][1]) : 0))));
    if (g.label) { const need = width(g.label, true) + 10 * g.cols.length, have = ws.reduce((a, b) => a + b, 0); if (need > have) ws[ws.length - 1] += need - have; }
    g.cols.forEach((c, i) => { xr += ws[i]; layout.push({ ...c, right: xr }); });
    g.span = [start, xr];
  }
  const W0 = xr, hdr1 = d.measure, hdr2 = d.study;
  const valW = Math.max(...rows.filter(x => x.effect).map(x => width(x.effect[0], x.effect[1])));
  const anchor = Math.max(W0 + 10 + valW, W0 + width(hdr1, true) + 10, W0 + 15 + width(hdr2, true) + 5 - 10.8);
  const gx0 = anchor + 10.8;
  const ax = axis(o, r, gx0, R.isRatio(o) ? 290 : 300), gw = R.isRatio(o) ? 290 : 300, gx1 = gx0 + gw;
  const Wd = Math.round(gx1 + 11);
  const yc = i => 32 + 16 * i + 8, axisY = yc(axisRow);
  const H = Math.round(Math.max(yc(rows.length - 1) + 8, axisY + 40));

  /* drawing */
  const out = [];
  const text = (t, x, y, { bold = false, anchor: a = 'start', fill } = {}) => t === '' ? '' :
    `<text x="${r2(x)}" y="${r2(y + (bold ? 5.1 : 7.2))}"${a !== 'start' ? ` text-anchor="${a}"` : ''}${bold ? ' font-weight="bold"' : ''} fill="${fill || (bold ? '#333333' : '#000000')}">${esc(t)}</text>`;
  out.push(`<rect width="${Wd}" height="${H}" fill="#ffffff"/>`);
  out.push(`<path d="M0 32H${Wd}" stroke="#000000"/>`);
  /* headers */
  out.push(text('Study or Subgroup', 10, 24, { bold: true }));
  for (const g of groups) if (g.label) out.push(text(g.label, (g.span[0] + g.span[1]) / 2, 8, { bold: true, anchor: 'middle' }));
  for (const c of layout) out.push(text(c.head, c.right, 24, { bold: true, anchor: 'end' }));
  out.push(text(hdr1, (W0 + anchor) / 2, 8, { bold: true, anchor: 'middle' }));
  out.push(text(hdr2, (W0 + 15 + gx0) / 2, 24, { bold: true, anchor: 'middle' }));
  out.push(text(hdr1, (gx0 + gx1) / 2 + 1, 8, { bold: true, anchor: 'middle' }));
  out.push(text(hdr2, (gx0 + gx1) / 2 + 1, 24, { bold: true, anchor: 'middle' }));
  /* table */
  rows.forEach((row, i) => {
    const y = yc(i);
    out.push(text(row.label[0], 10, y, { bold: row.label[1] }));
    for (const c of layout) if (row.cells[c.key]) out.push(text(row.cells[c.key][0], c.right, y, { bold: row.cells[c.key][1], anchor: 'end' }));
    if (row.effect) out.push(text(row.effect[0], anchor, y, { bold: row.effect[1], anchor: 'end' }));
  });
  /* graph */
  const g = [], clip = `cl${Math.random().toString(36).slice(2, 8)}`, marks = { squares: [], lines: [], diamonds: [] };
  g.push(`<path d="M${r2(ax.nul)} 32V${axisY}" stroke="#333333"/>`);
  const arrowL = y => `<path d="M${r2(gx0)} ${y}L${r2(gx0 + 4)} ${y - 4}V${y + 4}Z" fill="#000000"/>`;
  const arrowR = y => `<path d="M${r2(gx1)} ${y}L${r2(gx1 - 4)} ${y + 4}V${y - 4}Z" fill="#000000"/>`;
  rows.forEach((row, i) => {
    const y = yc(i);
    if (row.kind === 'study' && row.x) {
      const x = row.x, a = ax.x(x.lo), b = ax.x(x.hi), m = ax.x(x.y);
      const A = Math.max(a, gx0), B = Math.min(b, gx1);
      if (A < B) { g.push(`<path d="M${r2(A)} ${y}H${r2(B)}" stroke="#000000"/>`); marks.lines.push([r2(A), r2(B), y]); }
      if (a < gx0) g.push(arrowL(y)); if (b > gx1) g.push(arrowR(y));
      if (m >= gx0 && m <= gx1) {
        if (mode === 'NO') { marks.squares.push([r2(m), y + 1, 2]); g.push(`<rect x="${r2(m - 1)}" y="${y - 3}" width="2" height="8" fill="${COLOUR[o.type]}"/>`); }
        else { const s = 2 + 0.16 * (x.weight || 0); marks.squares.push([r2(m), y + 1, r2(s)]); g.push(`<rect x="${r2(m - s / 2)}" y="${r2(y + 1 - s / 2)}" width="${r2(s)}" height="${r2(s)}" fill="${COLOUR[o.type]}"/>`); }
      }
    }
    if (row.kind === 'sum' && row.res) {
      const p = row.res, a = Math.round(ax.x(p.lo)), b = Math.round(ax.x(p.hi)), m = Math.round(ax.x(p.y));
      marks.diamonds.push([m, a, b, y]);
      g.push(`<path d="M${m} ${y + 7}L${a} ${y}L${m} ${y - 7}L${b} ${y}Z" fill="#000000" clip-path="url(#${clip})"/>`);
    }
  });
  g.push(`<path d="M${r2(gx0)} ${axisY}H${r2(gx1)}" stroke="#000000"/>`);
  for (const t of ax.ticks) {
    g.push(`<path d="M${r2(t.at)} ${axisY - 4}V${axisY + 4}" stroke="#000000"/>`);
    g.push(`<text x="${r2(t.at)}" y="${axisY + 15}" text-anchor="middle" fill="#000000">${esc(t.text)}</text>`);
  }
  g.push(`<text x="${r2(ax.nul - 7)}" y="${axisY + 29}" text-anchor="end" fill="#333333">${esc(o.graph1 || 'Favours [experimental]')}</text>`);
  g.push(`<text x="${r2(ax.nul + 5)}" y="${axisY + 29}" fill="#333333">${esc(o.graph2 || 'Favours [control]')}</text>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif" font-size="12" shape-rendering="geometricPrecision" role="img" aria-label="${esc(`Forest plot: ${o.name || ''}`)}"><defs><clipPath id="${clip}"><rect x="${r2(gx0)}" y="0" width="${gw}" height="${H}"/></clipPath></defs>${out.join('')}${g.join('')}</svg>`;
  return { svg, width: Wd, height: H, geometry: { gx0, gx1, axisY, nul: ax.nul, anchor, W0, rows: rows.length, cols: layout.map(c => r2(c.right)), marks } };
}

/* ---------- the funnel plot ---------- */
const SHORT = { 'Odds Ratio': 'OR', 'Risk Ratio': 'RR', 'Risk Difference': 'RD', 'Peto Odds Ratio': 'Peto OR', 'Mean Difference': 'MD', 'Std. Mean Difference': 'SMD', 'Hazard Ratio': 'HR' };
const MARKS = [
  (x, y) => `<circle cx="${r2(x)}" cy="${r2(y)}" r="4.5" fill="none" stroke="#000000"/>`,
  (x, y) => `<path d="M${r2(x - 6)} ${r2(y)}L${r2(x)} ${r2(y - 6)}L${r2(x + 6)} ${r2(y)}L${r2(x)} ${r2(y + 6)}Z" fill="none" stroke="#c00000"/>`,
  (x, y) => `<rect x="${r2(x - 4.5)}" y="${r2(y - 4.5)}" width="9" height="9" fill="none" stroke="#0000c0"/>`,
  (x, y) => `<path d="M${r2(x)} ${r2(y - 5.5)}L${r2(x + 5.5)} ${r2(y + 4.5)}H${r2(x - 5.5)}Z" fill="none" stroke="#00a000"/>`,
  (x, y) => `<path d="M${r2(x)} ${r2(y + 5.5)}L${r2(x + 5.5)} ${r2(y - 4.5)}H${r2(x - 5.5)}Z" fill="none" stroke="#a000a0"/>`,
  (x, y) => `<path d="M${r2(x - 4.5)} ${r2(y - 4.5)}L${r2(x + 4.5)} ${r2(y + 4.5)}M${r2(x + 4.5)} ${r2(y - 4.5)}L${r2(x - 4.5)} ${r2(y + 4.5)}" fill="none" stroke="#c07000"/>`,
];
function funnel(o, res) {
  const r = res || R.analyse(o), d = R.describe(o), log = R.isRatio(o);
  const short = SHORT[d.measure] || d.measure;
  const pts = []; r.groups.forEach((g, gi) => g.rows.forEach(x => { if (x.estimable && x.included) pts.push({ y: x.y, se: x.se, g: gi }); }));
  const legend = !r.groups[0].plain;
  const H = legend ? 428 : 380, X0 = 32, X1 = 584, Y0 = 16, Y1 = 352;
  const maxSE = Math.max(1e-9, ...pts.map(p => p.se));
  const step = niceStep(maxSE / 4) >= maxSE / 6 ? niceStep(maxSE / 4) : niceStep(maxSE / 4) * 2;
  let top = Math.ceil(maxSE / step - 1e-9) * step; if (!(top > 0)) top = step;
  const sy = se => Y0 + se / top * (Y1 - Y0);
  let S = scaleOf(o, log); if (!log && !(S > 0)) S = autoScale(r);
  const lo = log ? Math.log(1 / S) : -S, hi = log ? Math.log(S) : S, sx = v => X0 + (v - lo) / (hi - lo) * (X1 - X0);
  const out = [`<rect width="600" height="${H}" fill="#ffffff"/>`], fclip = `fc${Math.random().toString(36).slice(2, 8)}`;
  const t = (s, x, y, a = 'start', fill = '#000000', bold = false) => `<text x="${r2(x)}" y="${r2(y)}"${a !== 'start' ? ` text-anchor="${a}"` : ''}${bold ? ' font-weight="bold"' : ''} fill="${fill}">${esc(s)}</text>`;
  /* axes */
  out.push(`<path d="M${X0} ${Y1}H${X1}M${X0} ${Y0}V${Y1}" stroke="#000000"/>`);
  const ax = axis({ ...o, scale: S }, r, X0, X1 - X0);
  for (const k of ax.ticks) out.push(`<path d="M${r2(k.at)} ${Y1 - 4}V${Y1 + 4}" stroke="#000000"/>`, t(k.text, k.at, Y1 + 15, 'middle'));
  for (let v = 0; v <= top + 1e-9; v += step) { const y = sy(v); out.push(`<path d="M${X0 - 4} ${r2(y)}H${X0 + 4}" stroke="#000000"/>`, t(tickText(+v.toFixed(10)), 25.5, y + 5.1, 'end')); }
  out.push(t(log ? `SE(log[${short}])` : `SE(${short})`, 38.5, 13), t(short, X1, Y1 - 4.8, 'end'));
  /* pooled line and pseudo 95% limits */
  if (r.total || (r.groups.length && pts.length)) {
    const p = r.total || R.pool(pts.map(q => ({ y: q.y, se: q.se, estimable: true })), o, 95);
    if (p) {
      const xm = sx(p.y), z = 1.959963984540054;
      out.push(`<g clip-path="url(#${fclip})" stroke="#0000c0" stroke-dasharray="4" fill="none"><path d="M${r2(xm)} ${Y0}V${Y1}"/><path d="M${r2(xm)} ${Y0}L${r2(sx(p.y - z * top))} ${Y1}"/><path d="M${r2(xm)} ${Y0}L${r2(sx(p.y + z * top))} ${Y1}"/></g>`);
    }
  }
  for (const p of pts) { const x = sx(p.y); if (x >= X0 && x <= X1) out.push(MARKS[legend ? p.g % MARKS.length : 0](x, sy(p.se))); }
  if (legend) {
    const names = r.groups.map((g, i) => g.name || `Subgroup ${i + 1}`);
    const tw = width('Subgroups', true);
    out.push(`<path d="M16.5 384.5H32.5M${r2(38.5 + tw + 0.5)} 384.5H583.5V411.5H16.5V384.5" fill="none" stroke="#000000"/>`, t('Subgroups', 38.5, 388.1, 'start', '#333333', true));
    let x = 27;
    names.forEach((n, i) => { out.push(MARKS[i % MARKS.length](x, 397), t(n, x + 11.5, 402.9, 'start', '#333333')); x += 11.5 + width(n) + 18.6; });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${H}" viewBox="0 0 600 ${H}" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif" font-size="12" role="img" aria-label="${esc(`Funnel plot: ${o.name || ''}`)}"><defs><clipPath id="${fclip}"><rect x="${X0}" y="${Y0}" width="${X1 - X0}" height="${Y1 - Y0}"/></clipPath></defs>${out.join('')}</svg>`;
  return { svg, width: 600, height: H, points: pts.length };
}

const api = { forest, funnel, words, width, axis, sorted, columns, scaleUsed };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Figure = api;
})(typeof window !== 'undefined' ? window : globalThis);
