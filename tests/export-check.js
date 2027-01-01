/* Checks "Save for RevMan": the workspace written as a RevMan 5 review file (.rm5) and read
   back must give the same review and the same results.
   - all 128 reference analyses (tests/ref-review.json): every option and every number;
   - a review of awkward cases: accents, &, quotes, <, Chinese names, empty and unusable
     cells, rows without a name, excluded studies and subgroups, empty outcomes.
   The files were also checked against the schema that ships with RevMan 5.4.1 and opened
   in RevMan 5.4.1, which calculated the same results (see README).
   Run: node tests/export-check.js */
'use strict';
const R = require('../review.js'), F = require('../figure.js'), M = require('../rm5.js'), W = require('../workspace.js');
const ref = require('./ref-review.json');

let checks = 0, fails = 0;
const bad = [];
function ok(cond, what) { checks++; if (!cond) { fails++; if (bad.length < 40) bad.push(what); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const roundTrip = doc => { const res = M.exportReview(W.forRevMan(doc)); return { res, back: W.tidy(M.importReview(res.text)) }; };
const OPTS = ['name', 'type', 'measure', 'method', 'random', 'swap', 'totals', 'subgroupTest', 'ciStudy', 'ciTotal', 'sortBy', 'label1', 'label2', 'graph1', 'graph2', 'logData', 'showParticipants'];
const CELLS = { DICH: ['e1', 'n1', 'e2', 'n2'], CONT: ['m1', 'sd1', 'n1', 'm2', 'sd2', 'n2'], IV: ['est', 'se', 'n1', 'n2'], OE: ['oe', 'v', 'e1', 'n1', 'e2', 'n2'] };
const groupsOf = o => o.subgroups && o.subgroups.length ? o.subgroups : [{ name: '', include: true, rows: o.rows }];
/* everything review.js and figure.js read from an analysed outcome */
const summary = r => JSON.stringify({ total: r.total, test: r.test, studies: r.studies, t1: r.total1, t2: r.total2, e1: r.events1, e2: r.events2,
  groups: r.groups.map(g => ({ res: g.res, w: g.weight, s: g.studies, rows: g.rows.map(x => [x.name, x.estimable, x.included, x.est, x.ciLo, x.ciHi, x.weight]) })) });

/* 1. the reference analyses */
const comps = [];
ref.forEach(({ outcome }, i) => { if (i % 12 === 0) comps.push({ name: `Set ${comps.length + 1}`, outcomes: [] }); comps[comps.length - 1].outcomes.push(outcome); });
const doc = W.tidy({ title: 'Reference analyses', comparisons: comps });
const { res, back } = roundTrip(doc);
ok(/^[\t\n\r\x20-\x7e]*$/.test(res.text), 'the file is plain ASCII');
ok(res.outcomes === ref.length && res.filledIn.length === 0 && res.unnamed === 0, `reference export counts: ${res.outcomes} outcomes, ${res.filledIn.length} filled in`);
ok(back.title === doc.title, 'title');
doc.comparisons.forEach((c, ci) => c.outcomes.forEach((o, oi) => {
  const b = back.comparisons[ci].outcomes[oi], tag = `${ci + 1}.${oi + 1} ${o.name}`;
  for (const k of OPTS) ok(eq(o[k], b[k]), `${tag}: ${k} ${JSON.stringify(o[k])} came back as ${JSON.stringify(b[k])}`);
  const po = W.prep(o), pb = W.prep(b), ro = R.analyse(po), rb = R.analyse(pb);
  ok(F.scaleUsed(po, ro) === F.scaleUsed(pb, rb), `${tag}: plot scale`);
  const go = groupsOf(o), gb = groupsOf(b);
  ok(go.length === gb.length, `${tag}: subgroups`);
  go.forEach((g, gi) => {
    ok(g.name === gb[gi].name && g.include === gb[gi].include, `${tag}: subgroup ${gi + 1}`);
    ok(g.rows.length === gb[gi].rows.length, `${tag}: rows in subgroup ${gi + 1}`);
    g.rows.forEach((r, ri) => {
      const s = gb[gi].rows[ri] || {};
      ok(r.study === s.study && r.include === s.include, `${tag}: row ${ri + 1} study`);
      for (const k of CELLS[o.type]) ok(W.parse(r[k] ?? '') === W.parse(s[k] ?? ''), `${tag}: ${r.study} ${k} ${r[k]} came back as ${s[k]}`);
    });
  });
  ok(summary(ro) === summary(rb), `${tag}: results differ after the round trip`);
}));

/* 2. awkward cases */
const d = (e1, n1, e2, n2) => ({ e1, n1, e2, n2 });
const edge = W.tidy({ title: 'Évaluation — test & <review> “quotes”', comparisons: [{ name: 'Edge cases', outcomes: [
  { type: 'DICH', name: 'Names & cells', measure: 'RR', rows: [
    { study: 'Frimodt-Møller 1973', ...d(33, 5069, 47, 5808) }, { study: 'Ferguson & Simes 1949', ...d(6, 306, 29, 303) },
    { study: 'O\'Brien "quoted" <2001>', ...d(3, 40, 5, 41) }, { study: '陈 2015 𝔸', ...d(4, 50, 9, 52) },
    { study: 'A very long study name that RevMan will not take 2019', ...d(5, 30, 7, 31) },
    { study: 'Smith 2001', ...d('', 50, 10, 50) }, { study: '', ...d(2, 30, 6, 30) }, { study: 'Excluded 2004', ...d(10, 20, 5, 20), include: false },
    { study: 'Jones 2010', ...d(60, 50, 12, 48) }, { study: '', ...d('', '', '', '') }, { study: 'frimodt-møller 1973', ...d(1, 10, 2, 10) }] },
  { type: 'CONT', name: 'Units and tiny numbers', measure: 'MD', units: 'mmHg', rows: [
    { study: 'Tiny 2012', m1: '1.5', sd1: '1e-7', n1: '10', m2: '-1.2e-9', sd2: '0.2', n2: '10' }, { study: 'Comma 2014', m1: '1,5', sd1: '2', n1: '20', m2: '1', sd2: '2', n2: '20' }] },
  { type: 'IV', name: 'HR', measure: 'Hazard Ratio', logData: true, subgroups: [
    { name: 'Kept', rows: [{ study: 'Barnes 2003', est: '-0.35', se: '0.15' }] }, { name: 'Left out', include: false, rows: [{ study: 'Dixon 2007', est: '-0.62', se: '0.25' }] }] },
  { type: 'OE', name: 'O − E', rows: [{ study: 'Kelly 2001', oe: '-3.2', v: '8.1' }] },
  { type: 'DICH', name: '', rows: [{ study: '' }] }] }, { name: '', outcomes: [] }] });
const E = roundTrip(edge), eo = E.back.comparisons[0].outcomes;
ok(/^[\t\n\r\x20-\x7e]*$/.test(E.res.text), 'edge: the file is plain ASCII');
ok(E.back.title === edge.title, `edge: title came back as ${E.back.title}`);
const names = eo[0].rows.map(r => r.study);
ok(eq(names, ['Frimodt-Møller 1973', 'Ferguson & Simes 1949', 'O\'Brien quoted 2001', '陈 2015 𝔸', 'A very long study name that RevMan will not t', 'Smith 2001', 'Unnamed study 1', 'Excluded 2004', 'Jones 2010', 'Frimodt-Møller 1973']), `edge: names came back as ${JSON.stringify(names)}`);
ok(eq(E.res.renamed.map(x => x.to), ['O\'Brien quoted 2001', 'A very long study name that RevMan will not t']), `edge: renamed ${JSON.stringify(E.res.renamed)}`);
ok(E.res.unnamed === 1, 'edge: one unnamed row');
ok(eq(E.res.filledIn.map(x => `${x.where} ${x.study}`), ['1.1 Smith 2001', '1.1 Jones 2010', '1.2 Comma 2014']), `edge: filled-in list ${JSON.stringify(E.res.filledIn)}`);
ok(eo[0].rows[5].e1 === '0' && eo[0].rows[8].e1 === '0' && eo[1].rows[1].m1 === '0', 'edge: empty and unusable cells saved as 0');
ok(eo[0].rows[7].include === false && eo[2].subgroups[1].include === false, 'edge: excluded study and subgroup');
ok(eo[1].units === 'mmHg' && /SD_1="0\.0000001"/.test(E.res.text) && /MEAN_2="-0\.0000000012"/.test(E.res.text), 'edge: units, and numbers written as plain decimals');
ok(W.parse(eo[1].rows[0].sd1) === 1e-7 && W.parse(eo[1].rows[0].m2) === -1.2e-9, `edge: tiny numbers came back as ${eo[1].rows[0].sd1}, ${eo[1].rows[0].m2}`);
ok(eo[2].rows.length === 0 && eo[2].subgroups[0].rows[0].n1 === undefined, 'edge: participant counts left empty stay empty');
ok(eo[3].measure === 'Peto Odds Ratio' && eo[3].rows[0].oe === '-3.2', 'edge: O − E outcome');
ok(eo[4].rows.length === 0 && eo[4].name === 'Outcome 5', 'edge: empty outcome');
ok(E.back.comparisons[1].name === 'Comparison 2' && E.back.comparisons[1].outcomes.length === 0, 'edge: empty comparison');
const ids = [...E.res.text.matchAll(/<STUDY DATA_SOURCE="PUB" ID="([^"]+)"/g)].map(m => m[1]);
ok(ids.length === new Set(ids).size && ids.every(x => /^[A-Za-z_][\w.-]*$/.test(x)), `edge: study IDs unique and valid: ${ids.join(' ')}`);
/* the IDs RevMan 5.4.1 itself gave studies added with these names (it reads a study's name back from its ID) */
const REVMAN_IDS = { 'Ferguson & Simes 1949': 'STD-Ferguson-_x0026_-Simes-1949', 'Frimodt-Møller 1973': 'STD-Frimodt_x002d_M_x00f8_ller-1973',
  'O\'Brien (a/b): x.y, z; é!': 'STD-O_x0027_Brien-_x0028_a_x002f_b_x0029__x003a_-x.y_x002c_-z_x003b_-_x00e9__x0021_',
  'Quote q 2001 陈 []{}#%+=*?|~@$_^\\`x': 'STD-Quote-q-2001-_x9648_-_x005b__x005d__x007b__x007d__x0023__x0025__x002b__x003d__x002a__x003f__x007c__x007e__x0040__x0024__x005f__x005e__x005c__x0060_x' };
for (const [name, id] of Object.entries(REVMAN_IDS)) ok(M.studyId(name) === id, `study ID for ${name}: ${M.studyId(name)}, RevMan ${id}`);
for (const m of E.res.text.matchAll(/<STUDY DATA_SOURCE="PUB" ID="([^"]+)" NAME="([^"]+)"/g)) ok(M.studyId(M.parseXML(`<x a="${m[2]}"/>`).kids[0].attrs.a) === m[1], `edge: ID ${m[1]} matches its name`);
const study = E.res.text.match(/<STUDY [^>]*NAME="Frimodt[^"]*"[^>]*>/g) || [];
ok(study.length === 1 && /YEAR="1973"/.test(study[0]), 'edge: one study entry per name, with its year');
/* an empty review is still a file RevMan opens */
const empty = M.exportReview(W.forRevMan({ title: '', comparisons: [] }));
ok(/<ANALYSES_AND_DATA CALCULATED_DATA="NO"\/>/.test(empty.text) && /<INCLUDED_STUDIES\/>/.test(empty.text), 'empty review');

console.log(`${checks} checks of the RevMan file export: ${checks - fails} passed, ${fails} failed.`);
if (fails) { console.log(bad.join('\n')); process.exitCode = 1; }
