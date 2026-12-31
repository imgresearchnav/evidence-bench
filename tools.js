/* Evidence Bench: tool definitions. Each tool declares its inputs, outputs,
   method notes and a calc() that returns values, warnings and worked steps. */
(function (root) {
'use strict';
const S = root.Stats || require('./engine.js');

class Bad extends Error {}
const need = (ok, msg) => { if (!ok) throw new Bad(msg); };
const g = (x, d = 5) => {
  if (x === null || x === undefined || Number.isNaN(x)) return '–';
  if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  const s = a !== 0 && (a < 1e-4 || a >= 1e9) ? x.toExponential(3) : String(+x.toPrecision(Math.max(d, a >= 1 ? Math.floor(Math.log10(a)) + 1 + 3 : d)));
  return s.replace('-', '−');
};
const sq = x => x * x, rt = Math.sqrt;

/* ---------- reusable checks ---------- */
const chkN = (n, min = 2, what = 'Sample size') => need(Number.isInteger(n) && n >= min, `${what} must be a whole number of at least ${min}.`);
const chkSD = (s, what = 'SD') => need(s > 0, `${what} must be greater than 0.`);
const chkR = r => need(r >= -1 && r <= 1, 'A correlation must lie between −1 and 1.');
const chkP = p => need(p > 0 && p < 1, 'P must be greater than 0 and less than 1.');
const pct = (x, what) => need(x >= 0 && x <= 100, `${what} must be a percentage from 0 to 100.`);
const crit = (o, df) => o.dist === 'z' ? S.zTwo(1 - o.level / 100) : S.tTwo(1 - o.level / 100, df);
const critName = (o, df) => o.dist === 'z' ? 'z' : `t (df ${df})`;

/* ---------- reusable options ---------- */
const LEVEL = { k: 'level', label: 'Confidence level', type: 'num', def: 95, min: 50, max: 99.99, suffix: '%' };
const LEVEL_IN = { ...LEVEL, label: 'Level of the reported CI' };
const DIST = { k: 'dist', label: 'CI was based on', def: 't', choices: [['t', 't distribution'], ['z', 'Normal (z)']] };
const RDEF = { k: 'rdef', label: 'Correlation when a row leaves it blank', type: 'num', def: 0.5, min: -1, max: 1 };

/* ---------- references (all DOIs checked against Crossref) ---------- */
const R = {
  ch6: ['Cochrane Handbook for Systematic Reviews of Interventions, chapter 6: Choosing effect measures and computing estimates of effect', 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-06'],
  ch10: ['Cochrane Handbook for Systematic Reviews of Interventions, chapter 10: Analysing data and undertaking meta-analyses', 'https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10'],
  wan: ['Wan et al. 2014. Estimating the sample mean and standard deviation from the sample size, median, range and/or interquartile range. BMC Med Res Methodol 14:135', 'https://doi.org/10.1186/1471-2288-14-135'],
  luo: ['Luo et al. 2018. Optimally estimating the sample mean from the sample size, median, mid-range, and/or mid-quartile range. Stat Methods Med Res 27:1785–1805', 'https://doi.org/10.1177/0962280216669183'],
  shi: ['Shi et al. 2020. Optimally estimating the sample standard deviation from the five-number summary. Res Synth Methods 11:641–654', 'https://doi.org/10.1002/jrsm.1429'],
  skew: ['Shi et al. 2023. Detecting the skewness of data from the five-number summary and its application in meta-analysis. Stat Methods Med Res 32:1338–1360', 'https://doi.org/10.1177/09622802231172043'],
  zhang: ['Zhang & Yu 1998. What’s the relative risk? JAMA 280:1690', 'https://doi.org/10.1001/jama.280.19.1690'],
  mcnutt: ['McNutt et al. 2003. Estimating the relative risk in cohort studies and clinical trials of common outcomes. Am J Epidemiol 157:940–943', 'https://doi.org/10.1093/aje/kwg074'],
  vdw17: ['VanderWeele 2017. On a square-root transformation of the odds ratio for a common outcome. Epidemiology 28:e58–e60', 'https://doi.org/10.1097/EDE.0000000000000733'],
  vdw20: ['VanderWeele 2020. Optimal approximate conversions of odds ratios and hazard ratios to risk ratios. Biometrics 76:746–752', 'https://doi.org/10.1111/biom.13197'],
  chinn: ['Chinn 2000. A simple method for converting an odds ratio to effect size for use in meta-analysis. Stat Med 19:3127–3131', 'https://doi.org/10.1002/1097-0258(20001130)19:22%3C3127::AID-SIM784%3E3.0.CO;2-M'],
  hanley: ['Hanley & McNeil 1982. The meaning and use of the area under a receiver operating characteristic (ROC) curve. Radiology 143:29–36', 'https://doi.org/10.1148/radiology.143.1.7063747'],
  cantor: ['Cantor & Kattan 2000. Determining the area under the ROC curve for a binary diagnostic test. Med Decis Making 20:468–470', 'https://doi.org/10.1177/0272989X0002000410'],
  altman: ['Altman & Bland 2011. How to obtain the confidence interval from a P value. BMJ 343:d2090', 'https://doi.org/10.1136/bmj.d2090'],
  hedges: ['Hedges 1981. Distribution theory for Glass’s estimator of effect size and related estimators. J Educ Stat 6:107–128', 'https://doi.org/10.3102/10769986006002107'],
  book: ['Borenstein, Hedges, Higgins & Rothstein 2009. Introduction to Meta-Analysis. Wiley', 'https://doi.org/10.1002/9780470743386'],
  lakens: ['Lakens 2013. Calculating and reporting effect sizes to facilitate cumulative science. Front Psychol 4:863', 'https://doi.org/10.3389/fpsyg.2013.00863'],
  goodman: ['Goodman 1960. On the exact variance of products. J Am Stat Assoc 55:708–713', 'https://doi.org/10.1080/01621459.1960.10483369'],
  newcombe: ['Newcombe 1998. Interval estimation for the difference between independent proportions: comparison of eleven methods. Stat Med 17:873–890', 'https://doi.org/10.1002/(SICI)1097-0258(19980430)17:8%3C873::AID-SIM779%3E3.0.CO;2-I'],
  dl: ['DerSimonian & Laird 1986. Meta-analysis in clinical trials. Control Clin Trials 7:177–188', 'https://doi.org/10.1016/0197-2456(86)90046-2'],
  reml: ['Viechtbauer 2005. Bias and efficiency of meta-analytic variance estimators in the random-effects model. J Educ Behav Stat 30:261–293', 'https://doi.org/10.3102/10769986030003261'],
  pm: ['Paule & Mandel 1982. Consensus values and weighting factors. J Res Natl Bur Stand 87:377–385', 'https://doi.org/10.6028/jres.087.022'],
  hk: ['Hartung & Knapp 2001. On tests of the overall treatment effect in meta-analysis with normally distributed responses. Stat Med 20:1771–1782', 'https://doi.org/10.1002/sim.791'],
  inthout: ['IntHout et al. 2014. The Hartung-Knapp-Sidik-Jonkman method for random effects meta-analysis is straightforward and considerably outperforms the standard DerSimonian-Laird method. BMC Med Res Methodol 14:25', 'https://doi.org/10.1186/1471-2288-14-25'],
  ht: ['Higgins & Thompson 2002. Quantifying heterogeneity in a meta-analysis. Stat Med 21:1539–1558', 'https://doi.org/10.1002/sim.1186'],
  dta: ['Cochrane Handbook for Systematic Reviews of Diagnostic Test Accuracy','https://www.cochrane.org/authors/handbooks-and-manuals/handbook-systematic-reviews-diagnostic-test-accuracy'],
  bcg: ['Colditz et al. 1994. Efficacy of BCG vaccine in the prevention of tuberculosis (source of the example data). JAMA 271:698', 'https://doi.org/10.1001/jama.1994.03510330076038'],
};

const C = (k, label, x = {}) => ({ k, label, type: 'num', ...x });
const N = (k = 'n', label = 'n', x = {}) => ({ k, label, type: 'num', ...x });
const O = (k, label, x = {}) => ({ k, label, ...x });
const STUDY = { k: 'study', label: 'Study', type: 'text', opt: true };
const P = { fmt: 'p' };

/* ---------- shared statistics ---------- */
const smallN = (n, w) => { if (n < 5) w.push('These estimators were derived for n of 5 or more; treat this row as very uncertain.'); };

function skewWarn(kind, T, c, w, st) {
  st.push(`Skewness check: |T| = ${g(Math.abs(T), 3)}, 5% cut-off ${g(c, 3)}`);
  if (Math.abs(T) > c) w.push(`The ${kind} suggest skewed data (Shi 2023 test, P < 0.05). A mean and SD may misrepresent this group; consider analysing medians, or a sensitivity analysis without it.`);
}
const cutS1 = n => 1 / Math.log(n + 9) + 2.5 / (n + 1);
const cutS2 = n => 2.65 / rt(n) - 6 / (n * n);
const cutS3 = n => 3 / rt(n) - 40 / (n ** 3);

function changeSD(a, b, r) { const v = a * a + b * b - 2 * r * a * b; return v < 0 && v > -1e-9 * (a * a + b * b) ? 0 : rt(v); }

function finalRoots(sb, sc, r) {
  const disc = sc * sc - sb * sb * (1 - r * r);
  if (disc < 0) return [];
  const a = r * sb + rt(disc), b = r * sb - rt(disc);
  return [...new Set([a, b])].filter(x => x > 1e-12 * sb).sort((x, y) => Math.abs(x - sb) - Math.abs(y - sb));
}

function smd(d, n1, n2) {
  const df = n1 + n2 - 2, J = S.hedgesJ(df);
  const vd = (n1 + n2) / (n1 * n2) + d * d / (2 * (n1 + n2));
  const a = sq(n1 + n2) / (n1 * n2);
  return { J, d, gg: J * d, vd, sed: rt(vd), seg: J * rt(vd), r: d / rt(d * d + a) };
}

function counts(v) {
  for (const [e, n, nm] of [[v.a, v.n1, 'Group 1'], [v.c, v.n2, 'Group 2']]) {
    need(Number.isInteger(n) && n >= 1, `${nm} total must be a whole number of at least 1.`);
    need(Number.isInteger(e) && e >= 0, `${nm} events must be a whole number, 0 or more.`);
    need(e <= n, `${nm} has more events than participants.`);
  }
}
const COUNTS = [STUDY, C('a', 'Events 1'), C('n1', 'Total 1'), C('c', 'Events 2'), C('n2', 'Total 2')];
const RATIO_OUT = m => [O('est', m), O('lo', 'CI lower'), O('hi', 'CI upper'), O('log', `ln(${m})`), O('se', `SE ln(${m})`), O('z', 'z'), O('p', 'P', P)];
function ratioResult(l, se, level) {
  const z = l / se, c = S.zTwo(1 - level / 100);
  return { est: Math.exp(l), lo: Math.exp(l - c * se), hi: Math.exp(l + c * se), log: l, se, z, p: S.pZ(z) };
}
const wilson = (x, n, z) => {
  const p = x / n, d = 1 + z * z / n, m = (p + z * z / (2 * n)) / d, h = z * rt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, m - h), Math.min(1, m + h)];
};

function ratioInput(v, level) {
  need(v.est > 0 && v.lo > 0 && v.hi > 0, 'Ratios and their limits must be greater than 0.');
  need(v.lo < v.hi, 'The lower limit must be below the upper limit.');
  need(v.est >= v.lo && v.est <= v.hi, 'The estimate must lie inside its confidence interval.');
  const c = S.zTwo(1 - level / 100), l = Math.log(v.est), se = (Math.log(v.hi) - Math.log(v.lo)) / (2 * c);
  const skew = Math.abs((Math.log(v.lo) + Math.log(v.hi)) / 2 - l) / (Math.log(v.hi) - Math.log(v.lo));
  const w = [];
  if (skew > 0.1) w.push('The estimate is not near the centre of its CI on the log scale. Check for a typing error, heavy rounding, or an interval that is not a standard Wald CI.');
  return { l, se, c, w };
}

/* Groups rows that share a study label */
function byStudy(rows) {
  const m = new Map();
  rows.forEach(r => { const k = (r.study || '').trim() || 'All rows'; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m];
}
function composite(rows, r, avg) {
  const k = rows.length, s = rows.map(x => x.sd), f = avg ? 1 / k : 1;
  const mean = S.sum(rows.map(x => x.mean)) * f;
  let v = S.sum(s.map(sq)), scale = v;
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) v += 2 * r * s[i] * s[j];
  if (v < 0 && v > -1e-9 * scale) v = 0;
  return { mean, sd: v < 0 ? NaN : rt(v) * f };
}
const compositeTool = avg => (rows, o) => {
  chkR(o.r);
  return { groups: byStudy(rows).map(([name, rs]) => {
    try {
      need(rs.length >= 2, 'Add at least two rows for this study.');
      rs.forEach(x => { chkN(x.n); need(x.sd >= 0, 'SD cannot be negative.'); });
      const w = [];
      const ns = rs.map(x => x.n), n = Math.min(...ns);
      if (new Set(ns).size > 1) w.push(`The rows have different sample sizes. They must describe the same people, so the smallest n (${n}) is reported; check for missing data.`);
      const main = composite(rs, o.r, avg);
      need(!Number.isNaN(main.sd), `A common correlation of ${g(o.r)} is impossible with ${rs.length} measurements and these SDs.`);
      const out = { mean: main.mean, sd: main.sd, n, se: main.sd / rt(n) };
      for (const q of [0.25, 0.5, 0.75]) out['s' + q * 100] = composite(rs, q, avg).sd;
      const t = rs.map(x => g(x.mean)).join(' + ');
      return { name, out, warn: w, steps: [
        avg ? `Mean = (${t}) / ${rs.length} = ${g(main.mean)}` : `Mean = ${t} = ${g(main.mean)}`,
        `Sum of variances = ${rs.map(x => g(x.sd) + '²').join(' + ')} = ${g(S.sum(rs.map(x => sq(x.sd))))}`,
        `Add 2 × r × SDᵢ × SDⱼ for each pair, with r = ${g(o.r)}`,
        avg ? `SD = √(total variance) / ${rs.length} = ${g(main.sd)}` : `SD = √(total variance) = ${g(main.sd)}`] };
    } catch (e) { if (e instanceof Bad) return { name, error: e.message }; throw e; }
  }) };
};
const COMP_COLS = first => [STUDY, { k: 'part', label: first, type: 'text', opt: true }, C('mean', 'Mean'), C('sd', 'SD'), N()];
const COMP_OUT = [O('mean', 'Mean'), O('sd', 'SD at your r'), O('n', 'n', { fmt: 'int' }), O('se', 'SE'), O('s25', 'SD, r 0.25'), O('s50', 'SD, r 0.50'), O('s75', 'SD, r 0.75')];
const ROPT = { k: 'r', label: 'Your correlation between measurements', type: 'num', def: 0.5, min: -1, max: 1 };

/* ---------- meta-analysis ---------- */
const MEASURES = {
  RR: ['Risk ratio', true], OR: ['Odds ratio', true], HR: ['Hazard ratio', true], IRR: ['Incidence rate ratio', true],
  RATE: ['Rate', true], MD: ['Mean difference', false], SMD: ['Standardised mean difference', false], RD: ['Risk difference', false], OTHER: ['Effect', false],
};
function meta(rows, o, minK) {
  need(rows.length >= minK, `Enter at least ${minK} complete rows.`);
  const log = MEASURES[o.measure][1], warn = [], c = S.zTwo(1 - o.inlevel / 100);
  const st = rows.map((r, i) => {
    const name = (r.study || '').trim() || `Row ${i + 1}`;
    const has = r.lo !== null && r.hi !== null;
    need(has || r.se !== null, `${name}: enter both CI limits, or an SE.`);
    let y, se;
    if (log) need(r.est > 0, `${name}: a ratio or rate must be greater than 0.`);
    y = log ? Math.log(r.est) : r.est;
    if (has) {
      need(r.lo < r.hi, `${name}: the lower limit must be below the upper limit.`);
      if (log) need(r.lo > 0, `${name}: CI limits of a ratio must be greater than 0.`);
      need(r.est >= r.lo && r.est <= r.hi, `${name}: the estimate is outside its CI.`);
      const a = log ? Math.log(r.lo) : r.lo, b = log ? Math.log(r.hi) : r.hi;
      se = (b - a) / (2 * c);
      if (Math.abs((a + b) / 2 - y) / (b - a) > 0.1) warn.push(`${name}: the estimate is off-centre in its CI${log ? ' on the log scale' : ''}. Check the numbers.`);
      if (r.se !== null && Math.abs(r.se - se) / se > 0.1) warn.push(`${name}: the SE you entered disagrees with the CI. The CI was used.`);
    } else se = r.se;
    need(se > 0, `${name}: the SE must be greater than 0.`);
    return { name, y, se };
  });
  const y = st.map(s => s.y), se = st.map(s => s.se);
  const run = (yy, ss) => S.pool(yy, ss, { model: o.model, tau: o.tau, ci: o.ci, level: o.level });
  const m = run(y, se), T = log ? Math.exp : x => x, z = S.zTwo(1 - o.level / 100);
  if (o.model === 'random' && m.k < 5) warn.push('With fewer than five studies, between-study variance is poorly estimated. Compare Wald and Hartung-Knapp intervals and interpret with care.');
  if (o.model === 'random' && o.ci === 'hk' && m.q !== null && m.q < 1) warn.push('The Hartung-Knapp adjustment made this interval narrower than its unadjusted standard error implies. Consider the “never narrower” option as a sensitivity analysis.');
  if (o.model === 'fixed' && m.k > 1 && m.pQ < 0.1) warn.push('Heterogeneity is evident (Q test P < 0.10). A fixed-effect summary assumes one common true effect.');
  const loo = m.k > 2 ? st.map((s, i) => {
    const q = run(y.filter((_, j) => j !== i), se.filter((_, j) => j !== i));
    return { name: s.name, est: T(q.est), lo: T(q.lo), hi: T(q.hi), I2: q.I2, tau2: q.tau2, p: q.p };
  }) : [];
  return {
    warn, log, label: MEASURES[o.measure][0], short: o.measure === 'OTHER' ? 'Effect' : o.measure === 'RATE' ? 'Rate' : o.measure, raw: m, loo, level: o.level,
    studies: st.map((s, i) => ({ name: s.name, est: T(s.y), lo: T(s.y - z * s.se), hi: T(s.y + z * s.se), w: m.w[i] })),
    summary: { est: T(m.est), lo: T(m.lo), hi: T(m.hi), pi: m.pi && m.pi.map(T) },
    out: { est: T(m.est), lo: T(m.lo), hi: T(m.hi), y: m.est, se: m.se, p: o.measure === 'RATE' ? NaN : m.p, Q: m.Q, pQ: m.pQ, I2: m.I2, tau2: m.tau2, pilo: m.pi ? T(m.pi[0]) : NaN, pihi: m.pi ? T(m.pi[1]) : NaN },
    steps: [
      `Study weight = 1 / (SE²${o.model === 'random' ? ' + τ²' : ''})${log ? ', on the log scale' : ''}`,
      `Summary = Σ(weight × effect) / Σ(weight) = ${g(m.est)}`,
      `SE of summary = ${g(m.se)}${m.q !== null ? ` (includes the Hartung-Knapp factor; q = ${g(m.q)})` : ''}`,
      `${o.level}% CI uses ${m.df === Infinity ? 'z' : `t with ${m.df} df`} = ${g(m.crit)}: ${g(m.lo)} to ${g(m.hi)}`,
      `Q = ${g(m.Q)} on ${m.k - 1} df; I² = ${g(m.I2, 4)}%; τ² = ${g(m.tau2)}`,
      ...(m.pi ? [`Prediction interval = summary ± t(${m.k - 1} df) × √(τ² + SE²)`] : [])],
  };
}
const META_OUT = [O('est', 'Summary'), O('lo', 'CI lower'), O('hi', 'CI upper'), O('y', 'Analysis scale'), O('se', 'SE'), O('p', 'P', P), O('Q', 'Q'), O('pQ', 'P for Q', P), O('I2', 'I² (%)', { dp: 1 }), O('tau2', 'τ²'), O('pilo', 'PI lower'), O('pihi', 'PI upper')];
const META_COLS = [{ ...STUDY, label: 'Study or arm' }, C('est', 'Estimate'), C('lo', 'CI lower', { opt: true }), C('hi', 'CI upper', { opt: true }), C('se', 'or SE', { opt: true })];
const META_OPTS = (model, ci) => [
  { k: 'measure', label: 'Measure', def: 'RR', choices: Object.entries(MEASURES).map(([k, v]) => [k, v[0]]) },
  { k: 'model', label: 'Model', def: model, choices: [['fixed', 'Fixed effect'], ['random', 'Random effects']] },
  { k: 'tau', label: 'τ² estimator', def: 'REML', choices: [['REML', 'REML'], ['DL', 'DerSimonian-Laird'], ['PM', 'Paule-Mandel']], when: o => o.model === 'random' },
  { k: 'ci', label: 'Summary CI', def: ci, choices: [['hk', 'Hartung-Knapp (t)'], ['hkmax', 'Hartung-Knapp, never narrower'], ['wald', 'Wald (z)']], when: o => o.model === 'random' },
  { ...LEVEL, label: 'Summary CI level' }, { ...LEVEL_IN, k: 'inlevel' },
  { k: 'left', label: 'Left side of plot', type: 'text', def: 'Favours intervention' }, { k: 'right', label: 'Right side of plot', type: 'text', def: 'Favours control' }];

/* 13 BCG trials: vaccinated cases/total, control cases/total */
const BCG = [['Aronson 1948', 4, 123, 11, 139], ['Ferguson & Simes 1949', 6, 306, 29, 303], ['Rosenthal 1960', 3, 231, 11, 220], ['Hart & Sutherland 1977', 62, 13598, 248, 12867], ['Frimodt-Moller 1973', 33, 5069, 47, 5808], ['Stein & Aronson 1953', 180, 1541, 372, 1451], ['Vandiviere 1973', 8, 2545, 10, 629], ['TPT Madras 1980', 505, 88391, 499, 88391], ['Coetzee & Berjak 1968', 29, 7499, 45, 7277], ['Rosenthal 1961', 17, 1716, 65, 1665], ['Comstock 1974', 186, 50634, 141, 27338], ['Comstock & Webster 1969', 5, 2498, 3, 2341], ['Comstock 1976', 27, 16913, 29, 17854]];
const bcgRows = BCG.map(([s, a, n1, c, n2]) => {
  const l = Math.log(a / n1 / (c / n2)), se = rt(1 / a - 1 / n1 + 1 / c - 1 / n2), z = 1.959963984540054;
  return [s, ...[l, l - z * se, l + z * se].map(x => Math.exp(x).toFixed(4)), ''];
});

/* ---------- OR and HR to RR ---------- */
const RISK_OPTS = [
  { k: 'how', label: 'What do you know about the control-group risk?', def: 'exact', choices: [['exact', 'I know it (exact conversion)'], ['rare', 'Outcome is rare in both groups'], ['common', 'Common outcome, risk unknown'], ['range', 'I know a plausible range']] },
  { k: 'L', label: 'Lowest plausible control risk', type: 'num', def: 20, min: 0, max: 100, suffix: '%', when: o => o.how === 'range' },
  { k: 'U', label: 'Highest plausible control risk', type: 'num', def: 40, min: 0, max: 100, suffix: '%', when: o => o.how === 'range' }];
function toRR(kind) {
  const exact = kind === 'OR' ? (x, p) => x / (1 - p + p * x) : (x, p) => -Math.expm1(x * Math.log1p(-p)) / p;
  const common = kind === 'OR' ? rt : x => (1 - 0.5 ** rt(x)) / (1 - 0.5 ** rt(1 / x));
  return (v, o) => {
    const w = [], st = [], has = v.lo !== null && v.hi !== null;
    need(v.est > 0, `${kind} must be greater than 0.`);
    if (has) { need(v.lo > 0 && v.lo <= v.est && v.est <= v.hi, 'Limits must be above 0 and must enclose the estimate.'); }
    else if (v.lo !== null || v.hi !== null) w.push('Enter both limits to convert the confidence interval.');
    const all = f => ({ est: f(v.est), lo: has ? f(v.lo) : NaN, hi: has ? f(v.hi) : NaN });
    let out;
    if (o.how === 'exact') {
      need(v.p0 !== null, 'Enter the control-group risk for this row, or choose another scenario above.');
      need(v.p0 > 0 && v.p0 < 100, 'Control-group risk must be above 0% and below 100%.');
      const p = v.p0 / 100;
      out = all(x => exact(x, p));
      st.push(kind === 'OR' ? `RR = ${g(v.est)} / (1 − ${g(p)} + ${g(p)} × ${g(v.est)}) = ${g(out.est)}` : `RR = [1 − (1 − ${g(p)})^${g(v.est)}] / ${g(p)} = ${g(out.est)}`, `Implied risk in the exposed group = ${g(100 * p * out.est, 4)}%`);
      if (has) w.push('The converted interval treats the control risk as known without error, so it can be too narrow.');
      if (kind === 'OR') w.push('For an adjusted OR this conversion can be biased when confounders are strong (McNutt 2003).');
    } else if (o.how === 'rare') {
      out = all(x => x);
      st.push(`RR ≈ ${kind} = ${g(v.est)}`);
      w.push('Only reasonable when the outcome is uncommon in both groups, conventionally below about 10–15% by the end of follow-up.');
    } else if (o.how === 'common') {
      out = all(common);
      st.push(kind === 'OR' ? `RR ≈ √${g(v.est)} = ${g(out.est)}` : `RR ≈ (1 − 0.5^√${g(v.est)}) / (1 − 0.5^√(1/${g(v.est)})) = ${g(out.est)}`);
      w.push(kind === 'OR' ? 'An approximation. If both risks lie between 20% and 80% it is within a factor of 1.25 of the true RR; between 10% and 90%, within 1.67.' : 'An approximation for common outcomes under proportional hazards. Use a known control risk whenever you can find one.');
    } else {
      need(o.L > 0 && o.U < 100 && o.L < o.U, 'Set a risk range above 0% and below 100%, with the lowest value first.');
      const f = [o.L / 100, o.U / 100], b = x => f.map(p => exact(x, p)).sort((a, c) => a - c), e = b(v.est);
      out = { est: rt(e[0] * e[1]), lo: has ? b(v.lo)[0] : NaN, hi: has ? b(v.hi)[1] : NaN, b1: e[0], b2: e[1] };
      st.push(`At a control risk of ${g(o.L)}%: RR = ${g(exact(v.est, f[0]))}`, `At a control risk of ${g(o.U)}%: RR = ${g(exact(v.est, f[1]))}`, `Geometric midpoint = ${g(out.est)}, off by at most a factor of ${g(rt(e[1] / e[0]), 4)}`);
      w.push('The CI shown is the widest one over your whole risk range. These bounds come directly from the definition of risk; they are not VanderWeele’s 2020 interval formula.');
    }
    return { out, warn: w, steps: st };
  };
}
const RR_OUT = [O('est', 'RR'), O('lo', 'CI lower'), O('hi', 'CI upper'), O('b1', 'Lowest RR', { when: o => o.how === 'range' }), O('b2', 'Highest RR', { when: o => o.how === 'range' })];

/* ================= TOOLS ================= */
const GROUPS = [['sd', 'Find a missing mean or SD'], ['change', 'Baseline, change and final scores'], ['combine', 'Combine groups or measurements'], ['effect', 'Effect sizes and ratios'], ['binary', 'Two-by-two counts'], ['diag', 'Diagnostic accuracy'], ['pool', 'Pool studies']];

const TOOLS = [
{ id: 'median-iqr', group: 'sd', name: 'Median and quartiles to mean and SD', blurb: 'For groups reported as median (Q1 to Q3).', kw: 'iqr interquartile wan luo q1 q3',
  opts: [{ k: 'mm', label: 'Mean estimator', def: 'luo', choices: [['luo', 'Luo 2018 (optimal weights)'], ['wan', 'Wan 2014 (simple average)']] }],
  cols: [STUDY, C('q1', 'Q1'), C('m', 'Median'), C('q3', 'Q3'), N()], outs: [O('mean', 'Mean'), O('sd', 'SD'), O('se', 'SE')],
  ex: [['Trial A', 24, 31, 37, 60], ['Trial B', 18.5, 22, 26.5, 142], ['Trial C', 5, 7, 16, 88]],
  calc(v, o) {
    chkN(v.n); need(v.q1 <= v.m && v.m <= v.q3, 'Values must be in order: Q1 ≤ median ≤ Q3.'); need(v.q3 > v.q1, 'Q1 and Q3 are equal, so the SD cannot be estimated.');
    const w = [], st = [], wt = 0.7 + 0.39 / v.n, e = S.eta(v.n);
    const mean = o.mm === 'wan' ? (v.q1 + v.m + v.q3) / 3 : wt * (v.q1 + v.q3) / 2 + (1 - wt) * v.m, sd = (v.q3 - v.q1) / e;
    smallN(v.n, w);
    st.push(o.mm === 'wan' ? `Mean = (${g(v.q1)} + ${g(v.m)} + ${g(v.q3)}) / 3 = ${g(mean)}` : `Weight = 0.7 + 0.39/${v.n} = ${g(wt)}; mean = weight × (Q1 + Q3)/2 + (1 − weight) × median = ${g(mean)}`, `Divisor = 2Φ⁻¹[(0.75 × ${v.n} − 0.125)/(${v.n} + 0.25)] = ${g(e)}`, `SD = (${g(v.q3)} − ${g(v.q1)}) / ${g(e)} = ${g(sd)}`);
    if (v.n >= 5) skewWarn('quartiles', (v.q1 + v.q3 - 2 * v.m) / (v.q3 - v.q1), cutS2(v.n), w, st);
    return { out: { mean, sd, se: sd / rt(v.n) }, warn: w, steps: st };
  },
  method: ['Mean = w(Q1 + Q3)/2 + (1 − w) × median, with w = 0.7 + 0.39/n', 'SD = (Q3 − Q1) / {2Φ⁻¹[(0.75n − 0.125)/(n + 0.25)]}'], notes: ['Assumes the underlying data are roughly normal. Each row is tested for skewness.'], refs: ['luo', 'wan', 'skew'] },

{ id: 'median-range', group: 'sd', name: 'Median and range to mean and SD', blurb: 'For median (minimum to maximum), with quartiles too if you have them.', kw: 'minimum maximum five number summary wan luo shi',
  opts: [{ k: 'mm', label: 'Estimators', def: 'opt', choices: [['opt', 'Luo 2018 and Shi 2020 (optimal weights)'], ['wan', 'Wan 2014']] }],
  cols: [STUDY, C('a', 'Minimum'), C('q1', 'Q1', { opt: true }), C('m', 'Median'), C('q3', 'Q3', { opt: true }), C('b', 'Maximum'), N()], outs: [O('mean', 'Mean'), O('sd', 'SD'), O('se', 'SE')],
  ex: [['Trial A', 12, '', 30, '', 51, 40], ['Trial B', 4, 11, 15, 20, 29, 95]],
  calc(v, o) {
    chkN(v.n); const five = v.q1 !== null && v.q3 !== null, w = [], st = [], n = v.n;
    if (!five && (v.q1 !== null || v.q3 !== null)) w.push('Only one quartile was given, so quartiles were ignored.');
    need(v.a <= v.m && v.m <= v.b, 'Values must be in order: minimum ≤ median ≤ maximum.'); need(v.b > v.a, 'Minimum and maximum are equal, so the SD cannot be estimated.');
    if (five) need(v.a <= v.q1 && v.q1 <= v.m && v.m <= v.q3 && v.q3 <= v.b, 'Values must be in order: minimum ≤ Q1 ≤ median ≤ Q3 ≤ maximum.');
    smallN(n, w); const x = S.xi(n), e = S.eta(n), p = n ** 0.75; let mean, sd;
    if (!five) {
      const wt = 4 / (4 + p); mean = o.mm === 'wan' ? (v.a + 2 * v.m + v.b) / 4 : wt * (v.a + v.b) / 2 + (1 - wt) * v.m; sd = (v.b - v.a) / x;
      st.push(o.mm === 'wan' ? `Mean = (min + 2 × median + max)/4 = ${g(mean)}` : `Weight = 4/(4 + n^0.75) = ${g(wt)}; mean = weight × (min + max)/2 + (1 − weight) × median = ${g(mean)}`, `Divisor = 2Φ⁻¹[(${n} − 0.375)/(${n} + 0.25)] = ${g(x)}`, `SD = (${g(v.b)} − ${g(v.a)}) / ${g(x)} = ${g(sd)}`);
      if (n >= 5) skewWarn('minimum, median and maximum', (v.a + v.b - 2 * v.m) / (v.b - v.a), cutS1(n), w, st);
    } else {
      const w1 = 2.2 / (2.2 + p), w2 = 0.7 - 0.72 / n ** 0.55, k = 0.07 * n ** 0.6, ws = o.mm === 'wan' ? 0.5 : 1 / (1 + k);
      mean = o.mm === 'wan' ? (v.a + 2 * v.q1 + 2 * v.m + 2 * v.q3 + v.b) / 8 : w1 * (v.a + v.b) / 2 + w2 * (v.q1 + v.q3) / 2 + (1 - w1 - w2) * v.m;
      sd = ws * (v.b - v.a) / x + (1 - ws) * (v.q3 - v.q1) / e;
      st.push(o.mm === 'wan' ? `Mean = (min + 2Q1 + 2 × median + 2Q3 + max)/8 = ${g(mean)}` : `Weights: mid-range ${g(w1)}, mid-quartile ${g(w2)}, median ${g(1 - w1 - w2)}; mean = ${g(mean)}`, `SD from range = ${g((v.b - v.a) / x)}; SD from IQR = ${g((v.q3 - v.q1) / e)}`, `SD = ${g(ws)} × range-based + ${g(1 - ws)} × IQR-based = ${g(sd)}`);
      if (n >= 5 && v.q3 > v.q1) skewWarn('five-number summary values', Math.max(2.65 * Math.log(0.6 * n) / rt(n) * Math.abs((v.a + v.b - 2 * v.m) / (v.b - v.a)), Math.abs((v.q1 + v.q3 - 2 * v.m) / (v.q3 - v.q1))), cutS3(n), w, st);
    }
    return { out: { mean, sd, se: sd / rt(n) }, warn: w, steps: st };
  },
  method: ['Mean = w(min + max)/2 + (1 − w) × median, with w = 4/(4 + n^0.75)', 'SD = (max − min) / {2Φ⁻¹[(n − 0.375)/(n + 0.25)]}', 'With quartiles, range-based and IQR-based estimates are combined using optimal weights'], notes: ['The range is driven by the two most extreme people. Cochrane advises against relying on it when any better information exists.'], refs: ['luo', 'shi', 'wan', 'skew', 'ch6'] },

{ id: 'iqr-sd', group: 'sd', name: 'Interquartile range to SD', blurb: 'When only the IQR width and n are known.', kw: 'wan 1.35',
  opts: [{ k: 'm', label: 'Method', def: 'wan', choices: [['wan', 'Wan 2014 (adjusts for n)'], ['big', 'Large-sample: IQR / 1.35']] }],
  cols: [STUDY, C('q', 'IQR width (Q3 − Q1)'), N()], outs: [O('sd', 'SD'), O('se', 'SE')], ex: [['Trial A', 13, 60], ['Trial B', 8, 142]],
  calc(v, o) { chkN(v.n); need(v.q > 0, 'IQR width must be greater than 0.'); const w = [], e = o.m === 'big' ? 1.35 : S.eta(v.n), sd = v.q / e; if (o.m === 'wan') smallN(v.n, w); else if (v.n < 100) w.push('The 1.35 divisor is meant for large samples; use the Wan option here.'); return { out: { sd, se: sd / rt(v.n) }, warn: w, steps: [`Divisor = ${g(e)}`, `SD = ${g(v.q)} / ${g(e)} = ${g(sd)}`] }; },
  method: ['SD = IQR / {2Φ⁻¹[(0.75n − 0.125)/(n + 0.25)]}'], notes: ['Assumes roughly normal data. If you also have the median, use the median and quartiles tool, which checks for skewness.'], refs: ['wan', 'ch6'] },

{ id: 'range-sd', group: 'sd', name: 'Range to SD', blurb: 'A last resort when only the minimum, maximum and n are reported.', kw: 'min max wan',
  cols: [STUDY, C('a', 'Minimum'), C('b', 'Maximum'), N()], outs: [O('sd', 'SD'), O('se', 'SE')], ex: [['Trial A', 12, 51, 40], ['Trial B', 4, 29, 95]],
  calc(v) { chkN(v.n); need(v.b > v.a, 'Maximum must be greater than minimum.'); const w = [], x = S.xi(v.n), sd = (v.b - v.a) / x; smallN(v.n, w); return { out: { sd, se: sd / rt(v.n) }, warn: w, steps: [`Divisor = 2Φ⁻¹[(${v.n} − 0.375)/(${v.n} + 0.25)] = ${g(x)}`, `SD = (${g(v.b)} − ${g(v.a)}) / ${g(x)} = ${g(sd)}`] }; },
  method: ['SD = (max − min) / {2Φ⁻¹[(n − 0.375)/(n + 0.25)]}'], notes: ['Assumes normal data and is sensitive to outliers. Mark SDs obtained this way in your extraction sheet and test them in a sensitivity analysis.'], refs: ['wan', 'ch6'] },

{ id: 'se-sd', group: 'sd', name: 'Standard error to SD', blurb: 'For a group mean reported with its SE.', kw: 'sem standard error of the mean',
  cols: [STUDY, C('se', 'SE'), N()], outs: [O('sd', 'SD'), O('var', 'Variance')], ex: [['Trial A', 1.2, 64], ['Trial B', 0.45, 210]],
  calc(v) { chkN(v.n); need(v.se > 0, 'SE must be greater than 0.'); const sd = v.se * rt(v.n); return { out: { sd, var: sd * sd }, warn: [], steps: [`SD = ${g(v.se)} × √${v.n} = ${g(sd)}`] }; },
  method: ['SD = SE × √n'], notes: ['Use the SE of one group’s mean, never the SE of a difference between groups.'], refs: ['ch6'] },

{ id: 'sd-se', group: 'sd', name: 'SD to standard error', blurb: 'For generic inverse-variance input.', kw: 'sem standard error of the mean',
  cols: [STUDY, C('sd', 'SD'), N()], outs: [O('se', 'SE')], ex: [['Trial A', 9.6, 64], ['Trial B', 6.5, 210]],
  calc(v) { chkN(v.n, 1); chkSD(v.sd); const se = v.sd / rt(v.n); return { out: { se }, warn: [], steps: [`SE = ${g(v.sd)} / √${v.n} = ${g(se)}`] }; },
  method: ['SE = SD / √n'], notes: [], refs: ['ch6'] },

{ id: 'ci-sd', group: 'sd', name: 'Confidence interval to SD, one group', blurb: 'For one group’s mean with its CI.', kw: 'ci limits',
  opts: [LEVEL_IN, DIST], cols: [STUDY, C('lo', 'CI lower'), C('hi', 'CI upper'), N()], outs: [O('mean', 'Mean (midpoint)'), O('sd', 'SD'), O('se', 'SE')], ex: [['Cochrane example', 30, 34.2, 25], ['Trial B', 11.8, 13.1, 180]],
  calc(v, o) { chkN(v.n); need(v.hi > v.lo, 'Upper limit must be above the lower limit.'); const c = crit(o, v.n - 1), se = (v.hi - v.lo) / (2 * c), sd = se * rt(v.n), w = []; if (o.dist === 'z' && v.n < 60) w.push('For small samples the CI was probably based on the t distribution. Using z here overstates the SD.'); return { out: { mean: (v.lo + v.hi) / 2, sd, se }, warn: w, steps: [`Critical value: ${critName(o, v.n - 1)} = ${g(c)}`, `SE = (${g(v.hi)} − ${g(v.lo)}) / (2 × ${g(c)}) = ${g(se)}`, `SD = SE × √${v.n} = ${g(sd)}`] }; },
  method: ['SD = √n × (upper − lower) / (2 × critical value), using t with n − 1 df'], notes: ['The CI should be symmetric about the reported mean. If it is not, the analysis was probably done on a transformed scale and this conversion does not apply.'], refs: ['ch6'] },

{ id: 'ci-sd-two', group: 'sd', name: 'CI of a mean difference to SD', blurb: 'Recovers the common SD from a between-group comparison.', kw: 'two groups pooled',
  opts: [LEVEL_IN, DIST], cols: [STUDY, C('lo', 'CI lower'), C('hi', 'CI upper'), N('n1', 'n group 1'), N('n2', 'n group 2')], outs: [O('md', 'Mean difference'), O('sd', 'SD (both groups)'), O('se', 'SE of difference')], ex: [['Trial A', 1.05, 6.55, 25, 22], ['Trial B', -3.1, -0.4, 90, 94]],
  calc(v, o) { chkN(v.n1, 1, 'Each group size'); chkN(v.n2, 1, 'Each group size'); const df = v.n1 + v.n2 - 2; need(df >= 1, 'At least three participants are needed.'); need(v.hi > v.lo, 'Upper limit must be above the lower limit.'); const c = crit(o, df), se = (v.hi - v.lo) / (2 * c), sd = se / rt(1 / v.n1 + 1 / v.n2); return { out: { md: (v.lo + v.hi) / 2, sd, se }, warn: [], steps: [`Critical value: ${critName(o, df)} = ${g(c)}`, `SE = (${g(v.hi)} − ${g(v.lo)}) / (2 × ${g(c)}) = ${g(se)}`, `SD = SE / √(1/${v.n1} + 1/${v.n2}) = ${g(sd)}`] }; },
  method: ['SE = (upper − lower) / (2 × critical value), using t with n₁ + n₂ − 2 df', 'SD = SE / √(1/n₁ + 1/n₂)'], notes: ['The result is an average SD, to be entered for both groups. It is only right for an unadjusted comparison of two independent groups.'], refs: ['ch6'] },

{ id: 'p-sd', group: 'sd', name: 'P value to SD, two groups', blurb: 'From two means and the P value of an unpaired t test.', kw: 't test mean difference',
  cols: [STUDY, C('m1', 'Mean 1'), C('m2', 'Mean 2'), N('n1', 'n group 1'), N('n2', 'n group 2'), C('p', 'P (two-sided)', { p: true })], outs: [O('sd', 'SD (both groups)'), O('se', 'SE of difference'), O('t', 't')], ex: [['Cochrane example', 32.1, 28.3, 25, 22, 0.008], ['Trial B', 14.2, 15.9, 80, 77, 0.03]],
  calc(v) { chkN(v.n1, 1, 'Each group size'); chkN(v.n2, 1, 'Each group size'); chkP(v.p); const df = v.n1 + v.n2 - 2, md = v.m1 - v.m2; need(df >= 1, 'At least three participants are needed.'); need(md !== 0, 'The means are equal, so the P value carries no information about the SD.'); const t = S.tTwo(v.p, df), se = Math.abs(md) / t, sd = se / rt(1 / v.n1 + 1 / v.n2), w = []; if (v.p > 0.5) w.push('With a P value this large, rounding in the means or P changes the SD a great deal.'); return { out: { sd, se, t: Math.sign(md) * t }, warn: w, steps: [`t for P = ${g(v.p)} on ${df} df = ${g(t)}`, `SE = |${g(md)}| / ${g(t)} = ${g(se)}`, `SD = SE / √(1/${v.n1} + 1/${v.n2}) = ${g(sd)}`] }; },
  method: ['t = two-sided t quantile of P with n₁ + n₂ − 2 df', 'SD = |difference| / t / √(1/n₁ + 1/n₂)'], notes: ['Use the exact P value. If only a threshold such as P < 0.05 is given, the threshold gives a conservative (too large) SD.', 'Do not use P values from paired, adjusted or non-parametric tests.'], refs: ['ch6'] },

{ id: 'raw-data', group: 'sd', name: 'Individual patient data to mean and SD', blurb: 'Paste raw measurements and get full descriptive statistics.', kw: 'ipd raw descriptive median variance',
  cols: [{ ...STUDY, label: 'Group' }, { k: 'x', label: 'Measurements (separate with spaces, semicolons or new lines)', type: 'list' }],
  outs: [O('n', 'n', { fmt: 'int' }), O('mean', 'Mean'), O('sd', 'SD'), O('var', 'Variance'), O('se', 'SE'), O('sum', 'Sum'), O('l90', '90% CI lower'), O('u90', '90% CI upper'), O('l95', '95% CI lower'), O('u95', '95% CI upper'), O('l99', '99% CI lower'), O('u99', '99% CI upper'), O('min', 'Min'), O('q1', 'Q1'), O('med', 'Median'), O('q3', 'Q3'), O('max', 'Max')],
  ex: [['Intervention', '12.1 14.3 11.8 15.2 13.9 12.7 16.0 13.3'], ['Control', '10.2 11.5 9.8 12.4 10.9 11.1 12.0']],
  calc(v) { const x = v.x, n = x.length; need(n >= 2, 'Enter at least two measurements.'); const mean = S.sum(x) / n, vr = S.sum(x.map(e => sq(e - mean))) / (n - 1), sd = rt(vr), se = sd / rt(n), s = [...x].sort((a, b) => a - b), q = p => { const h = (n - 1) * p, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); }; const out = { n, mean, sd, var: vr, se, sum: S.sum(x), min: s[0], q1: q(.25), med: q(.5), q3: q(.75), max: s[n - 1] }; for (const l of [90, 95, 99]) { const h = S.tTwo(1 - l / 100, n - 1) * se; out['l' + l] = mean - h; out['u' + l] = mean + h; } return { out, warn: sd === 0 ? ['All values are identical, so the SD is 0.'] : [], steps: [`Mean = ${g(out.sum)} / ${n} = ${g(mean)}`, `Variance = Σ(x − mean)² / (${n} − 1) = ${g(vr)}`, `SD = ${g(sd)}; SE = SD / √${n} = ${g(se)}`, `CIs use t with ${n - 1} df`] }; },
  method: ['SD = √[Σ(x − mean)² / (n − 1)]', 'CI = mean ± t(n − 1) × SD/√n'], notes: ['Quartiles use linear interpolation, the default in R and in Excel’s QUARTILE.INC.'], refs: ['ch6'] },

{ id: 'lsm', group: 'sd', name: 'Least-squares mean to mean and SD, unadjusted', blurb: 'For a model mean without covariates.', kw: 'lsm emmeans',
  opts: [LEVEL], cols: [STUDY, C('m', 'LS mean'), C('se', 'SE'), N()], outs: [O('mean', 'Mean'), O('sd', 'SD'), O('var', 'Variance'), O('lo', 'CI lower'), O('hi', 'CI upper')], ex: [['Trial A', -1.42, 0.11, 156]],
  calc(v, o) { chkN(v.n); need(v.se > 0, 'SE must be greater than 0.'); const sd = v.se * rt(v.n), c = S.tTwo(1 - o.level / 100, v.n - 1); return { out: { mean: v.m, sd, var: sd * sd, lo: v.m - c * v.se, hi: v.m + c * v.se }, warn: [], steps: [`SD = ${g(v.se)} × √${v.n} = ${g(sd)}`, `CI = ${g(v.m)} ± ${g(c)} × ${g(v.se)} (t, ${v.n - 1} df)`] }; },
  method: ['Mean = LS mean; SD = SE × √n', 'CI = LS mean ± t(n − 1) × SE'], notes: ['Without covariates, an LS mean equals the ordinary group mean. If the model pooled its error across groups, the SD is the pooled SD.'], refs: ['ch6'] },

{ id: 'lsm-adjusted', group: 'sd', name: 'Least-squares mean to mean and SD, adjusted', blurb: 'For ANCOVA or mixed-model means with model df.', kw: 'lsm emmeans ancova mmrm covariate',
  opts: [LEVEL], cols: [STUDY, C('m', 'LS mean'), C('se', 'SE'), N(), C('df', 'Model df')], outs: [O('mean', 'Mean'), O('sd', 'SD (approx.)'), O('var', 'Variance'), O('t', 't'), O('p', 'P vs 0', P), O('lo', 'CI lower'), O('hi', 'CI upper')], ex: [['Trial A', -1.38, 0.12, 156, 303]],
  calc(v, o) { chkN(v.n); need(v.se > 0, 'SE must be greater than 0.'); need(v.df > 0, 'Model df must be greater than 0.'); const sd = v.se * rt(v.n), c = S.tTwo(1 - o.level / 100, v.df), t = v.m / v.se; return { out: { mean: v.m, sd, var: sd * sd, t, p: S.pT(t, v.df), lo: v.m - c * v.se, hi: v.m + c * v.se }, warn: ['This SD reflects variation left after covariate adjustment. It is usually smaller than the raw SD, which would inflate a standardised mean difference.'], steps: [`SD ≈ ${g(v.se)} × √${v.n} = ${g(sd)}`, `t = ${g(v.m)} / ${g(v.se)} = ${g(t)} on ${g(v.df)} df`, `CI = ${g(v.m)} ± ${g(c)} × ${g(v.se)}`] }; },
  method: ['SD ≈ SE × √n', 't = LS mean / SE; CI uses t with the model df'], notes: ['Where possible, pool the adjusted between-group difference and its SE by generic inverse variance instead of rebuilding group SDs.'], refs: ['ch6'] },

{ id: 'change-score', group: 'change', name: 'Change from baseline: mean and SD', blurb: 'From baseline and final values plus a correlation.', kw: 'pre post correlation',
  opts: [RDEF], cols: [STUDY, C('m1', 'Baseline mean'), C('s1', 'Baseline SD'), C('m2', 'Final mean'), C('s2', 'Final SD'), C('r', 'Correlation', { opt: true }), N('n', 'n', { opt: true })],
  outs: [O('mean', 'Mean change'), O('sd', 'SD of change'), O('se', 'SE'), O('s25', 'SD, r 0.25'), O('s50', 'SD, r 0.50'), O('s75', 'SD, r 0.75')], ex: [['Trial A', 8.4, 4, 6.1, 4.4, 0.8, 50], ['Trial B', 52, 11.2, 44.5, 12, '', 73]],
  calc(v, o) { need(v.s1 >= 0 && v.s2 >= 0, 'SD cannot be negative.'); const w = [], r = v.r ?? o.rdef; chkR(r); if (v.r === null) w.push(`No correlation given, so r = ${g(r)} was assumed. Report this and check the sensitivity columns.`); if (v.n !== null) chkN(v.n); const sd = changeSD(v.s1, v.s2, r), mean = v.m2 - v.m1, out = { mean, sd, se: v.n ? sd / rt(v.n) : NaN }; for (const q of [25, 50, 75]) out['s' + q] = changeSD(v.s1, v.s2, q / 100); return { out, warn: w, steps: [`Mean change = ${g(v.m2)} − ${g(v.m1)} = ${g(mean)}`, `SD = √(${g(v.s1)}² + ${g(v.s2)}² − 2 × ${g(r)} × ${g(v.s1)} × ${g(v.s2)}) = ${g(sd)}`] }; },
  method: ['Mean change = final − baseline', 'SD of change = √(SD₁² + SD₂² − 2r × SD₁ × SD₂)'], notes: ['Take r from a similar trial that reports all three SDs (use the correlation tool), and repeat the analysis with other values.', 'Means should come from the same participants at both times.'], refs: ['ch6'] },

{ id: 'final-score', group: 'change', name: 'Baseline and change to final mean and SD', blurb: 'Rebuilds the final score when only change is reported.', kw: 'post intervention endpoint',
  opts: [{ k: 'rt', label: 'The correlation is between', def: 'bf', choices: [['bf', 'baseline and final scores'], ['bc', 'baseline and change scores']] }, RDEF],
  cols: [STUDY, C('mb', 'Baseline mean'), C('sb', 'Baseline SD'), C('mc', 'Mean change'), C('sc', 'SD of change'), C('r', 'Correlation', { opt: true })],
  outs: [O('mean', 'Final mean'), O('sd', 'Final SD'), O('alt', 'Other valid SD'), O('s25', 'SD, r 0.25'), O('s50', 'SD, r 0.50'), O('s75', 'SD, r 0.75')], ex: [['Trial A', 8.4, 4, -2.3, 4.2, 0.5], ['Trial B', 52, 11.2, -7.5, 9.8, 0.7]],
  calc(v, o) {
    chkSD(v.sb, 'Baseline SD'); need(v.sc >= 0, 'SD of change cannot be negative.'); const w = [], r = v.r ?? o.rdef; chkR(r);
    if (v.r === null) w.push(`No correlation given, so r = ${g(r)} was assumed. Report this and check the sensitivity columns.`);
    const f = q => o.rt === 'bc' ? [changeSD(v.sb, v.sc, -q)] : finalRoots(v.sb, v.sc, q), a = f(r), mean = v.mb + v.mc;
    need(a.length, `No final SD is consistent with r = ${g(r)} and these SDs. The correlation must be at least ${g(rt(Math.max(0, 1 - sq(v.sc / v.sb))), 3)}.`);
    if (a.length > 1) w.push(`Two final SDs fit these inputs exactly: ${g(a[0], 4)} and ${g(a[1], 4)}. The one closer to the baseline SD is shown first. Check it against the paper before using it.`);
    const out = { mean, sd: a[0], alt: a[1] ?? NaN }; for (const q of [25, 50, 75]) out['s' + q] = f(q / 100)[0] ?? NaN;
    return { out, warn: w, steps: [`Final mean = ${g(v.mb)} + (${g(v.mc)}) = ${g(mean)}`, o.rt === 'bc' ? `Final SD = √(SDb² + SDc² + 2r × SDb × SDc) = ${g(a[0])}` : `Solve SDc² = SDb² + SDf² − 2r × SDb × SDf: SDf = ${g(r)} × ${g(v.sb)} ± √(${g(v.sc)}² − ${g(v.sb)}² × (1 − ${g(r)}²)) = ${a.map(x => g(x)).join(' or ')}`] };
  },
  method: ['Final mean = baseline mean + mean change', 'r between baseline and final: SDf = r × SDb ± √[SDc² − SDb²(1 − r²)]', 'r between baseline and change: SDf = √(SDb² + SDc² + 2r × SDb × SDc)'], notes: ['These two correlations are different quantities. Baseline-to-change is usually negative; baseline-to-final is usually positive.'], refs: ['ch6'] },

{ id: 'correlation', group: 'change', name: 'SDs to correlation coefficient', blurb: 'The baseline-to-final correlation hidden in three SDs.', kw: 'impute corr change sd cc',
  cols: [STUDY, C('s1', 'Baseline SD'), C('s2', 'Final SD'), C('sc', 'SD of change')], outs: [O('r', 'Correlation')], ex: [['Trial A', 6.4, 7.1, 4.5], ['Trial B', 7, 6.9, 4.2]],
  calc(v) { chkSD(v.s1, 'Baseline SD'); chkSD(v.s2, 'Final SD'); need(v.sc >= 0, 'SD of change cannot be negative.'); const r = (sq(v.s1) + sq(v.s2) - sq(v.sc)) / (2 * v.s1 * v.s2); need(Math.abs(r) <= 1 + 1e-12, `These SDs imply r = ${g(r, 4)}, which is impossible. Check for an SE reported as an SD, or a typing error.`); return { out: { r }, warn: r < 0 ? ['A negative correlation between baseline and final scores is unusual. Check the inputs.'] : r < 0.5 ? ['With r below 0.5, change scores are less precise than final scores.'] : [], steps: [`r = (${g(v.s1)}² + ${g(v.s2)}² − ${g(v.sc)}²) / (2 × ${g(v.s1)} × ${g(v.s2)}) = ${g(r)}`] }; },
  method: ['r = (SD₁² + SD₂² − SDchange²) / (2 × SD₁ × SD₂)'], notes: ['Calculate r separately for each arm. If the values are similar, average them before imputing another study’s SD of change.'], refs: ['ch6'] },

{ id: 'percent-change', group: 'change', name: 'Percentage change and absolute change', blurb: 'Converts in either direction using the baseline mean.', kw: 'percent relative points',
  opts: [{ k: 'dir', label: 'Direction', def: 'abs', choices: [['abs', 'Percentage to absolute'], ['pct', 'Absolute to percentage']] },
    { k: 'def', label: 'How the percentage is defined', def: 'ind', choices: [['ind', 'Average of each person’s % change'], ['grp', 'Change relative to the group’s baseline mean'], ['pp', 'Percentage points (outcome is itself a %)']] },
    { k: 'sdm', label: 'SD when averaging individual changes', def: 'fix', choices: [['fix', 'Treat the baseline as constant'], ['var', 'Include baseline spread (needs baseline SD)']], when: o => o.def === 'ind' && o.dir === 'abs' }],
  cols: [STUDY, C('b', 'Baseline mean'), C('sb', 'Baseline SD', { opt: true }), C('c', 'Mean change (reported)'), C('sc', 'SD of change (reported)', { opt: true })], outs: [O('mean', 'Converted change'), O('sd', 'Converted SD'), O('fin', 'Final mean'), O('flag', 'Status', { fmt: 'text' })], ex: [['Trial A', 142, 21, -18.5, 12, ''], ['Trial B', 3.6, 0.8, -31, 15, '']],
  calc(v, o) {
    need(v.b !== 0, 'Baseline mean cannot be 0.'); if (v.sc !== null) need(v.sc >= 0, 'SD cannot be negative.'); if (v.sb !== null) need(v.sb >= 0, 'Baseline SD cannot be negative.');
    const w = [], st = [], k = Math.abs(v.b) / 100; let mean, sd = NaN, abs, exact = o.def !== 'ind';
    if (v.b < 0) w.push('The baseline mean is negative, so a percentage change is hard to interpret. Check the sign.');
    const pp = o.def === 'pp';
    if (o.dir === 'abs') {
      mean = pp ? v.c : v.b * v.c / 100; abs = mean;
      st.push(pp ? 'A percentage-point change is already an absolute change on this outcome’s scale' : `Absolute change = ${g(v.b)} × ${g(v.c)} / 100 = ${g(mean)}`);
      if (v.sc !== null) {
        if (pp) sd = v.sc;
        else if (o.def === 'ind' && o.sdm === 'var') { need(v.sb !== null, 'Enter the baseline SD, or treat the baseline as constant.'); sd = rt(sq(v.b * v.sc) + sq(v.c * v.sb) + sq(v.sb * v.sc)) / 100; st.push(`SD = √[(B × SDp)² + (P × SDb)² + (SDb × SDp)²] / 100 = ${g(sd)}`); w.push('This SD assumes the % change is unrelated to the baseline value.'); }
        else { sd = k * v.sc; st.push(`SD = |${g(v.b)}| × ${g(v.sc)} / 100 = ${g(sd)}`); }
      }
    } else {
      mean = 100 * v.c / v.b; abs = v.c; st.push(`Relative change = 100 × ${g(v.c)} / ${g(v.b)} = ${g(mean)}%`);
      if (v.sc !== null) { sd = v.sc / k; st.push(`SD = 100 × ${g(v.sc)} / |${g(v.b)}| = ${g(sd)}`); }
      if (pp) w.push('The input was read as a percentage-point change and expressed relative to the baseline percentage.');
    }
    if (!exact) w.push('Approximate: the average of individual percentage changes is not the same as the percentage change of the averages.');
    return { out: { mean, sd, fin: v.b + abs, flag: exact ? 'Exact' : 'Approximate' }, warn: w, steps: st };
  },
  method: ['Absolute change = baseline mean × % change / 100', 'SD = |baseline mean| × SD of % change / 100, treating the baseline as constant', 'With baseline spread: SD² = B²SDp² + P²SDb² + SDb²SDp², for independent B and P'], notes: ['A fall in HbA1c from 8% to 7% is 1 percentage point, but a 12.5% relative change. Read the paper’s wording closely.'], refs: ['goodman', 'ch6'] },

{ id: 'combine-groups', group: 'combine', set: true, name: 'Combine independent groups', blurb: 'Merges two or more separate arms into one mean, SD and n.', kw: 'merge arms multiple groups pooled',
  cols: [STUDY, { k: 'part', label: 'Group', type: 'text', opt: true }, C('mean', 'Mean'), C('sd', 'SD'), N()], outs: [O('n', 'n', { fmt: 'int' }), O('mean', 'Mean'), O('sd', 'SD'), O('se', 'SE'), O('within', 'Within-group SD')],
  ex: [['Trial A', 'Low dose', 10, 2, 20], ['Trial A', 'High dose', 14, 3, 30], ['Trial B', '10 mg', 5.1, 1.9, 44], ['Trial B', '20 mg', 5.8, 2.2, 46], ['Trial B', '40 mg', 6.3, 2, 41]],
  calc(rows) { return { groups: byStudy(rows).map(([name, rs]) => { try { need(rs.length >= 2, 'Add at least two groups for this study.'); rs.forEach(x => { chkN(x.n, 1); need(x.sd >= 0, 'SD cannot be negative.'); }); const n = S.sum(rs.map(x => x.n)), mean = S.sum(rs.map(x => x.n * x.mean)) / n, ssw = S.sum(rs.map(x => (x.n - 1) * sq(x.sd))), ssb = S.sum(rs.map(x => x.n * sq(x.mean - mean))); const sd = rt((ssw + ssb) / (n - 1)); return { name, out: { n, mean, sd, se: sd / rt(n), within: n > rs.length ? rt(ssw / (n - rs.length)) : NaN }, warn: [], steps: [`n = ${rs.map(x => x.n).join(' + ')} = ${n}`, `Mean = Σ(n × mean) / n = ${g(mean)}`, `Within-group sum of squares = Σ(n − 1)SD² = ${g(ssw)}`, `Between-group sum of squares = Σn(mean − overall mean)² = ${g(ssb)}`, `SD = √[(${g(ssw)} + ${g(ssb)}) / (${n} − 1)] = ${g(sd)}`] }; } catch (e) { if (e instanceof Bad) return { name, error: e.message }; throw e; } }) }; },
  method: ['Mean = Σ(nᵢ × meanᵢ) / N', 'SD = √{[Σ(nᵢ − 1)SDᵢ² + Σnᵢ(meanᵢ − mean)²] / (N − 1)}'], notes: ['Gives exactly the SD you would get from the merged raw data, for any number of groups. Rows with the same study name are combined.', 'Groups must contain different people. The within-group SD is shown for reference only.'], refs: ['ch6'] },

{ id: 'combine-subscales', group: 'combine', set: true, name: 'Combine subscales into a total score', blurb: 'Adds subscales measured on the same people.', kw: 'same group composite sf-36 questionnaire',
  opts: [ROPT], cols: COMP_COLS('Subscale'), outs: COMP_OUT, ex: [['Trial A', 'Physical', 41.2, 9.8, 85], ['Trial A', 'Mental', 46.5, 10.4, 85]], calc: compositeTool(false),
  method: ['Mean = Σ meanᵢ', 'SD = √(ΣSDᵢ² + 2ΣΣ r × SDᵢ × SDⱼ)'], notes: ['Use only when the instrument’s total really is the plain sum of its subscales. Some scores, including the SF-36 physical and mental components, are not designed to be added.', 'One correlation is applied to every pair.'], refs: ['book', 'ch6'] },

{ id: 'average-sites', group: 'combine', set: true, name: 'Average several body sites per person', blurb: 'Left and right limbs, regions or quadrants on the same people.', kw: 'anatomical regions sides eyes limbs mean',
  opts: [ROPT], cols: COMP_COLS('Site'), outs: COMP_OUT, ex: [['Trial A', 'Left knee', 2.31, 0.42, 48], ['Trial A', 'Right knee', 2.27, 0.45, 48]], calc: compositeTool(true),
  method: ['Mean = Σ meanᵢ / k', 'SD = √(ΣSDᵢ² + 2ΣΣ r × SDᵢ × SDⱼ) / k'], notes: ['n stays the number of people, not the number of sites. Counting each site as a person would make the study look more precise than it is.'], refs: ['book', 'ch6'] },

{ id: 'means-smd', group: 'effect', name: 'Means and SDs to Cohen’s d, Hedges’ g and r', blurb: 'Standardised mean difference with its SE and CI.', kw: 'smd effect size cohen hedges',
  opts: [LEVEL], cols: [STUDY, C('m1', 'Mean 1'), C('s1', 'SD 1'), N('n1', 'n 1', { opt: true }), C('m2', 'Mean 2'), C('s2', 'SD 2'), N('n2', 'n 2', { opt: true })],
  outs: [O('d', 'Cohen’s d'), O('g', 'Hedges’ g'), O('seg', 'SE of g'), O('lo', 'g CI lower'), O('hi', 'g CI upper'), O('r', 'r'), O('sp', 'Pooled SD')], ex: [['Trial A', 103, 5.5, 50, 100, 4.5, 50], ['Trial B', 21.4, 6.2, 34, 25.1, 7, 31]],
  calc(v, o) { chkSD(v.s1, 'SD 1'); chkSD(v.s2, 'SD 2'); if (v.n1 === null || v.n2 === null) { const sp = rt((sq(v.s1) + sq(v.s2)) / 2), d = (v.m1 - v.m2) / sp; return { out: { d, g: NaN, seg: NaN, lo: NaN, hi: NaN, r: d / rt(d * d + 4), sp }, warn: ['Without both sample sizes, equal groups are assumed and no SE, CI or Hedges’ g can be given.'], steps: [`SD = √[(SD₁² + SD₂²)/2] = ${g(sp)}`, `d = ${g(v.m1 - v.m2)} / ${g(sp)} = ${g(d)}`] }; } chkN(v.n1, 2, 'Each group size'); chkN(v.n2, 2, 'Each group size'); const sp = rt(((v.n1 - 1) * sq(v.s1) + (v.n2 - 1) * sq(v.s2)) / (v.n1 + v.n2 - 2)), e = smd((v.m1 - v.m2) / sp, v.n1, v.n2), c = S.zTwo(1 - o.level / 100); return { out: { d: e.d, g: e.gg, seg: e.seg, lo: e.gg - c * e.seg, hi: e.gg + c * e.seg, r: e.r, sp }, warn: [], steps: [`Pooled SD = ${g(sp)}`, `d = (${g(v.m1)} − ${g(v.m2)}) / ${g(sp)} = ${g(e.d)}`, `Small-sample factor J = ${g(e.J)}; g = J × d = ${g(e.gg)}`, `Var(d) = (n₁ + n₂)/(n₁n₂) + d²/[2(n₁ + n₂)] = ${g(e.vd)}; SE(g) = J × √Var(d) = ${g(e.seg)}`] }; },
  method: ['d = (mean₁ − mean₂) / pooled SD', 'g = J × d, with J computed exactly from the gamma function', 'r = d / √[d² + (n₁ + n₂)²/(n₁n₂)]'], notes: ['Positive values mean group 1 has the higher mean. Flip the sign if a lower score is better.', 'Software packages use slightly different variance formulas for g, so the third decimal of the SE can differ from RevMan or metafor.'], refs: ['book', 'hedges', 'lakens'] },

{ id: 't-smd', group: 'effect', name: 't statistic to Cohen’s d, Hedges’ g and r', blurb: 'For independent or paired t tests.', kw: 'degrees of freedom dependent',
  opts: [{ k: 'des', label: 'Design', def: 'ind', choices: [['ind', 'Independent groups'], ['pair', 'Paired or pre-post']] }],
  cols: [STUDY, C('t', 't'), C('df', 'df'), N('n1', 'n 1', { opt: true, when: o => o.des === 'ind' }), N('n2', 'n 2', { opt: true, when: o => o.des === 'ind' }), C('r', 'Pre-post correlation', { opt: true, when: o => o.des === 'pair' })],
  outs: [O('d', 'Cohen’s d'), O('g', 'Hedges’ g'), O('r', 'r'), O('drm', 'd in raw-score units', { when: o => o.des === 'pair' })], ex: [['Trial A', 2.99, 98, 50, 50, ''], ['Trial B', -2.1, 41, '', '', '']],
  calc(v, o) { need(v.df > 0, 'df must be greater than 0.'); const w = [], r = v.t / rt(v.t * v.t + v.df), J = v.df > 1 ? S.hedgesJ(v.df) : NaN; let d, drm = NaN; const st = []; if (o.des === 'pair') { d = v.t / rt(v.df + 1); st.push(`n = df + 1 = ${g(v.df + 1)}; dz = ${g(v.t)} / √${g(v.df + 1)} = ${g(d)}`); if (v.r !== null) { chkR(v.r); drm = d * rt(2 * (1 - v.r)); st.push(`Raw-score units: dz × √[2(1 − r)] = ${g(drm)}`); } w.push('This d is standardised by the SD of the paired differences (dz). Do not pool it with d from independent groups. Enter the pre-post correlation to convert it.'); } else if (v.n1 !== null && v.n2 !== null) { chkN(v.n1, 1, 'Each group size'); chkN(v.n2, 1, 'Each group size'); if (Math.abs(v.n1 + v.n2 - 2 - v.df) > 1e-6) w.push(`df is not n₁ + n₂ − 2 (${v.n1 + v.n2 - 2}). If this was Welch’s test, d is approximate.`); d = v.t * rt(1 / v.n1 + 1 / v.n2); st.push(`d = ${g(v.t)} × √(1/${v.n1} + 1/${v.n2}) = ${g(d)}`); } else { d = 2 * v.t / rt(v.df + 2); st.push(`Equal groups assumed, N = df + 2 = ${g(v.df + 2)}; d = 2 × ${g(v.t)} / √${g(v.df + 2)} = ${g(d)}`); w.push('Group sizes not given, so equal groups were assumed. With unequal groups the true d is larger in size.'); } st.push(`g = J × d = ${g(J)} × ${g(d)} = ${g(J * d)}`, `r = t / √(t² + df) = ${g(r)}`); return { out: { d, g: J * d, r, drm }, warn: w, steps: st }; },
  method: ['Independent: d = t × √(1/n₁ + 1/n₂); with equal groups, d = 2t/√(df + 2)', 'Paired: dz = t/√n; in raw-score units, dz × √[2(1 − r)]', 'r = t / √(t² + df)'], notes: ['The shortcut 2t/√df, seen in some textbooks, gives a slightly larger value because it divides by df in place of N.'], refs: ['lakens', 'book', 'hedges'] },

{ id: 'or-smd', group: 'effect', name: 'Odds ratio to SMD', blurb: 'Puts binary and continuous results on one scale.', kw: 'cohen d chinn log odds',
  opts: [LEVEL_IN], cols: [STUDY, C('est', 'OR'), C('lo', 'CI lower', { opt: true }), C('hi', 'CI upper', { opt: true })], outs: [O('d', 'SMD (d)'), O('se', 'SE'), O('lo', 'CI lower'), O('hi', 'CI upper')], ex: [['Trial A', 2.5, 1.4, 4.46], ['Trial B', 0.62, '', '']],
  calc(v, o) { const k = rt(3) / Math.PI, has = v.lo !== null && v.hi !== null; let q = null, w = []; if (has) { q = ratioInput(v, o.level); w = q.w; } else need(v.est > 0, 'OR must be greater than 0.'); const d = k * Math.log(v.est); return { out: { d, se: has ? k * q.se : NaN, lo: has ? k * Math.log(v.lo) : NaN, hi: has ? k * Math.log(v.hi) : NaN }, warn: w, steps: [`ln(OR) = ${g(Math.log(v.est))}`, `d = ln(OR) × √3/π = ${g(Math.log(v.est))} × ${g(k)} = ${g(d)}`, ...(has ? [`SE = ${g(q.se)} × ${g(k)} = ${g(k * q.se)}`] : [])] }; },
  method: ['SMD = ln(OR) × √3/π', 'SE(SMD) = SE(ln OR) × √3/π'], notes: ['Assumes the binary outcome is a cut-point on an underlying continuous variable with a logistic distribution and equal spread in both groups.', 'Check that a positive value means the same direction of benefit in all your studies.'], refs: ['chinn', 'ch10'] },

{ id: 'or-rr', group: 'effect', name: 'Odds ratio to risk ratio', blurb: 'Exact, rare, common or bounded, depending on what you know.', kw: 'zhang yu vanderweele relative risk',
  opts: RISK_OPTS, cols: [STUDY, C('est', 'OR'), C('lo', 'CI lower', { opt: true }), C('hi', 'CI upper', { opt: true }), C('p0', 'Control risk (%)', { opt: true, when: o => o.how === 'exact' })], outs: RR_OUT, ex: [['Trial A', 2.5, 1.4, 4.46, 30], ['Trial B', 0.62, 0.41, 0.94, 18]], calc: toRR('OR'),
  method: ['Known risk: RR = OR / (1 − P₀ + P₀ × OR)', 'Rare outcome: RR ≈ OR', 'Common outcome: RR ≈ √OR', 'Known range: exact RR at both ends of the range, with their geometric midpoint'], notes: ['P₀ is the risk in the unexposed or control group.'], refs: ['zhang', 'mcnutt', 'vdw17', 'vdw20'] },

{ id: 'hr-rr', group: 'effect', name: 'Hazard ratio to risk ratio', blurb: 'Uses the control-group risk at the end of follow-up.', kw: 'vanderweele proportional hazards survival',
  opts: RISK_OPTS, cols: [STUDY, C('est', 'HR'), C('lo', 'CI lower', { opt: true }), C('hi', 'CI upper', { opt: true }), C('p0', 'Control risk (%)', { opt: true, when: o => o.how === 'exact' })], outs: RR_OUT, ex: [['Trial A', 0.72, 0.58, 0.89, 35], ['Trial B', 1.4, 1.1, 1.78, 12]], calc: toRR('HR'),
  method: ['Known risk: RR = [1 − (1 − P₀)^HR] / P₀', 'Rare outcome: RR ≈ HR', 'Common outcome: RR ≈ (1 − 0.5^√HR) / (1 − 0.5^√(1/HR))', 'Known range: exact RR at both ends of the range, with their geometric midpoint'], notes: ['All versions assume proportional hazards. The risk ratio depends on the length of follow-up; take P₀ at the time point you care about.'], refs: ['vdw20'] },

{ id: 'p-ci', group: 'effect', name: 'Ratio and P value to confidence interval', blurb: 'Rebuilds a missing CI for an RR, OR or HR.', kw: 'altman bland reconstruct',
  opts: [LEVEL], cols: [STUDY, C('est', 'RR, OR or HR'), C('p', 'P (two-sided)', { p: true })], outs: [O('lo', 'CI lower'), O('hi', 'CI upper'), O('log', 'ln(estimate)'), O('se', 'SE'), O('z', 'z')], ex: [['BMJ example', 0.3, 0.034], ['Trial B', 1.42, 0.012]],
  calc(v, o) { need(v.est > 0, 'The estimate must be greater than 0.'); need(v.est !== 1, 'With an estimate of exactly 1, the CI cannot be recovered from P.'); chkP(v.p); const l = Math.log(v.est), z = S.zTwo(v.p), se = Math.abs(l) / z, c = S.zTwo(1 - o.level / 100); return { out: { lo: Math.exp(l - c * se), hi: Math.exp(l + c * se), log: l, se, z: Math.sign(l) * z }, warn: v.p > 0.5 ? ['With a P value this large, rounding in the estimate or P changes the interval a great deal.'] : [], steps: [`ln(${g(v.est)}) = ${g(l)}`, `z for P = ${g(v.p)} is ${g(z)}`, `SE = |${g(l)}| / ${g(z)} = ${g(se)}`, `CI = exp(${g(l)} ± ${g(c)} × ${g(se)})`] }; },
  method: ['SE = |ln(estimate)| / z, where z is the normal quantile of P', 'CI = exp[ln(estimate) ± z × SE]'], notes: ['Uses the exact normal quantile. Altman and Bland’s published shortcut formula gives nearly the same answer.', 'Needs an exact P from a Wald-type or large-sample test. A bound such as P < 0.05 gives an interval that is too wide; P > 0.05 gives one that is too narrow.'], refs: ['altman', 'ch6'] },

{ id: 'log-se', group: 'effect', name: 'HR, RR or OR to log effect and SE', blurb: 'Prepares published ratios for generic inverse-variance pooling.', kw: 'ln natural log revman generic inverse variance',
  opts: [LEVEL_IN], cols: [STUDY, C('est', 'HR, RR or OR'), C('lo', 'CI lower'), C('hi', 'CI upper')], outs: [O('log', 'ln(effect)'), O('se', 'SE'), O('var', 'Variance'), O('z', 'z'), O('p', 'P', P)], ex: [['Trial A', 0.8, 0.65, 0.98], ['Trial B', 1.35, 1.02, 1.79]],
  calc(v, o) { const q = ratioInput(v, o.level); return { out: { log: q.l, se: q.se, var: sq(q.se), z: q.l / q.se, p: S.pZ(q.l / q.se) }, warn: q.w, steps: [`ln(${g(v.est)}) = ${g(q.l)}`, `SE = [ln(${g(v.hi)}) − ln(${g(v.lo)})] / (2 × ${g(q.c)}) = ${g(q.se)}`] }; },
  method: ['ln(effect) = natural log of the ratio', 'SE = [ln(upper) − ln(lower)] / (2 × z)'], notes: ['More decimal places in the published CI give a more accurate SE. Rounding matters most for ratios far below 1.'], refs: ['ch6'] },

{ id: 'odds-ratio', group: 'binary', name: 'Odds ratio from counts', blurb: 'With CI, z and P.', kw: 'unadjusted 2x2 events',
  opts: [LEVEL], cols: COUNTS, outs: RATIO_OUT('OR'), ex: [['Trial A', 15, 100, 30, 100], ['Trial B', 0, 48, 5, 50]],
  calc(v, o) { counts(v); let a = v.a, b = v.n1 - v.a, c = v.c, d = v.n2 - v.c; const w = []; need(!(a === 0 && c === 0) && !(b === 0 && d === 0), 'Neither group, or everyone in both groups, had the event. The study carries no information about an odds ratio.'); if (!a || !b || !c || !d) { [a, b, c, d] = [a, b, c, d].map(x => x + 0.5); w.push('A cell is zero, so 0.5 was added to all four cells. For rare events, consider Peto or Mantel-Haenszel methods in your meta-analysis.'); } const l = Math.log(a * d / (b * c)), se = rt(1 / a + 1 / b + 1 / c + 1 / d); return { out: ratioResult(l, se, o.level), warn: w, steps: [`OR = (${a} × ${d}) / (${b} × ${c}) = ${g(Math.exp(l))}`, `SE of ln(OR) = √(1/${a} + 1/${b} + 1/${c} + 1/${d}) = ${g(se)}`] }; },
  method: ['OR = ad / bc', 'SE ln(OR) = √(1/a + 1/b + 1/c + 1/d)', 'CI = exp[ln(OR) ± z × SE]'], notes: ['Group 1 is the numerator, usually the intervention.', 'If any cell is zero, 0.5 is added to all four.'], refs: ['ch6', 'ch10'] },

{ id: 'risk-ratio', group: 'binary', name: 'Risk ratio from counts', blurb: 'With CI, z and P.', kw: 'relative risk unadjusted 2x2 events',
  opts: [LEVEL], cols: COUNTS, outs: RATIO_OUT('RR'), ex: [['Trial A', 15, 100, 30, 100], ['Trial B', 0, 48, 5, 50]],
  calc(v, o) { counts(v); let { a, n1, c, n2 } = v; const w = []; need(!(a === 0 && c === 0), 'Neither group had an event. The study carries no information about a risk ratio.'); need(!(a === n1 && c === n2), 'Everyone in both groups had the event, so no standard error can be calculated.'); if (!a || !c) { a += 0.5; c += 0.5; n1 += 1; n2 += 1; w.push('One group had no events, so 0.5 was added to all four cells. For rare events, consider Peto or Mantel-Haenszel methods in your meta-analysis.'); } const l = Math.log(a / n1 / (c / n2)), se = rt(1 / a - 1 / n1 + 1 / c - 1 / n2); return { out: ratioResult(l, se, o.level), warn: w, steps: [`Risks: ${g(a / n1)} and ${g(c / n2)}; RR = ${g(Math.exp(l))}`, `SE of ln(RR) = √(1/${a} − 1/${n1} + 1/${c} − 1/${n2}) = ${g(se)}`] }; },
  method: ['RR = (a/n₁) / (c/n₂)', 'SE ln(RR) = √(1/a − 1/n₁ + 1/c − 1/n₂)', 'CI = exp[ln(RR) ± z × SE]'], notes: ['Group 1 is the numerator, usually the intervention.', 'If either group has no events, 0.5 is added to all four cells (1 to each total).'], refs: ['ch6', 'ch10'] },

{ id: 'risk-difference', group: 'binary', name: 'Risk difference from counts', blurb: 'With Wald and Newcombe CIs, z, P and NNT.', kw: 'absolute risk reduction number needed to treat unadjusted',
  opts: [LEVEL], cols: COUNTS, outs: [O('rd', 'RD'), O('lo', 'CI lower'), O('hi', 'CI upper'), O('se', 'SE'), O('z', 'z'), O('p', 'P', P), O('nl', 'Newcombe lower'), O('nh', 'Newcombe upper'), O('nnt', '1/|RD| (NNT)', { dp: 1 })], ex: [['Trial A', 15, 100, 30, 100], ['Trial B', 0, 48, 5, 50]],
  calc(v, o) { counts(v); const p1 = v.a / v.n1, p2 = v.c / v.n2, rd = p1 - p2, se = rt(p1 * (1 - p1) / v.n1 + p2 * (1 - p2) / v.n2), c = S.zTwo(1 - o.level / 100), [l1, u1] = wilson(v.a, v.n1, c), [l2, u2] = wilson(v.c, v.n2, c), w = [], ok = se > 0; if (!ok) w.push('Both risks are 0% or 100%, so the usual SE is 0 and cannot be used for weighting. Use the Newcombe interval.'); else if ([v.a, v.n1 - v.a, v.c, v.n2 - v.c].some(x => x < 5)) w.push('Some cells are below 5. The Newcombe interval is more dependable than the usual one here.'); return { out: { rd, lo: ok ? rd - c * se : NaN, hi: ok ? rd + c * se : NaN, se, z: ok ? rd / se : NaN, p: ok ? S.pZ(rd / se) : NaN, nl: rd - rt(sq(p1 - l1) + sq(u2 - p2)), nh: rd + rt(sq(u1 - p1) + sq(p2 - l2)), nnt: rd ? 1 / Math.abs(rd) : NaN }, warn: w, steps: [`RD = ${g(p1)} − ${g(p2)} = ${g(rd)}`, `SE = √[p₁(1 − p₁)/n₁ + p₂(1 − p₂)/n₂] = ${g(se)}`] }; },
  method: ['RD = a/n₁ − c/n₂', 'SE = √[p₁(1 − p₁)/n₁ + p₂(1 − p₂)/n₂]', 'Newcombe CI combines the Wilson intervals of the two risks'], notes: ['No zero-cell correction is needed for a risk difference.', 'z and P use the same unpooled SE as the CI, so they always agree with it.'], refs: ['ch6', 'newcombe'] },

{ id: 'confusion', group: 'diag', name: 'Rebuild TP, FN, TN and FP', blurb: 'From sensitivity, specificity and a prevalence, PPV or group sizes.', kw: 'true positive false negative diagnostic 2x2',
  opts: [{ k: 'by', label: 'I also know', def: 'prev', choices: [['prev', 'Total n and prevalence'], ['ppv', 'Total n and PPV'], ['n', 'Numbers with and without disease']] }],
  cols: [STUDY, C('se', 'Sensitivity (%)'), C('sp', 'Specificity (%)'), N('n', 'Total n', { when: o => o.by !== 'n' }), C('prev', 'Prevalence (%)', { when: o => o.by === 'prev' }), C('ppv', 'PPV (%)', { when: o => o.by === 'ppv' }), N('d', 'With disease', { when: o => o.by === 'n' }), N('h', 'Without disease', { when: o => o.by === 'n' })],
  outs: [O('tp', 'TP', { fmt: 'int' }), O('fn', 'FN', { fmt: 'int' }), O('tn', 'TN', { fmt: 'int' }), O('fp', 'FP', { fmt: 'int' }), O('sens', 'Sensitivity check (%)', { dp: 2 }), O('spec', 'Specificity check (%)', { dp: 2 }), O('pv', 'PPV (%)', { dp: 2 }), O('nv', 'NPV (%)', { dp: 2 })], ex: [['Study A', 88, 92.5, 240, 35, 86.3, 84, 156], ['Study B', 71.4, 80, 180, 23.3, 52.1, 42, 138]],
  calc(v, o) {
    pct(v.se, 'Sensitivity'); pct(v.sp, 'Specificity'); const s = v.se / 100, c = v.sp / 100, w = [], st = []; let D, H;
    if (o.by === 'n') { chkN(v.d, 1, 'Number with disease'); chkN(v.h, 1, 'Number without disease'); D = v.d; H = v.h; }
    else { chkN(v.n); let p; if (o.by === 'prev') { pct(v.prev, 'Prevalence'); p = v.prev / 100; } else { pct(v.ppv, 'PPV'); const q = v.ppv / 100, den = q * (1 - c) + s * (1 - q); need(den > 0, 'Prevalence cannot be worked out when specificity and PPV are both 100%.'); p = q * (1 - c) / den; st.push(`Prevalence = PPV(1 − spec) / [PPV(1 − spec) + sens(1 − PPV)] = ${g(100 * p, 4)}%`); } D = Math.round(v.n * p); H = v.n - D; need(D > 0 && H > 0, 'These inputs leave nobody with, or nobody without, the disease.'); st.push(`With disease = ${v.n} × ${g(p)} ≈ ${D}; without = ${H}`); }
    const tp = Math.round(s * D), fn = D - tp, tn = Math.round(c * H), fp = H - tn, S1 = 100 * tp / D, S2 = 100 * tn / H;
    st.push(`TP = ${g(s)} × ${D} = ${g(s * D)} ≈ ${tp}; FN = ${fn}`, `TN = ${g(c)} × ${H} = ${g(c * H)} ≈ ${tn}; FP = ${fp}`);
    if (Math.abs(S1 - v.se) > 0.5 || Math.abs(S2 - v.sp) > 0.5) w.push('No whole-number table reproduces the reported sensitivity and specificity to within half a percentage point. Check the group sizes.');
    if (o.by === 'ppv') { w.push('Prevalence worked out from PPV is sensitive to rounding, especially when specificity is high. Use reported group sizes if you can.'); if (tp + fp > 0 && Math.abs(100 * tp / (tp + fp) - v.ppv) > 1) w.push('The rebuilt table’s PPV differs from the reported one by more than one point.'); }
    return { out: { tp, fn, tn, fp, sens: S1, spec: S2, pv: tp + fp ? 100 * tp / (tp + fp) : NaN, nv: tn + fn ? 100 * tn / (tn + fn) : NaN }, warn: w, steps: st };
  },
  method: ['With disease D = n × prevalence; without disease H = n − D', 'TP = sensitivity × D; FN = D − TP', 'TN = specificity × H; FP = H − TN'], notes: ['Counts are rounded to whole people and always add up to n. The check columns recalculate accuracy from the rounded table.'], refs: ['dta'] },

{ id: 'auc-se', group: 'diag', name: 'Standard error of an AUC', blurb: 'Hanley and McNeil’s method.', kw: 'roc area under curve c statistic',
  opts: [LEVEL], cols: [STUDY, C('auc', 'AUC (0 to 1)'), N('d', 'With disease'), N('h', 'Without disease')], outs: [O('se', 'SE'), O('var', 'Variance'), O('lo', 'CI lower'), O('hi', 'CI upper'), O('ll', 'Logit CI lower'), O('lh', 'Logit CI upper')], ex: [['Study A', 0.893, 51, 58], ['Study B', 0.74, 120, 340]],
  calc(v, o) { need(v.auc >= 0 && v.auc <= 1, 'AUC must be between 0 and 1.'); chkN(v.d, 1, 'Number with disease'); chkN(v.h, 1, 'Number without disease'); need(v.auc > 0 && v.auc < 1, 'At an AUC of exactly 0 or 1 this formula gives an SE of 0, which cannot be used for weighting.'); const A = v.auc, q1 = A / (2 - A), q2 = 2 * A * A / (1 + A), vr = (A * (1 - A) + (v.d - 1) * (q1 - A * A) + (v.h - 1) * (q2 - A * A)) / (v.d * v.h), se = rt(vr), c = S.zTwo(1 - o.level / 100), L = Math.log(A / (1 - A)), sl = se / (A * (1 - A)), ex = x => 1 / (1 + Math.exp(-x)), w = []; if (A < 0.5) w.push('An AUC below 0.5 usually means the test direction was reversed.'); if (A - c * se < 0 || A + c * se > 1) w.push('The usual CI ran past 0 or 1 and was cut off there. The logit interval is the better choice.'); return { out: { se, var: vr, lo: Math.max(0, A - c * se), hi: Math.min(1, A + c * se), ll: ex(L - c * sl), lh: ex(L + c * sl) }, warn: w, steps: [`Q1 = AUC/(2 − AUC) = ${g(q1)}; Q2 = 2AUC²/(1 + AUC) = ${g(q2)}`, `Variance = [AUC(1 − AUC) + (${v.d} − 1)(Q1 − AUC²) + (${v.h} − 1)(Q2 − AUC²)] / (${v.d} × ${v.h}) = ${g(vr)}`, `SE = ${g(se)}`] }; },
  method: ['Q1 = A/(2 − A); Q2 = 2A²/(1 + A)', 'SE = √{[A(1 − A) + (nD − 1)(Q1 − A²) + (nH − 1)(Q2 − A²)] / (nD × nH)}'], notes: ['An approximation based on exponential score distributions. If the paper reports a DeLong SE or CI, use that.'], refs: ['hanley'] },

{ id: 'auc-point', group: 'diag', name: 'Approximate AUC from one 2×2 table', blurb: 'A single-threshold estimate, not a true ROC area.', kw: 'confusion matrix trapezoid sensitivity specificity',
  cols: [STUDY, C('tp', 'TP'), C('fn', 'FN'), C('fp', 'FP'), C('tn', 'TN')], outs: [O('auc', 'AUC (approx.)'), O('sens', 'Sensitivity (%)', { dp: 2 }), O('spec', 'Specificity (%)', { dp: 2 }), O('acc', 'Accuracy (%)', { dp: 2 }), O('j', 'Youden’s J')], ex: [['Study A', 74, 10, 12, 144], ['Study B', 30, 12, 28, 110]],
  calc(v) { for (const k of ['tp', 'fn', 'fp', 'tn']) need(Number.isInteger(v[k]) && v[k] >= 0, 'Counts must be whole numbers, 0 or more.'); const D = v.tp + v.fn, H = v.fp + v.tn; need(D > 0 && H > 0, 'There must be at least one person with and one without the disease.'); const s = v.tp / D, c = v.tn / H; return { out: { auc: (s + c) / 2, sens: 100 * s, spec: 100 * c, acc: 100 * (v.tp + v.tn) / (D + H), j: s + c - 1 }, warn: ['This joins one point to the corners of the ROC plot with straight lines. It usually understates the area under a full curve, so do not pool it with reported AUCs.'], steps: [`Sensitivity = ${v.tp}/${D} = ${g(s)}; specificity = ${v.tn}/${H} = ${g(c)}`, `AUC ≈ (sensitivity + specificity) / 2 = ${g((s + c) / 2)}`] }; },
  method: ['AUC ≈ (sensitivity + specificity) / 2'], notes: ['For diagnostic meta-analysis, a bivariate or HSROC model of the 2×2 tables is preferred over pooling AUCs like this.'], refs: ['cantor', 'dta'] },

{ id: 'combine-arms', group: 'pool', set: true, meta: true, name: 'Combine arms of one study', blurb: 'Pools independent arms into a single log effect and SE.', kw: 'multiple arms inverse variance forest plot subgroup',
  opts: META_OPTS('fixed', 'wald'), cols: META_COLS, outs: META_OUT, ex: [['Women', 0.78, 0.61, 1.0, ''], ['Men', 0.69, 0.55, 0.87, '']], calc: (r, o) => meta(r, o, 2),
  method: ['Weight = 1/SE²; combined ln(effect) = Σ(weight × ln effect) / Σ(weight)', 'SE = 1/√Σ(weight)'], notes: ['The arms must be independent, for example men and women. Two doses compared with the same control group are not: their results are correlated and this method would give an SE that is too small. Merge those arms’ raw counts or means instead.', '“Analysis scale” and SE are the ln(effect) and SE to enter in your main meta-analysis.'], refs: ['ch6', 'ch10', 'book'] },

{ id: 'meta-analysis', group: 'pool', set: true, meta: true, name: 'Meta-analysis with forest plot', blurb: 'Generic inverse variance, fixed or random effects.', kw: 'pool heterogeneity i2 tau reml dersimonian hartung knapp prediction interval rate',
  opts: META_OPTS('random', 'hk'), cols: META_COLS, outs: META_OUT, ex: bcgRows, exNote: 'Example: 13 trials of BCG vaccine against tuberculosis (Colditz 1994).', exOpts: { left: 'Favours vaccine', right: 'Favours no vaccine' }, calc: (r, o) => meta(r, o, 2),
  method: ['Fixed effect: weight = 1/SE²', 'Random effects: weight = 1/(SE² + τ²)', 'I² = τ² / (τ² + typical within-study variance); for fixed effect, (Q − df)/Q', 'Prediction interval = summary ± t(k − 1) × √(τ² + SE²)'], notes: ['Choose the model before seeing the results, based on whether the studies plausibly share one true effect.', 'Results have been checked against published metafor output and 40-digit arithmetic. Older software may use k − 2 df for the prediction interval.'], refs: ['ch10', 'reml', 'dl', 'pm', 'hk', 'inthout', 'ht', 'bcg'] },
];

