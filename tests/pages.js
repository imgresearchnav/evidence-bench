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

/* ---------- sitemap ---------- */
const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', `  <url><loc>${URL}</loc></url>`, ...TOOLS.map(t => `  <url><loc>${URL}${View.href(t)}</loc></url>`), '</urlset>', ''].join('\n');

/* ---------- check or write ---------- */
const want = [['index.html', home], ...TOOLS.map(t => [View.href(t), toolPage(t)]), ['sitemap.xml', sitemap]];
const stale = want.filter(([f, s]) => read(f) !== s).map(([f]) => f);
const ids = new Set(TOOLS.map(t => t.id));
const orphans = fs.readdirSync(dir).filter(f => f.endsWith('.html') && /<body data-tool="([^"]+)">/.test(read(f)) && !ids.has(read(f).match(/<body data-tool="([^"]+)">/)[1]));
const some = l => l.length > 6 ? l.slice(0, 5).join(', ') + ` and ${l.length - 5} more` : l.join(', ');
if (orphans.length) console.log(`Pages for tools no longer in tools.js (delete them by hand): ${orphans.join(', ')}`);
if (process.argv.includes('--write')) {
  for (const [f, s] of want) if (stale.includes(f)) fs.writeFileSync(path.join(dir, f), s);
  console.log(stale.length ? `Updated ${stale.length} file${stale.length > 1 ? 's' : ''}: ${some(stale)}` : 'All pages already up to date');
} else if (stale.length || orphans.length) { if (stale.length) console.log(`Out of date: ${some(stale)}. Run: node tests/pages.js --write`); process.exit(1); }
else console.log(`Pages up to date: home, ${TOOLS.length} tool pages and the sitemap`);
