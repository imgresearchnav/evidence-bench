/* Writes the pages search engines read, from index.html and tools.js:
   - in index.html: the tool list, the tool count and the structured data
   - one page per tool, such as or-rr.html, with its own title, description and text
   - sitemap.xml
   app.js redraws the same markup when a page loads (both use view.js).

     node tests/pages.js           check (exits 1 if anything is out of date)
     node tests/pages.js --write   update the files                           */
const fs = require('fs'), path = require('path');
require('../engine.js'); const { TOOLS, REFS } = require('../tools.js'); const View = require('../view.js');

const URL = 'https://imgresearchnav.github.io/evidence-bench/';
const dir = path.join(__dirname, '..'), read = f => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : null;
const index = read('index.html'), eol = index.includes('\r\n') ? '\r\n' : '\n';
const attr = s => View.esc(s), unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const json = d => JSON.stringify(d).replace(/</g, '\\u003c');
const app = { applicationCategory: 'EducationalApplication', operatingSystem: 'Any web browser', browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, inLanguage: 'en', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, creator: { '@type': 'Organization', name: 'IMGResearchNav' } };

// Replace exactly one match, or stop: a silent miss would publish a wrong page.
function swap(html, re, to, what) {
  const n = (html.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;
  if (n !== 1) throw new Error(`index.html: expected one ${what}, found ${n}`);
  return html.replace(re, (...a) => (typeof a[1] === 'string' ? a[1] : '') + to); // keeps the line's indent where the pattern captures it
}

/* ---------- home page ---------- */
const homeDesc = unesc((index.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '');
if (!homeDesc) throw new Error('index.html has no meta description');
let home = index;
home = swap(home, /^(\s*)<script type="application\/ld\+json">.*<\/script>$/m, `<script type="application/ld+json">${json({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Evidence Bench', url: URL, description: homeDesc, image: URL + 'og-image.png', ...app, license: 'https://github.com/imgresearchnav/evidence-bench/blob/main/LICENSE', featureList: TOOLS.map(t => t.name) })}</script>`, 'structured data line');
home = swap(home, /^(\s*)<p class="count" id="count" role="status">.*<\/p>$/m, `<p class="count" id="count" role="status">Showing all ${TOOLS.length} tools</p>`, 'tool count line');
home = swap(home, /^(\s*)<div id="list">.*<\/div>$/m, `<div id="list">${View.list()}</div>`, 'tool list line');

/* ---------- one page per tool ---------- */
const TITLE = { 'meta-analysis': 'Meta-analysis calculator with forest plot' };
const ENDS = [' A free calculator that shows the formula, worked steps and sources.', ' Free, with the formula, worked steps and sources.', ' Free, with worked steps.', ''];
function toolPage(t) {
  const url = URL + View.href(t), title = `${TITLE[t.id] || t.name + ' calculator'} | Evidence Bench`;
  const lead = `${t.name}. ${t.blurb}`, desc = lead + ENDS.find(e => (lead + e).length <= 160);
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebApplication', name: t.name, url, description: desc, image: URL + 'og-image.png', ...app, isPartOf: { '@type': 'WebSite', name: 'Evidence Bench', url: URL }, citation: t.refs.map(k => REFS[k][0]) },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Evidence Bench', item: URL }, { '@type': 'ListItem', position: 2, name: t.name, item: url }] },
  ] };
  let h = home;
  h = swap(h, /<title>.*<\/title>/, `<title>${attr(title)}</title>`, 'title');
  h = swap(h, /^<meta name="claude:search".*\r?\n/m, '', 'claude:search line');
  h = swap(h, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`, 'description');
  h = swap(h, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical link');
  h = swap(h, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${attr(title)}">`, 'og:title');
  h = swap(h, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${attr(desc)}">`, 'og:description');
  h = swap(h, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  h = swap(h, /^(\s*)<script type="application\/ld\+json">.*<\/script>$/m, `<script type="application/ld+json">${json(data)}</script>`, 'structured data line');
  h = swap(h, /<body>/, `<body data-tool="${t.id}">`, 'body tag');
  h = swap(h, /<main id="main" tabindex="-1">[\s\S]*?<\/main>/, `<main id="main" tabindex="-1">${eol}  <div id="tool">${View.tool(t)}</div>${eol}</main>`, 'main element');
  return h;
}

/* ---------- the review workspace (analysis.html; workspace.js draws the tool) ---------- */
const REF = ([t, u]) => `<li><a href="${u}">${attr(t)}</a></li>`;
const WS_REFS = [['ch10'], ['dl'], ['ht'], ['hedges'], ['bcg']].map(([k]) => REFS[k]).concat([
  ['Mantel & Haenszel 1959. Statistical aspects of the analysis of data from retrospective studies of disease. J Natl Cancer Inst 22:719–748', 'https://doi.org/10.1093/jnci/22.4.719'],
  ['Greenland & Robins 1985. Estimation of a common effect parameter from sparse follow-up data. Biometrics 41:55–68', 'https://doi.org/10.2307/2530643'],
  ['Robins, Breslow & Greenland 1986. Estimators of the Mantel-Haenszel variance consistent in both sparse data and large-strata limiting models. Biometrics 42:311–323', 'https://doi.org/10.2307/2531052'],
  ['Yusuf et al. 1985. Beta blockade during and after myocardial infarction: an overview of the randomized trials. Prog Cardiovasc Dis 27:335–371', 'https://doi.org/10.1016/S0033-0620(85)80003-7'],
  ['Sterne & Egger 2001. Funnel plots for detecting bias in meta-analysis: guidelines on choice of axis. J Clin Epidemiol 54:1046–1055', 'https://doi.org/10.1016/S0895-4356(01)00377-8'],
]);
function workspacePage() {
  const url = URL + 'analysis.html', title = 'Review workspace: RevMan-style meta-analysis and forest plots | Evidence Bench';
  const desc = 'Analyse comparisons, outcomes and subgroups as in RevMan 5: M-H, IV and Peto methods, fixed or random effects, forest and funnel plots. Free, in your browser.';
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebApplication', name: 'Evidence Bench review workspace', url, description: desc, image: URL + 'og-image.png', ...app, isPartOf: { '@type': 'WebSite', name: 'Evidence Bench', url: URL },
      featureList: ['Comparisons, outcomes and subgroups', 'Dichotomous, continuous, O − E and variance, and generic inverse variance data', 'Odds ratio, risk ratio, risk difference, Peto odds ratio, mean difference, standardised mean difference', 'Mantel-Haenszel, inverse variance and Peto methods', 'Fixed and random effects', 'Test for subgroup differences', 'Forest and funnel plots in the Cochrane figure format', 'Opens and saves RevMan 5 files (.rm5)'] },
    { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Evidence Bench', item: URL }, { '@type': 'ListItem', position: 2, name: 'Review workspace', item: url }] },
  ] };
  const n = eol, main = [
    '<main id="main" tabindex="-1">',
    '  <div id="review">',
    '    <section class="band wtop">',
    '      <a class="back" href="./"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>All tools</a>',
    '      <h1>Review workspace</h1>',
    '      <p>Set up the comparisons, outcomes and subgroups of a systematic review, enter the study data, and get the same analyses and forest plots as RevMan 5. Free, and your data never leave your browser.</p>',
    '    </section>',
    '    <section class="band wsband"><div id="ws"><noscript><p>The workspace needs JavaScript. Turn it on in your browser to use it.</p></noscript></div></section>',
    '    <section class="band how">',
    '      <div>',
    '        <section><h2>How to use it</h2><ol class="steps"><li>Add a comparison, such as “Drug A versus placebo”.</li><li>Add its outcomes and choose each one’s data type: dichotomous, continuous, O − E and variance, or generic inverse variance.</li><li>Type or paste the study data. Weights, effects and the forest plot update as you type.</li><li>Choose the effect measure, method and model with the buttons above the table, and the rest under Outcome properties.</li><li>Download the forest or funnel plot as SVG or PNG, and copy the summary table from the review or comparison page.</li><li>Save file keeps your work as a .json file to open here later. Save for RevMan writes a .rm5 file: in RevMan 5, choose File, then Open.</li></ol></section>',
    '        <section><h2>What it matches</h2><ul><li>Effect measures: odds ratio, risk ratio, risk difference and Peto odds ratio; mean difference and standardised mean difference; any named measure for generic inverse variance and O − E data.</li><li>Methods: Mantel-Haenszel, inverse variance and Peto, with fixed or random effects.</li><li>Totals and subtotals, subtotals only, or no totals; excluded studies and subgroups; 90%, 95% or 99% intervals; swapped events; the test for subgroup differences.</li><li>Forest plots laid out like Cochrane review figures, and funnel plots of effect against its standard error.</li><li>RevMan 5 review files (.rm5) open here, and Save for RevMan writes one that RevMan 5 opens with the same analyses. RevMan has no empty cells, so any you leave are saved as 0 and listed when you save. Study names are fitted to RevMan’s rules: at most 45 characters, and no " &lt; or &gt;. Only the analyses go across; write the review text, references and risk of bias in RevMan.</li></ul></section>',
    '        <section><h2>How it was checked</h2><p>We built 128 test analyses in RevMan 5.4.1 covering every data type, effect measure, method and model, zero cells, excluded studies, subgroups and all three totals options, and saved the numbers RevMan calculated. We then wrote them, with 11 awkward cases (accented and Chinese study names, symbols, empty cells, a study entered twice), as .rm5 files with Save for RevMan, opened those in RevMan 5.4.1 and saved its results again. All 7,691 numbers (effects, confidence limits, weights, heterogeneity statistics and tests) match this page to within one part in a billion, and P values to within 0.000001, the precision of RevMan’s own P value routine.</p><p>The figure layout was measured from plots exported by RevMan, and 380 measurements of size, axis, squares, lines and diamonds match. The tests are in the <a href="https://github.com/imgresearchnav/evidence-bench/tree/main/tests">source code</a>.</p></section>',
    '      </div>',
    '      <div>',
    '        <section><h2>Methods</h2><ul class="f"><li>Zero cells: 0.5 is added to each cell of a study with a zero count. Studies with no events in either group are not estimable for odds and risk ratios, as in RevMan.</li><li>Mantel-Haenszel variances: Greenland and Robins for risk ratios and differences; Robins, Breslow and Greenland for odds ratios.</li><li>Standardised mean difference: Hedges’ adjusted g.</li><li>Random effects: DerSimonian and Laird, with τ² from the Mantel-Haenszel heterogeneity statistic for Mantel-Haenszel analyses.</li><li>Heterogeneity: Chi² (Q) with I² = (Q − df)/Q. Subgroup differences are tested on the subgroup estimates.</li><li>Number of studies: a study entered on two rows, such as two arms of one trial, counts once.</li></ul></section>',
    `        <section><h2>Sources</h2><ul class="r">${WS_REFS.map(REF).join('')}</ul></section>`,
    '        <section><h2>About RevMan</h2><p>RevMan (Review Manager) is software of The Cochrane Collaboration. Evidence Bench is independent, not affiliated with or endorsed by Cochrane, and uses none of RevMan’s code. This page follows the published methods, and its results were compared with RevMan 5.4.1. For a Cochrane review, use the software Cochrane asks for.</p></section>',
    '      </div>',
    '    </section>',
    '  </div>',
    '</main>'].join(n);
  let h = home;
  h = swap(h, /<title>.*<\/title>/, `<title>${attr(title)}</title>`, 'title');
  h = swap(h, /^<meta name="claude:search".*\r?\n/m, '', 'claude:search line');
  h = swap(h, /<meta name="description" content="[^"]*">/, `<meta name="description" content="${attr(desc)}">`, 'description');
  h = swap(h, /<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`, 'canonical link');
  h = swap(h, /<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${attr(title)}">`, 'og:title');
  h = swap(h, /<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${attr(desc)}">`, 'og:description');
  h = swap(h, /<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`, 'og:url');
  h = swap(h, /^(\s*)<script type="application\/ld\+json">.*<\/script>$/m, `<script type="application/ld+json">${json(data)}</script>`, 'structured data line');
  h = swap(h, /<body>/, '<body data-page="review">', 'body tag');
  h = swap(h, /(<link rel="stylesheet" href="style\.css[^"]*">)/, `${n}<link rel="stylesheet" href="analysis.css?v=2">`, 'stylesheet link');
  h = swap(h, /<main id="main" tabindex="-1">[\s\S]*?<\/main>/, main, 'main element');
  h = swap(h, /<script src="engine\.js[^"]*"><\/script>[\s\S]*<script src="app\.js[^"]*"><\/script>/, ['engine.js?v=2', 'review.js?v=2', 'rm5.js?v=2', 'figure.js?v=2', 'workspace.js?v=2'].map(f => `<script src="${f}"></script>`).join(n), 'script tags');
  return h;
}

/* ---------- sitemap ---------- */
const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', `  <url><loc>${URL}</loc></url>`, `  <url><loc>${URL}analysis.html</loc></url>`, ...TOOLS.map(t => `  <url><loc>${URL}${View.href(t)}</loc></url>`), '</urlset>', ''].join('\n');

/* ---------- check or write ---------- */
const want = [['index.html', home], ['analysis.html', workspacePage()], ...TOOLS.map(t => [View.href(t), toolPage(t)]), ['sitemap.xml', sitemap]];
const stale = want.filter(([f, s]) => read(f) !== s).map(([f]) => f);
const ids = new Set(TOOLS.map(t => t.id));
const orphans = fs.readdirSync(dir).filter(f => f.endsWith('.html') && /<body data-tool="([^"]+)">/.test(read(f)) && !ids.has(read(f).match(/<body data-tool="([^"]+)">/)[1]));
const some = l => l.length > 6 ? l.slice(0, 5).join(', ') + ` and ${l.length - 5} more` : l.join(', ');
if (orphans.length) console.log(`Pages for tools no longer in tools.js (delete them by hand): ${orphans.join(', ')}`);
if (process.argv.includes('--write')) {
  for (const [f, s] of want) if (stale.includes(f)) fs.writeFileSync(path.join(dir, f), s);
  console.log(stale.length ? `Updated ${stale.length} file${stale.length > 1 ? 's' : ''}: ${some(stale)}` : 'All pages already up to date');
} else if (stale.length || orphans.length) { if (stale.length) console.log(`Out of date: ${some(stale)}. Run: node tests/pages.js --write`); process.exit(1); }
else console.log(`Pages up to date: home, the review workspace, ${TOOLS.length} tool pages and the sitemap`);
