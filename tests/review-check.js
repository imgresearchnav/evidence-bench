/* Compares review.js with numbers saved by Review Manager 5.4.1 itself.
   tests/ref-review.json holds our own test analyses (every data type, method,
   model, zero cells, subgroups, CI levels, swapped events) together with the
   results RevMan calculated and stored for them. The last 11 analyses were written by the
   site's "Save for RevMan" and opened in RevMan (awkward names, empty cells saved as 0,
   a study entered twice, a study in two subgroups). Run: node tests/review-check.js
   (or give another reference file: node tests/review-check.js other.json) */
'use strict';
const path = require('path');
const R = require('../review.js');
const ref = require(process.argv[2] ? require('path').resolve(process.argv[2]) : './ref-review.json');

/* RevMan's P values come from an approximate chi-square/normal routine that agrees with
   exact values (engine.js, checked to 40 digits by tests/run.js) to about 6 significant
   digits, far beyond the 2-5 decimals shown. So P values are compared to 1e-6. */
const PTOL = 1e-6;
let checks = 0, fails = 0;
const bad = [];
function same(got, want, what, tol = 1e-9) {
  checks++;
  const ok = (Number.isNaN(want) && Number.isNaN(got)) ||
    Math.abs(got - want) <= tol * Math.max(1, Math.abs(want));
  if (!ok) { fails++; if (bad.length < 40) bad.push(`${what}: got ${got}, RevMan ${want}`); }
}
function flag(got, want, what) { checks++; if (got !== want) { fails++; if (bad.length < 40) bad.push(`${what}: got ${got}, RevMan ${want}`); } }

for (const { outcome: o, revman } of ref) {
  const r = R.analyse(o);
  const t = revman.total, tag = o.name;
  /* overall */
  if (o.totals !== 'NO' && r.total) {
    same(r.total.est, t.EFFECT_SIZE, `${tag} total effect`);
    same(r.total.ciLo, t.CI_START, `${tag} total CI low`);
    same(r.total.ciHi, t.CI_END, `${tag} total CI high`);
    same(r.total.q, t.CHI2, `${tag} Chi²`);
    same(r.total.df, t.DF, `${tag} df`);
    if (t.DF > 0) same(r.total.pq, t.P_CHI2, `${tag} P Chi²`, PTOL);
    /* one study: no heterogeneity (RevMan and this site show "Not applicable"); the I² RevMan
       stores then comes from rounding (0 or 100), so it is not compared */
    if (t.DF > 0) same(r.total.i2, t.I2, `${tag} I²`);
    same(r.total.tau2, t.TAU2, `${tag} Tau²`);
    same(r.total.z, t.Z, `${tag} Z`);
    same(r.total.p, t.P_Z, `${tag} P Z`, PTOL);
  }
  same(r.studies, t.STUDIES, `${tag} studies`);
  same(r.total1, t.TOTAL_1, `${tag} total 1`); same(r.total2, t.TOTAL_2, `${tag} total 2`);
  if (t.EVENTS_1 !== undefined && o.type === 'DICH') { same(r.events1, t.EVENTS_1, `${tag} events 1`); same(r.events2, t.EVENTS_2, `${tag} events 2`); }
  /* subgroup differences */
  if (r.test) {
    same(r.test.q, t.Q, `${tag} subgroup Chi²`);
    if (r.test.df > 0) same(r.test.p, t.P_Q, `${tag} subgroup P`, PTOL);
    same(r.test.i2, t.I2_Q, `${tag} subgroup I²`);
  }
  /* subgroups and studies */
  revman.groups.forEach((g, gi) => {
    const mine = r.groups[gi];
    if (o.subgroups) {
      const gt = `${tag} / ${o.subgroups[gi].name}`;
      if (g.ESTIMABLE === 'YES') {
        same(mine.res.est, g.EFFECT_SIZE, `${gt} effect`);
        same(mine.res.ciLo, g.CI_START, `${gt} CI low`); same(mine.res.ciHi, g.CI_END, `${gt} CI high`);
        same(mine.res.q, g.CHI2, `${gt} Chi²`); if (g.DF > 0) same(mine.res.i2, g.I2, `${gt} I²`); same(mine.res.tau2, g.TAU2, `${gt} Tau²`);
        same(mine.res.z, g.Z, `${gt} Z`); same(mine.res.p, g.P_Z, `${gt} P`, PTOL);
        same(mine.weight, g.WEIGHT, `${gt} weight`);
      }
      same(mine.studies, g.STUDIES, `${gt} studies`);
    }
    g.rows.forEach((s, si) => {
      const x = mine.rows[si], st = `${tag} / ${x.name}`;
      flag(x.estimable && x.included ? 'YES' : 'NO', s.ESTIMABLE, `${st} estimable`);
      if (s.ESTIMABLE !== 'YES') return;
      same(x.est, s.EFFECT_SIZE, `${st} effect`);
      same(x.ciLo, s.CI_START, `${st} CI low`); same(x.ciHi, s.CI_END, `${st} CI high`);
      same(x.weight, s.WEIGHT, `${st} weight`);
      if (s.SE !== undefined && o.type !== 'IV') same(x.se, s.SE, `${st} SE`);
      if (o.method === 'PETO') { same(x.oe, s.O_E, `${st} O-E`); same(x.v, s.VAR, `${st} V`); }
    });
  });
}

console.log(`${checks} comparisons with RevMan 5.4.1 across ${ref.length} analyses: ${checks - fails} match, ${fails} differ.`);
if (fails) { console.log(bad.join('\n')); process.exitCode = 1; }
