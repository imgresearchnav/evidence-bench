/* Evidence Bench: reads review files saved by Review Manager 5 (.rm5, XML) into the
   workspace's own format, and writes the workspace back out as a review file RevMan 5
   can open. Only the analyses are carried: comparisons, outcomes, subgroups, study data
   and their options. Runs in the browser and in Node (tests), so it carries its own
   small XML reader. */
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
  /* In these two types the participant counts are only shown, not analysed, and RevMan
     stores 0 when none were entered: read an arm with no participants as empty. */
  if (type === 'IV' || type === 'OE') for (const [e, t] of [['e1', 'n1'], ['e2', 'n2']]) if (r[t] === 0) { r[t] = ''; if (r[e] === 0) r[e] = ''; }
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

/* The text of a file's bytes: UTF-8 unless its XML declaration names another encoding
   (RevMan 5 writes ISO-8859-1). */
function decode(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const head = new TextDecoder('latin1').decode(u8.subarray(0, 200));
  const enc = (/^\s*<\?xml[^>]*encoding\s*=\s*["']([\w.:-]+)["']/i.exec(head) || [])[1];
  try { return new TextDecoder(enc || 'utf-8').decode(u8); } catch { return new TextDecoder('utf-8').decode(u8); }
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

/* ---------- writing a review file ----------
   The file follows the review schema that ships with RevMan 5 (xml/review-int.xsd):
   every part the schema requires is present and, apart from the title, the studies and
   the analyses, left empty, as in a new review. RevMan calculates the results itself when
   it opens the file (CALCULATED_DATA="NO"). The text is plain ASCII, with any other
   character written as a character reference, so the file reads the same in any encoding. */
const XML_CHAR = c => c === 9 || c === 10 || c === 13 || (c >= 0x20 && c <= 0xD7FF) || (c >= 0xE000 && c <= 0xFFFD) || (c >= 0x10000 && c <= 0x10FFFF);
function xesc(s) {
  let out = '';
  for (const ch of String(s ?? '').replace(/\s+/g, ' ').trim()) {
    const c = ch.codePointAt(0);
    if (!XML_CHAR(c)) continue;
    out += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : c > 126 ? `&#${c};` : ch;
  }
  return out;
}
/* Numbers as plain decimals (no exponent), the way RevMan writes its data. */
function plain(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '0';
  const s = String(v), m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s);
  if (!m) return s;
  const digits = m[2] + (m[3] || ''), e = Number(m[4]);
  return e < 0 ? `${m[1]}0.${'0'.repeat(-e - 1)}${digits}` : m[1] + digits + '0'.repeat(Math.max(0, e + 1 - digits.length));
}
const scaleText = v => Number.isInteger(v) ? v + '.0' : plain(v);
const yn = b => b ? 'YES' : 'NO';
const at = o => Object.entries(o).map(([k, v]) => ` ${k}="${xesc(v)}"`).join('');
const OUT_TAG = { DICH: 'DICH', CONT: 'CONT', IV: 'IV', OE: 'IPD' };
const COLS = {
  DICH: [['EVENTS_1', 'e1'], ['TOTAL_1', 'n1'], ['EVENTS_2', 'e2'], ['TOTAL_2', 'n2']],
  CONT: [['MEAN_1', 'm1'], ['SD_1', 'sd1'], ['TOTAL_1', 'n1'], ['MEAN_2', 'm2'], ['SD_2', 'sd2'], ['TOTAL_2', 'n2']],
  IV: [['ESTIMATE', 'est'], ['SE', 'se'], ['TOTAL_1', 'n1'], ['TOTAL_2', 'n2']],
  OE: [['EVENTS_1', 'e1'], ['TOTAL_1', 'n1'], ['EVENTS_2', 'e2'], ['TOTAL_2', 'n2'], ['O_E', 'oe'], ['VAR', 'v']],
};
/* the cells the analysis needs; RevMan has no empty cells, so an empty one is written as 0 */
const NEEDED = { DICH: ['e1', 'n1', 'e2', 'n2'], CONT: ['m1', 'sd1', 'n1', 'm2', 'sd2', 'n2'], IV: ['est', 'se'], OE: ['oe', 'v'] };
const filled = v => typeof v === 'number' && Number.isFinite(v);
const RM_SORTS = ['STUDY', 'YEAR', 'WEIGHT', 'EFFECT_SIZE', 'QUALITY', 'USER'];
const CI = v => [90, 95, 99].includes(Number(v)) ? String(Number(v)) : '95';
const EMPTY_PERSON = role => `<PERSON ID="????" ROLE="${role}">\n<FIRST_NAME/>\n<LAST_NAME/>\n<ADDRESS>\n<ORGANISATION/>\n<CITY/>\n<COUNTRY CODE="NONE">Other</COUNTRY>\n</ADDRESS>\n</PERSON>`;
const MAIN_TEXT = `<MAIN_TEXT>
<SUMMARY>
<TITLE/>
<SUMMARY_BODY/>
</SUMMARY>
<ABSTRACT>
<ABS_BACKGROUND/>
<ABS_OBJECTIVES/>
<ABS_SEARCH_STRATEGY/>
<ABS_SELECTION_CRITERIA/>
<ABS_DATA_COLLECTION/>
<ABS_RESULTS/>
<ABS_CONCLUSIONS/>
</ABSTRACT>
<BODY>
<BACKGROUND>
<CONDITION/>
<INTERVENTION/>
<THEORY/>
<IMPORTANCE/>
</BACKGROUND>
<OBJECTIVES/>
<METHODS>
<SELECTION_CRITERIA>
<CRIT_STUDIES/>
<CRIT_PARTICIPANTS/>
<CRIT_INTERVENTIONS/>
<CRIT_OUTCOMES>
<CRIT_OUTCOMES_PRIMARY/>
<CRIT_OUTCOMES_SECONDARY/>
</CRIT_OUTCOMES>
</SELECTION_CRITERIA>
<SEARCH_METHODS>
<ELECTRONIC_SEARCHES/>
<OTHER_SEARCHES/>
</SEARCH_METHODS>
<DATA_COLLECTION>
<STUDY_SELECTION/>
<DATA_EXTRACTION/>
<QUALITY_ASSESSMENT/>
<EFFECT_MEASURES/>
<UNIT_OF_ANALYSIS/>
<MISSING_DATA/>
<HETEROGENEITY_ASSESSMENT/>
<BIAS_ASSESSMENT/>
<DATA_SYNTHESIS/>
<SUBGROUP_ANALYSIS/>
<SENSITIVITY_ANALYSIS/>
</DATA_COLLECTION>
</METHODS>
<RESULTS>
<STUDY_DESCRIPTION>
<SEARCH_RESULTS/>
<INCLUDED_STUDIES_DESCR/>
<EXCLUDED_STUDIES_DESCR/>
</STUDY_DESCRIPTION>
<STUDY_QUALITY>
<ALLOCATION/>
<BLINDING/>
<EXCLUSIONS/>
<SELECTIVE_REPORTING/>
<OTHER_BIAS_SOURCES/>
</STUDY_QUALITY>
<INTERVENTION_EFFECTS/>
</RESULTS>
<DISCUSSION>
<SUMMARY_OF_RESULTS/>
<APPLICABILITY_OF_FINDINGS/>
<QUALITY_OF_EVIDENCE/>
<POTENTIAL_BIASES/>
<AGREEMENT/>
</DISCUSSION>
<CONCLUSIONS>
<IMPLICATIONS_PRACTICE/>
<IMPLICATIONS_RESEARCH/>
</CONCLUSIONS>
</BODY>
<ACKNOWLEDGEMENTS/>
<CONFLICT_OF_INTEREST/>
<CONTRIBUTIONS/>
<PRO_REV_DIFF/>
<PUBLIC_NOTES/>
</MAIN_TEXT>`;

/* RevMan finds a study by the name it reads back from the study's ID: "STD-" and the name,
   with a space written as "-", letters, digits and "." as they are, and any other character
   as _xHHHH_ (its UTF-16 code in hex). Its study names hold at most 45 characters, and
   never " < or > (RevMan 5.4.1 refuses them when a study is added). */
const MAX_NAME = 45;
const studyId = name => 'STD-' + name.replace(/[^A-Za-z0-9.]/g, ch => ch === ' ' ? '-' : `_x${ch.charCodeAt(0).toString(16).padStart(4, '0')}_`);
function fitName(s) {
  s = String(s ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF"<>]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/\s+/g, ' ').trim();
  if (s.length > MAX_NAME) { s = s.slice(0, MAX_NAME); if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1); s = s.trim(); }
  return s;
}

/* review: { title, comparisons: [{ name, outcomes }] }, each outcome in the workspace's
   checked form (workspace.js prep(): numbers, or '' for an empty or unusable cell; trimmed
   study names; year; include) with .scale set to the scale its forest plot uses.
   Returns { text, studies, outcomes, filledIn: [{ where, study }], unnamed, renamed: [{ from, to }] }. */
function exportReview(review, opt = {}) {
  const byKey = new Map(), taken = new Set(), filledIn = [], renamed = [];
  let order = 0, unnamed = 0, outcomes = 0;
  /* One study per name (ignoring case), named as RevMan allows. */
  const study = (raw, year) => {
    const key = raw ? raw.toLowerCase() : '\u0000' + unnamed;
    if (byKey.has(key)) return byKey.get(key);
    let name = fitName(raw), k = 2;
    if (!name) name = `Unnamed study ${++unnamed}`;
    const base = name;
    while (taken.has(name.toLowerCase())) { const tail = ` (${k++})`; name = base.slice(0, MAX_NAME - tail.length).trim() + tail; }
    taken.add(name.toLowerCase());
    if (raw && name !== raw) renamed.push({ from: raw, to: name });
    const s = { id: studyId(name), name, year: year || (name.match(/\b(1[89]\d\d|20\d\d)[a-z]?\b/) || [])[1] || '' };
    byKey.set(key, s);
    return s;
  };
  const rowXml = (o, r, tag, where) => {
    const cols = COLS[o.type];
    const any = cols.some(([, k]) => filled(r[k]));
    const raw = String(r.study ?? '').replace(/\s+/g, ' ').trim();
    if (!raw && !any) return '';
    const s = study(raw, r.year);
    const need = NEEDED[o.type];
    if (need.some(k => filled(r[k])) && !need.every(k => filled(r[k]))) filledIn.push({ where, study: s.name });
    const a = { STUDY_ID: s.id };
    for (const [attr, k] of cols) a[attr] = filled(r[k]) ? plain(r[k]) : '0';
    a.ORDER = ++order;
    if (r.include === false) a.EXCLUDED = 'YES';
    return `<${tag}_DATA${at(a)}/>\n`;
  };
  const outcomeXml = (o, oid, no, where) => {
    const tag = OUT_TAG[o.type];
    const subs = Array.isArray(o.subgroups) && o.subgroups.length ? o.subgroups : null;
    const a = { ID: oid, NO: no, SUBGROUPS: yn(subs) };
    const peto = o.type === 'DICH' && (o.method === 'PETO' || o.measure === 'PETO_OR');
    const scale = Number(o.scale) > 0 ? Number(o.scale) : 1;
    const common = { TOTALS: ['YES', 'SUB', 'NO'].includes(o.totals) ? o.totals : 'YES', SUBGROUP_TEST: yn(o.subgroupTest !== false), CI_STUDY: CI(o.ciStudy), CI_TOTAL: CI(o.ciTotal), SCALE: scaleText(scale), SORT_BY: RM_SORTS.includes(o.sortBy) ? o.sortBy : 'STUDY' };
    if (o.type === 'DICH') Object.assign(a, { EFFECT_MEASURE: peto ? 'PETO_OR' : ['OR', 'RR', 'RD'].includes(o.measure) ? o.measure : 'RR', METHOD: peto ? 'PETO' : o.method === 'IV' ? 'IV' : 'MH', RANDOM: yn(o.random && !peto), ...common, SWAP_EVENTS: yn(o.swap) });
    else if (o.type === 'CONT') Object.assign(a, { EFFECT_MEASURE: o.measure === 'SMD' ? 'SMD' : 'MD', RANDOM: yn(o.random), ...common, UNITS: o.units || '' });
    else if (o.type === 'IV') Object.assign(a, { RANDOM: yn(o.random), LOG_DATA: yn(o.logData), SHOW_PARTICIPANTS: yn(o.showParticipants !== false), ...common });
    else Object.assign(a, common);
    let h = `<${tag}_OUTCOME${at(a)}>\n<NAME>${xesc(o.name || `Outcome ${no}`)}</NAME>\n`;
    h += `<GROUP_LABEL_1>${xesc(o.label1)}</GROUP_LABEL_1>\n<GROUP_LABEL_2>${xesc(o.label2)}</GROUP_LABEL_2>\n<GRAPH_LABEL_1>${xesc(o.graph1)}</GRAPH_LABEL_1>\n<GRAPH_LABEL_2>${xesc(o.graph2)}</GRAPH_LABEL_2>\n`;
    if (o.type === 'IV' || o.type === 'OE') h += `<EFFECT_MEASURE>${xesc(o.measure || (o.type === 'OE' ? 'Peto Odds Ratio' : 'Effect'))}</EFFECT_MEASURE>\n`;
    if (subs) subs.forEach((g, gi) => {
      const ga = { ID: `${oid}.${String(gi + 1).padStart(2, '0')}`, NO: gi + 1 };
      if (g.include === false) ga.EXCLUDED = 'YES';
      h += `<${tag}_SUBGROUP${at(ga)}>\n<NAME>${xesc(g.name || `Subgroup ${gi + 1}`)}</NAME>\n`;
      for (const r of g.rows || []) h += rowXml(o, r, tag, `${where}.${gi + 1}`);
      h += `</${tag}_SUBGROUP>\n`;
    });
    else for (const r of o.rows || []) h += rowXml(o, r, tag, where);
    return h + `</${tag}_OUTCOME>\n`;
  };
  let data = '';
  (review.comparisons || []).forEach((c, ci) => {
    const cid = `CMP-${String(ci + 1).padStart(3, '0')}`;
    data += `<COMPARISON ID="${cid}" NO="${ci + 1}">\n<NAME>${xesc(c.name || `Comparison ${ci + 1}`)}</NAME>\n`;
    (c.outcomes || []).forEach((o, oi) => {
      if (!OUT_TAG[o.type]) return;
      outcomes++;
      data += outcomeXml(o, `${cid}.${String(oi + 1).padStart(2, '0')}`, oi + 1, `${ci + 1}.${oi + 1}`);
    });
    data += '</COMPARISON>\n';
  });
  const list = [...byKey.values()].sort((x, y) => x.name.localeCompare(y.name, 'en'));
  const id = opt.id || String(Date.now()) + String(Math.floor(Math.random() * 1e5)).padStart(5, '0');
  const text = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<COCHRANE_REVIEW ID="${xesc(id)}" REVMAN_VERSION="5" STAGE="R" STATUS="A" TYPE="INTERVENTION" VERSION_NO="0.1">
<COVER_SHEET>
<TITLE>${xesc(review.title || 'Untitled review')}</TITLE>
<CONTACT>
${EMPTY_PERSON('UNKNOWN')}
</CONTACT>
<CREATORS>
${EMPTY_PERSON('AUTHOR')}
</CREATORS>
<DATES>
<UP_TO_DATE>
<DATE DAY="" MONTH="" YEAR=""/>
</UP_TO_DATE>
<LAST_SEARCH>
<DATE DAY="" MONTH="" YEAR=""/>
</LAST_SEARCH>
<NEXT_STAGE>
<DATE DAY="" MONTH="" YEAR=""/>
</NEXT_STAGE>
<PROTOCOL_PUBLISHED ISSUE="" YEAR=""/>
<REVIEW_PUBLISHED ISSUE="" YEAR=""/>
<LAST_CITATION_ISSUE ISSUE="" YEAR=""/>
</DATES>
<WHATS_NEW/>
<HISTORY/>
<SOURCES_OF_SUPPORT>
<INTERNAL_SOURCES/>
<EXTERNAL_SOURCES/>
</SOURCES_OF_SUPPORT>
<MESH_TERMS VERIFIED="NO"/>
<KEYWORDS/>
</COVER_SHEET>
${MAIN_TEXT}
<STUDIES_AND_REFERENCES>
<STUDIES>
${list.length ? `<INCLUDED_STUDIES>\n${list.map(s => `<STUDY${at({ DATA_SOURCE: 'PUB', ID: s.id, NAME: s.name, YEAR: s.year })}>\n<IDENTIFIERS/>\n</STUDY>\n`).join('')}</INCLUDED_STUDIES>` : '<INCLUDED_STUDIES/>'}
<EXCLUDED_STUDIES/>
<AWAITING_STUDIES/>
<ONGOING_STUDIES/>
</STUDIES>
<OTHER_REFERENCES>
<ADDITIONAL_REFERENCES/>
<OTHER_VERSIONS_REFERENCES/>
<PENDING_REFERENCES/>
</OTHER_REFERENCES>
</STUDIES_AND_REFERENCES>
<CHARACTERISTICS_OF_STUDIES>
<CHARACTERISTICS_OF_INCLUDED_STUDIES SORT_BY="STUDY" USER_DEF_1_ENABLED="NO" USER_DEF_2_ENABLED="NO" USER_DEF_3_ENABLED="NO">
${list.map(s => `<INCLUDED_CHAR STUDY_ID="${s.id}">\n<CHAR_METHODS/>\n<CHAR_PARTICIPANTS/>\n<CHAR_INTERVENTIONS/>\n<CHAR_OUTCOMES/>\n<CHAR_NOTES/>\n</INCLUDED_CHAR>\n`).join('')}<FOOTNOTES/>
</CHARACTERISTICS_OF_INCLUDED_STUDIES>
<CHARACTERISTICS_OF_EXCLUDED_STUDIES SORT_BY="STUDY">
<FOOTNOTES/>
</CHARACTERISTICS_OF_EXCLUDED_STUDIES>
<CHARACTERISTICS_OF_AWAITING_STUDIES SORT_BY="STUDY" USER_DEF_1_ENABLED="NO" USER_DEF_2_ENABLED="NO" USER_DEF_3_ENABLED="NO">
<FOOTNOTES/>
</CHARACTERISTICS_OF_AWAITING_STUDIES>
<CHARACTERISTICS_OF_ONGOING_STUDIES SORT_BY="STUDY" USER_DEF_1_ENABLED="NO" USER_DEF_2_ENABLED="NO" USER_DEF_3_ENABLED="NO">
<FOOTNOTES/>
</CHARACTERISTICS_OF_ONGOING_STUDIES>
</CHARACTERISTICS_OF_STUDIES>
<QUALITY_ITEMS/>
<SOF_TABLES/>
<ADDITIONAL_TABLES/>
${data ? `<ANALYSES_AND_DATA CALCULATED_DATA="NO">\n${data}</ANALYSES_AND_DATA>` : '<ANALYSES_AND_DATA CALCULATED_DATA="NO"/>'}
<FIGURES/>
<FEEDBACK/>
<APPENDICES/>
</COCHRANE_REVIEW>
`;
  return { text, studies: list.length, outcomes, filledIn, unnamed, renamed };
}

const api = { parseXML, decode, importReview, exportReview, studyId, textOf, kids, kid, walk };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RM5 = api;
})(typeof window !== 'undefined' ? window : globalThis);
