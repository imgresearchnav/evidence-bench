# Evidence Bench

34 free calculators for systematic reviews and meta-analysis. A plain static site: no build step, server code, accounts or tracking.

| File | Purpose |
|---|---|
| `index.html`, `style.css`, `app.js` | Page, look and interface |
| `engine.js` | Distribution functions and inverse-variance meta-analysis |
| `tools.js` | The 34 tools: inputs, checks, formulas, notes, sources |
| `tests/` | Accuracy tests |

**Use it offline:** open `index.html` in a browser.
**Put it online:** upload the five site files to any static host, such as GitHub Pages, Netlify or Cloudflare Pages.

## Tests

    node tests/run.js

Compares every tool with 2,240 reference cases made by an independent 40-digit program (`tests/oracle.py`), with published worked examples, and with simulated raw data; also checks that invalid input is refused. Run it after any change to `engine.js` or `tools.js`. To rebuild the reference cases (needs `pip install mpmath`):

    python tests/oracle.py 0 4 tests/ref0.json    # then 1, 2 and 3

## Method choices worth knowing

- Median-based means default to Luo 2018, with Wan 2014 as an option.
- Small-sample correction for Hedges' g is exact (gamma function), not the 1 - 3/(4df - 1) shortcut.
- Prediction intervals use k - 1 df, as in the current Cochrane Handbook. Older software may use k - 2.
- OR/HR to RR with a risk range uses exact bounds derived from the definition of risk, not VanderWeele's 2020 interval formula.
