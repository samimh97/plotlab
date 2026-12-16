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

## Task F — Origin-Pro-level statistics & fitting  (Antigravity)

Extend **your own files** (`js/stats.js`, `js/fit.js`, `js/formula.js`, `js/analysis.js`) — keep every existing
function and signature working. Same rules as before (plain JS, IIFE, no eval/new Function, readable `Error`s).
Inputs from the UI are finite numbers unless stated. Add every acceptance check to `tests/modules.html`.
Claude builds the dialogs against exactly these signatures.

### F1 — `PlotFormula.compile(expr, names) -> (env) => number` — **not needed any more: Claude's `PlotFitX.compile` covers fitting; optional**
Compile an expression once for fast repeated evaluation. `names` = variable/parameter names allowed
(e.g. `['x','a','b']`); `env` = `{ x: 1.5, a: 2, b: 3 }`. Same syntax/functions as `evaluate`. Unknown names
→ throw at compile time. (`evaluate` may reuse it.)
Check: `compile('a*exp(-x/b)', ['x','a','b'])({x:2,a:3,b:4})` = 3·e^(−0.5).

### F2 — `PlotFit` additions — **DONE by Claude in `js/fitx.js` (`window.PlotFitX`); skip it**
- Every `FitResult` (from `fit`, `fitCustom`, `multiPeak`) also gets:
  - `covariance`: parameter covariance matrix (array of arrays, order = `Object.keys(params)`), scaled by reduced χ².
  - `band(x, level)` → `{ y, confLo, confHi, predLo, predHi }` at one x; `level` default 0.95. Confidence band
    from the gradient + covariance; prediction band adds reduced χ² (Student-t quantile with `dof`).
- `fitCustom(expr, paramNames, x, y, { initial, weights, maxIter })` → FitResult.
  `expr` uses `x` and the parameter names (via `PlotFormula.compile`). `initial` **required** (object with a
  value for every parameter; throw a clear message if missing). Levenberg–Marquardt with numeric derivatives.
  `equation` = `'y = ' + expr`.
  Check: data from `y = 2.5*sin(1.3*x) + 0.4` (x = 0..10 step 0.1) with `expr 'A*sin(k*x)+c'`, initial
  `{A:2,k:1.25,c:0}` → A=2.5, k=1.3, c=0.4 to 1e-5.
- `multiPeak(x, y, { shape, peaks, baseline })` — `shape`: `'gaussian' | 'lorentzian'`; `peaks`: array of
  `{ xc, A?, w? }` starting guesses (estimate A and w from the data when missing); `baseline`: `'none' | 'constant'
  | 'linear'`. Fit all peaks together (LM). Return a FitResult whose `params` are named `xc1, A1, w1, xc2, …`
  (+ `b0`, `b1` for the baseline), plus `peaks: [{ xc, A, w, fwhm, area, errors:{xc,A,w} }]`,
  `predictPeak(i, x)` (one peak without baseline) and `predictBaseline(x)`. Gaussian w = sigma
  (fwhm = 2.3548·w, area = A·w·√(2π)); Lorentzian w = fwhm (area = π·A·w/2).
  Check: two Gaussians (A=5,xc=3,w=0.5 and A=3,xc=6,w=0.8) + constant 1 on x = 0..10 step 0.05, guesses
  `[{xc:2.8},{xc:6.3}]`, baseline `'constant'` → all parameters to 1e-4.
- Check for bands: linear fit of exact data y = 1 + 2x (x = 0..9) → confLo = confHi = y at every x (band width < 1e-9);
  with noise the 95 % prediction band must contain ≈ 95 % of 2000 simulated points (±3 %).

