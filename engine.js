/* Evidence Bench: statistics engine. Pure functions, no DOM, no dependencies.
   Distribution functions are computed to near double precision; the test
   suite compares them with 40-digit arithmetic. */
(function (root) {
'use strict';

const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = LG[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LG[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/* Upper regularised incomplete gamma Q(a, x) */
function gammaQ(a, x) {
  if (x <= 0) return 1;
  const pre = Math.exp(-x + a * Math.log(x) - lgamma(a));
  if (x < a + 1) {
    let term = 1 / a, sum = term;
    for (let n = 1; n < 2000; n++) {
      term *= x / (a + n);
      sum += term;
      if (term < sum * 1e-17) break;
    }
    return 1 - pre * sum;
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 2000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return pre * h;
}

/* Regularised incomplete beta I_x(a, b); y = 1 - x is passed to avoid cancellation */
function betaI(x, a, b, y) {
  if (y === undefined) y = 1 - x;
  if (x <= 0) return 0;
  if (y <= 0) return 1;
  const front = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(y));
  return x < (a + 1) / (a + b + 2) ? front * betaCF(x, a, b) / a : 1 - front * betaCF(y, b, a) / b;
}
function betaCF(x, a, b) {
  const T = 1e-300;
  let c = 1, d = 1 - (a + b) * x / (a + 1);
  if (Math.abs(d) < T) d = T;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 5000; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < T) d = T;
    c = 1 + aa / c; if (Math.abs(c) < T) c = T;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < T) d = T;
    c = 1 + aa / c; if (Math.abs(c) < T) c = T;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return h;
}

/* Two-sided tail areas and their inverses. Inverses use bisection on the
   tail area itself, so very small P values stay accurate. */
const pZ = z => gammaQ(0.5, z * z / 2);
const pT = (t, df) => t === 0 ? 1 : betaI(df / (df + t * t), df / 2, 0.5, t * t / (df + t * t));
const pChi = (q, df) => gammaQ(df / 2, q / 2);

function invert(tail, p) {
  if (!(p > 0 && p < 1)) return p === 1 ? 0 : NaN;
  let lo = 0, hi = 1;
  while (tail(hi) > p) { lo = hi; hi *= 2; if (hi > 1e300) return NaN; }
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (tail(mid) > p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
const zTwo = p => invert(pZ, p);
const tTwo = (p, df) => invert(t => pT(t, df), p);
/* Standard normal quantile */
function qnorm(p) {
  if (p === 0.5) return 0;
  return p > 0.5 ? zTwo(2 * (1 - p)) : -zTwo(2 * p);
}
const pnorm = z => z >= 0 ? 1 - pZ(z) / 2 : pZ(z) / 2;

/* Expected-range and expected-IQR divisors, Wan et al. 2014 */
const xi = n => 2 * qnorm((n - 0.375) / (n + 0.25));
const eta = n => 2 * qnorm((0.75 * n - 0.125) / (n + 0.25));

/* Exact small-sample correction, Hedges 1981 */
const hedgesJ = df => Math.exp(lgamma(df / 2) - lgamma((df - 1) / 2)) * Math.sqrt(2 / df);

const sum = a => { let s = 0, c = 0; for (const x of a) { const y = x - c, t = s + y; c = (t - s) - y; s = t; } return s; };

/* ---- Inverse-variance meta-analysis on the analysis (log or raw) scale ---- */
function tauDL(y, v) {
  const w = v.map(x => 1 / x), W = sum(w), k = y.length;
  const m = sum(y.map((e, i) => w[i] * e)) / W;
  const Q = sum(y.map((e, i) => w[i] * (e - m) ** 2));
  const C = W - sum(w.map(x => x * x)) / W;
  return Math.max(0, (Q - (k - 1)) / C);
}
function genQ(y, v, t2) {
  const w = v.map(x => 1 / (x + t2)), W = sum(w);
  const m = sum(y.map((e, i) => w[i] * e)) / W;
  return sum(y.map((e, i) => w[i] * (e - m) ** 2));
}
function rootDown(f, scale) {          /* f decreasing in tau2; returns 0 if f(0) <= 0 */
  if (f(0) <= 0) return 0;
  let lo = 0, hi = scale || 1;
  while (f(hi) > 0) { lo = hi; hi *= 2; if (hi > 1e200) return NaN; }
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (f(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
const tauPM = (y, v) => rootDown(t => genQ(y, v, t) - (y.length - 1), Math.max(...v));

/* REML: maximise the restricted log-likelihood. A wide grid search locates the
   global maximum first (the likelihood can have more than one peak). */
function remlLL(y, v, t2) {
  const w = v.map(x => 1 / (x + t2)), W = sum(w);
  const m = sum(y.map((e, i) => w[i] * e)) / W;
  return -0.5 * (sum(v.map(x => Math.log(x + t2))) + Math.log(W) + sum(y.map((e, i) => w[i] * (e - m) ** 2)));
}
function remlScore(y, v, t2) {         /* 2 x derivative of the restricted log-likelihood */
  const w = v.map(x => 1 / (x + t2)), W = sum(w), W2 = sum(w.map(x => x * x));
  const m = sum(y.map((e, i) => w[i] * e)) / W;
  return sum(y.map((e, i) => (w[i] * (e - m)) ** 2)) - W + W2 / W;
}
function tauREML(y, v) {
  const mean = sum(y) / y.length;
  const top = 10 * (Math.max(...v) + sum(y.map(e => (e - mean) ** 2)) / Math.max(1, y.length - 1));
  const low = Math.min(...v) * 1e-6, N = 240, g = [0];
  for (let i = 0; i <= N; i++) g.push(low * Math.pow(top / low, i / N));
  let b = 0, best = -Infinity;
  g.forEach((t, i) => { const l = remlLL(y, v, t); if (l > best) { best = l; b = i; } });
  let lo = g[Math.max(0, b - 1)], hi = g[Math.min(g.length - 1, b + 1)];
  if (b === 0 && remlScore(y, v, 0) <= 0) return 0;
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (mid === lo || mid === hi) break;
    if (remlScore(y, v, mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* model: 'fixed' | 'random'; tau: 'REML' | 'DL' | 'PM'; ci: 'wald' | 'hk' | 'hkmax' */
function pool(y, se, o) {
  const k = y.length, v = se.map(s => s * s), alpha = 1 - o.level / 100;
  const w0 = v.map(x => 1 / x), W0 = sum(w0);
  const m0 = sum(y.map((e, i) => w0[i] * e)) / W0;
  const Q = k > 1 ? sum(y.map((e, i) => w0[i] * (e - m0) ** 2)) : 0;
  const random = o.model === 'random' && k > 1;
  const tau2 = !random ? 0 : o.tau === 'DL' ? tauDL(y, v) : o.tau === 'PM' ? tauPM(y, v) : tauREML(y, v);
  const w = v.map(x => 1 / (x + tau2)), W = sum(w);
  const est = sum(y.map((e, i) => w[i] * e)) / W;
  let s = Math.sqrt(1 / W), crit = zTwo(alpha), df = Infinity, q = null;
  if (random && o.ci !== 'wald') {
    df = k - 1;
    q = sum(y.map((e, i) => w[i] * (e - est) ** 2)) / df;
    s *= Math.sqrt(o.ci === 'hkmax' ? Math.max(1, q) : q);
    crit = tTwo(alpha, df);
  }
  const stat = est / s;
  const p = df === Infinity ? pZ(stat) : pT(stat, df);
  const C = W0 - sum(w0.map(x => x * x)) / W0;
  const typical = k > 1 ? (k - 1) / C : NaN;
  const I2 = k < 2 ? NaN : random ? 100 * tau2 / (tau2 + typical) : Q > 0 ? Math.max(0, 100 * (Q - (k - 1)) / Q) : 0;
  let pi = null;
  if (random && k >= 3) {
    const h = tTwo(alpha, k - 1) * Math.sqrt(tau2 + s * s);
    pi = [est - h, est + h];
  }
  return { k, est, se: s, lo: est - crit * s, hi: est + crit * s, stat, df, p, Q, pQ: k > 1 ? pChi(Q, k - 1) : NaN,
    I2, tau2, tau: Math.sqrt(tau2), q, pi, w: w.map(x => 100 * x / W), crit };
}

const api = { lgamma, gammaQ, betaI, pZ, pT, pChi, zTwo, tTwo, qnorm, pnorm, xi, eta, hedgesJ, sum,
  tauDL, tauPM, tauREML, remlLL, pool };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Stats = api;
})(typeof window !== 'undefined' ? window : globalThis);
