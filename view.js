/* Evidence Bench: page markup shared by app.js (in the browser) and
   tests/pages.js (which writes each tool's own page). No maths here. */
(function (root) {
'use strict';
const { TOOLS, GROUPS, REFS } = root.Tools || require('./tools.js');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICONS = { add: '<path d="M12 5v14M5 12h14"/>', undo: '<path d="M8.500 5 4 9.500 8.500 14"/><path d="M4 9.500h10a5.500 5.500 0 0 1 0 11h-3"/>', clear: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500"/>', ex: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M10 10v9"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/>', down: '<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', del: '<path d="m7 7 10 10M17 7 7 17"/>', go: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>' };
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
const btn = (a, icon, label, cls = '') => `<button type="button"${cls ? ` class="${cls}"` : ''} data-a="${a}">${ic(icon)}${label}</button>`;

// Each tool lives at its own address, next to index.html.
const href = t => `${t.id}.html`;

// The grouped list of tools on the home page.
const list = (f = TOOLS) => f.length ? GROUPS.map(([k, n]) => { const l = f.filter(t => t.group === k); return l.length ? `<div class="grp"><h3>${esc(n)}</h3><ul>${l.map(t => `<li><a href="${href(t)}"><span><strong>${esc(t.name)}</strong>${esc(t.blurb)}</span>${ic('go')}</a></li>`).join('')}</ul></div>` : ''; }).join('') : '<p class="none">No tool matches those words. Try fewer words, such as “SD” or “ratio”.</p>';

// A tool page. The options, sheet, results and worked steps are filled in by app.js.
const tool = (t, { dp = 4, framed = false } = {}) => `<div class="band top"><div><a class="back" href="./#tools">${ic('back')}All tools</a><h1>${esc(t.name)}</h1><p>${esc(t.blurb)}</p></div><div class="jump"><label for="jump">Switch to another tool</label><select id="jump">${GROUPS.map(([k, n]) => `<optgroup label="${esc(n)}">${TOOLS.filter(x => x.group === k).map(x => `<option value="${x.id}"${x === t ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
  <div class="band work"><div class="card"><div class="opts" id="opts"></div><div class="scroll"><table class="sheet" id="sheet"></table></div>
  <div class="bar"><div class="set">${btn('add', 'add', 'Add row', 'hot')}${btn('undo', 'undo', 'Undo')}${btn('clear', 'clear', 'Clear all')}${btn('ex', 'ex', 'Load example')}</div><div class="set out">${btn('copy', 'copy', 'Copy results', 'soft')}${framed ? '' : btn('csv', 'down', 'Download CSV', 'soft')}<label for="dp">Decimals <select id="dp">${[2, 3, 4, 6, 8].map(d => `<option${d === dp ? ' selected' : ''}>${d}</option>`).join('')}</select></label></div></div>
  <p class="tip" id="tip"></p><ul id="msgs" aria-live="polite"></ul><div class="res" id="res"></div></div></div>
  <div class="band how"><div><section><h2 id="stepsh">Worked steps</h2><ol id="steps" class="steps"></ol></section>${t.notes.length ? `<section><h2>Before you use it</h2><ul>${t.notes.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}</div>
  <div><section><h2>Method</h2><ul class="f">${t.method.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section><section><h2>Sources</h2><ul class="r">${t.refs.map(k => `<li><a href="${REFS[k][1]}">${esc(REFS[k][0])}</a></li>`).join('')}</ul></section></div></div>`;

const api = { esc, ic, btn, href, list, tool };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.View = api;
})(typeof window !== 'undefined' ? window : globalThis);
