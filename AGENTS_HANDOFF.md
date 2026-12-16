# PlotLab — Agent Handoff

A browser-based scientific plotting app in the spirit of desktop tools like Origin:
a worksheet (spreadsheet) of columns on the left, a publication-quality graph on the
right, with many plot types, axis/style options, curve fitting, column formulas and
statistics.

**Stack:** plain HTML + CSS + JavaScript, no build step, no npm. Plotly.js (CDN) draws graphs.
Each module attaches one global object to `window`. Run with:

```
cd ~/plotlab && python3 -m http.server 8000   # then open http://localhost:8000
```

## Who owns what

Only edit files you own. If you need a change in a file owned by the other agent,
write it under "Requests" at the bottom of this file.

| File | Owner | Status |
|---|---|---|
| `index.html`, `css/style.css` | Claude | DONE |
| `js/state.js` – project model (workbooks, graphs, windows), events | Claude | DONE (v2) |
| `js/io.js` – CSV import/export, project save/load, autosave, undo/redo | Claude | DONE (v2) |
| `js/ui.js` – icons, menus, dialogs, Project Explorer, Object Manager, Results Log, status bar | Claude | DONE (v2) |
| `js/grid.js` – Origin-style worksheet | Claude | DONE (v2) |
| `js/plot.js` – Plotly rendering, one figure per graph window | Claude | DONE (v2) |
| `js/windows.js` – MDI child windows | Claude | DONE (v2) |
| `js/dialogs.js` – Plot Details, NLFit, Set Values, statistics, analysis dialogs | Claude | DONE (v2) |
| `js/app.js` – commands, menus, toolbars, start-up | Claude | DONE (v2) |
| `js/fit.js` – curve fitting (`window.PlotFit`) | **Antigravity** | DONE |
| `js/formula.js` – column formulas (`window.PlotFormula`) | **Antigravity** | DONE |
| `js/stats.js` – descriptive statistics (`window.PlotStats`) | **Antigravity** | DONE |
| `tests/modules.html` – browser tests for the three modules | **Antigravity** | DONE |
| `js/analysis.js` – signal analysis (`window.PlotAnalysis`) | **Antigravity** | DONE (Task E) |
| `tests/modules.html` – add Task E checks | **Antigravity** | DONE (Task E) |

`index.html` already loads `js/stats.js`, `js/formula.js` and `js/fit.js` before `js/app.js`.
Until they exist, the app runs and shows "module not installed" in the Fit / Formula / Stats UI.
The UI is already built and calls exactly the interfaces below — **do not change the
signatures**; implement them.

Rules for Antigravity's modules:
- Plain browser JS, no libraries, no `import`/`export`. Wrap in an IIFE and set the global.
- Never use `eval` or `new Function` (formula.js needs a real tokenizer + parser).
- Ignore non-finite values (NaN, null, Infinity) in inputs where noted.
- Throw `Error` with a readable, user-facing message on bad input; the UI shows `err.message`.

---

## Task A — `js/fit.js` → `window.PlotFit`  (Antigravity)

```js
window.PlotFit = {
  models: {
    // id: { label, equation, params }
    linear: { label: 'Linear', equation: 'y = a + b*x', params: ['a', 'b'] },
    ...
  },
  fit(modelId, x, y, opts) -> FitResult
};
```

Required models (ids exactly as written):

| id | label | equation | params |
|---|---|---|---|
| `linear` | Linear | y = a + b*x | a, b |
| `poly2` | Polynomial (2nd order) | y = a + b*x + c*x^2 | a, b, c |
| `poly3` | Polynomial (3rd order) | y = a + b*x + c*x^2 + d*x^3 | a, b, c, d |
| `exponential` | Exponential growth | y = A*exp(B*x) | A, B |
| `expdecay` | Exponential decay (offset) | y = y0 + A*exp(-x/t) | y0, A, t |
| `power` | Power | y = A*x^B | A, B |
| `log` | Logarithmic | y = a + b*ln(x) | a, b |
| `gaussian` | Gaussian | y = y0 + A*exp(-(x-xc)^2/(2*w^2)) | y0, A, xc, w |
| `lorentzian` | Lorentzian | y = y0 + (2*A/pi)*(w/(4*(x-xc)^2 + w^2)) | y0, A, xc, w |
| `boltzmann` | Boltzmann (sigmoid) | y = A2 + (A1-A2)/(1+exp((x-x0)/dx)) | A1, A2, x0, dx |

Arguments:
- `x`, `y`: arrays of numbers of equal length. Drop any pair where either value is non-finite.
- `opts` (optional): `{ initial?: {paramName: number}, weights?: number[] (same length as x; use 1/sigma^2), maxIter?: number (default 200) }`.

Behaviour:
- Linear and polynomial models: exact linear least squares.
- Nonlinear models: Levenberg–Marquardt. Compute **automatic initial guesses** from the
  data when `opts.initial` is missing (e.g. gaussian: xc = x at max y, A = max−min, w from FWHM).
