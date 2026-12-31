/* Evidence Bench: interface. All maths lives in engine.js and tools.js. */
{
const { TOOLS, GROUPS, REFS, run, defaults, colsOf, outsOf, exampleRows } = Tools;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEY = 'evidence-bench-1', framed = (() => { try { return self !== top || origin === 'null'; } catch { return true; } })();
const ICONS = { add: '<path d="M12 5v14M5 12h14"/>', undo: '<path d="M8.500 5 4 9.500 8.500 14"/><path d="M4 9.500h10a5.500 5.500 0 0 1 0 11h-3"/>', clear: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500"/>', ex: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M10 10v9"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/>', down: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', del: '<path d="m7 7 10 10M17 7 7 17"/>', go: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>' };
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const btn = (a, icon, label, cls = '') => `<button type="button"${cls ? ` class="${cls}"` : ''} data-a="${a}">${ic(icon)}${label}</button>`;
let state = { sheets: {}, dp: 4 }, cur = null, sel = 0, last = null, undo = {}, before = null;

/* ---------- saving ---------- */
const load = d => { if (d && typeof d === 'object' && d.sheets) state = { ...state, ...d }; };
try { load(JSON.parse(localStorage.getItem(KEY))); } catch {}
let timer;
function save() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }, 200); try { window.claude?.hot?.snapshot(() => state); } catch {} }
const exOpts = t => ({ ...defaults(t), ...(t.exOpts || {}) });
function sheet(t) {
  const s = state.sheets[t.id];
  if (!s || !Array.isArray(s.rows) || !s.rows.length) state.sheets[t.id] = { rows: exampleRows(t), opts: exOpts(t) };
  else s.opts = { ...defaults(t), ...s.opts };
  for (const o of t.opts || []) if (o.choices && !o.choices.some(c => c[0] === state.sheets[t.id].opts[o.k])) state.sheets[t.id].opts[o.k] = o.def;
  return state.sheets[t.id];
}
const snap = () => JSON.stringify(state.sheets[cur.id]);
function push(j = snap()) { const u = undo[cur.id] ||= []; if (u.at(-1) !== j) u.push(j); if (u.length > 60) u.shift(); }
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }

/* ---------- number formatting ---------- */
function show(v, o, dp = state.dp) {
  if (o.fmt === 'text') return v || '–';
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  if (!isFinite(v)) return v > 0 ? '∞' : '−∞';
  if (o.fmt === 'int') return String(v);
  if (o.fmt === 'p') return v < 0.0001 ? '<0.0001' : v.toFixed(Math.max(4, dp));
  const d = o.dp ?? dp, a = Math.abs(v);
  const s = a >= 1e9 || (a > 0 && a < 0.5 * 10 ** -d) ? v.toExponential(2) : v.toFixed(d);
  return (/^-0\.?0*$/.test(s) ? s.slice(1) : s).replace('-', '−');
}
const plain = s => s.replace(/−/g, '-').replace(/^–$/, '');