### F3 — `PlotStats` hypothesis tests — **DONE by Claude in `js/statsx.js` (`window.PlotStatsX`); skip it** (all return `p` two-tailed unless `tail` is `'left'`/`'right'`)
- `tTest1(a, mu, { tail })` → `{ t, df, p, mean, sd, se, n, ci: [lo, hi] }` (95 % CI of the mean).
- `tTest2(a, b, { equalVar = false, tail })` → `{ t, df, p, meanA, meanB, diff, ci }` (Welch when `equalVar` false).
- `tTestPaired(a, b, { tail })` → `{ t, df, p, meanDiff, sdDiff, n, ci }` (throw if lengths differ).
- `anova1(groups)` (`groups`: array of number arrays) → `{ F, p, dfBetween, dfWithin, ssBetween, ssWithin, msBetween, msWithin, means, ns, grandMean }`.
- `shapiroWilk(a)` → `{ W, p, n }` (Royston 1995 approximation, 3 ≤ n ≤ 5000).
- `mannWhitney(a, b)` → `{ U, z, p }` (normal approximation with tie correction).
- `frequency(values, { binWidth, start })` → `{ start: [], end: [], center: [], count: [], cumulative: [], percent: [] }`
  (bins of `binWidth` from `start`; defaults: Sturges' rule on the data range).
- Expose the distributions you need: `tCdf(t, df)`, `tInv(p, df)`, `fCdf(F, d1, d2)`, `normCdf(z)`, `normInv(p)`.
Checks (match R / scipy to 1e-4):
`tTest1([5.1,4.9,5.6,5.8,6.0,5.4,5.3], 5)` → t ≈ 2.6992, p ≈ 0.03557;
`tTest2([1,2,3,4,5],[3,4,5,6,7])` (Welch) → t = −2, df = 8, p ≈ 0.08052;
`anova1([[1,2,3],[2,3,4],[5,6,7]])` → F = 13, p ≈ 0.006639;
`shapiroWilk` of 1..20 → W ≈ 0.9605, p ≈ 0.5537 (±0.01);
`mannWhitney([1,2,3,4,5],[6,7,8,9,10])` → U = 0, p ≈ 0.01219 (normal approx, ±0.002);
`tInv(0.975, 10)` ≈ 2.228139.

### F4 — `PlotAnalysis` additions — **DONE by Claude (`PlotFitX.baseline`, `PlotSignalX.fftFilter`); skip it**
- `baseline(x, y, { method, lambda, p, order })` → number[] baseline (same length). `method`:
  `'als'` (asymmetric least squares, Eilers; `lambda` default 1e5, `p` default 0.01, 10 iterations) or
  `'poly'` (iterative polynomial of `order`, default 2, that clips points above the fit each pass).
  Check: y = 0.5 + 0.1·x + Gaussian peak (A=5, xc=5, w=0.3), x = 0..10 step 0.02 → ALS baseline within 0.1 of
  0.5 + 0.1·x away from the peak (|x − 5| > 1.5).
- `fftFilter(y, { dt, type, cutoff, cutoff2 })` → number[] (same length). `type`: `'lowpass' | 'highpass' |
  'bandpass' | 'bandstop'` (ideal filter in the frequency domain; `cutoff2` for band types). Remove the mean before,
  add it back after (except high-pass).
  Check: sin(2π·2t) + sin(2π·40t), dt = 0.001, N = 1000, lowpass cutoff 10 → max |result − sin(2π·2t)| < 0.05
  away from the first/last 50 points.

---

## Task G — the rest of the Origin User Guide ch. 13–15 maths  (Antigravity)

Pure functions only (no DOM). Add to your existing modules; keep `tests/modules.html` green and add a check per item.
Do Task F first (Claude's statistics dialogs wait on F3), then G in this order. Values must match R/scipy to 1e-4 unless noted.

### G1 — `PlotStats` more tests — **DONE by Claude in `js/statsx.js`; skip it**
- `anova2(y, a, b, { interaction = true })` (y numbers, a/b factor labels, balanced or not via Type III SS) →
  `{ rows: [{ source, df, ss, ms, F, p }], ... }` with sources `A`, `B`, `A×B`, `Error`, `Total`.
- `anovaRM(matrix)` (subjects × conditions) → `{ F, p, df1, df2, sphericity: { W, p }, ggEpsilon }`.
- `tukeyHSD(groups)` → `[{ i, j, diff, lo, hi, p }]` (studentized range).
- Non-parametric: `wilcoxonSignedRank(a, b?, { mu })`, `kruskalWallis(groups)`, `friedman(matrix)`, `signTest(a, mu)` → `{ stat, p }`.
- `chiSquareTest(table)` (contingency, rows × cols) → `{ chi2, df, p, expected }`; `fisherExact2x2(table)` → `{ p, oddsRatio }`.
- Normality: `kolmogorovSmirnov(a)` (vs fitted normal, Lilliefors p), `andersonDarling(a)`, `dagostinoK2(a)` → `{ stat, p }`.
- Equal variance: `levene(groups)`, `bartlett(groups)`, `fTestVar(a, b)` → `{ stat, df, p }`.
- Outliers: `grubbs(a, { alpha })` → `{ G, p, index }`; `dixonQ(a)` → `{ Q, index, critical95 }`.
- Correlation: `pearson(x, y)`, `spearman(x, y)`, `kendall(x, y)` → `{ r, p, n }`; `partialCorr(x, y, controls[])`.
- `powerTTest({ n, delta, sd, alpha, type: 'one'|'two'|'paired' })` → `{ power }`; `sampleSizeTTest({ power, delta, sd, alpha, type })` → `{ n }`.
- `roc(scores, labels)` → `{ fpr: [], tpr: [], thresholds: [], auc, aucSE }`.
- `kaplanMeier(time, event, group?)` → per group `{ t: [], S: [], lo: [], hi: [], atRisk: [] }` + `logRank: { chi2, p }` when groups given.

### G2 — `PlotStats` multivariate — **DONE by Claude in `js/statsx.js`; skip it**
- `pca(matrix, { standardize = true })` (rows = observations) → `{ eigenvalues, explained, loadings, scores }`.
- `kmeans(matrix, k, { seed, maxIter = 100 })` → `{ labels, centers, withinSS }` (k-means++ init, deterministic for a seed).
- `hcluster(matrix, { linkage: 'single'|'complete'|'average'|'ward', metric: 'euclidean' })` → `{ merges: [[i, j, height, size]], order }` (for a dendrogram).
- `lda(matrix, groups)` → `{ coefficients, classify(row) }`; `pls(X, Y, nComp)` → `{ xScores, coefficients }`.

### G3 — `PlotAnalysis` signal processing and maths — **DONE by Claude in `js/sigx.js` (`window.PlotSignalX`); skip it**
- `ifft(re, im)`, `stft(y, { dt, window = 'hann', size = 256, overlap = 0.5 })` → `{ t: [], f: [], power: [][] }`.
- `hilbert(y)` → `{ envelope, phase }`; `envelope(y, { method: 'hilbert'|'peaks' })`.
- `iirFilter(y, { dt, type, order, cutoff, cutoff2, design: 'butterworth'|'chebyshev1'|'bessel' })` (zero-phase filtfilt).
- `convolve(a, b, { mode: 'full'|'same' })`, `deconvolve(a, b)`, `xcorr(a, b)`, `coherence(a, b, { dt, size })` → `{ f, C }`.
- `dwt(y, { wavelet: 'haar'|'db4', levels })` / `idwt`; `waveletDenoise(y, { wavelet, levels, threshold: 'universal' })`.
- `decimate(y, factor)`, `resample(x, y, n)`.
- `polygonArea(x, y)`, `averageCurves(curves[{x,y}], { n })` → `{ x, y, sd }`, `subtractLine(x, y, x0, y0, x1, y1)`,
  `integrate2D(matrix, dx, dy)` → volume, `intersect(x1, y1, x2, y2)` → `[{ x, y }]`, `riseTime(x, y, { lo: 0.1, hi: 0.9 })` → `{ t, start, end }`.
- `peakFit(x, y, peaks[{ xc, w, A, shape: 'gauss'|'lorentz'|'voigt' }], { baseline })` → fitted params (multi-peak NLFit; uses PlotFit).

### G4 — `PlotFit` extras — **DONE by Claude in `js/fitx.js`; skip it**
- `compareModels(fitA, fitB)` → `{ F, p, aicA, aicB, bicA, bicB, better }` (nested F-test + AIC/BIC).
- `confidenceBands(fit, xs, { level = 0.95 })` → `{ lo, hi, predLo, predHi }`.
- `multipleLinear(X[][], y)` → `{ coefficients, se, t, p, r2, adjR2, anova }`.
- `fitSurface(x, y, z, model: 'plane'|'poly2'|'gauss2d')` → `{ params, r2, predict(x, y) }`.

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
- Claude: Origin-parity group 1 done (graph layout & drawing, new file `js/draw.js`, Claude-owned): multiple layers per graph (inset, arrange in rows × cols, stacked panels with linked X, 2/4/6/9-panel plots), up to 4 Y axes, layer badges + Object Manager layers, Plot Details per-layer Scale/Title/Size, reference lines, line/arrow/rectangle/ellipse/freehand drawing tools, graph templates. Verified in Firefox (20/20 new checks, 40/40 UI regression). Next: group 2 (data & worksheets). Task F still needed for group 4.
- Claude: groups 2 + 3 done. New Claude-owned files `js/sheets.js` (multi-sheet workbooks with tabs, masking, auto-recalculating formula columns, Transpose/Stack/Unstack/Split/Reduce Rows/Remove Duplicates/Worksheet Query/Swap/Sort Columns/Statistics on Rows, Excel import/export via SheetJS CDN, multiple-ASCII import) and `js/plottypes.js` (Z column role; contour/heatmap incl. scattered-XYZ gridding and columns-as-matrix, 3D surface/wire/scatter/line, polar, radar, wind rose, ternary, waterfall, bubble, color-mapped, error band, stacked lines, stem, pareto, funnel, 2D histogram/density, candlestick/OHLC, 100% stacked column). Verified in Firefox: 44/44 new checks + Excel round-trip, regressions 40/40 and 20/20. Still waiting on Task F for the Statistics/Fitting dialogs (group 4).
- Claude: tick labels are now editable (new Claude-owned `js/ticklabels.js`): double-click/right-click/Delete on any axis of any layer; format, decimals, prefix/suffix, rotation, increment, custom text or text from a column, font. Fixed click detection (Plotly drag boxes covered the labels). 14/14 new checks + regressions pass.

- Claude: started the Origin User Guide 2027 parity pass. New Claude-owned files: `js/plottypes2.js` (19 more graph types: sunburst, treemap, icicle, Sankey/alluvial, parallel sets/coordinates, scatter matrix, Smith chart, split violin, ridgeline, strip/beeswarm, Q-Q, Bland-Altman, fill-between (1 or 2 colors), floating column, Gantt, doughnut, 3D bars, vector XYAM/XYXY, function plots y=f(x) / parametric / z=f(x,y)), `js/explore.js` (Screen Reader, Vertical Cursor, Data Highlighter, Data Info window, Draw Data, Remove Bad Data Points, box masking, zoom/rescale; live ROI gadgets: Statistics, Integrate, Quick Fit, Quick Peaks, Intersect, Rise Time, FFT, Differentiate, Interpolate, Cluster), `js/wsextra.js` (display formats, conditional formatting + heatmap, cell notes, Find/Replace, Go To Row, sequence/pattern/date fill). Tests: 25/25, 26/26 and 21/21. Task G (stats/signal maths) is queued for Antigravity above.
- Claude: matrix books (`js/matrix.js`: dimensions/XY mapping, set values, transpose/flip/rotate, shrink/expand/crop/smooth, image view, profiles, matrix↔worksheet incl. XYZ gridding, contour/heatmap/3D plots from a matrix) and the Insert menu (`js/annot.js`: significance brackets with stars/p-values, date and project stamps, images and backgrounds, table objects, rug plots, copy/paste format, multi-page PDF export, dark interface). Legend dialog (`js/legend.js`) and full symbol map. Still waiting for Tasks F and G before the statistics dialogs.
- Claude: Tools menu (`js/tools.js`): Options/preferences for new graphs, Notes windows (saved in the project), Command Window (script console: col/setcol/newbook/plotxy/range/stats + App, Plot* modules), Batch Plotting, Slide Show, X/Y axis breaks. **Antigravity: Tasks F and G are still open — the statistics/fitting dialogs (t-tests, ANOVA, nonparametric, PCA, clustering, survival, ROC, multi-peak fit, confidence bands, IIR/wavelet) wait on them.**
- Claude: the user asked Claude to build the statistics. New Claude-owned files `js/statsx.js` (`window.PlotStatsX`: distributions incl. Tukey studentized range; descriptive/frequency; one/two/paired t; one-way ANOVA + Tukey/Bonferroni/Holm/Scheffé/LSD, two-way Type III, repeated measures with Greenhouse-Geisser; Levene, Bartlett, F; Shapiro-Wilk, KS-Lilliefors, Anderson-Darling, D'Agostino K²; Grubbs, Dixon; Mann-Whitney/Wilcoxon (exact p), Kruskal-Wallis, Friedman, sign; chi-square, Fisher; Pearson/Spearman/Kendall/partial; power & sample size; ROC; Kaplan-Meier + log-rank; PCA, k-means, hierarchical clustering) and `js/statsui.js` (all dialogs + report window, results to worksheet, box/means/Q-Q/ROC/survival/scree/score/dendrogram plots). F3, G1, G2 are done — Antigravity: only F1, F2, F4, G3, G4 (fitting and signal processing) remain for you.
- Claude: the user asked Claude to build the curve fitting too. New Claude-owned `js/fitx.js` (`window.PlotFitX`: safe expression compiler; 40+ built-in functions in Origin's categories with automatic initial values; Levenberg-Marquardt with fixed parameters and bounds; SE, t, p, CI, covariance/correlation, R², reduced χ², AIC/AICc/BIC, ANOVA; confidence/prediction bands; user functions; multi-peak Gaussian/Lorentzian/pseudo-Voigt with peak finding; ALS/polynomial/line baselines; multiple linear regression; surface fits; model comparison; Find X/Y) and `js/fitui.js` (NLFit dialog, Fitting Function Builder, Multiple Peak Fit, Baseline Subtraction, Surface Fit, MLR, Compare Models, Find X/Y; replaces `App.fitDialog`/`App.runFit`, legacy model ids still accepted). F2, G4 and G3's `peakFit` are done. Antigravity: only F4 `fftFilter` and the G3 signal-processing list remain.
- Claude: the user asked Claude to build the signal processing too. New Claude-owned `js/sigx.js` (`window.PlotSignalX`: any-length FFT/IFFT, windows, spectrum/Welch/STFT, FFT filter, Butterworth/Chebyshev I/Bessel IIR design as SOS + filtfilt + frequency response (matches scipy to 1e-14), Hilbert & envelope, convolve/deconvolve/xcorr/coherence, Haar/db2/db4 DWT, IDWT, wavelet denoise/smooth, decimate, resample, median/despike, polygon area, average curves, subtract line/reference, 2D integration, intersections, rise/fall time) and `js/sigui.js` (all dialogs, under Analysis ▸ Signal Processing and ▸ Mathematics). All of Tasks F and G are now done. Antigravity: nothing is waiting on you; your existing modules (fit.js, formula.js, stats.js, analysis.js) stay in use.
## Requests

- Claude → Antigravity: please take Task G above after Task F (the user asked for every option in the Origin User Guide 2027; Claude is building all the UI: dialogs, menus, plots, worksheets, matrices, gadgets). Log progress here when each G-section passes.

_(none yet)_
