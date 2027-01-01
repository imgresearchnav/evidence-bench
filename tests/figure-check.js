/* Compares figure.js with forest plots exported by Review Manager 5.4.1.
   tests/ref-figures.json holds, for eight of the test analyses in ref-review.json,
   the geometry RevMan drew: figure size, graph, axis, null line, every square,
   confidence-interval line and diamond. Positions on the graph are compared on the
   data scale, so a graph a few pixels wider or narrower does not hide a wrong point.
   Run: node tests/figure-check.js */
'use strict';
const F = require('../figure.js');
const ref = require('./ref-review.json'), figs = require('./ref-figures.json');
let checks = 0, fails = 0; const bad = [];
const near = (got, want, tol, what) => { checks++; if (!(Math.abs(got - want) <= tol)) { fails++; bad.push(`${what}: got ${(+got).toFixed(2)}, RevMan ${want}`); } };
for (const fig of figs) {
  const it = ref.find(x => x.outcome.name === fig.outcome);
  const f = F.forest(it.outcome), g = f.geometry, t = fig.file;
  const rel = (x, x0, w) => (x - x0) / w;
  const gw = g.gx1 - g.gx0, rw = fig.graph[1] - fig.graph[0];
  near(f.width, fig.width, 4, `${t} width`); near(f.height, fig.height, 0, `${t} height`);
  near(g.gx0, fig.graph[0], 4, `${t} graph left`); near(gw, rw, 12, `${t} graph width`);
  near(g.axisY, fig.axisY, 0, `${t} axis row`);
  near(rel(g.nul, g.gx0, gw), rel(fig.nul, fig.graph[0], rw), 0.003, `${t} null line`);
  near(g.marks.squares.length, fig.squares.length, 0, `${t} number of squares`);
  fig.squares.forEach((s, i) => { const m = g.marks.squares[i]; if (!m) return;
    near(rel(m[0], g.gx0, gw), rel(s[0], fig.graph[0], rw), 0.004, `${t} square ${i + 1} position`);
    near(m[1], s[1], 0.01, `${t} square ${i + 1} row`); near(m[2], s[2], 0.02, `${t} square ${i + 1} size`); });
  near(g.marks.lines.length, fig.lines.length, 0, `${t} number of CI lines`);
  fig.lines.forEach((l, i) => { const m = g.marks.lines[i]; if (!m) return;
    near(rel(m[0], g.gx0, gw), rel(l[0], fig.graph[0], rw), 0.004, `${t} CI line ${i + 1} start`);
    near(rel(m[1], g.gx0, gw), rel(l[1], fig.graph[0], rw), 0.004, `${t} CI line ${i + 1} end`); near(m[2], l[2], 0, `${t} CI line ${i + 1} row`); });
  near(g.marks.diamonds.length, fig.diamonds.length, 0, `${t} number of diamonds`);
  fig.diamonds.forEach((d, i) => { const m = g.marks.diamonds[i]; if (!m) return;
    for (let k = 0; k < 3; k++) near(rel(Math.max(g.gx0, Math.min(g.gx1, m[k])), g.gx0, gw), rel(d[k], fig.graph[0], rw), 0.008, `${t} diamond ${i + 1} point ${k + 1}`);
    near(m[3], d[3], 0, `${t} diamond ${i + 1} row`); });
}
console.log(`${checks} comparisons with ${figs.length} figures drawn by RevMan 5.4.1: ${checks - fails} match, ${fails} differ.`);
if (fails) { console.log(bad.join('\n')); process.exitCode = 1; }
