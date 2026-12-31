/* node tests/run.js : compares the site's code with (1) 40-digit reference values,
   (2) published worked examples, (3) simulated raw data, (4) invalid input. */
const fs = require('fs'), path = require('path');
const S = require('../engine.js'), T = require('../tools.js');
const tool = id => T.TOOLS.find(t => t.id === id) || (() => { throw Error('no tool ' + id); })();
let pass = 0, fail = 0; const bad = [];
const ok = (c, m) => { if (c) pass++; else { fail++; if (bad.length < 40) bad.push(m); } };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b}`);
const out = (id, opts, rows) => { const t = tool(id), r = T.run(t, rows, opts); if (r.error || r.hold) throw Error(id + ': ' + (r.error || r.hold)); return t.set ? (t.meta ? r.set : r.set.groups[0]) : r.rows[0]; };

/* 1. independent high-precision reference */
const seen = {}; let worst = 0, worstAt = '';
for (const f of fs.readdirSync(__dirname).filter(f => /^ref\d+\.json$/.test(f)))
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, f)))) {
    let r; try { r = out(c.tool, c.opts, c.rows); } catch (e) { ok(false, e.message + JSON.stringify(c.rows)); continue; }
    if (!r.out) { ok(false, `${c.tool}: ${r.msg || r.error} ${JSON.stringify(c.rows)}`); continue; }
    seen[c.tool] = (seen[c.tool] || 0) + 1;
    for (const [k, e] of Object.entries(c.expect)) {
      const g = r.out[k];
      if (e === null) { ok(Number.isNaN(g), `${c.tool}.${k} should be blank, got ${g}`); continue; }
      const x = Number(e), err = Math.abs(g - x) / Math.max(Math.abs(x), k === 'tau2' || k === 'I2' ? 1e-3 : 1e-9);
      if (err > worst) { worst = err; worstAt = `${c.tool}.${k}`; }
      ok(err < 1e-8, `${c.tool}.${k}: got ${g}, expected ${x} ${JSON.stringify(c.opts)} ${JSON.stringify(c.rows).slice(0, 300)}`);
    }
  }
const missing = T.TOOLS.filter(t => !seen[t.id]).map(t => t.id);
ok(!missing.length, 'tools without reference cases: ' + missing);
console.log(`Reference cases: ${Object.values(seen).reduce((a, b) => a + b, 0)} across ${Object.keys(seen).length} of ${T.TOOLS.length} tools; largest relative error ${worst.toExponential(1)} (${worstAt})`);

/* 2. published worked examples */
near(out('ci-sd', {}, [{ lo: '30', hi: '34.2', n: '25' }]).out.sd, 5.09, 0.006, 'Cochrane 6.5.2.2 SD from CI');
near(out('p-sd', {}, [{ m1: '3.8', m2: '0', n1: '25', n2: '22', p: '0.008' }]).out.sd, 4.69, 0.011, 'Cochrane 6.5.2.3 SD from P');
near(out('correlation', {}, [{ s1: '6.4', s2: '7.1', sc: '4.5' }]).out.r, 0.78, 0.005, 'Cochrane correlation, experimental');
near(out('correlation', {}, [{ s1: '7', s2: '6.9', sc: '4.2' }]).out.r, 0.82, 0.005, 'Cochrane correlation, comparator');
{ const r = out('p-ci', {}, [{ est: '0.30', p: '0.034' }]).out; near(r.lo, 0.10, 0.005, 'Altman-Bland lower'); near(r.hi, 0.91, 0.005, 'Altman-Bland upper'); near(r.se, 0.569, 0.002, 'Altman-Bland SE'); }
{ const r = out('median-iqr', {}, [{ q1: '24', m: '40', q3: '51', n: '54' }]).out; near(r.mean, 38.2319, 6e-5, 'Shi 2023 example mean'); near(r.sd, 20.5645, 6e-5, 'Shi 2023 example SD'); }
for (const [q1, m, q3, n, sk] of [[18, 28, 47, 113, 1], [19, 24, 49, 65, 1], [17, 28, 43, 274, 0], [14, 22, 40.5, 158, 1], [24, 40, 51, 54, 0]])
  ok(out('median-iqr', {}, [{ q1: '' + q1, m: '' + m, q3: '' + q3, n: '' + n }]).warn.some(w => /skewed/.test(w)) === !!sk, `Shi 2023 skewness verdict for ${q1}/${m}/${q3}`);
near(Math.sqrt(3) / Math.PI, 0.5513, 5e-5, 'Chinn constant');
{ /* metafor, Berkey 1995 page: smoothed variances, empirical Bayes = Paule-Mandel */
  const A = T.BCG.map(r => [r[1], r[2] - r[1], r[3], r[4] - r[3]]), k = A.length;
  const mt = A.reduce((s, r) => s + r[1] / r[0], 0) / k, mc = A.reduce((s, r) => s + r[3] / r[2], 0) / k;
  const y = A.map(r => Math.log(r[0] / (r[0] + r[1]) / (r[2] / (r[2] + r[3])))), se = A.map(r => Math.sqrt(mt / (r[0] + r[1]) + mc / (r[2] + r[3])));
  const m = S.pool(y, se, { model: 'random', tau: 'PM', ci: 'wald', level: 95 });
  for (const [a, b, t, n] of [[m.tau2, .2682, 6e-5, 'tau2'], [m.est, -.5429, 6e-5, 'mu'], [m.se, .1842, 6e-5, 'SE'], [m.lo, -.9040, 6e-5, 'lo'], [m.hi, -.1819, 6e-5, 'hi'], [m.Q, 85.8625, 6e-5, 'Q'], [m.p, .0032, 6e-5, 'p'], [m.I2, 87.49, .006, 'I2']]) near(a, b, t, 'metafor BCG ' + n);
}
{ /* metafor, Raudenbush 1985 page: REML */
  const d = [[.03,.0156],[.12,.0216],[-.14,.0279],[1.18,.1391],[.26,.1362],[-.06,.0106],[-.02,.0106],[-.32,.0484],[.27,.0269],[.8,.063],[.54,.0912],[.18,.0497],[-.02,.0835],[.23,.0841],[-.18,.0253],[-.06,.0279],[.3,.0193],[.07,.0088],[-.07,.0303]];
  const m = S.pool(d.map(r => r[0]), d.map(r => Math.sqrt(r[1])), { model: 'random', tau: 'REML', ci: 'wald', level: 95 });
  for (const [a, b, t, n] of [[m.tau2, .019, 6e-4, 'tau2'], [m.est, .084, 6e-4, 'mu'], [m.se, .052, 6e-4, 'SE'], [m.Q, 35.83, .05, 'Q'], [m.I2, 41.86, .3, 'I2'], [m.p, .105, .001, 'p'], [m.lo, -.018, 6e-4, 'lo'], [m.hi, .185, 6e-4, 'hi']]) near(a, b, t, 'metafor Raudenbush ' + n);
}

/* 3. simulated raw data (fixed seed) */
let sd0 = 12345; const u = () => { sd0 = (sd0 + 0x6D2B79F5) | 0; let t = Math.imul(sd0 ^ (sd0 >>> 15), 1 | sd0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const norm = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
const desc = x => out('raw-data', {}, [{ x: x.join(' ') }]).out, str = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
for (let i = 0; i < 60; i++) {
  const gs = Array.from({ length: 2 + i % 4 }, () => Array.from({ length: 5 + Math.floor(u() * 30) }, () => 10 + 3 * norm()));
  const all = desc(gs.flat()), c = out('combine-groups', {}, gs.map(g => { const d = desc(g); return str({ mean: d.mean, sd: d.sd, n: d.n }); })).out;
  near(c.sd, all.sd, 1e-10, 'merged groups equal raw data (SD)'); near(c.mean, all.mean, 1e-10, 'merged groups equal raw data (mean)');
  const n = 12 + i, b = Array.from({ length: n }, () => 50 + 8 * norm()), f = b.map(x => 20 + .5 * x + 5 * norm()), ch = f.map((x, j) => x - b[j]);
  const B = desc(b), E = desc(f), H = desc(ch), r = out('correlation', {}, [str({ s1: B.sd, s2: E.sd, sc: H.sd })]).out.r;
  const cov = b.reduce((s, x, j) => s + (x - B.mean) * (f[j] - E.mean), 0) / (n - 1); near(r, cov / B.sd / E.sd, 1e-9, 'correlation equals raw correlation');
  const q = out('change-score', {}, [str({ m1: B.mean, s1: B.sd, m2: E.mean, s2: E.sd, r })]).out; near(q.sd, H.sd, 1e-8, 'change SD equals raw'); near(q.mean, H.mean, 1e-9, 'change mean equals raw');
  const z = out('final-score', {}, [str({ mb: B.mean, sb: B.sd, mc: H.mean, sc: H.sd, r })]).out; ok(Math.min(Math.abs(z.sd - E.sd), Math.abs((z.alt || 1e9) - E.sd)) < 1e-6, 'final SD (either root) equals raw');
  const sumr = desc(b.map((x, j) => x + f[j])), av = desc(b.map((x, j) => (x + f[j]) / 2)), two = [str({ mean: B.mean, sd: B.sd, n }), str({ mean: E.mean, sd: E.sd, n })];
  near(out('combine-subscales', { r }, two).out.sd, sumr.sd, 1e-8, 'subscale total equals raw'); near(out('average-sites', { r }, two).out.sd, av.sd, 1e-8, 'site average equals raw');
}
/* estimators from medians: average result over many normal samples should hit the truth */
for (const n of [15, 50, 200]) {
  const R = 4000, a = [0, 0, 0, 0, 0, 0], t1 = tool('median-iqr'), t2 = tool('median-range'); let skew = 0;
  for (let i = 0; i < R; i++) {
    const x = Array.from({ length: n }, () => 100 + 15 * norm()).sort((p, q) => p - q), Q = p => { const h = (n - 1) * p, j = Math.floor(h); return x[j] + (h - j) * ((x[j + 1] ?? x[j]) - x[j]); };
    const v = { a: x[0], q1: Q(.25), m: Q(.5), q3: Q(.75), b: x[n - 1], n };
    const r1 = t1.calc(v, { mm: 'luo' }), r2 = t2.calc({ ...v, q1: null, q3: null }, { mm: 'opt' }), r3 = t2.calc(v, { mm: 'opt' });
    [r1.out.mean, r1.out.sd, r2.out.mean, r2.out.sd, r3.out.mean, r3.out.sd].forEach((y, j) => { a[j] += y / R; }); if (r1.warn.some(w => /skewed/.test(w))) skew++;
  }
  a.forEach((y, j) => near(y, j % 2 ? 15 : 100, j % 2 ? 15 * (n < 20 ? .08 : .02) : .3, `average estimate ${j}, n=${n}`));
  ok(skew / R > .02 && skew / R < .08, `skewness test false-positive rate ${skew / R}, n=${n}`);
}

/* 4. bad input must be refused, never turned into a number */
const refuse = (id, row, opts = {}) => { const t = tool(id), r = T.run(t, [].concat(row), opts), g = r.set && r.set.groups; ok(r.error || r.hold || (g ? g[0].error : r.rows[0].state !== 'ok'), `${id} accepted ${JSON.stringify(row)}`); };
refuse('se-sd', { se: '1,2', n: '20' }); refuse('se-sd', { se: '-1', n: '20' }); refuse('se-sd', { se: '1', n: '20.5' }); refuse('se-sd', { se: '1', n: '' }); refuse('se-sd', { se: 'abc', n: '5' });
refuse('median-iqr', { q1: '5', m: '4', q3: '9', n: '30' }); refuse('median-range', { a: '5', m: '4', b: '9', n: '30' }); refuse('ci-sd', { lo: '5', hi: '4', n: '30' }); refuse('ci-sd', { lo: '1', hi: '4', n: '1' });
refuse('p-sd', { m1: '5', m2: '5', n1: '20', n2: '20', p: '0.5' }); refuse('p-sd', { m1: '5', m2: '4', n1: '20', n2: '20', p: '0' }); refuse('p-sd', { m1: '5', m2: '4', n1: '20', n2: '20', p: '1.2' });
refuse('correlation', { s1: '1', s2: '1', sc: '5' }); refuse('change-score', { m1: '1', s1: '1', m2: '1', s2: '1', r: '1.4' }); refuse('final-score', { mb: '1', sb: '10', mc: '1', sc: '2', r: '0.5' });
refuse('odds-ratio', { a: '0', n1: '20', c: '0', n2: '20' }); refuse('odds-ratio', { a: '20', n1: '20', c: '20', n2: '20' }); refuse('risk-ratio', { a: '0', n1: '20', c: '0', n2: '20' }); refuse('risk-ratio', { a: '21', n1: '20', c: '1', n2: '20' });
refuse('or-rr', { est: '2', p0: '100' }, { how: 'exact' }); refuse('or-rr', { est: '0', p0: '10' }, { how: 'exact' }); refuse('or-rr', { est: '2', lo: '3', hi: '4', p0: '10' }, { how: 'exact' }); refuse('hr-rr', { est: '2' }, { how: 'range', L: '50', U: '20' });
refuse('auc-se', { auc: '1', d: '10', h: '10' }); refuse('auc-se', { auc: '85', d: '10', h: '10' }); refuse('confusion', { se: '101', sp: '50', n: '10', prev: '50' }); refuse('confusion', { se: '90', sp: '100', n: '10', ppv: '100' }, { by: 'ppv' });
refuse('p-ci', { est: '1', p: '0.5' }); refuse('log-se', { est: '2', lo: '0', hi: '3' }); refuse('percent-change', { b: '0', c: '5' }); refuse('combine-groups', { study: 'A', mean: '1', sd: '1', n: '5' });
refuse('combine-subscales', [{ mean: '1', sd: '1', n: '9' }, { mean: '1', sd: '1', n: '9' }, { mean: '1', sd: '1', n: '9' }], { r: '-0.9' });
refuse('meta-analysis', [{ est: '1.2', lo: '1', hi: '1.4' }]); refuse('meta-analysis', [{ est: '1.2', lo: '1', hi: '1.4' }, { est: '9', lo: '1', hi: '1.4' }]);
/* every tool's own example must work */
for (const t of T.TOOLS) { const r = T.run(t, T.exampleRows(t), {}); ok(!r.error && !r.hold && r.rows.every(x => x.state === 'ok') && (!t.set || t.meta || r.set.groups.every(g => !g.error)), 'example fails: ' + t.id); }
{ const m = out('meta-analysis', {}, T.exampleRows(tool('meta-analysis'))); console.log('BCG example, REML + Hartung-Knapp:', JSON.stringify(m.out)); }
console.log(`${pass} checks passed, ${fail} failed`); bad.forEach(b => console.log('  FAIL ' + b)); process.exit(fail ? 1 : 0);
