/* Evidence Bench: reads review files saved by Review Manager 5 (.rm5, XML)
   into the workspace's own format. Only the analyses are read: comparisons,
   outcomes, subgroups, study data and their options. Runs in the browser and
   in Node (tests), so it carries its own small XML reader. */
(function (root) {
'use strict';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e] ?? m));

/* Minimal XML reader: elements, attributes, text. Enough for RevMan files. */
function parseXML(text) {
  const rootNode = { name: '#root', attrs: {}, kids: [], text: '' };
  const stack = [rootNode];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(text))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) { top.text += m[1]; top.kids.push({ text: m[1] }); continue; }
    if (m[6] !== undefined) { const t = unesc(m[6]); top.text += t; top.kids.push({ text: t }); continue; }
    if (!m[3]) continue;
    if (m[2] === '/') {
      if (stack.length > 1 && top.name === m[3]) stack.pop();
      else throw new Error(`Unexpected </${m[3]}> in the file`);
      continue;
    }
    const attrs = {};
    for (const a of m[4].matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unesc(a[2] ?? a[3]);
    const el = { name: m[3], attrs, kids: [], text: '' };
    top.kids.push(el);
    if (!m[5]) stack.push(el);
  }
  if (stack.length !== 1) throw new Error('The file ends before all of its parts are closed.');
  return rootNode;
}

const kids = (el, name) => el.kids.filter(k => k.name === name);
const kid = (el, name) => el.kids.find(k => k.name === name);
const textOf = el => !el ? '' : el.kids.map(k => k.name ? textOf(k) : k.text).join('').replace(/\s+/g, ' ').trim();
function* walk(el) { yield el; for (const k of el.kids) if (k.name) yield* walk(k); }

const yes = v => v === 'YES';
const n = v => (v === undefined || v === '') ? '' : Number(v);
const TYPES = { DICH: 'DICH', CONT: 'CONT', IV: 'IV', IPD: 'OE' };

function rowOf(el, type, studies) {
  const a = el.attrs, s = studies[a.STUDY_ID] || { name: a.STUDY_ID || '', year: '' };
  const r = { study: s.name, year: s.year, order: Number(a.ORDER) || 0, include: a.EXCLUDED !== 'YES' };
  const foot = kid(el, 'FOOTNOTE'); if (foot) r.footnote = textOf(foot);
  if (type === 'DICH') Object.assign(r, { e1: n(a.EVENTS_1), n1: n(a.TOTAL_1), e2: n(a.EVENTS_2), n2: n(a.TOTAL_2) });
  if (type === 'CONT') Object.assign(r, { m1: n(a.MEAN_1), sd1: n(a.SD_1), n1: n(a.TOTAL_1), m2: n(a.MEAN_2), sd2: n(a.SD_2), n2: n(a.TOTAL_2) });
  if (type === 'IV') Object.assign(r, { est: n(a.ESTIMATE), se: n(a.SE), n1: n(a.TOTAL_1), n2: n(a.TOTAL_2) });
  if (type === 'OE') Object.assign(r, { oe: n(a.O_E), v: n(a.VAR), e1: n(a.EVENTS_1), n1: n(a.TOTAL_1), e2: n(a.EVENTS_2), n2: n(a.TOTAL_2) });
  return r;
}

function outcomeOf(el, tag, studies) {
  const type = TYPES[tag], a = el.attrs;
  const o = {
    name: textOf(kid(el, 'NAME')), type,
    label1: textOf(kid(el, 'GROUP_LABEL_1')) || 'Experimental', label2: textOf(kid(el, 'GROUP_LABEL_2')) || 'Control',
    graph1: textOf(kid(el, 'GRAPH_LABEL_1')) || 'Favours [experimental]', graph2: textOf(kid(el, 'GRAPH_LABEL_2')) || 'Favours [control]',
    totals: a.TOTALS || 'YES', subgroupTest: a.SUBGROUP_TEST !== 'NO',
    ciStudy: Number(a.CI_STUDY) || 95, ciTotal: Number(a.CI_TOTAL) || 95,
    scale: Number(a.SCALE) || null, sortBy: a.SORT_BY || 'STUDY', random: yes(a.RANDOM),
  };
  if (type === 'DICH') Object.assign(o, { measure: a.EFFECT_MEASURE || 'RR', method: a.METHOD || 'MH', swap: yes(a.SWAP_EVENTS) });
  if (type === 'DICH' && o.measure === 'PETO_OR') o.method = 'PETO';
  if (type === 'CONT') Object.assign(o, { measure: a.EFFECT_MEASURE || 'MD', units: a.UNITS || '' });
  if (type === 'IV') Object.assign(o, { measure: textOf(kid(el, 'EFFECT_MEASURE')) || 'Effect', logData: yes(a.LOG_DATA), showParticipants: yes(a.SHOW_PARTICIPANTS) });
  if (type === 'OE') Object.assign(o, { measure: textOf(kid(el, 'EFFECT_MEASURE')) || 'Peto Odds Ratio', random: false });
  const byOrder = (x, y) => x.order - y.order;
  const subs = kids(el, `${tag}_SUBGROUP`);
  if (subs.length) o.subgroups = subs.map(s => ({ name: textOf(kid(s, 'NAME')), include: s.attrs.EXCLUDED !== 'YES', rows: kids(s, `${tag}_DATA`).map(d => rowOf(d, type, studies)).sort(byOrder) }));
  else o.rows = kids(el, `${tag}_DATA`).map(d => rowOf(d, type, studies)).sort(byOrder);
  return o;
}

/* Returns { title, comparisons: [{ name, outcomes: [...] }], skipped } */
function importReview(text) {
  const doc = parseXML(text);
  const review = kid(doc, 'COCHRANE_REVIEW');
  if (!review) throw new Error('This is not a RevMan 5 review file.');
  const studies = {};
  for (const el of walk(review)) if (el.name === 'STUDY' && el.attrs.ID) studies[el.attrs.ID] = { name: el.attrs.NAME || el.attrs.ID, year: el.attrs.YEAR || '' };
  const title = textOf(kid(kid(review, 'COVER_SHEET') || { kids: [] }, 'TITLE'));
  const data = kid(review, 'ANALYSES_AND_DATA');
  let skipped = 0;
  const comparisons = !data ? [] : kids(data, 'COMPARISON').map(c => ({
    name: textOf(kid(c, 'NAME')),
    outcomes: c.kids.filter(k => k.name && /_OUTCOME$/.test(k.name)).map(k => {
      const tag = k.name.replace(/_OUTCOME$/, '');
      if (!TYPES[tag]) { skipped++; return null; }
      return outcomeOf(k, tag, studies);
    }).filter(Boolean),
  }));
  return { title, comparisons, skipped };
}

const api = { parseXML, importReview, textOf, kids, kid, walk };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RM5 = api;
})(typeof window !== 'undefined' ? window : globalThis);