/* ---------- parsing and running ---------- */
function parseNum(s, allowLt) {
  s = String(s ?? '').trim().replace(/[−–]/g, '-').replace(/·/g, '.');
  if (s === '') return { v: null };
  let lt = false;
  if (allowLt && /^p?\s*[<≤]/i.test(s)) { lt = true; s = s.replace(/^p?\s*[<≤]\s*=?\s*/i, ''); }
  else if (allowLt) s = s.replace(/^p\s*=\s*/i, '');
  if (/^[+-]?\d+,\d+$/.test(s)) return { err: 'Use a point for decimals and no thousands separators.' };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return { err: `“${s}” is not a number.` };
  const v = Number(s);
  return isFinite(v) ? { v, lt } : { err: 'That number is too large.' };
}
const defaults = t => Object.fromEntries((t.opts || []).map(o => [o.k, o.def]));
const colsOf = (t, o) => t.cols.filter(c => !c.when || c.when(o));
const outsOf = (t, o) => t.outs.filter(c => !c.when || c.when(o));

function parseOpts(t, raw) {
  const o = { ...defaults(t), ...raw };
  for (const d of t.opts || []) {
    if (d.when && !d.when(o)) { if (d.type === 'num') o[d.k] = d.def; continue; }
    if (d.type === 'num') {
      const r = parseNum(o[d.k]);
      need(!r.err && r.v !== null && r.v >= d.min && r.v <= d.max, `${d.label}: enter a number from ${d.min} to ${d.max}.`);
      o[d.k] = r.v;
    }
  }
  return o;
}
/* Returns {state: 'empty' | 'partial' | 'bad' | 'ok', v, msg, warn} */
function parseRow(t, cols, cells) {
  const v = {}, warn = [];
  let any = false, missing = [];
  for (const c of t.cols) v[c.k] = c.type === 'text' ? '' : null;
  for (const c of cols) {
    const s = String(cells[c.k] ?? '').trim();
    if (c.type === 'text') { v[c.k] = s; continue; }
    if (s) any = true;
    if (c.type === 'list') {
      const parts = s.split(/[\s;]+/).filter(Boolean), xs = parts.map(x => parseNum(x)), bad = xs.find(x => x.err);
      if (bad) return { state: 'bad', msg: bad.err };
      v[c.k] = xs.map(x => x.v);
      if (!parts.length) missing.push(c.label);
      continue;
    }
    const r = parseNum(s, c.p);
    if (r.err) return { state: 'bad', msg: `${c.label}: ${r.err}` };
    if (r.lt) warn.push('P was given as an upper bound. The bound itself was used, so the resulting SD or CI is probably too large.');
    v[c.k] = r.v;
    if (r.v === null && !c.opt) missing.push(c.label);
  }
  if (!any) return { state: 'empty' };
  if (missing.length) return { state: 'partial', msg: `Still needed: ${missing.join(', ')}.` };
  return { state: 'ok', v, warn };
}
/* Runs a whole sheet. rows: array of {colKey: string} */
function run(t, rows, rawOpts) {
  let o;
  try { o = parseOpts(t, rawOpts); } catch (e) { if (e instanceof Bad) return { error: e.message, rows: [] }; throw e; }
  const cols = colsOf(t, o), parsed = rows.map(r => parseRow(t, cols, r));
  if (!t.set) {
    return { o, rows: parsed.map(p => {
      if (p.state !== 'ok') return p;
      try {
        const r = t.calc(p.v, o);
        return { state: 'ok', ...r, warn: [...p.warn, ...r.warn] };
      } catch (e) { if (e instanceof Bad) return { state: 'bad', msg: e.message }; throw e; }
    }) };
  }
  const good = parsed.filter(p => p.state === 'ok').map(p => p.v);
  const res = { o, rows: parsed };
  if (parsed.some(p => p.state === 'bad' || p.state === 'partial')) res.hold = 'Some rows are incomplete or invalid. Fix or clear them to see a result.';
  else if (good.length) {
    try { res.set = t.calc(good, o); } catch (e) { if (e instanceof Bad) res.hold = e.message; else throw e; }
  }
  return res;
}
const exampleRows = t => t.ex.map(r => Object.fromEntries(t.cols.map((c, i) => [c.k, String(r[i] ?? '')])));

const api = { TOOLS, GROUPS, REFS: R, run, parseNum, defaults, colsOf, outsOf, exampleRows, fmt: g, BCG };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.Tools = api;
})(typeof window !== 'undefined' ? window : globalThis);
