/* Keeps the parts of index.html that search engines read before scripts run
   in step with tools.js: the tool list, the tool count and the structured data.
   app.js redraws the same list when the page loads.

     node tests/home-list.js           check (exits 1 if index.html is out of date)
     node tests/home-list.js --write   update index.html                          */
const fs = require('fs'), path = require('path');
require('../engine.js'); const { TOOLS, GROUPS } = require('../tools.js');

const URL = 'https://imgresearchnav.github.io/evidence-bench/';
const file = path.join(__dirname, '..', 'index.html'), html = fs.readFileSync(file, 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const go = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

// Same markup as list() in app.js with an empty search box.
const list = GROUPS.map(([k, n]) => { const l = TOOLS.filter(t => t.group === k); return l.length ? `<div class="grp"><h3>${esc(n)}</h3><ul>${l.map(t => `<li><a href="#${t.id}"><span><strong>${esc(t.name)}</strong>${esc(t.blurb)}</span>${go}</a></li>`).join('')}</ul></div>` : ''; }).join('');

const description = unesc((html.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '');
if (!description) throw new Error('index.html has no meta description');
const data = {
  '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Evidence Bench', url: URL, description,
  image: URL + 'og-image.png', applicationCategory: 'EducationalApplication', operatingSystem: 'Any web browser',
  browserRequirements: 'Requires JavaScript', isAccessibleForFree: true, inLanguage: 'en',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  license: 'https://github.com/imgresearchnav/evidence-bench/blob/main/LICENSE',
  creator: { '@type': 'Organization', name: 'IMGResearchNav' },
  featureList: TOOLS.map(t => t.name),
};
const json = JSON.stringify(data).replace(/</g, '\\u003c');

const parts = [
  [/^(\s*)<script type="application\/ld\+json">.*<\/script>$/m, `<script type="application/ld+json">${json}</script>`],
  [/^(\s*)<p class="count" id="count" role="status">.*<\/p>$/m, `<p class="count" id="count" role="status">Showing all ${TOOLS.length} tools</p>`],
  [/^(\s*)<div id="list">.*<\/div>$/m, `<div id="list">${list}</div>`],
];
let out = html, stale = [];
for (const [re, line] of parts) {
  const m = out.match(re); if (!m) throw new Error('index.html is missing the line for ' + re);
  if (m[0] !== m[1] + line) { stale.push(line.slice(0, line.indexOf('>') + 1)); out = out.replace(re, m[1] + line); }
}
if (process.argv.includes('--write')) { if (stale.length) fs.writeFileSync(file, out); console.log(stale.length ? `index.html updated: ${stale.join(', ')}` : 'index.html already up to date'); }
else if (stale.length) { console.log(`index.html out of date: ${stale.join(', ')}. Run: node tests/home-list.js --write`); process.exit(1); }
else console.log(`index.html up to date: ${TOOLS.length} tools listed`);