/* ---------- home ---------- */
function hero() {
  const t = TOOLS.find(x => x.id === 'meta-analysis'), r = run(t, exampleRows(t), {}).set, lo = Math.log(.06), hi = Math.log(5);
  const x = v => 100 * (Math.min(hi, Math.max(lo, Math.log(v))) - lo) / (hi - lo), top = Math.max(...r.studies.map(s => s.w)), s = r.summary;
  $('#hero').style.setProperty('--nil', x(1) + '%');
  $('#hero').innerHTML = r.studies.map(s => { const z = 6 + 10 * Math.sqrt(s.w / top); return `<div class="fr"><span>${esc(s.name)}</span><div class="tr"><i style="left:${x(s.lo)}%;width:${x(s.hi) - x(s.lo)}%"></i><b style="left:${x(s.est)}%;width:${z}px;height:${z}px"></b></div></div>`; }).join('')
    + `<div class="fr sum"><span>Pooled risk ratio ${s.est.toFixed(2)}</span><div class="tr"><u style="left:${x(s.lo)}%;width:${x(s.hi) - x(s.lo)}%;--mid:${100 * (x(s.est) - x(s.lo)) / (x(s.hi) - x(s.lo))}%"></u></div></div>`
    + `<div class="fr"><span></span><div class="ax">${[.1, .25, .5, 1, 2, 4].map(v => `<span style="left:${x(v)}%">${v}</span>`).join('')}</div></div>`
    + `<figcaption>13 BCG vaccine trials against tuberculosis, pooled live on this page: ${s.est.toFixed(2)} (95% CI ${s.lo.toFixed(2)} to ${s.hi.toFixed(2)}). Data: <a href="${REFS.bcg[1]}">Colditz 1994</a>.</figcaption>`;
}
const SYN = { sem: 'standard error', stdev: 'sd', deviation: 'sd', relative: 'risk ratio', arr: 'risk difference', c: '', 'c-statistic': 'auc', forest: 'forest plot', pooled: 'pool' };
function list() {
  const words = $('#q').value.toLowerCase().replace(/[^a-z0-9’' .-]/g, ' ').split(/\s+/).filter(w => w && !['i', 'have', 'to', 'and', 'the', 'a', 'of', 'from', 'with', 'convert'].includes(w));
  const hit = t => { const h = [t.name, t.blurb, t.kw, GROUPS.find(g => g[0] === t.group)[1], t.cols.map(c => c.label).join(' ')].join(' ').toLowerCase(); return words.every(w => h.includes(w) || (SYN[w] && h.includes(SYN[w]))); };
  const f = TOOLS.filter(hit);
  $('#list').innerHTML = f.length ? GROUPS.map(([k, n]) => { const l = f.filter(t => t.group === k); return l.length ? `<div class="grp"><h3>${esc(n)}</h3><ul>${l.map(t => `<li><a href="#${t.id}"><span><strong>${esc(t.name)}</strong>${esc(t.blurb)}</span>${ic('go')}</a></li>`).join('')}</ul></div>` : ''; }).join('') : '<p class="none">No tool matches those words. Try fewer words, such as “SD” or “ratio”.</p>';
  $('#count').textContent = f.length === TOOLS.length ? `Showing all ${f.length} tools` : `Showing ${f.length} of ${TOOLS.length} tools`;
  $$('#chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === $('#q').value.trim().toLowerCase()));
}
$('#chips').innerHTML = [['Everything', ''], ['Median and IQR', 'median quartiles'], ['Standard error', 'standard error'], ['Confidence interval', 'ci'], ['P value', 'p value'], ['Events and totals', 'events'], ['Odds or hazard ratio', 'ratio'], ['Several arms', 'arms'], ['Sensitivity and specificity', 'sensitivity specificity']].map(([l, q]) => `<button type="button" data-q="${q}">${l}</button>`).join('');

/* ---------- tool page ---------- */
const inline = t => !t.set && t.outs.length <= 9;
function openTool(t) {
  cur = t; sel = 0; const s = sheet(t);
  $('#tool').innerHTML = `<div class="band top"><div><a class="back" href="#tools">${ic('back')}All tools</a><h1>${esc(t.name)}</h1><p>${esc(t.blurb)}</p></div><div class="jump"><label for="jump">Switch to another tool</label><select id="jump">${GROUPS.map(([k, n]) => `<optgroup label="${esc(n)}">${TOOLS.filter(x => x.group === k).map(x => `<option value="${x.id}"${x === t ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
  <div class="band work"><div class="card"><div class="opts" id="opts"></div><div class="scroll"><table class="sheet" id="sheet"></table></div>
  <div class="bar"><div class="set">${btn('add', 'add', 'Add row', 'hot')}${btn('undo', 'undo', 'Undo')}${btn('clear', 'clear', 'Clear all')}${btn('ex', 'ex', 'Load example')}</div><div class="set out">${btn('copy', 'copy', 'Copy results', 'soft')}${framed ? '' : btn('csv', 'down', 'Download CSV', 'soft')}<label for="dp">Decimals <select id="dp">${[2, 3, 4, 6, 8].map(d => `<option${d === state.dp ? ' selected' : ''}>${d}</option>`).join('')}</select></label></div></div>
  <p class="tip" id="tip"></p><ul id="msgs" aria-live="polite"></ul><div class="res" id="res"></div></div></div>
  <div class="band how"><div><section><h2 id="stepsh">Worked steps</h2><ol id="steps" class="steps"></ol></section>${t.notes.length ? `<section><h2>Before you use it</h2><ul>${t.notes.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}</div>
  <div><section><h2>Method</h2><ul class="f">${t.method.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section><section><h2>Sources</h2><ul class="r">${t.refs.map(k => `<li><a href="${REFS[k][1]}">${esc(REFS[k][0])}</a></li>`).join('')}</ul></section></div></div>`;
  drawOpts(); drawSheet(); document.title = `${t.name} | Evidence Bench`; void s;
}
function drawOpts() {
  const s = sheet(cur);
  $('#opts').innerHTML = (cur.opts || []).filter(o => !o.when || o.when(s.opts)).map(o => `<label class="${o.type || ''}" for="opt-${o.k}">${esc(o.label)}${o.suffix ? ` (${o.suffix})` : ''}${o.choices ? `<select id="opt-${o.k}" data-o="${o.k}">${o.choices.map(([v, l]) => `<option value="${v}"${s.opts[o.k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>` : `<input id="opt-${o.k}" data-o="${o.k}" value="${esc(s.opts[o.k])}"${o.type === 'num' ? ' inputmode="decimal"' : ''} autocomplete="off">`}</label>`).join('');
}
function drawSheet() {
  const s = sheet(cur), cols = colsOf(cur, s.opts), outs = inline(cur) ? outsOf(cur, s.opts) : [];
  sel = Math.min(sel, s.rows.length - 1);
  $('#sheet').innerHTML = `<thead><tr><th class="rn"><span class="sr">Row</span></th>${cols.map(c => `<th scope="col">${esc(c.label)}${c.opt && c.type !== 'text' ? '<small>optional</small>' : ''}</th>`).join('')}${outs.map(o => `<th scope="col" class="o">${esc(o.label)}</th>`).join('')}<th class="x"><span class="sr">Remove</span></th></tr></thead><tbody>${s.rows.map((r, i) => `<tr data-i="${i}"><td class="rn">${i + 1}</td>${cols.map(c => { const at = `id="c-${i}-${c.k}" data-k="${c.k}" aria-label="${esc(c.label)}, row ${i + 1}" autocomplete="off"`; return `<td class="in ${c.type === 'text' ? 'tx' : c.type === 'list' ? 'ls' : ''}">${c.type === 'list' ? `<textarea ${at}>${esc(r[c.k])}</textarea>` : `<input ${at} value="${esc(r[c.k])}"${c.type === 'num' ? ' inputmode="text"' : ''}>`}</td>`; }).join('')}${outs.map(o => `<td class="o" data-out="${o.k}"></td>`).join('')}<td class="x"><button type="button" data-a="del" aria-label="Remove row ${i + 1}">${ic('del')}</button></td></tr>`).join('')}</tbody>`;
  calc();
}
function calc() {
  const s = sheet(cur), r = last = run(cur, s.rows, s.opts), outs = outsOf(cur, s.opts), msgs = [], nm = i => (s.rows[i].study || '').trim() || `Row ${i + 1}`;
  if (r.error) msgs.push(['err', '', r.error]);
  r.rows.forEach((x, i) => { if (x.state === 'bad') msgs.push(['err', nm(i), x.msg]); else if (x.state === 'partial') msgs.push(['', nm(i), x.msg]); (x.warn || []).forEach(w => msgs.push(['', nm(i), w])); });
  if (r.hold) msgs.push(['', '', r.hold]);
  if (r.set) { (r.set.warn || []).forEach(w => msgs.push(['', '', w])); (r.set.groups || []).forEach(g => { if (g.error) msgs.push(['err', g.name, g.error]); (g.warn || []).forEach(w => msgs.push(['', g.name, w])); }); }
  const merged = new Map(); for (const [c, n, m] of msgs) { const k = c + '|' + m; merged.has(k) ? merged.get(k)[1].push(n) : merged.set(k, [c, [n], m]); }
  $('#msgs').innerHTML = [...merged.values()].map(([c, n, m]) => { n = [...new Set(n.filter(Boolean))]; return `<li class="${c}">${n.length ? `<b>${esc(n.length > 4 ? n.slice(0, 3).join(', ') + ` and ${n.length - 3} more` : n.join(', '))}:</b> ` : ''}${esc(m)}</li>`; }).join('');
  if (inline(cur)) $$('#sheet tbody tr').forEach((tr, i) => $$('[data-out]', tr).forEach(td => { const x = r.rows[i]; td.textContent = x && x.state === 'ok' ? show(x.out[td.dataset.out], outs.find(o => o.k === td.dataset.out)) : ''; }));
  results(r, outs); steps();
  const isEx = JSON.stringify(s.rows) === JSON.stringify(exampleRows(cur));
  $('#tip').textContent = (isEx ? (cur.exNote || 'Showing example data. Clear it to enter your own.') + ' ' : '') + 'You can paste cells straight from Excel or Google Sheets. Entries are remembered in this browser.';
  $('[data-a=undo]').disabled = !(undo[cur.id] || []).length;
}
function items(r) { return cur.set ? (r.set?.groups || []).filter(g => g.out) : r.rows.map((x, i) => ({ ...x, name: (sheet(cur).rows[i].study || '').trim() || `Row ${i + 1}` })).filter(x => x.state === 'ok'); }
function results(r, outs) {
  const box = $('#res'); if (inline(cur)) { box.innerHTML = ''; return; }
  if (cur.meta) {
    const m = r.set; if (!m) { box.innerHTML = ''; return; }
    const S1 = o => show(m.out[o.k], o), by = k => outs.find(o => o.k === k), t2 = (v, d = 2) => show(v, {}, Math.min(d, state.dp));
    box.innerHTML = `<h2>Result</h2><div class="keys"><div><b>${t2(m.summary.est)}</b>${esc(m.label)}</div><div><b>${t2(m.summary.lo)} to ${t2(m.summary.hi)}</b>${esc(m.level)}% CI</div>${Number.isNaN(m.out.p) ? '' : `<div><b>${m.out.p < .001 ? '&lt;0.001' : m.out.p.toFixed(3)}</b>P value</div>`}<div><b>${m.out.I2.toFixed(0)}%</b>I²</div></div>
    <div class="scroll plot">${forest(m, sheet(cur).opts)}</div><div class="bar"><div class="set">${framed ? '' : btn('png', 'down', 'Download PNG', 'soft') + btn('svgdl', 'down', 'Download SVG', 'soft')}${btn('svg', 'copy', 'Copy plot as SVG', 'soft')}</div></div>
    <h2>Full output</h2><div class="scroll"><table class="sheet"><thead><tr>${outs.map(o => `<th class="o">${esc(o.k === 'y' ? (m.log ? 'ln(effect)' : 'Effect') : o.label)}</th>`).join('')}</tr></thead><tbody><tr>${outs.map(o => `<td class="o">${S1(by(o.k))}</td>`).join('')}</tr></tbody></table></div>
    ${m.loo.length ? `<h2>Leave one out</h2><div class="scroll"><table class="sheet"><thead><tr><th>Without</th><th class="o">${esc(m.short)}</th><th class="o">CI lower</th><th class="o">CI upper</th><th class="o">I² (%)</th><th class="o">τ²</th></tr></thead><tbody>${m.loo.map(l => `<tr><td class="lab">${esc(l.name)}</td>${[l.est, l.lo, l.hi].map(v => `<td class="o">${show(v, {})}</td>`).join('')}<td class="o">${show(l.I2, { dp: 1 })}</td><td class="o">${show(l.tau2, {})}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    return;
  }
  const it = items(r); if (!it.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<h2>Results</h2><div class="scroll"><table class="sheet">${cur.set ? `<thead><tr><th>Study</th>${outs.map(o => `<th class="o">${esc(o.label)}</th>`).join('')}</tr></thead><tbody>${it.map((g, i) => `<tr data-g="${i}"><td class="lab">${esc(g.name)}</td>${outs.map(o => `<td class="o">${show(g.out[o.k], o)}</td>`).join('')}</tr>`).join('')}</tbody>` : `<thead><tr><th>Statistic</th>${it.map(g => `<th class="o">${esc(g.name)}</th>`).join('')}</tr></thead><tbody>${outs.map(o => `<tr><td class="lab">${esc(o.label)}</td>${it.map(g => `<td class="o">${show(g.out[o.k], o)}</td>`).join('')}</tr>`).join('')}</tbody>`}</table></div>`;
}
function steps() {
  const r = last, s = sheet(cur); let st, name;
  if (cur.meta) { st = r.set?.steps; name = ''; }
  else if (cur.set) { const lab = (s.rows[sel]?.study || '').trim() || 'All rows', g = (r.set?.groups || []).find(x => x.name === lab); st = g?.steps; name = lab; }
  else { const x = r.rows[sel]; st = x?.steps; name = (s.rows[sel]?.study || '').trim() || `row ${sel + 1}`; }
  $('#stepsh').textContent = 'Worked steps' + (name ? ` for ${name}` : '');
  $('#steps').innerHTML = st ? st.map(x => `<li>${esc(x)}</li>`).join('') : '<li>Complete this row to see its working.</li>';
  $$('#sheet tbody tr').forEach((tr, i) => tr.classList.toggle('sel', i === sel && !cur.meta));
}

/* ---------- forest plot (always black on white, ready for a manuscript) ---------- */
function forest(m, o) {
  const f = m.log ? Math.log : x => x, inv = m.log ? Math.exp : x => x, st = m.studies, su = m.summary, d = 2;
  const num = v => { const a = Math.abs(v); return (a > 0 && a < .01 ? v.toPrecision(1) : a >= 1000 ? v.toFixed(0) : v.toFixed(d)).replace('-', '−'); };
  const ci = s => `${num(s.est)} [${num(s.lo)}, ${num(s.hi)}]`, W = t => t.length * 7.1;
  const footer = `${o.model === 'random' ? 'Random effects' : 'Fixed effect'} (${m.level}% CI)`;
  const nw = Math.max(110, ...st.map(s => W(s.name)), W(footer)) + 16, tw = Math.max(...[...st.map(ci), ci(su)].map(W)) + 14, pw = 380, ww = 66;
  const wd = nw + pw + tw + ww + 20, rh = 24, y0 = 44, k = st.length, yS = y0 + k * rh + 16;
  const es = st.map(s => f(s.est)), half = st.map(s => (f(s.hi) - f(s.lo)) / 2).sort((a, b) => a - b), med = half[Math.floor(k / 2)];
  const pts = [f(su.lo), f(su.hi), ...(su.pi ? su.pi.map(f) : [])], nul = o.measure === 'RATE' ? null : 0;
  let lo = Math.min(...pts, ...st.map((s, i) => Math.max(f(s.lo), es[i] - 2.5 * med))), hi = Math.max(...pts, ...st.map((s, i) => Math.min(f(s.hi), es[i] + 2.5 * med)));
  if (nul !== null) { lo = Math.min(lo, nul); hi = Math.max(hi, nul); }
  const pad = (hi - lo) * .04 || 1; lo -= pad; hi += pad;
  const x = v => nw + pw * (v - lo) / (hi - lo);
  let ticks = [];
  if (m.log) { for (const set of [[1], [1, 3], [1, 2, 5], [1, 1.5, 2, 3, 5, 7], [1, 1.1, 1.2, 1.3, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 7, 8, 9]]) { const c = []; for (let e = -12; e <= 12; e++) for (const b of set) { const v = +(b * 10 ** e).toPrecision(4); if (Math.log(v) >= lo && Math.log(v) <= hi) c.push(v); } ticks = c; if (c.length >= 4) break; } if (ticks.length > 9) ticks = ticks.filter((_, i) => i % 2 === 0); }
  if (ticks.length < 2) { const a = inv(lo), b = inv(hi), raw = (b - a) / 5, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].find(q => q * p >= raw) * p; ticks = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-12; v += s) { const t = +v.toPrecision(10); if (!m.log || t > 0) ticks.push(Math.abs(t) < s * 1e-6 ? 0 : t); } }
  const top = Math.max(...st.map(s => s.w)), T = (px, py, s, a = 'start', b = 400) => `<text x="${px.toFixed(1)}" y="${py}" text-anchor="${a}" font-weight="${b}">${esc(s)}</text>`;
  const line = (x1, y1, x2, y2, w = 1.3, e = '') => `<line x1="${x1.toFixed(1)}" y1="${y1}" x2="${x2.toFixed(1)}" y2="${y2}" stroke="#000" stroke-width="${w}" ${e}/>`;
  const yA = yS + 26 + (su.pi ? 20 : 0), H = yA + 78, xe = nw + pw + tw;
  const bar = (a, b, y, w) => { const l = Math.max(a, lo), h = Math.min(b, hi); return line(x(l), y, x(h), y, w) + (a < lo ? `<path d="M${x(lo)} ${y}l7-4v8z"/>` : '') + (b > hi ? `<path d="M${x(hi)} ${y}l-7-4v8z"/>` : ''); };
  let g = T(0, 22, 'Study', 'start', 700) + T(xe, 22, `${m.short} [${m.level}% CI]`, 'end', 700) + T(wd - 4, 22, 'Weight', 'end', 700) + line(0, 31, wd, 31, 1);
  st.forEach((s, i) => { const y = y0 + i * rh + 6, z = 5 + 11 * Math.sqrt(s.w / top); g += T(0, y + 4.5, s.name) + bar(f(s.lo), f(s.hi), y) + `<rect x="${(x(f(s.est)) - z / 2).toFixed(1)}" y="${(y - z / 2).toFixed(1)}" width="${z.toFixed(1)}" height="${z.toFixed(1)}"/>` + T(xe, y + 4.5, ci(s), 'end') + T(wd - 4, y + 4.5, s.w.toFixed(1) + '%', 'end'); });
  if (nul !== null) g += line(x(nul), 34, x(nul), yA, 1);
  g += line(x(f(su.est)), 34, x(f(su.est)), yA, 1, 'stroke-dasharray="3 3"');
  g += T(0, yS + 4.5, footer, 'start', 700) + `<path d="M${x(f(su.lo)).toFixed(1)} ${yS}L${x(f(su.est)).toFixed(1)} ${yS - 9}L${x(f(su.hi)).toFixed(1)} ${yS}L${x(f(su.est)).toFixed(1)} ${yS + 9}Z" fill="#c23a4c"/>` + T(xe, yS + 4.5, ci(su), 'end', 700) + T(wd - 4, yS + 4.5, '100%', 'end', 700);
  if (su.pi) g += T(0, yS + 24.500, 'Prediction interval') + bar(f(su.pi[0]), f(su.pi[1]), yS + 20, 3) + T(xe, yS + 24.500, `[${num(su.pi[0])}, ${num(su.pi[1])}]`, 'end');
  g += line(nw, yA, nw + pw, yA) + ticks.map(v => line(x(f(v)), yA, x(f(v)), yA + 5) + T(x(f(v)), yA + 19, String(v).replace('-', '−'), 'middle')).join('');
  if (nul !== null) g += T(x(nul) - 10, yA + 39, o.left ? '← ' + o.left : '', 'end') + T(x(nul) + 10, yA + 39, o.right ? o.right + ' →' : '');
  const pq = m.out.pQ; g += T(0, H - 8, `Heterogeneity: Q = ${m.out.Q.toFixed(2)}, df = ${m.raw.k - 1}, P ${pq < .001 ? '< 0.001' : '= ' + pq.toFixed(3)}; I² = ${m.out.I2.toFixed(1)}%${o.model === 'random' ? `; τ² = ${m.out.tau2.toFixed(4)} (${o.tau})` : ''}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 0 ${(wd + 12).toFixed(0)} ${H}" width="${(wd + 12).toFixed(0)}" height="${H}" font-family="Arial, Helvetica, sans-serif" font-size="13" role="img" aria-label="Forest plot: summary ${esc(ci(su))}"><rect x="-6" width="${(wd + 12).toFixed(0)}" height="${H}" fill="#fff"/>${g}</svg>`;
}

/* ---------- export ---------- */
function grid() {
  const s = sheet(cur), outs = outsOf(cur, s.opts), cols = colsOf(cur, s.opts), cell = (g, o) => plain(show(g.out[o.k], o));
  if (!cur.set) return [[...cols.map(c => c.label), ...outs.map(o => o.label)], ...s.rows.map((r, i) => [r, last.rows[i]]).filter(([, x]) => x.state !== 'empty').map(([r, x]) => [...cols.map(c => String(r[c.k] ?? '').replace(/\s+/g, ' ')), ...outs.map(o => x.state === 'ok' ? cell(x, o) : '')])];
  if (cur.meta) return !last.set ? [] : [['Study', last.set.short, 'CI lower', 'CI upper', 'Weight (%)'], ...last.set.studies.map(x => [x.name, ...[x.est, x.lo, x.hi].map(v => plain(show(v, {}))), x.w.toFixed(2)]), [], outs.map(o => o.label), outs.map(o => cell(last.set, o))];
  return [['Study', ...outs.map(o => o.label)], ...items(last).map(g => [g.name, ...outs.map(o => cell(g, o))])];
}
const safe = c => /^[=+@]|^-(?![\d.])/.test(c) ? "'" + c : c;
async function copy(t, m) { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Copying was blocked. Select the table and copy it by hand.'); } }
function dl(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

/* ---------- actions ---------- */
const blank = () => Object.fromEntries(cur.cols.map(c => [c.k, '']));
const act = {
  add() { push(); const s = sheet(cur), r = blank(); if (cur.set && !cur.meta) r.study = s.rows.at(-1)?.study || ''; s.rows.push(r); sel = s.rows.length - 1; drawSheet(); $(`#sheet tbody tr:last-child [data-k]`)?.focus(); },
  del(b) { push(); const s = sheet(cur); s.rows.splice(+b.closest('tr').dataset.i, 1); if (!s.rows.length) s.rows.push(blank()); drawSheet(); },
  clear() { push(); const s = sheet(cur); s.rows = [blank(), ...(cur.set ? [blank()] : [])]; for (const k in cur.exOpts || {}) s.opts[k] = defaults(cur)[k]; sel = 0; drawOpts(); drawSheet(); toast('Cleared. Undo brings it back.'); },
  ex() { push(); state.sheets[cur.id] = { rows: exampleRows(cur), opts: exOpts(cur) }; sel = 0; drawOpts(); drawSheet(); },
  undo() { const j = (undo[cur.id] || []).pop(); if (j) { state.sheets[cur.id] = JSON.parse(j); drawOpts(); drawSheet(); } },
  copy() { const g = grid(); if (g.length < 2) return toast('No results to copy yet.'); copy(g.map(r => r.map(safe).join('\t')).join('\n'), 'Results copied. Paste them into your spreadsheet.'); },
  csv() { dl(cur.id + '.csv', new Blob(['\ufeff' + grid().map(r => r.map(c => `"${safe(String(c)).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' })); },
  svg() { copy($('.plot svg').outerHTML, 'SVG code copied. Paste it into a text file ending in .svg.'); },
  svgdl() { dl('forest-plot.svg', new Blob([$('.plot svg').outerHTML], { type: 'image/svg+xml' })); },
  png() { const v = $('.plot svg'), w = +v.getAttribute('width'), h = +v.getAttribute('height'), im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = w * 4; c.height = h * 4; c.getContext('2d').drawImage(im, 0, 0, w * 4, h * 4); c.toBlob(b => dl('forest-plot.png', b)); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(v.outerHTML); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (b) { act[b.dataset.a](b); save(); return; }
  const c = e.target.closest('[data-q]'); if (c) { $('#q').value = c.dataset.q; list(); }
});
$('#tool').addEventListener('focusin', e => { before = cur && snap(); const tr = e.target.closest('#sheet tr[data-i]'); if (tr && +tr.dataset.i !== sel) { sel = +tr.dataset.i; steps(); } });
$('#tool').addEventListener('input', e => {
  const s = sheet(cur), d = e.target.dataset;
  if (d.k) s.rows[+e.target.closest('tr').dataset.i][d.k] = e.target.value;
  else if (d.o && e.target.tagName === 'INPUT') s.opts[d.o] = e.target.value; else return;
  calc(); save();
});
$('#tool').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'jump') { location.hash = t.value; return; }
  if (t.id === 'dp') { state.dp = +t.value; calc(); save(); return; }
  if (before && before !== snap()) { push(before); before = snap(); }
  if (t.dataset.o && t.tagName === 'SELECT') { push(); sheet(cur).opts[t.dataset.o] = t.value; drawOpts(); drawSheet(); $('#opt-' + t.dataset.o)?.focus(); save(); }
  $('[data-a=undo]').disabled = !(undo[cur.id] || []).length;
});
$('#tool').addEventListener('keydown', e => {
  const d = e.target.dataset; if (e.key !== 'Enter' || !d.k || e.target.tagName === 'TEXTAREA') return;
  e.preventDefault(); const i = +e.target.closest('tr').dataset.i + 1;
  e.target.dispatchEvent(new Event('change', { bubbles: true }));
  if (i >= sheet(cur).rows.length) { act.add(); save(); }
  $(`#c-${i}-${d.k}`)?.focus();
});
$('#tool').addEventListener('paste', e => {
  const k = e.target.dataset?.k; if (!k) return;
  const txt = (e.clipboardData?.getData('text') || '').replace(/\r\n?/g, '\n').replace(/\n+$/, ''), s = sheet(cur), cols = colsOf(cur, s.opts), c0 = cols.findIndex(c => c.k === k);
  if (cols[c0].type === 'list' ? !txt.includes('\t') : !/[\t\n]/.test(txt)) return;
  e.preventDefault(); push();
  let g = txt.split('\n').map(r => r.split('\t'));
  const numeric = j => cols[c0 + j] && cols[c0 + j].type === 'num';
  if (g.length > 1 && g[0].some((_, j) => numeric(j)) && g[0].every((v, j) => !numeric(j) || !/\d/.test(v))) g = g.slice(1);
  const i0 = +e.target.closest('tr').dataset.i;
  g.forEach((r, i) => { while (s.rows.length <= i0 + i) s.rows.push(blank()); r.forEach((v, j) => { const c = cols[c0 + j]; if (c) s.rows[i0 + i][c.k] = v.trim(); }); });
  drawSheet(); save(); $(`#c-${i0}-${k}`)?.focus();
  const over = Math.max(...g.map(r => r.length)) - (cols.length - c0);
  toast(over > 0 ? `Pasted ${g.length} rows. ${over} extra column${over > 1 ? 's were' : ' was'} ignored.` : `Pasted ${g.length} row${g.length > 1 ? 's' : ''}.`);
});
$('#q').addEventListener('input', list);

/* ---------- routing ---------- */
const HOME = document.title;
function route(first) {
  const h = location.hash.slice(1), t = TOOLS.find(x => x.id === h);
  $('#home').hidden = !!t; $('#tool').hidden = !t;
  if (t) { openTool(t); scrollTo(0, 0); if (first !== true) $('#main').focus({ preventScroll: true }); }
  else { cur = null; $('#tool').innerHTML = ''; document.title = HOME; const el = h && h !== 'home' && h !== 'main' && document.getElementById(h); if (el) el.scrollIntoView(); else if (first !== true) scrollTo(0, 0); }
}
addEventListener('hashchange', route);
const start = d => { load(d); hero(); list(); route(true); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
