/* Checks the review workspace's own data path: a review saved to a file and opened again
   (JSON, with every number as typed text), tidied, and converted back to numbers for the
   analysis, must give exactly the results review.js gives for the original outcome, which
   tests/review-check.js compares with RevMan 5.4.1. Also checks the cell rules and that the
   example matches the BCG data used elsewhere on the site. Run: node tests/workspace-check.js */
'use strict';
require('../engine.js');
const R = require('../review.js'), W = require('../workspace.js'), { BCG } = require('../tools.js');
const ref = require('./ref-review.json');
let checks = 0, fails = 0; const bad = [];
const ok = (cond, what) => { checks++; if (!cond) { fails++; if (bad.length < 40) bad.push(what); } };
const same = (a, b, what) => ok(Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)) || (a === undefined && b === undefined), `${what}: got ${a}, expected ${b}`);
const KEYS = ['y', 'se', 'est', 'lo', 'hi', 'ciLo', 'ciHi', 'q', 'df', 'pq', 'i2', 'tau2', 'z', 'p', 'k'];
function compare(a, b, tag) {
  if (!a || !b) return ok(!a === !b, `${tag}: result ${a ? 'present' : 'missing'}, expected ${b ? 'present' : 'missing'}`);
  for (const k of KEYS) if (k in b) same(a[k], b[k], `${tag} ${k}`);
}

/* 1. every RevMan test analysis, through save, open, tidy and the analysis input */
for (const { outcome } of ref) {
  const text = JSON.stringify({ format: 'evidence-bench-review', version: 1, doc: { title: 'T', comparisons: [{ name: 'C', outcomes: [outcome] }] } });
  const doc = W.tidy(JSON.parse(text).doc), o = doc.comparisons[0].outcomes[0];
  ok(!!o, `${outcome.name}: outcome lost when opened`);
  if (!o) continue;
  const want = R.analyse(outcome), got = R.analyse(W.prep(o)), tag = outcome.name;
  same(got.totals, want.totals, `${tag} totals mode`); same(got.studies, want.studies, `${tag} studies`);
  for (const k of ['events1', 'events2', 'total1', 'total2']) same(got[k], want[k], `${tag} ${k}`);
  compare(got.total, want.total, `${tag} total`);
  compare(got.test, want.test, `${tag} subgroup test`);
  same(got.groups.length, want.groups.length, `${tag} number of subgroups`);
  want.groups.forEach((g, gi) => {
    const h = got.groups[gi]; if (!h) return;
    compare(h.res, g.res, `${tag} subgroup ${gi + 1}`); same(h.weight, g.weight, `${tag} subgroup ${gi + 1} weight`);
    g.rows.forEach((x, ri) => {
      const y = h.rows[ri]; if (!y) return ok(false, `${tag} row ${ri + 1} lost`);
      same(y.estimable, x.estimable, `${tag} row ${ri + 1} estimable`); same(y.included, x.included, `${tag} row ${ri + 1} included`);
      same(y.weight, x.weight, `${tag} row ${ri + 1} weight`); compare(y, x, `${tag} row ${ri + 1}`);
    });
  });
  same(R.describe(W.prep(o)).short, R.describe(outcome).short, `${tag} method label`);
}

/* 2. cell rules */
const P = (k, v, extra = {}) => W.problem({ [k]: v, ...extra }, k);
ok(P('e1', '') === '' && P('e1', '12') === '' && P('m1', '-3.5') === '' && P('m1', '−3.5') === '' && P('est', '1e-3') === '', 'valid cells flagged');
ok(P('e1', '2.5') !== '', 'fractional events allowed');
ok(P('n1', '0') !== '', 'zero total allowed');
ok(P('e1', '-1') !== '', 'negative events allowed');
ok(P('sd1', '-2') !== '' && P('se', '-0.1') !== '' && P('v', '-1') !== '', 'negative SD, SE or variance allowed');
ok(P('e1', '12', { n1: '10' }) !== '', 'more events than participants allowed');
ok(P('m1', '1,5') !== '' && P('m1', 'abc') !== '', 'text accepted as a number');
ok(P('sd1', '0') === '' && P('se', '0') === '', 'zero SD or SE refused (RevMan accepts it and reports not estimable)');
const p = W.prep({ type: 'DICH', measure: 'RR', method: 'MH', rows: [{ study: 'A 2001', e1: '2.5', n1: '10', e2: '1', n2: '10', include: true }] });
ok(p.rows[0].e1 === '' && p.rows[0].year === '2001', 'a cell with a problem is not passed to the analysis');
ok(!R.analyse(p).groups[0].rows[0].estimable, 'a study with a problem cell is estimable');

/* 3. the example uses the site's BCG data */
const ex = W.example().comparisons[0].outcomes[0].subgroups.flatMap(g => g.rows);
same(ex.length, BCG.length, 'example trial count');
for (const b of BCG) {
  const r = ex.find(x => x.study === b[0]);
  ok(r && [r.e1, r.n1, r.e2, r.n2].map(Number).join() === b.slice(1, 5).join(), `example row ${b[0]} differs from tools.js`);
}

console.log(`${checks} checks of the workspace's data path, over ${ref.length} RevMan test analyses: ${checks - fails} passed, ${fails} failed.`);
if (fails) { console.log(bad.join('\n')); process.exitCode = 1; }
