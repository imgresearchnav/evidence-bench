# Evidence Bench

34 free calculators for systematic reviews and meta-analysis, and a review workspace that analyses comparisons, outcomes and subgroups the way RevMan 5 does. A plain static site: no build step, server code, accounts or tracking.

**Live site:** https://imgresearchnav.github.io/evidence-bench/

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | Home page, look and interface |
| `view.js` | Page markup shared by the site and the page builder |
| `median-iqr.html`, `or-rr.html`, … | One page per tool, built by `tests/pages.js` |
| `engine.js` | Distribution functions and inverse-variance meta-analysis |
| `tools.js` | The 34 tools: inputs, checks, formulas, notes, sources |
| `analysis.html`, `analysis.css`, `workspace.js` | The review workspace, built by `tests/pages.js` |
| `review.js` | Review analysis: M-H, IV and Peto methods, fixed and random effects, subgroups |
| `figure.js` | Forest and funnel plots in the Cochrane figure layout (SVG) |
| `rm5.js` | Reads RevMan 5 review files (.rm5) |
| `sitemap.xml`, `og-image.png` | For search engines and link previews |
| `tests/` | Accuracy tests |

**Use it offline:** open `index.html` in a browser.
**Put it online:** upload everything except `tests/` to any static host, such as GitHub Pages, Netlify or Cloudflare Pages.

## Tests

    node tests/run.js

Compares every tool with 2,240 reference cases made by an independent 40-digit program (`tests/oracle.py`), with published worked examples, and with simulated raw data; also checks that invalid input is refused. Run it after any change to `engine.js` or `tools.js`.

    node tests/review-check.js      # review.js against 7,232 numbers saved by RevMan 5.4.1
    node tests/figure-check.js      # figure.js against 380 measurements of figures exported by RevMan
    node tests/workspace-check.js   # the workspace's save, open and data-entry path

`tests/ref-review.json` holds 128 test analyses (made-up studies covering every data type, measure, method, model, zero cells, exclusions, subgroups and totals option) with the results RevMan 5.4.1 calculated for them; `tests/ref-figures.json` holds the geometry of eight forest plots RevMan exported. Run these after any change to `review.js`, `figure.js` or `workspace.js`. RevMan's code is not used or copied: results are matched from what RevMan outputs and from published methods.

After changing `tools.js`, `view.js` or `index.html`, also run `node tests/pages.js --write`. It rebuilds the 34 tool pages, `analysis.html`, the tool list in `index.html` and `sitemap.xml`, which search engines read before scripts run. Without `--write` it only checks that they are up to date. To rebuild the reference cases (needs `pip install mpmath`):

    python tests/oracle.py 0 4 tests/ref0.json    # then 1, 2 and 3

## Method choices worth knowing

- Median-based means default to Luo 2018, with Wan 2014 as an option.
- Small-sample correction for Hedges' g is exact (gamma function), not the 1 - 3/(4df - 1) shortcut.
- Prediction intervals use k - 1 df, as in the current Cochrane Handbook. Older software may use k - 2.
- The review workspace follows RevMan 5: 0.5 added to every cell of a study with a zero; DerSimonian-Laird random effects, with tau² from the M-H statistic for M-H analyses; Hedges' adjusted g as RevMan computes it for the SMD.
- OR/HR to RR with a risk range uses exact bounds derived from the definition of risk, not VanderWeele's 2020 interval formula.