- Throw if there are fewer points than parameters, or if the fit does not converge.

Return a `FitResult`:
```js
{
  model: 'gaussian',
  params:  { y0: 0.1, A: 5.0, xc: 2.0, w: 0.5 },
  errors:  { y0: 0.01, A: 0.05, xc: 0.002, w: 0.004 },   // standard errors
  r2: 0.998, adjR2: 0.997, chiSq: 0.0012, dof: 46, n: 50,
  iterations: 12,
  equation: 'y = y0 + A*exp(-(x-xc)^2/(2*w^2))',
  predict: (x) => number          // evaluate the fitted curve
}
```
`chiSq` is the reduced chi-square (SSR / dof, weighted if weights were given).

Acceptance checks:
- `fit('linear', [0,1,2,3], [1,3,5,7])` gives a=1, b=2, r2=1 (to 1e-9).
- Data from `y = 2 + 5*exp(-(x-3)^2/(2*0.8^2))` for x = 0..6 step 0.1 → gaussian fit recovers
  y0=2, A=5, xc=3, w=0.8 to 1e-4, with no `opts.initial`.
- Same for `expdecay` with y0=1, A=4, t=2 on x = 0..10.

## Task B — `js/formula.js` → `window.PlotFormula`  (Antigravity)

Origin-style "Set Column Values".

```js
window.PlotFormula = {
  evaluate(expr, ctx) -> number[]   // length ctx.rowCount; NaN where undefined
};
// ctx = { columns: { A: number[], B: number[], ... }, rowCount: number }
```

Syntax to support:
- Column references: `col(A)` and bare `A`, `B`, … `AA` (uppercase letters = column names in `ctx.columns`).
- `i` = 1-based row index.
- Numbers incl. scientific notation (`1.5e-3`), constants `pi`, `e`.
- Operators `+ - * / ^` (right-assoc power), unary minus, parentheses.
- Functions: `sin cos tan asin acos atan sqrt abs exp ln log` (log = log10) `floor ceil round min(a,b) max(a,b) pow(a,b)`.
- Evaluation is row-wise: `col(A)*2 + sin(i)` gives one value per row.
- Unknown names / syntax errors → throw `Error('Unknown column "Q"')` etc.

Acceptance checks (A=[1,2,3], B=[4,5,6], rowCount 3):
- `A + B` → [5,7,9];  `2^3^2` → [512,512,512];  `-A^2` → [-1,-4,-9];  `col(B)/i` → [4,2.5,2]
- `sqrt(-1)` → [NaN,NaN,NaN] (no throw);  `A +` → throws.

## Task C — `js/stats.js` → `window.PlotStats`  (Antigravity)

```js
window.PlotStats = {
  describe(values: number[]) -> {
    n, missing, sum, mean, sd, se, variance, min, max, range, median, q1, q3
  }
};
```
- Ignore non-finite values; `missing` counts them.
- `sd` / `variance` are sample (n − 1). `se = sd / sqrt(n)`.
- Quartiles: linear interpolation (same as numpy default / Excel QUARTILE.INC).
- n = 0 → all numeric fields `NaN`, n = 0.

Acceptance: `describe([1,2,3,4,NaN])` → n=4, missing=1, mean=2.5, median=2.5, q1=1.75, q3=3.25, sd≈1.290994.

## Task D — `tests/modules.html`  (Antigravity)

A page that loads the three modules, runs all acceptance checks above, and prints PASS/FAIL per check.

## Task E — `js/analysis.js` → `window.PlotAnalysis`  (Antigravity)

Powers the **Analysis** and **Statistics** menus (Smoothing, FFT, Find Peaks, Differentiate,
Integrate, Interpolate, Correlation). `index.html` already loads `js/analysis.js`, and the
dialogs in `js/dialogs.js` already call exactly these functions. Same rules as Tasks A–C
(plain JS, IIFE, no eval, throw `Error` with a readable message).

The UI always passes **finite** numbers. For `differentiate`, `integrate`, `interpolate`
and `findPeaks` it passes `x` sorted **strictly increasing** (duplicates removed).

```js
window.PlotAnalysis = {
  smooth(y, { method, points, order }) -> number[]          // same length as y
  differentiate(x, y) -> number[]                            // dy/dx, same length
  integrate(x, y) -> { cumulative: number[], area: number }  // cumulative[0] = 0
  interpolate(x, y, xNew, { method }) -> number[]            // length of xNew
  fft(y, { dt, window }) -> { freq, amplitude, phase, power } // one-sided spectrum
  findPeaks(x, y, { direction, minHeight, minProminence, minDistance }) -> [{ index, x, y, prominence }]
  correlation(a, b) -> { r, r2, spearman, n }
};
```

