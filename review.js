/* Evidence Bench: review analysis engine. Pure functions, no DOM.
   Implements the methods of Deeks & Higgins, "Statistical algorithms in
   Review Manager 5" (Cochrane Statistical Methods Group, 2010): Mantel-Haenszel,
   inverse-variance, Peto and O-E pooling, DerSimonian-Laird random effects,
   heterogeneity (Chi², I², Tau²) and the test for subgroup differences.
   tests/review-check.js compares every number with RevMan 5.4's own output. */
(function (root) {
'use strict';
const S = root.Stats || require('./engine.js');

const num = v => (v === '' || v === null || v === undefined) ? NaN : Number(v);
const zq = ci => S.qnorm(1 - (1 - ci / 100) / 2);
const sum = S.sum;

/* ---------- labels ---------- */
const DICH_NAMES = { OR: 'Odds Ratio', RR: 'Risk Ratio', RD: 'Risk Difference', PETO_OR: 'Peto Odds Ratio' };
const CONT_NAMES = { MD: 'Mean Difference', SMD: 'Std. Mean Difference' };
const METHOD_NAMES = { MH: 'M-H', IV: 'IV', PETO: 'Peto' };

function describe(o) {
  const measure = o.type === 'DICH' ? DICH_NAMES[o.measure] : o.type === 'CONT' ? CONT_NAMES[o.measure] : (o.measure || (o.type === 'OE' ? 'Peto Odds Ratio' : 'Effect'));
  const method = o.type === 'DICH' ? METHOD_NAMES[o.method] : o.type === 'OE' ? 'Exp[(O-E) / V]' : 'IV';
  const model = random(o) ? 'Random' : 'Fixed';
  const ci = s => `${method}, ${model}, ${s}% CI`;
  return { measure, method, model, study: ci(o.ciStudy || 95), total: ci(o.ciTotal || 95),
    short: `${measure} (${ci(o.ciTotal || 95)})` };
}
const random = o => !!o.random && !(o.type === 'DICH' && o.method === 'PETO') && o.type !== 'OE';
const isRatio = o => o.type === 'DICH' ? o.measure !== 'RD' : o.type === 'OE' ? true : o.type === 'IV' ? !!o.logData : false;

/* ---------- single studies ---------- */
function dichStudy(r, o) {
  let a = num(r.e1), n1 = num(r.n1), c = num(r.e2), n2 = num(r.n2);
  const out = { events1: a, total1: n1, events2: c, total2: n2, estimable: false };
  if (![a, n1, c, n2].every(Number.isFinite) || n1 <= 0 || n2 <= 0 || a < 0 || c < 0 || a > n1 || c > n2) return out;
  /* Swapped events: the analysis uses non-events; totals keep the events as entered (as RevMan stores them) */
  if (o.swap) { a = n1 - a; c = n2 - c; }
  let b = n1 - a, d = n2 - c;
  const N = n1 + n2;
  if (o.method === 'PETO') {
    const E = n1 * (a + c) / N, V = n1 * n2 * (a + c) * (b + d) / (N * N * (N - 1));
    if (!(V > 0)) return out;
    return { ...out, estimable: true, oe: a - E, v: V, y: (a - E) / V, se: Math.sqrt(1 / V), cells: [a, b, c, d] };
  }
  const zero = a === 0 || b === 0 || c === 0 || d === 0;
  const both = (a === 0 && c === 0) || (b === 0 && d === 0);
  const cc = zero ? 0.5 : 0;
  const A = a + cc, B = b + cc, C = c + cc, D = d + cc, N1 = A + B, N2 = C + D;
  if (o.measure === 'RD') {
    const y = a / n1 - c / n2;
    const se = Math.sqrt(A * B / (N1 * N1 * N1) + C * D / (N2 * N2 * N2));
    return { ...out, estimable: true, y, se, cells: [a, b, c, d], cc: [A, B, C, D] };
  }
  /* RevMan 5.4: a risk ratio stays estimable (RR = 1) when every participant in both
     arms had the event; its SE and M-H weight use the zero-corrected counts. */
  if (o.measure === 'RR' && b === 0 && d === 0) return { ...out, estimable: true, y: 0, se: Math.sqrt(1 / A + 1 / C - 1 / N1 - 1 / N2), cells: [a, b, c, d], cc: [A, B, C, D] };
  if (both) return out;
  if (o.measure === 'OR') return { ...out, estimable: true, y: Math.log(A * D / (B * C)), se: Math.sqrt(1 / A + 1 / B + 1 / C + 1 / D), cells: [a, b, c, d], cc: [A, B, C, D] };
  /* RR */
  return { ...out, estimable: true, y: Math.log((A / N1) / (C / N2)), se: Math.sqrt(1 / A + 1 / C - 1 / N1 - 1 / N2), cells: [a, b, c, d], cc: [A, B, C, D] };
}

function contStudy(r, o) {
  const m1 = num(r.m1), s1 = num(r.sd1), n1 = num(r.n1), m2 = num(r.m2), s2 = num(r.sd2), n2 = num(r.n2);
  const out = { total1: n1, total2: n2, estimable: false };
  /* RevMan 5.4 treats a study as not estimable when either SD is zero */
  if (![m1, s1, n1, m2, s2, n2].every(Number.isFinite) || n1 <= 0 || n2 <= 0 || !(s1 > 0) || !(s2 > 0)) return out;
  if (o.measure === 'SMD') {
    const N = n1 + n2;
    if (N < 3) return out;
    const sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (N - 2));
    if (!(sp > 0)) return out;
    const g = (m1 - m2) / sp * (1 - 3 / (4 * N - 9));
    return { ...out, estimable: true, y: g, se: Math.sqrt(N / (n1 * n2) + g * g / (2 * (N - 3.94))) };
  }
  const se = Math.sqrt(s1 * s1 / n1 + s2 * s2 / n2);
  if (!(se > 0)) return out;
  return { ...out, estimable: true, y: m1 - m2, se };
}

function ivStudy(r) {
  const y = num(r.est), se = num(r.se);
  const out = { total1: num(r.n1), total2: num(r.n2), estimable: false };
  if (!Number.isFinite(y) || !(se > 0)) return out;
  return { ...out, estimable: true, y, se };
}

function oeStudy(r) {
  const oe = num(r.oe), v = num(r.v);
  const out = { events1: num(r.e1), total1: num(r.n1), events2: num(r.e2), total2: num(r.n2), estimable: false };
  if (!Number.isFinite(oe) || !(v > 0)) return out;
  return { ...out, estimable: true, oe, v, y: oe / v, se: Math.sqrt(1 / v) };
}

function study(r, o) {
  return o.type === 'DICH' ? dichStudy(r, o) : o.type === 'CONT' ? contStudy(r, o) : o.type === 'IV' ? ivStudy(r) : oeStudy(r);
}

/* ---------- pooling ---------- */
/* Returns { y, se, w: [fixed-model weights], q, df, tau2 } for the estimable studies s. */
function fixed(s, o) {
  const k = s.length;
  const wiv = s.map(x => 1 / (x.se * x.se));
  const qAround = y => sum(s.map((x, i) => wiv[i] * (x.y - y) * (x.y - y)));
  if (o.type === 'DICH' && o.method === 'PETO' || o.type === 'OE') {
    const V = sum(s.map(x => x.v));
    const y = sum(s.map(x => x.oe)) / V;
    return { y, se: Math.sqrt(1 / V), w: s.map(x => x.v), q: sum(s.map(x => x.v * (x.y - y) * (x.y - y))), k };
  }
  if (o.type === 'DICH' && o.method === 'MH') {
    const t = s.map(x => x.cc || x.cells);
    let y, se, w;
    if (o.measure === 'OR') {
      const Ns = t.map(([a, b, c, d]) => a + b + c + d);
      const R = sum(t.map(([a, , , d], i) => a * d / Ns[i])), Sx = sum(t.map(([, b, c], i) => b * c / Ns[i]));
      const E = sum(t.map(([a, , , d], i) => (a + d) * a * d / (Ns[i] * Ns[i])));
      const F = sum(t.map(([a, b, c, d], i) => (a + d) * b * c / (Ns[i] * Ns[i])));
      const G = sum(t.map(([a, b, c, d], i) => (b + c) * a * d / (Ns[i] * Ns[i])));
      const H = sum(t.map(([, b, c], i) => (b + c) * b * c / (Ns[i] * Ns[i])));
      y = Math.log(R / Sx); se = Math.sqrt(0.5 * (E / (R * R) + (F + G) / (R * Sx) + H / (Sx * Sx)));
      w = t.map(([, b, c], i) => b * c / Ns[i]);
    } else if (o.measure === 'RR') {
      const Ns = t.map(([a, b, c, d]) => a + b + c + d);
      const P = sum(t.map(([a, b, c, d], i) => ((a + b) * (c + d) * (a + c) - a * c * Ns[i]) / (Ns[i] * Ns[i])));
      w = t.map(([a, b, c], i) => c * (a + b) / Ns[i]);
      /* The estimate is sum(weight x study RR) / sum(weight) and the SE uses R = sum a(c+d)/N.
         The two R's are equal except for an all-events study (RR shown as 1); RevMan 5.4
         uses them exactly this way, so we do too. */
      const Rw = sum(s.map((x, i) => w[i] * Math.exp(x.y))), Sx = sum(w);
      const R = sum(t.map(([a, , c, d], i) => a * (c + d) / Ns[i]));
      y = Math.log(Rw / Sx); se = Math.sqrt(P / (R * Sx));
    } else {
      const raw = s.map(x => x.cells);
      const n = raw.map(([a, b, c, d]) => [a + b, c + d]);
      w = n.map(([n1, n2]) => n1 * n2 / (n1 + n2));
      const W = sum(w);
      y = sum(s.map((x, i) => w[i] * x.y)) / W;
      /* RevMan: weights from the raw counts, variance (J) from the zero-corrected counts */
      const J = sum(s.map(x => { const [a, b, c, d] = x.cc, n1 = a + b, n2 = c + d, N = n1 + n2; return (a * b * n2 * n2 * n2 + c * d * n1 * n1 * n1) / (n1 * n2 * N * N); }));
      se = Math.sqrt(J / (W * W));
    }
    return { y, se, w, q: qAround(y), k };
  }
  const W = sum(wiv);
  const y = sum(s.map((x, i) => wiv[i] * x.y)) / W;
  return { y, se: Math.sqrt(1 / W), w: wiv, q: qAround(y), k };
}

function tau2DL(s, q) {
  const w = s.map(x => 1 / (x.se * x.se));
  const W = sum(w), W2 = sum(w.map(v => v * v));
  const den = W - W2 / W;
  return s.length > 1 && den > 0 ? Math.max(0, (q - (s.length - 1)) / den) : 0;
}

/* RevMan counts studies, not rows: a study entered on two rows (say, two arms of one trial)
   counts once. Names are compared as the .rm5 export matches them (spacing and case aside);
   rows without a name count one each. */
function countStudies(rows) {
  const seen = new Set(); let blank = 0;
  for (const x of rows) { if (!x.included) continue; const k = String(x.name ?? '').replace(/\s+/g, ' ').trim().toLowerCase(); if (k) seen.add(k); else blank++; }
  return seen.size + blank;
}

/* Pool the estimable studies in s; tau2Weights lets a caller weight by an outer tau². */
function pool(s, o, ci) {
  if (!s.length) return null;
  const f = fixed(s, o);
  const df = s.length - 1;
  const res = { k: s.length, q: f.q, df, pq: df > 0 ? S.pChi(f.q, df) : NaN, i2: f.q > 0 && df > 0 ? Math.max(0, (f.q - df) / f.q) * 100 : 0, tau2: 0 };
  if (random(o)) {
    res.tau2 = tau2DL(s, f.q);
    const w = s.map(x => 1 / (x.se * x.se + res.tau2));
    const W = sum(w);
    res.y = sum(s.map((x, i) => w[i] * x.y)) / W; res.se = Math.sqrt(1 / W); res.w = w;
  } else { res.y = f.y; res.se = f.se; res.w = f.w; }
  const z = zq(ci);
  res.lo = res.y - z * res.se; res.hi = res.y + z * res.se;
  res.z = Math.abs(res.y / res.se); res.p = S.pZ(res.z);
  return res;
}

/* ---------- whole outcome ---------- */
function analyse(o) {
  const ciS = Number(o.ciStudy) || 95, ciT = Number(o.ciTotal) || 95;
  const ratio = isRatio(o);
  const show = v => ratio ? Math.exp(v) : v;
  const zS = zq(ciS);
  const groups = (o.subgroups && o.subgroups.length) ? o.subgroups : [{ name: '', rows: o.rows || [], plain: true }];
  const G = groups.map(g => {
    const rows = (g.rows || []).map(r => {
      const st = study(r, o);
      const inc = r.include !== false && g.include !== false;
      const x = { ...st, row: r, name: r.study || '', year: r.year, included: inc };
      if (st.estimable) { x.lo = st.y - zS * st.se; x.hi = st.y + zS * st.se; x.est = show(st.y); x.ciLo = show(x.lo); x.ciHi = show(x.hi); }
      return x;
    });
    return { name: g.name, plain: !!g.plain, include: g.include !== false, rows };
  });
  /* Totals: 'YES' totals and subtotals, 'SUB' subtotals only, 'NO' no pooling at all */
  const mode = G[0].plain && o.totals === 'SUB' ? 'YES' : (o.totals || 'YES');
  const used = g => g.rows.filter(x => x.included && x.estimable);
  const all = G.flatMap(used);
  let total = mode === 'NO' ? null : pool(all, o, ciT);
  if (mode === 'NO') all.forEach(x => { x.weight = 0; });
  /* study weights: percent of the overall analysis (as RevMan shows them with totals) */
  if (total && mode === 'YES') {
    const W = sum(total.w);
    all.forEach((x, i) => { x.weight = 100 * total.w[i] / W; });
  }
  const sub = G.map(g => {
    const s = used(g);
    const p = mode === 'NO' ? null : pool(s, o, ciT);
    /* subtotals only: weights are percent of each subgroup */
    if (p && mode === 'SUB') { const W = sum(p.w); s.forEach((x, i) => { x.weight = 100 * p.w[i] / W; }); }
    const rows = g.rows;
    const sumOf = key => sum(rows.filter(x => x.included).map(x => Number.isFinite(x[key]) ? x[key] : 0));
    return { ...g, res: p, weight: !p ? 0 : mode === 'SUB' ? 100 : sum(s.map(x => x.weight || 0)), studies: countStudies(rows),
      events1: sumOf('events1'), events2: sumOf('events2'), total1: sumOf('total1'), total2: sumOf('total2') };
  });
  /* Subtotals only, random effects: RevMan's (hidden) overall figure weights each study by its
     own subgroup's tau². It is not shown in the plot; kept so every stored number is checked. */
  if (total && mode === 'SUB' && random(o)) {
    const w = [], yv = [];
    sub.forEach(g => used(g).forEach(x => { w.push(1 / (x.se * x.se + (g.res ? g.res.tau2 : 0))); yv.push(x.y); }));
    const W = sum(w), z = zq(ciT);
    total = { ...total, w, y: sum(w.map((v, i) => v * yv[i])) / W, se: Math.sqrt(1 / W) };
    total.lo = total.y - z * total.se; total.hi = total.y + z * total.se; total.z = Math.abs(total.y / total.se); total.p = S.pZ(total.z);
  }
  /* test for subgroup differences */
  let test = null;
  const real = sub.filter(g => !g.plain && g.res && g.include);
  if (!sub[0].plain && real.length && mode !== 'NO') {
    const w = real.map(g => 1 / (g.res.se * g.res.se));
    const W = sum(w), yt = sum(real.map((g, i) => w[i] * g.res.y)) / W;
    const q = sum(real.map((g, i) => w[i] * (g.res.y - yt) * (g.res.y - yt)));
    const df = real.length - 1;
    test = { q, df, p: df > 0 ? S.pChi(q, df) : NaN, i2: q > 0 && df > 0 ? Math.max(0, (q - df) / q) * 100 : 0 };
  }
  const shown = r => r && { ...r, est: show(r.y), ciLo: show(r.lo), ciHi: show(r.hi) };
  sub.forEach(g => { g.res = shown(g.res); });
  const sumAll = key => sum(sub.map(g => g[key]));
  return {
    ratio, label: describe(o), ciStudy: ciS, ciTotal: ciT, totals: mode,
    groups: sub, total: shown(total), test, studies: countStudies(sub.filter(g => g.include).flatMap(g => g.rows)),
    events1: sumAll('events1'), events2: sumAll('events2'), total1: sumAll('total1'), total2: sumAll('total2'),
  };
}

/* ---------- RevMan-style number formats ---------- */
const f2 = x => !Number.isFinite(x) ? '' : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace(/^-0\.00$/, '0.00');
function fmtP(p) {
  if (!Number.isFinite(p)) return '';
  /* RevMan 5.4 style: "P < 0.00001", "P < 0.0001", then 4, 3 or 2 decimals */
  if (p < 0.00001) return 'P < 0.00001';
  if (p < 0.0001) return 'P < 0.0001';
  const d = p < 0.001 ? 4 : p < 0.01 ? 3 : 2;
  return 'P = ' + p.toFixed(d);
}
const fmtCI = (e, lo, hi, d = 2) => `${e.toFixed(d)} [${lo.toFixed(d)}, ${hi.toFixed(d)}]`;
const fmtW = w => Number.isFinite(w) ? w.toFixed(1) + '%' : '';

const api = { analyse, study, pool, describe, isRatio, random, fmtP, fmtCI, fmtW, f2, zq, DICH_NAMES, CONT_NAMES };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Review = api;
})(typeof window !== 'undefined' ? window : globalThis);