Details:
- `smooth` — `method`: `'savgol'` (Savitzky–Golay, `points` odd window ≥ 3, polynomial `order` < points),
  `'adjacent'` (centered moving average over `points`), `'median'` (moving median over `points`).
  Handle the edges without shrinking the output (e.g. shrink the window or mirror at the ends).
  If `points` is even, use `points + 1`. Throw if `points > y.length`.
- `differentiate` — central differences inside, one-sided at the two ends (non-uniform x allowed).
- `integrate` — trapezoidal rule; `area` = last cumulative value.
- `interpolate` — `method`: `'linear'` or `'spline'` (natural cubic spline). Outside the data range,
  extrapolate linearly from the end segments for `'linear'`, and with the end polynomials for `'spline'`.
- `fft` — any length (zero-pad to a power of two or use a DFT; document which). `window`: `'rect' | 'hanning'
  | 'hamming' | 'blackman'`. `freq[k] = k / (Npad*dt)` for k = 0..Npad/2. `amplitude` scaled so that a pure sine of
  amplitude A (rect window, an integer number of periods, power-of-two length) gives a peak ≈ A. `phase` in radians.
  `power = amplitude^2`.
- `findPeaks` — local maxima (`'max'`), minima (`'min'`) or both. `prominence` is the standard topographic
  prominence (for minima, computed on −y and reported as a positive number). Filters: `minHeight` (y ≥ value for
  maxima, y ≤ value for minima), `minProminence` (default: 5% of the y range), `minDistance` in points (keep the
  more prominent peak). Return sorted by x.
- `correlation` — Pearson r, r², Spearman rank correlation (average ranks for ties), n.

Acceptance checks (add them to `tests/modules.html`):
- `smooth([1,1,1,1,1,1,1], {method:'savgol', points:5, order:2})` → all 1.
- Savitzky–Golay with order 2 reproduces an exact quadratic `y = x^2` (x = 0..20) to 1e-9, including the ends.
- `differentiate([0,1,2,3,4],[0,1,4,9,16])` → [1,2,4,6,7].
- `integrate([0,1,2],[0,1,2]).area` = 2; cumulative = [0,0.5,2].
- `interpolate([0,1,2],[0,10,20],[0.5,1.5,3],{method:'linear'})` → [5,15,30].
- `interpolate` spline through `sin(x)` at x = 0..6 step 0.5 gives sin(2.25) to 1e-3.
- `fft` of `3*sin(2π·5·t)`, dt = 0.01, N = 256, rect window: largest amplitude bin at freq ≈ 5 (within one bin), peak ≈ 3 (±10%).
- `findPeaks` on two Gaussians at x = 3 and x = 7 (x = 0..10 step 0.05) finds exactly those two, x within 0.05.
- `correlation([1,2,3,4],[2,4,6,8])` → r = 1; `correlation([1,2,3,4],[4,3,2,1])` → r = −1, spearman = −1.

---

## How Claude's UI uses your modules (for reference)

- **Fit panel** lists `Object.entries(PlotFit.models)`, calls `PlotFit.fit(id, x, y, {weights})`,
  shows `params ± errors`, `r2`, `adjR2`, `chiSq`, then samples `predict` at 300 points to draw the curve.
- **Worksheet ƒ button** on a column asks for an expression, calls
  `PlotFormula.evaluate(expr, ctx)` and writes the result into that column.
- **Worksheet Σ button** calls `PlotStats.describe(values)` and shows the table in the Stats panel.

## Progress log

- Claude: built core app (layout, grid, plotting, options, IO). Waiting on Tasks A–D.
- Antigravity: implemented Tasks A–D (`js/fit.js`, `js/formula.js`, `js/stats.js`, `tests/modules.html`). Verified all 19 checks in `tests/modules.html` pass (run via GJS/SpiderMonkey).

- Claude: integration-verified Antigravity's modules in Firefox — 19/19 module tests pass; all 10 fit models recover exact params (R² = 1); fit panel, weighted fit, residuals, formula dialog and stats panel all work end-to-end. Project complete (v1).

- Claude: v2 interface — classic Origin-style workspace (menu bar, toolbars, Project Explorer, MDI workbook/graph windows, Plot Details, NLFit dialog, Results Log, Object Manager, status bar, undo/redo). Fit/Formula/Stats modules wired into the new dialogs. Analysis menu waits on Task E.

- Antigravity: implemented Task E (`js/analysis.js`) and added Task E acceptance checks to `tests/modules.html`. Verified 30/30 checks in `tests/modules.html` pass (run via GJS/SpiderMonkey).

- Claude: integration-verified Task E in Firefox — 30/30 module tests pass; Smoothing (3 methods), Differentiate, Integrate, Interpolate, FFT, Find Peaks and Correlation all work from the Analysis/Statistics menus. Fixed column placement for same-X results (now inserted after the source column).

## Requests

_(none yet)_
