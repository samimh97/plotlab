/* PlotLab — curve fitting engine (owner: Claude). window.PlotFitX
   Safe expression compiler, Origin-style built-in fitting functions (Polynomial, Exponential, Growth/Sigmoidal,
   Peak, Power, Logarithm, Rational, Periodic), Levenberg-Marquardt with fixed parameters and bounds, full fit
   statistics (SE, t, p, CI, covariance, R², reduced χ², AIC/AICc/BIC, ANOVA), confidence & prediction bands,
   user-defined functions, multi-peak fitting, peak finding, baselines (ALS / iterative polynomial / line),
   multiple linear regression, surface fitting, nested-model comparison and Find X/Y.
   Uses window.PlotStatsX (statsx.js) for the t and F distributions. */
(function () {
  'use strict';
  const fin = Number.isFinite;
  const ST = () => window.PlotStatsX;
  const LN2 = Math.LN2, SQPI = Math.sqrt(Math.PI);

  /* ====================================================================== */
  /* Expression compiler (no eval)                                           */
  /* ====================================================================== */
  const erf = (x) => (ST() ? ST().erf(x) : (() => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; })());
  const FUN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
    exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, abs: Math.abs,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, pow: Math.pow, min: Math.min, max: Math.max,
    erf, erfc: (x) => 1 - erf(x), sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
    gamma: (x) => (ST() ? Math.exp(ST().lgamma(x)) * (x < 0 && Math.floor(-x) % 2 === 0 ? -1 : 1) : NaN),
    step: (x) => (x >= 0 ? 1 : 0)
  };
  const CONST = { pi: Math.PI, e: Math.E };
  function tokenize(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
      if (num) { out.push({ t: 'n', v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
      if (id) { out.push({ t: 'i', v: id[0] }); i += id[0].length; continue; }
      if (c === '*' && s[i + 1] === '*') { out.push({ t: 'o', v: '^' }); i += 2; continue; }
      if ('+-*/^(),'.includes(c)) { out.push({ t: 'o', v: c }); i++; continue; }
      throw new Error(`Unexpected character "${c}" in expression`);
    }
    return out;
  }
  /** Compile `expr` over variable `names` → fn(array of values in `names` order). */
  function compileArr(expr, names) {
    if (typeof expr !== 'string' || !expr.trim()) throw new Error('Empty expression');
    const toks = tokenize(expr), idx = new Map(names.map((n, i) => [n, i])); let p = 0;
    const peek = () => toks[p], take = (v) => { const t = toks[p]; if (!t || (v && t.v !== v)) throw new Error(v ? `Expected "${v}"` : 'Unexpected end of expression'); p++; return t; };
    const isOp = (v) => toks[p] && toks[p].t === 'o' && toks[p].v === v;
    function expr0() { let a = term(); while (isOp('+') || isOp('-')) { const o = take().v, l = a, r = term(); a = o === '+' ? (v) => l(v) + r(v) : (v) => l(v) - r(v); } return a; }
    function term() { let a = unary(); while (isOp('*') || isOp('/')) { const o = take().v, l = a, r = unary(); a = o === '*' ? (v) => l(v) * r(v) : (v) => l(v) / r(v); } return a; }
    function unary() { if (isOp('-')) { take(); const a = unary(); return (v) => -a(v); } if (isOp('+')) { take(); return unary(); } return power(); }
    function power() { const a = atom(); if (isOp('^')) { take(); const b = unary(); return (v) => Math.pow(a(v), b(v)); } return a; }
    function atom() {
      const t = take();
      if (t.t === 'n') { const c = t.v; return () => c; }
      if (t.t === 'o' && t.v === '(') { const a = expr0(); take(')'); return a; }
      if (t.t === 'i') {
        if (isOp('(')) {
          const f = FUN[t.v.toLowerCase()]; if (!f) throw new Error(`Unknown function "${t.v}"`);
          take('('); const args = []; if (!isOp(')')) { args.push(expr0()); while (isOp(',')) { take(); args.push(expr0()); } } take(')');
          if (args.length === 1) { const a = args[0]; return (v) => f(a(v)); }
          if (args.length === 2) { const a = args[0], b = args[1]; return (v) => f(a(v), b(v)); }
          return (v) => f(...args.map((g) => g(v)));
        }
        if (idx.has(t.v)) { const k = idx.get(t.v); return (v) => v[k]; }
        if (t.v in CONST) { const c = CONST[t.v]; return () => c; }
        throw new Error(`Unknown name "${t.v}"`);
      }
      throw new Error(`Unexpected "${t.v}"`);
    }
    const f = expr0(); if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}"`);
    return f;
  }
  /** Compile → fn(env object). */
  function compile(expr, names) { const f = compileArr(expr, names); return (env) => f(names.map((n) => env[n])); }
  const identifiers = (expr) => [...new Set(tokenize(expr).filter((t, i, a) => t.t === 'i' && !(a[i + 1] && a[i + 1].v === '(') && !(t.v in CONST)).map((t) => t.v))];

  /* ====================================================================== */
  /* Small linear algebra                                                    */
  /* ====================================================================== */
  function solve(A, b) {              // Gaussian elimination, partial pivoting; returns null if singular
    const n = b.length, M = A.map((r, i) => r.slice().concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (!(Math.abs(M[piv][c]) > 1e-300)) return null;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; }
    return x.every(fin) ? x : null;
  }
  function inverse(A) {
    const n = A.length, M = A.map((r, i) => r.concat(A.map((_, j) => (i === j ? 1 : 0))));
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (!(Math.abs(M[piv][c]) > 1e-300)) return null;
      [M[c], M[piv]] = [M[piv], M[c]];
      const d = M[c][c]; for (let k = 0; k < 2 * n; k++) M[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r) => r.slice(n));
  }
  /** Weighted linear least squares on basis rows B[i] (k values each). → { coef, rss } or null. */
  function linLS(B, y, w) {
    const k = B[0].length, A = Array.from({ length: k }, () => new Array(k).fill(0)), g = new Array(k).fill(0);
    for (let i = 0; i < y.length; i++) { const wi = w ? w[i] : 1, b = B[i]; for (let a = 0; a < k; a++) { g[a] += wi * b[a] * y[i]; for (let c = a; c < k; c++) A[a][c] += wi * b[a] * b[c]; } }
    for (let a = 0; a < k; a++) for (let c = 0; c < a; c++) A[a][c] = A[c][a];
    const coef = solve(A, g); if (!coef) return null;
    let rss = 0; for (let i = 0; i < y.length; i++) { let f = 0; for (let a = 0; a < k; a++) f += coef[a] * B[i][a]; rss += (w ? w[i] : 1) * (y[i] - f) ** 2; }
    return fin(rss) ? { coef, rss } : null;
  }

  /* ====================================================================== */
  /* Levenberg–Marquardt                                                     */
  /* ====================================================================== */
  /** model(i, p) → prediction for point i. Returns { p, cov (free × free, unscaled), free, iterations, converged, rss }. */
  function lm(model, n, y, w, p0, o) {
    o = o || {};
    const P = p0.length, fixed = o.fixed || [], lo = o.lower || [], hi = o.upper || [];
    const free = []; for (let j = 0; j < P; j++) if (!fixed[j]) free.push(j);
    const m = free.length, maxIter = o.maxIter || 400, tol = o.tol || 1e-10;
    const clamp = (p) => { for (let j = 0; j < P; j++) { if (fin(lo[j]) && p[j] < lo[j]) p[j] = lo[j]; if (fin(hi[j]) && p[j] > hi[j]) p[j] = hi[j]; } return p; };
    const resid = (p) => { const r = new Float64Array(n); let s = 0; for (let i = 0; i < n; i++) { const f = model(i, p); r[i] = y[i] - f; s += w[i] * r[i] * r[i]; } return { r, s: fin(s) ? s : Infinity }; };
    const jac = (p) => {
      const J = Array.from({ length: n }, () => new Float64Array(m));
      free.forEach((j, c) => {
        const h = 1e-6 * Math.max(Math.abs(p[j]), 1e-6), a = p.slice(), b = p.slice(); a[j] += h; b[j] -= h;
        for (let i = 0; i < n; i++) { const d = (model(i, a) - model(i, b)) / (2 * h); J[i][c] = fin(d) ? d : 0; }
      });
      return J;
    };
    const normal = (J, r) => {
      const A = Array.from({ length: m }, () => new Array(m).fill(0)), g = new Array(m).fill(0);
      for (let i = 0; i < n; i++) { const Ji = J[i], wi = w[i]; if (!wi) continue; for (let a = 0; a < m; a++) { const v = wi * Ji[a]; if (!v) continue; g[a] += v * r[i]; for (let c = a; c < m; c++) A[a][c] += v * Ji[c]; } }
      for (let a = 0; a < m; a++) for (let c = 0; c < a; c++) A[a][c] = A[c][a];
      return { A, g };
    };
    let p = clamp(p0.slice()), cur = resid(p);
    if (!fin(cur.s)) throw new Error('The model cannot be evaluated at the initial parameter values (check the initial values)');
    let lambda = 1e-3, it = 0, converged = m === 0;
    while (!converged && it < maxIter) {
      it++;
      const J = jac(p), { A, g } = normal(J, cur.r);
      const dmax = Math.max(...A.map((r, a) => r[a]), 1e-300);
      let improved = false;
      while (lambda < 1e16) {
        const Ad = A.map((r, a) => r.map((v, c) => (a === c ? v + lambda * Math.max(v, 1e-12 * dmax) : v)));
        const d = solve(Ad, g);
        if (d) {
          const pn = p.slice(); free.forEach((j, c) => { pn[j] += d[c]; }); clamp(pn);
          const nt = resid(pn);
          if (nt.s <= cur.s) {
            const rel = (cur.s - nt.s) / Math.max(cur.s, 1e-300);
            const step = Math.max(...free.map((j) => Math.abs(pn[j] - p[j]) / Math.max(Math.abs(p[j]), 1e-12)), 0);
            p = pn; cur = nt; lambda = Math.max(lambda / 10, 1e-15); improved = true;
            if (rel < tol || step < 1e-12 || cur.s === 0) converged = true;
            break;
          }
        }
        lambda *= 10;
      }
      if (!improved) { converged = true; break; }          // no downhill step: at a minimum (to machine precision)
    }
    let cov = null;
    if (m) {
      const { A } = normal(jac(p), cur.r);
      cov = inverse(A);
      if (!cov) { const tr = A.reduce((s, r, a) => s + r[a], 0) || 1; cov = inverse(A.map((r, a) => r.map((v, c) => (a === c ? v + 1e-12 * tr : v)))); }
    }
    return { p, cov, free, iterations: it, converged, rss: cur.s, resid: cur.r };
  }

  /* ====================================================================== */
  /* Result object                                                           */
  /* ====================================================================== */
  function tq(level, dof) { const s = ST(); return s && dof > 0 ? s.tInv(1 - (1 - level) / 2, dof) : 1.959964; }
  function pT(t, dof) { const s = ST(); return s && dof > 0 && fin(t) ? 2 * (1 - s.tCdf(Math.abs(t), dof)) : NaN; }
  /** Build the full result. f(X, p) predicts at one point X. */
  function makeResult(f, X, y, w, names, sol, o) {
    const n = X.length, P = names.length, k = sol.free.length, dof = n - k, level = o.level || 0.95;
    const rss = sol.rss, red = dof > 0 ? rss / dof : NaN, scale = o.scaleErrors === false ? 1 : red;
    let sw = 0, swy = 0, swyy = 0; for (let i = 0; i < n; i++) { sw += w[i]; swy += w[i] * y[i]; swyy += w[i] * y[i] * y[i]; }
    const ym = swy / sw; let sst = 0; for (let i = 0; i < n; i++) sst += w[i] * (y[i] - ym) ** 2;
    const r2 = sst > 0 ? 1 - rss / sst : rss === 0 ? 1 : 0, adjR2 = dof > 0 && n > 1 ? 1 - (1 - r2) * (n - 1) / dof : NaN;
    const cov = Array.from({ length: P }, () => new Array(P).fill(0));
    if (sol.cov) sol.free.forEach((a, i) => sol.free.forEach((b, j) => { cov[a][b] = sol.cov[i][j] * (fin(scale) ? scale : 1); }));
    const params = {}, errors = {}, t = {}, p = {}, lcl = {}, ucl = {}, fixed = {}, q = tq(level, dof);
    names.forEach((nm, j) => {
      params[nm] = sol.p[j]; fixed[nm] = !sol.free.includes(j);
      const se = fixed[nm] ? NaN : Math.sqrt(Math.max(cov[j][j], 0));
      errors[nm] = se; t[nm] = sol.p[j] / se; p[nm] = pT(t[nm], dof); lcl[nm] = sol.p[j] - q * se; ucl[nm] = sol.p[j] + q * se;
    });
    const corr = cov.map((r, a) => r.map((v, b) => (cov[a][a] > 0 && cov[b][b] > 0 ? v / Math.sqrt(cov[a][a] * cov[b][b]) : a === b ? 1 : 0)));
    const K = k + 1, lnL = n * Math.log(rss / n);
    const aic = lnL + 2 * K, aicc = n - K - 1 > 0 ? aic + 2 * K * (K + 1) / (n - K - 1) : NaN, bic = lnL + K * Math.log(n);
    const dfm = Math.max(k - 1, 1), ssm = k > 1 ? sst - rss : swyy - rss, F = (ssm / dfm) / red;
    const anova = { model: { df: dfm, ss: ssm, ms: ssm / dfm }, error: { df: dof, ss: rss, ms: red }, total: { df: k > 1 ? n - 1 : n, ss: k > 1 ? sst : swyy },
      corrected: k > 1, F, p: ST() && fin(F) && dof > 0 ? 1 - ST().fCdf(F, dfm, dof) : NaN };
    const pv = sol.p.slice(), predict = (x) => f(x, pv);
    const grad = (x) => sol.free.map((j) => { const h = 1e-6 * Math.max(Math.abs(pv[j]), 1e-6), a = pv.slice(), b = pv.slice(); a[j] += h; b[j] -= h; return (f(x, a) - f(x, b)) / (2 * h); });
    const band = (x, lev) => {
      const qq = tq(lev || level, dof), g = grad(x); let v = 0;
      sol.free.forEach((a, i) => sol.free.forEach((b, j) => { v += g[i] * cov[a][b] * g[j]; }));
      const yv = predict(x), c = qq * Math.sqrt(Math.max(v, 0)), pp = qq * Math.sqrt(Math.max(v, 0) + (fin(red) ? red : 0));
      return { y: yv, confLo: yv - c, confHi: yv + c, predLo: yv - pp, predHi: yv + pp };
    };
    const fitted = X.map((x) => predict(x)), residuals = y.map((v, i) => v - fitted[i]);
    return { params, errors, t, p, lcl, ucl, fixed, paramNames: names.slice(), values: pv, covariance: cov, correlation: corr,
      n, k, dof, rss, chiSq: red, redChiSq: red, rmse: Math.sqrt(red), r2, adjR2, aic, aicc, bic, anova, level,
      iterations: sol.iterations, converged: sol.converged, predict, band, fitted, residuals };
  }

  /* ====================================================================== */
  /* Built-in functions                                                      */
  /* ====================================================================== */
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  function prep(x, y) {
    const idx = x.map((_, i) => i).sort((a, b) => x[a] - x[b]), xs = idx.map((i) => x[i]), ys = idx.map((i) => y[i]), n = xs.length;
    let imax = 0, imin = 0; ys.forEach((v, i) => { if (v > ys[imax]) imax = i; if (v < ys[imin]) imin = i; });
    const k = Math.max(1, Math.round(n / 10));
    return { xs, ys, n, imax, imin, xmin: xs[0], xmax: xs[n - 1], xr: xs[n - 1] - xs[0] || 1, ymin: ys[imin], ymax: ys[imax], left: mean(ys.slice(0, k)), right: mean(ys.slice(-k)) };
  }
  const logspace = (a, b, n) => Array.from({ length: n }, (_, i) => a * Math.pow(b / a, i / (n - 1)));
  const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  function crossX(d, level, fromRight) {
    const { xs, ys } = d, n = xs.length;
    for (let s = 0; s < n - 1; s++) {
      const i = fromRight ? n - 2 - s : s, a = ys[i] - level, b = ys[i + 1] - level;
      if (a === 0) return xs[i];
      if (a * b < 0) return xs[i] + (xs[i + 1] - xs[i]) * a / (a - b);
    }
    return (d.xmin + d.xmax) / 2;
  }
  function peakInit(d) {
    const up = d.ymax - Math.max(d.left, d.right) >= Math.min(d.left, d.right) - d.ymin;
    const base = up ? Math.min(d.left, d.right) : Math.max(d.left, d.right), i = up ? d.imax : d.imin, H = d.ys[i] - base, half = base + H / 2;
    const above = (v) => (up ? v > half : v < half);
    let j = i; while (j > 0 && above(d.ys[j])) j--;
    let k = i; while (k < d.n - 1 && above(d.ys[k])) k++;
    const xl = j < i && !above(d.ys[j]) ? d.xs[j] + (d.xs[j + 1] - d.xs[j]) * (half - d.ys[j]) / (d.ys[j + 1] - d.ys[j]) : NaN;
    const xr = k > i && !above(d.ys[k]) ? d.xs[k - 1] + (d.xs[k] - d.xs[k - 1]) * (half - d.ys[k - 1]) / (d.ys[k] - d.ys[k - 1]) : NaN;
    let fwhm = fin(xl) && fin(xr) ? xr - xl : fin(xl) ? 2 * (d.xs[i] - xl) : fin(xr) ? 2 * (xr - d.xs[i]) : d.xr / 5;
    if (!(fwhm > 0)) fwhm = d.xr / 5;
    return { y0: base, xc: d.xs[i], H, fwhm };
  }
  /** Grid search over nonlinear parameters with linear least squares for the rest. */
  function gridInit(d, grids, basis, assemble) {
    let best = null;
    const rec = (k, g) => {
      if (k === grids.length) {
        const B = d.xs.map((x) => basis(x, g)); if (!B.every((r) => r.every(fin))) return;
        const r = linLS(B, d.ys); if (r && (!best || r.rss < best.rss)) { const p = assemble(g, r.coef); if (p.every(fin)) best = { rss: r.rss, p }; }
        return;
      }
      grids[k].forEach((v) => rec(k + 1, g.concat([v])));
    };
    rec(0, []);
    return best ? best.p : null;
  }
  const sigGrid = (d) => ({ x0s: linspace(d.xmin + 0.05 * d.xr, d.xmax - 0.05 * d.xr, 19), ws: logspace(d.xr / 200, d.xr, 12) });
  const posX = (d) => { const p = d.xs.filter((v) => v > 0); return p.length ? { lo: p[0], hi: p[p.length - 1] } : { lo: 1e-3, hi: 1 }; };

  const MODELS = {};
  function def(id, cat, label, eq, params, f, init, extra) { MODELS[id] = Object.assign({ id, cat, label, equation: eq, params, f, init }, extra || {}); }

  /* --- Polynomial --- */
  def('line', 'Polynomial', 'Line', 'y = A + B*x', ['A', 'B'], (x, p) => p[0] + p[1] * x, (d) => { const r = linLS(d.xs.map((x) => [1, x]), d.ys); return r ? r.coef : [0, 1]; }, { linear: true });
  for (let k = 2; k <= 9; k++) {
    const names = ['A'].concat(Array.from({ length: k }, (_, i) => 'B' + (i + 1)));
    def('poly' + k, 'Polynomial', `Polynomial (order ${k})`, 'y = A + ' + names.slice(1).map((b, i) => `${b}*x${i ? '^' + (i + 1) : ''}`).join(' + '), names,
      (x, p) => { let s = 0; for (let i = p.length - 1; i >= 0; i--) s = s * x + p[i]; return s; },
      (d) => { const c = (d.xmin + d.xmax) / 2, h = d.xr / 2; const r = linLS(d.xs.map((x) => Array.from({ length: k + 1 }, (_, i) => Math.pow((x - c) / h, i))), d.ys); if (!r) return names.map(() => 0);
        // expand the centred/scaled polynomial back to powers of x
        const out = new Array(k + 1).fill(0); const binom = (a, b) => { let v = 1; for (let i = 1; i <= b; i++) v = v * (a - b + i) / i; return v; };
        r.coef.forEach((a, i) => { for (let j = 0; j <= i; j++) out[j] += a * binom(i, j) * Math.pow(-c, i - j) / Math.pow(h, i); });
        return out; }, { linear: true });
  }
  /* --- Exponential --- */
  const tGrid = (d) => logspace(d.xr / 300, d.xr * 5, 40);
  def('ExpDec1', 'Exponential', 'ExpDec1 (exponential decay)', 'y = y0 + A1*exp(-x/t1)', ['y0', 'A1', 't1'], (x, p) => p[0] + p[1] * Math.exp(-x / p[2]),
    (d) => gridInit(d, [tGrid(d)], (x, g) => [1, Math.exp(-(x - d.xmin) / g[0])], (g, c) => [c[0], c[1] * Math.exp(d.xmin / g[0]), g[0]]) || [d.right, d.left - d.right, d.xr / 3]);
  def('ExpDec2', 'Exponential', 'ExpDec2 (two-phase decay)', 'y = y0 + A1*exp(-x/t1) + A2*exp(-x/t2)', ['y0', 'A1', 't1', 'A2', 't2'],
    (x, p) => p[0] + p[1] * Math.exp(-x / p[2]) + p[3] * Math.exp(-x / p[4]),
    (d) => { const T = logspace(d.xr / 300, d.xr * 5, 16); let best = null;
      T.forEach((a, i) => T.slice(i + 2).forEach((b) => { const B = d.xs.map((x) => [1, Math.exp(-(x - d.xmin) / a), Math.exp(-(x - d.xmin) / b)]); const r = linLS(B, d.ys); if (r && (!best || r.rss < best.rss)) best = { rss: r.rss, p: [r.coef[0], r.coef[1] * Math.exp(d.xmin / a), a, r.coef[2] * Math.exp(d.xmin / b), b] }; }));
      return best && best.p.every(fin) ? best.p : [d.right, (d.left - d.right) / 2, d.xr / 10, (d.left - d.right) / 2, d.xr / 2]; });
  def('ExpDec3', 'Exponential', 'ExpDec3 (three-phase decay)', 'y = y0 + A1*exp(-x/t1) + A2*exp(-x/t2) + A3*exp(-x/t3)', ['y0', 'A1', 't1', 'A2', 't2', 'A3', 't3'],
    (x, p) => p[0] + p[1] * Math.exp(-x / p[2]) + p[3] * Math.exp(-x / p[4]) + p[5] * Math.exp(-x / p[6]),
    (d) => { const T = logspace(d.xr / 300, d.xr * 5, 11); let best = null;
      for (let i = 0; i < T.length; i++) for (let j = i + 2; j < T.length; j++) for (let k = j + 2; k < T.length; k++) {
        const B = d.xs.map((x) => [1, Math.exp(-(x - d.xmin) / T[i]), Math.exp(-(x - d.xmin) / T[j]), Math.exp(-(x - d.xmin) / T[k])]); const r = linLS(B, d.ys);
        if (r && (!best || r.rss < best.rss)) best = { rss: r.rss, p: [r.coef[0], r.coef[1] * Math.exp(d.xmin / T[i]), T[i], r.coef[2] * Math.exp(d.xmin / T[j]), T[j], r.coef[3] * Math.exp(d.xmin / T[k]), T[k]] }; }
      return best && best.p.every(fin) ? best.p : [d.right, 1, d.xr / 20, 1, d.xr / 5, 1, d.xr]; });
  def('ExpGro1', 'Exponential', 'ExpGro1 (exponential growth)', 'y = y0 + A1*exp(x/t1)', ['y0', 'A1', 't1'], (x, p) => p[0] + p[1] * Math.exp(x / p[2]),
    (d) => gridInit(d, [tGrid(d)], (x, g) => [1, Math.exp((x - d.xmax) / g[0])], (g, c) => [c[0], c[1] * Math.exp(-d.xmax / g[0]), g[0]]) || [d.left, 1, d.xr / 3]);
  def('ExpAssoc', 'Exponential', 'ExpAssoc (exponential association)', 'y = y0 + A1*(1 - exp(-x/t1))', ['y0', 'A1', 't1'], (x, p) => p[0] + p[1] * (1 - Math.exp(-x / p[2])),
    (d) => gridInit(d, [tGrid(d)], (x, g) => [1, 1 - Math.exp(-x / g[0])], (g, c) => [c[0], c[1], g[0]]) || [d.left, d.right - d.left, d.xr / 3]);
  def('Exponential', 'Exponential', 'Exponential (y0 + A·e^(R0·x))', 'y = y0 + A*exp(R0*x)', ['y0', 'A', 'R0'], (x, p) => p[0] + p[1] * Math.exp(p[2] * x),
    (d) => { const R = tGrid(d).map((t) => 1 / t); const xc = d.xmin; return gridInit(d, [R.concat(R.map((r) => -r))], (x, g) => [1, Math.exp(g[0] * (x - xc))], (g, c) => [c[0], c[1] * Math.exp(-g[0] * xc), g[0]]) || [0, 1, 1 / d.xr]; });
  def('Exp2PMod1', 'Exponential', 'Exp2PMod1 (a·e^(b·x))', 'y = a*exp(b*x)', ['a', 'b'], (x, p) => p[0] * Math.exp(p[1] * x),
    (d) => { const s = d.ys.every((v) => v > 0) ? 1 : d.ys.every((v) => v < 0) ? -1 : 0;
      if (s) { const r = linLS(d.xs.map((x) => [1, x]), d.ys.map((v) => Math.log(s * v))); if (r) return [s * Math.exp(r.coef[0]), r.coef[1]]; }
      const R = tGrid(d).map((t) => 1 / t); return gridInit(d, [R.concat(R.map((r) => -r))], (x, g) => [Math.exp(g[0] * x)], (g, c) => [c[0], g[0]]) || [1, 0]; });
  /* --- Growth / Sigmoidal --- */
  def('Boltzmann', 'Growth/Sigmoidal', 'Boltzmann', 'y = A2 + (A1 - A2)/(1 + exp((x - x0)/dx))', ['A1', 'A2', 'x0', 'dx'], (x, p) => p[1] + (p[0] - p[1]) / (1 + Math.exp((x - p[2]) / p[3])),
    (d) => { const g = sigGrid(d); return gridInit(d, [g.x0s, g.ws], (x, q) => { const s = 1 / (1 + Math.exp((x - q[0]) / q[1])); return [s, 1 - s]; }, (q, c) => [c[0], c[1], q[0], q[1]]) || [d.left, d.right, crossX(d, (d.left + d.right) / 2), d.xr / 10]; });
  def('SLogistic1', 'Growth/Sigmoidal', 'SLogistic1 (logistic growth)', 'y = a/(1 + exp(-k*(x - xc)))', ['a', 'xc', 'k'], (x, p) => p[0] / (1 + Math.exp(-p[2] * (x - p[1]))),
    (d) => { const g = sigGrid(d); const ks = g.ws.map((w) => 1 / w); return gridInit(d, [g.x0s, ks.concat(ks.map((k) => -k))], (x, q) => [1 / (1 + Math.exp(-q[1] * (x - q[0])))], (q, c) => [c[0], q[0], q[1]]) || [d.ymax, (d.xmin + d.xmax) / 2, 4 / d.xr]; });
  def('Logistic', 'Growth/Sigmoidal', 'Logistic (dose-response, x > 0)', 'y = A2 + (A1 - A2)/(1 + (x/x0)^p)', ['A1', 'A2', 'x0', 'p'], (x, p) => p[1] + (p[0] - p[1]) / (1 + Math.pow(x / p[2], p[3])),
    (d) => { const px = posX(d); return gridInit(d, [logspace(px.lo, px.hi, 20), [0.5, 1, 1.5, 2, 3, 4, 6]], (x, q) => { const s = 1 / (1 + Math.pow(x / q[0], q[1])); return [s, 1 - s]; }, (q, c) => [c[0], c[1], q[0], q[1]]) || [d.left, d.right, (px.lo + px.hi) / 2, 1]; });
  def('DoseResp', 'Growth/Sigmoidal', 'DoseResp (log-dose response)', 'y = A1 + (A2 - A1)/(1 + 10^((LOGx0 - x)*p))', ['A1', 'A2', 'LOGx0', 'p'], (x, p) => p[0] + (p[1] - p[0]) / (1 + Math.pow(10, (p[2] - x) * p[3])),
    (d) => { const g = sigGrid(d); return gridInit(d, [g.x0s, g.ws.map((w) => 1 / w)], (x, q) => { const s = 1 / (1 + Math.pow(10, (q[0] - x) * q[1])); return [1 - s, s]; }, (q, c) => [c[0], c[1], q[0], q[1]]) || [d.left, d.right, (d.xmin + d.xmax) / 2, 1]; });
  def('Hill', 'Growth/Sigmoidal', 'Hill', 'y = START + (END - START)*x^n/(k^n + x^n)', ['START', 'END', 'k', 'n'], (x, p) => p[0] + (p[1] - p[0]) * Math.pow(x, p[3]) / (Math.pow(p[2], p[3]) + Math.pow(x, p[3])),
    (d) => { const px = posX(d); return gridInit(d, [logspace(px.lo, px.hi, 20), [0.5, 1, 1.5, 2, 3, 4, 6]], (x, q) => { const h = Math.pow(x, q[1]) / (Math.pow(q[0], q[1]) + Math.pow(x, q[1])); return [1 - h, h]; }, (q, c) => [c[0], c[1], q[0], q[1]]) || [d.left, d.right, (px.lo + px.hi) / 2, 1]; });
  def('Gompertz', 'Growth/Sigmoidal', 'Gompertz', 'y = a*exp(-exp(-k*(x - xc)))', ['a', 'xc', 'k'], (x, p) => p[0] * Math.exp(-Math.exp(-p[2] * (x - p[1]))),
    (d) => { const g = sigGrid(d); return gridInit(d, [g.x0s, g.ws.map((w) => 1 / w)], (x, q) => [Math.exp(-Math.exp(-q[1] * (x - q[0])))], (q, c) => [c[0], q[0], q[1]]) || [d.ymax, (d.xmin + d.xmax) / 2, 4 / d.xr]; });
  def('Weibull', 'Growth/Sigmoidal', 'Weibull CDF (growth)', 'y = A*(1 - exp(-(x/xc)^k))', ['A', 'xc', 'k'], (x, p) => p[0] * (1 - Math.exp(-Math.pow(x / p[1], p[2]))),
    (d) => { const px = posX(d); return gridInit(d, [logspace(px.lo, px.hi * 2, 20), [0.5, 1, 1.5, 2, 3, 5]], (x, q) => [1 - Math.exp(-Math.pow(Math.max(x, 0) / q[0], q[1]))], (q, c) => [c[0], q[0], q[1]]) || [d.ymax, px.hi / 2, 2]; });
  /* --- Peak functions --- */
  const pk = (d) => peakInit(d);
  def('Gauss', 'Peak Functions', 'Gauss (area form, w = 2σ)', 'y = y0 + (A/(w*sqrt(pi/2)))*exp(-2*((x - xc)/w)^2)', ['y0', 'xc', 'w', 'A'],
    (x, p) => p[0] + (p[3] / (p[2] * Math.sqrt(Math.PI / 2))) * Math.exp(-2 * ((x - p[1]) / p[2]) ** 2),
    (d) => { const q = pk(d), w = q.fwhm / Math.sqrt(2 * LN2); return [q.y0, q.xc, w, q.H * w * Math.sqrt(Math.PI / 2)]; }, { peak: true });
  def('GaussAmp', 'Peak Functions', 'GaussAmp (amplitude form, w = σ)', 'y = y0 + A*exp(-(x - xc)^2/(2*w^2))', ['y0', 'xc', 'w', 'A'],
    (x, p) => p[0] + p[3] * Math.exp(-((x - p[1]) ** 2) / (2 * p[2] * p[2])), (d) => { const q = pk(d); return [q.y0, q.xc, q.fwhm / 2.354820045, q.H]; }, { peak: true });
  def('Lorentz', 'Peak Functions', 'Lorentz (area form, w = FWHM)', 'y = y0 + (2*A/pi)*(w/(4*(x - xc)^2 + w^2))', ['y0', 'xc', 'w', 'A'],
    (x, p) => p[0] + (2 * p[3] / Math.PI) * (p[2] / (4 * (x - p[1]) ** 2 + p[2] * p[2])), (d) => { const q = pk(d); return [q.y0, q.xc, q.fwhm, q.H * Math.PI * q.fwhm / 2]; }, { peak: true });
  def('PsdVoigt1', 'Peak Functions', 'PsdVoigt1 (pseudo-Voigt, area form)', 'y = y0 + A*(mu*(2/pi)*(w/(4*(x-xc)^2 + w^2)) + (1-mu)*(sqrt(4*ln(2))/(sqrt(pi)*w))*exp(-(4*ln(2)/w^2)*(x-xc)^2))', ['y0', 'xc', 'A', 'w', 'mu'],
    (x, p) => { const u = (x - p[1]) ** 2, w = p[3]; return p[0] + p[2] * (p[4] * (2 / Math.PI) * (w / (4 * u + w * w)) + (1 - p[4]) * (Math.sqrt(4 * LN2) / (SQPI * w)) * Math.exp(-(4 * LN2 / (w * w)) * u)); },
    (d) => { const q = pk(d), w = q.fwhm; return [q.y0, q.xc, q.H / (0.5 * 2 / (Math.PI * w) + 0.5 * Math.sqrt(4 * LN2) / (SQPI * w)), w, 0.5]; }, { peak: true, bounds: { mu: [0, 1] } });
  def('LogNormal', 'Peak Functions', 'LogNormal (x > 0)', 'y = y0 + A/(sqrt(2*pi)*w*x)*exp(-(ln(x/xc))^2/(2*w^2))', ['y0', 'xc', 'w', 'A'],
    (x, p) => p[0] + p[3] / (Math.sqrt(2 * Math.PI) * p[2] * x) * Math.exp(-(Math.log(x / p[1]) ** 2) / (2 * p[2] * p[2])),
    (d) => { const q = pk(d), xc = q.xc > 0 ? q.xc : posX(d).hi / 2, w = Math.min(Math.max(q.fwhm / (2.3548 * xc), 0.05), 2); return [q.y0, xc * Math.exp(w * w), w, q.H * Math.sqrt(2 * Math.PI) * w * xc]; }, { peak: true });
  def('Extreme', 'Peak Functions', 'Extreme (extreme value)', 'y = y0 + A*exp(-exp(-(x - xc)/w) - (x - xc)/w + 1)', ['y0', 'A', 'xc', 'w'],
    (x, p) => { const z = (x - p[2]) / p[3]; return p[0] + p[1] * Math.exp(-Math.exp(-z) - z + 1); }, (d) => { const q = pk(d); return [q.y0, q.H, q.xc, q.fwhm / 2.45]; }, { peak: true });
  def('Asym2Sig', 'Peak Functions', 'Asym2Sig (asymmetric double sigmoidal)', 'y = y0 + A/(1 + exp(-(x - xc + w1/2)/w2))*(1 - 1/(1 + exp(-(x - xc - w1/2)/w3)))', ['y0', 'A', 'xc', 'w1', 'w2', 'w3'],
    (x, p) => p[0] + p[1] / (1 + Math.exp(-(x - p[2] + p[3] / 2) / p[4])) * (1 - 1 / (1 + Math.exp(-(x - p[2] - p[3] / 2) / p[5]))),
    (d) => { const q = pk(d); return [q.y0, q.H * 1.2, q.xc, q.fwhm * 0.7, q.fwhm / 8, q.fwhm / 8]; }, { peak: true });
  /* --- Power / Logarithm / Rational --- */
  def('Allometric1', 'Power', 'Allometric1 (a·x^b)', 'y = a*x^b', ['a', 'b'], (x, p) => p[0] * Math.pow(x, p[1]),
    (d) => { const s = d.ys.filter((v) => v !== 0).every((v) => v > 0) ? 1 : -1, pts = d.xs.map((x, i) => [x, s * d.ys[i]]).filter((q) => q[0] > 0 && q[1] > 0);
      if (pts.length >= 2) { const r = linLS(pts.map((q) => [1, Math.log(q[0])]), pts.map((q) => Math.log(q[1]))); if (r) return [s * Math.exp(r.coef[0]), r.coef[1]]; } return [1, 1]; });
  def('Power', 'Power', 'Power (y0 + A·x^p)', 'y = y0 + A*x^pw', ['y0', 'A', 'pw'], (x, p) => p[0] + p[1] * Math.pow(x, p[2]),
    (d) => gridInit(d, [[-2, -1.5, -1, -0.5, -0.25, 0.25, 0.5, 0.75, 1.25, 1.5, 2, 2.5, 3]], (x, g) => [1, Math.pow(x, g[0])], (g, c) => [c[0], c[1], g[0]]) || [0, 1, 1]);
  def('Ln', 'Logarithm', 'Ln (a + b·ln x)', 'y = a + b*ln(x)', ['a', 'b'], (x, p) => p[0] + p[1] * Math.log(x),
    (d) => { const r = linLS(d.xs.filter((x) => x > 0).map((x) => [1, Math.log(x)]), d.ys.filter((_, i) => d.xs[i] > 0)); return r ? r.coef : [0, 1]; }, { linear: true });
  def('Log3P1', 'Logarithm', 'Log3P1 (a − b·ln(x + c))', 'y = a - b*ln(x + c)', ['a', 'b', 'c'], (x, p) => p[0] - p[1] * Math.log(x + p[2]),
    (d) => gridInit(d, [logspace(d.xr * 1e-3, d.xr * 10, 30).map((v) => v - d.xmin)], (x, g) => [1, -Math.log(x + g[0])], (g, c) => [c[0], c[1], g[0]]) || [0, -1, 1 - d.xmin]);
  def('Hyperbl', 'Rational', 'Hyperbl (Michaelis-Menten)', 'y = P1*x/(P2 + x)', ['P1', 'P2'], (x, p) => p[0] * x / (p[1] + x),
    (d) => { const px = posX(d); return gridInit(d, [logspace(px.lo / 10, px.hi * 10, 40)], (x, g) => [x / (g[0] + x)], (g, c) => [c[0], g[0]]) || [d.ymax, (px.lo + px.hi) / 2]; });
  def('Reciprocal', 'Rational', 'Reciprocal (1/(a + b·x))', 'y = 1/(a + b*x)', ['a', 'b'], (x, p) => 1 / (p[0] + p[1] * x),
    (d) => { const pts = d.xs.map((x, i) => [x, d.ys[i]]).filter((q) => q[1] !== 0); const r = pts.length >= 2 ? linLS(pts.map((q) => [1, q[0]]), pts.map((q) => 1 / q[1])) : null; return r ? r.coef : [1, 1]; });
  def('Rational0', 'Rational', 'Rational0 ((b + c·x)/(1 + a·x))', 'y = (b + c*x)/(1 + a*x)', ['a', 'b', 'c'], (x, p) => (p[1] + p[2] * x) / (1 + p[0] * x),
    (d) => { const r = linLS(d.xs.map((x, i) => [1, x, -x * d.ys[i]]), d.ys); return r ? [r.coef[2], r.coef[0], r.coef[1]] : [0, d.left, 0]; });
  /* --- Periodic --- */
  const sineInit = (d, damp) => {
    const dx = d.xs.slice(1).map((v, i) => v - d.xs[i]).filter((v) => v > 0).sort((a, b) => a - b), md = dx.length ? dx[dx.length >> 1] : d.xr / d.n;
    const ws = logspace(Math.max(md, d.xr / 2000), d.xr * 1.5, 220), ts = damp ? logspace(d.xr / 5, d.xr * 20, 6) : [Infinity];
    return gridInit(d, [ws, ts], (x, g) => { const e = fin(g[1]) ? Math.exp(-(x - d.xmin) / g[1]) : 1; return [1, e * Math.sin(Math.PI * x / g[0]), e * Math.cos(Math.PI * x / g[0])]; },
      (g, c) => { const R = Math.hypot(c[1], c[2]), phi = Math.atan2(c[2], c[1]), xc = -phi * g[0] / Math.PI; return damp ? [c[0], R * Math.exp(d.xmin / g[1]), g[1], xc, g[0]] : [c[0], R, xc, g[0]]; });
  };
  def('Sine', 'Periodic', 'Sine', 'y = y0 + A*sin(pi*(x - xc)/w)', ['y0', 'A', 'xc', 'w'], (x, p) => p[0] + p[1] * Math.sin(Math.PI * (x - p[2]) / p[3]), (d) => sineInit(d, false) || [mean(d.ys), (d.ymax - d.ymin) / 2, d.xmin, d.xr / 4]);
  def('SineDamp', 'Periodic', 'SineDamp (damped sine)', 'y = y0 + A*exp(-x/t0)*sin(pi*(x - xc)/w)', ['y0', 'A', 't0', 'xc', 'w'], (x, p) => p[0] + p[1] * Math.exp(-x / p[2]) * Math.sin(Math.PI * (x - p[3]) / p[4]),
    (d) => sineInit(d, true) || [mean(d.ys), (d.ymax - d.ymin) / 2, d.xr, d.xmin, d.xr / 4]);
  def('SineSqr', 'Periodic', 'SineSqr (y0 + A·sin²)', 'y = y0 + A*sin(pi*(x - xc)/w)^2', ['y0', 'A', 'xc', 'w'], (x, p) => p[0] + p[1] * Math.sin(Math.PI * (x - p[2]) / p[3]) ** 2,
    (d) => { const s = sineInit(d, false); return s ? [s[0] - Math.abs(s[1]), 2 * Math.abs(s[1]), s[2] + (s[1] > 0 ? -s[3] / 4 : s[3] / 4), s[3] * 2] : [d.ymin, d.ymax - d.ymin, d.xmin, d.xr / 2]; });

  const CATEGORIES = [...new Set(Object.values(MODELS).map((m) => m.cat))];

  /* ====================================================================== */
  /* Fit entry points                                                        */
  /* ====================================================================== */
  function clean(x, y, wts) {
    if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) throw new Error('x and y must be arrays of the same length');
    const X = [], Y = [], W = [];
    for (let i = 0; i < x.length; i++) {
      const xi = x[i], yi = y[i], wi = wts ? wts[i] : 1;
      if (!(Array.isArray(xi) ? xi.every(fin) : fin(xi)) || !fin(yi) || !fin(wi) || wi < 0) continue;
      X.push(xi); Y.push(yi); W.push(wi);
    }
    return { X, Y, W };
  }
  function vec(names, obj, dflt) { return names.map((n, j) => (obj && obj[n] != null && obj[n] !== '' && fin(+obj[n]) ? +obj[n] : dflt ? dflt[j] : undefined)); }
  /** Generic fit of f(X, p) with named parameters. o: { initial (obj, required unless o.init), fixed, lower, upper, weights, maxIter, tol, scaleErrors, level, init(X,Y) } */
  function fitFunction(f, names, x, y, o) {
    o = o || {};
    const { X, Y, W } = clean(x, y, o.weights);
    const nFixed = names.filter((n) => o.fixed && o.fixed[n]).length;
    if (X.length < names.length - nFixed) throw new Error(`Not enough data points (${X.length}) for ${names.length - nFixed} free parameters`);
    if (!W.some((v) => v > 0)) throw new Error('All weights are zero');
    const auto = o.init ? o.init(X, Y) : null, p0 = vec(names, o.initial, auto);
    const miss = names.filter((_, j) => !fin(p0[j]));
    if (miss.length) throw new Error('Initial values are needed for: ' + miss.join(', '));
    const fixed = names.map((n) => !!(o.fixed && o.fixed[n]));
    const sol = lm((i, p) => f(X[i], p), X.length, Y, W, p0, { fixed, lower: vec(names, o.lower), upper: vec(names, o.upper), maxIter: o.maxIter, tol: o.tol });
    const r = makeResult(f, X, Y, W, names, sol, o);
    const xs = X.filter((v) => !Array.isArray(v)); if (xs.length) r.xRange = [Math.min(...xs), Math.max(...xs)];
    r.initial = Object.fromEntries(names.map((n, j) => [n, p0[j]]));
    return r;
  }
  function initial(modelId, x, y) {
    const m = MODELS[modelId]; if (!m) throw new Error(`Unknown fitting function "${modelId}"`);
    const { X, Y } = clean(x, y); if (X.length < 2) throw new Error('Not enough data points');
    const p = m.init(prep(X, Y)); return Object.fromEntries(m.params.map((n, j) => [n, fin(p[j]) ? p[j] : 1]));
  }
  /** Fit a built-in function. */
  function fit(modelId, x, y, o) {
    const m = MODELS[modelId]; if (!m) throw new Error(`Unknown fitting function "${modelId}"`);
    o = Object.assign({}, o);
    if (m.bounds) { o.lower = Object.assign({}, o.lower); o.upper = Object.assign({}, o.upper); Object.entries(m.bounds).forEach(([k, b]) => { if (o.lower[k] == null) o.lower[k] = b[0]; if (o.upper[k] == null) o.upper[k] = b[1]; }); }
    const r = fitFunction(m.f, m.params, x, y, Object.assign(o, { init: (X, Y) => m.init(prep(X, Y)).map((v) => (fin(v) ? v : 1)) }));
    return Object.assign(r, { model: modelId, label: m.label, equation: m.equation, spec: { model: modelId, params: r.values.slice() } });
  }
  /** Fit a user expression. expr uses the independent variable (o.indep, default 'x') and the parameter names. */
  function fitCustom(expr, names, x, y, o) {
    o = o || {}; const iv = o.indep || 'x';
    if (!names || !names.length) names = identifiers(expr).filter((n) => n !== iv);
    if (names.includes(iv)) throw new Error(`"${iv}" is the independent variable and cannot be a parameter`);
    const g = compileArr(expr, [iv].concat(names)), f = (xv, p) => g([xv].concat(p));
    if (!o.initial || names.some((n) => !fin(+o.initial[n]) || o.initial[n] === '')) {
      const miss = names.filter((n) => !o.initial || o.initial[n] == null || o.initial[n] === '' || !fin(+o.initial[n]));
      if (miss.length) throw new Error('Initial values are needed for: ' + miss.join(', '));
    }
    const r = fitFunction(f, names, x, y, o);
    return Object.assign(r, { model: 'custom', equation: 'y = ' + expr, spec: { expr, names: names.slice(), indep: iv, params: r.values.slice() } });
  }
  /** Rebuild a prediction function from a stored spec. */
  function predictor(spec) {
    if (!spec) return null;
    if (spec.peaks) { const mp = mpModel(spec.shape, spec.peaks, spec.baseline); return (x) => mp.f(x, spec.params); }
    if (spec.model) { const m = MODELS[spec.model]; return m ? (x) => m.f(x, spec.params) : null; }
    const g = compileArr(spec.expr, [spec.indep || 'x'].concat(spec.names)); return (x) => g([x].concat(spec.params));
  }
  /** All x where the fitted curve equals yv, searched over [a, b]. */
  function findX(pred, yv, a, b, n) {
    n = n || 4000; const out = []; let x0 = a, f0 = pred(a) - yv;
    for (let i = 1; i <= n; i++) {
      const x1 = a + (b - a) * i / n, f1 = pred(x1) - yv;
      if (f0 === 0) out.push(x0);
      else if (fin(f0) && fin(f1) && f0 * f1 < 0) { let lo = x0, hi = x1, flo = f0; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2, fm = pred(m) - yv; if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; } } out.push((lo + hi) / 2); }
      x0 = x1; f0 = f1;
    }
    if (f0 === 0) out.push(b);
    return out;
  }

  /* ====================================================================== */
  /* Peaks                                                                   */
  /* ====================================================================== */
  const SHAPES = {
    gauss: { label: 'Gaussian', f: (u, w) => Math.exp(-4 * LN2 * u * u / (w * w)), area: (A, w) => A * w * Math.sqrt(Math.PI / (4 * LN2)) },
    lorentz: { label: 'Lorentzian', f: (u, w) => 1 / (1 + 4 * u * u / (w * w)), area: (A, w) => Math.PI * A * w / 2 },
    voigt: { label: 'Pseudo-Voigt', f: (u, w, mu) => mu / (1 + 4 * u * u / (w * w)) + (1 - mu) * Math.exp(-4 * LN2 * u * u / (w * w)), area: (A, w, mu) => mu * Math.PI * A * w / 2 + (1 - mu) * A * w * Math.sqrt(Math.PI / (4 * LN2)) }
  };
  /** Local maxima ranked by prominence. → [{ x, y, i, prominence, fwhm }] */
  function findPeaks(x, y, o) {
    o = o || {}; const d = prep(x, y), { xs, ys, n } = d, half = Math.max(1, Math.round(o.window || n / 60));
    const sm = ys.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 1); k <= Math.min(n - 1, i + 1); k++) { s += ys[k]; c++; } return s / c; });
    const cand = [];
    for (let i = 1; i < n - 1; i++) {
      let isMax = true; for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k++) if (sm[k] > sm[i]) { isMax = false; break; }
      if (!isMax || (cand.length && cand[cand.length - 1].i >= i - half)) continue;
      let l = i, lmin = sm[i]; while (l > 0 && sm[l - 1] <= sm[i] + 1e-300) { l--; lmin = Math.min(lmin, sm[l]); if (sm[l] > sm[i]) break; }
      let r = i, rmin = sm[i]; while (r < n - 1 && sm[r + 1] <= sm[i] + 1e-300) { r++; rmin = Math.min(rmin, sm[r]); }
      const prom = sm[i] - Math.max(lmin, rmin), base = Math.max(lmin, rmin), hl = base + (sm[i] - base) / 2;
      let a = i; while (a > 0 && sm[a] > hl) a--; let b = i; while (b < n - 1 && sm[b] > hl) b++;
      cand.push({ i, x: xs[i], y: ys[i], prominence: prom, fwhm: Math.max(xs[b] - xs[a], (xs[Math.min(n - 1, i + 1)] - xs[Math.max(0, i - 1)])) });
    }
    const range = d.ymax - d.ymin || 1, minP = o.minProminence != null ? o.minProminence : 0.05 * range;
    let out = cand.filter((c) => c.prominence >= minP).sort((a, b) => b.prominence - a.prominence);
    if (o.n) out = out.slice(0, o.n);
    return out.sort((a, b) => a.x - b.x);
  }
  function mpModel(shape, np, baseline) {
    const S = SHAPES[shape]; if (!S) throw new Error('Peak shape must be gauss, lorentz or voigt');
    const per = shape === 'voigt' ? 4 : 3, nb = baseline === 'linear' ? 2 : baseline === 'constant' ? 1 : 0;
    const names = []; for (let i = 1; i <= np; i++) names.push('xc' + i, 'A' + i, 'w' + i), shape === 'voigt' && names.push('mu' + i);
    if (nb) names.push('y0'); if (nb === 2) names.push('slope');
    const base = (x, p) => (nb ? p[np * per] + (nb === 2 ? p[np * per + 1] * x : 0) : 0);
    const one = (i, x, p) => { const o = i * per; return p[o + 1] * S.f(x - p[o], p[o + 2], shape === 'voigt' ? p[o + 3] : 0); };
    const f = (x, p) => { let s = base(x, p); for (let i = 0; i < np; i++) s += one(i, x, p); return s; };
    return { names, f, one, base, per, nb };
  }
  /** Fit several peaks together. o: { shape:'gauss'|'lorentz'|'voigt', peaks:[{xc, A?, w?}] or n (auto-detect), baseline:'none'|'constant'|'linear', fixed, weights } */
  function multiPeak(x, y, o) {
    o = o || {}; const shape = o.shape || 'gauss', baseline = o.baseline || 'constant';
    const { X, Y } = clean(x, y); const d = prep(X, Y);
    let peaks = o.peaks && o.peaks.length ? o.peaks : findPeaks(X, Y, { n: o.n || undefined }).map((p) => ({ xc: p.x, w: p.fwhm }));
    if (!peaks.length) throw new Error('No peaks found; enter the peak centres');
    const b0 = baseline === 'none' ? 0 : Math.min(d.left, d.right);
    const at = (xv) => { let k = 0; for (let i = 1; i < d.n; i++) if (Math.abs(d.xs[i] - xv) < Math.abs(d.xs[k] - xv)) k = i; return d.ys[k]; };
    const mp = mpModel(shape, peaks.length, baseline), init = {};
    peaks.forEach((pkk, i) => {
      const k = i + 1; init['xc' + k] = +pkk.xc;
      init['A' + k] = pkk.A != null && pkk.A !== '' ? +pkk.A : at(+pkk.xc) - b0;
      let w = pkk.w != null && pkk.w !== '' ? +pkk.w : NaN;
      if (!(w > 0)) { const f = findPeaks(X, Y, { minProminence: 0 }).reduce((b, c) => (!b || Math.abs(c.x - pkk.xc) < Math.abs(b.x - pkk.xc) ? c : b), null); w = f ? f.fwhm : d.xr / (5 * peaks.length); }
      const others = peaks.filter((_, j) => j !== i).map((q) => Math.abs(q.xc - pkk.xc)); if (others.length) w = Math.min(w, Math.min(...others));
      init['w' + k] = Math.max(w, d.xr * 1e-4);
      if (shape === 'voigt') init['mu' + k] = 0.5;
    });
    if (mp.nb) init.y0 = b0; if (mp.nb === 2) init.slope = 0;
    const lower = {}, upper = {}; peaks.forEach((_, i) => { lower['w' + (i + 1)] = d.xr * 1e-6; if (shape === 'voigt') { lower['mu' + (i + 1)] = 0; upper['mu' + (i + 1)] = 1; } });
    const r = fitFunction(mp.f, mp.names, X, Y, Object.assign({}, o, { initial: Object.assign(init, o.initial || {}), lower: Object.assign(lower, o.lower || {}), upper: Object.assign(upper, o.upper || {}) }));
    const pv = r.values, S = SHAPES[shape];
    const list = peaks.map((_, i) => { const k = i + 1, A = r.params['A' + k], w = r.params['w' + k], mu = shape === 'voigt' ? r.params['mu' + k] : 0;
      return { xc: r.params['xc' + k], height: A, A, w, fwhm: Math.abs(w), mu, area: S.area(A, Math.abs(w), mu), errors: { xc: r.errors['xc' + k], A: r.errors['A' + k], w: r.errors['w' + k] } }; });
    const tot = list.reduce((s, q) => s + q.area, 0); list.forEach((q) => { q.areaPct = 100 * q.area / tot; });
    return Object.assign(r, { model: 'multipeak', shape, baseline, equation: `${list.length} × ${S.label}` + (baseline !== 'none' ? ` + ${baseline} baseline` : ''), peaks: list,
      predictPeak: (i, xv) => mp.one(i, xv, pv), predictBaseline: (xv) => mp.base(xv, pv),
      spec: { peaks: list.length, shape, baseline, params: pv.slice() } });
  }

  /* ====================================================================== */
  /* Baselines                                                               */
  /* ====================================================================== */
  /** o: { method: 'als'|'poly'|'line'|'constant', lambda, p, order, iterations, ends (fraction, for 'line') } → number[] */
  function baseline(x, y, o) {
    o = o || {}; const method = o.method || 'als', n = y.length;
    if (method === 'constant') { const v = Math.min(...y.filter(fin)); return y.map(() => v); }
    if (method === 'line') {
      const idx = x.map((_, i) => i).sort((a, b) => x[a] - x[b]), k = Math.max(1, Math.round(n * (o.ends || 0.05)));
      const L = idx.slice(0, k), R = idx.slice(-k), xa = mean(L.map((i) => x[i])), ya = mean(L.map((i) => y[i])), xb = mean(R.map((i) => x[i])), yb = mean(R.map((i) => y[i]));
      return x.map((v) => ya + (yb - ya) * (v - xa) / (xb - xa || 1));
    }
    if (method === 'poly') {
      const ord = o.order ?? 2, c = mean(x), h = (Math.max(...x) - Math.min(...x)) / 2 || 1; let yy = y.slice(), fitv = y.slice();
      for (let it = 0; it < (o.iterations || 30); it++) {
        const r = linLS(x.map((v) => Array.from({ length: ord + 1 }, (_, i) => Math.pow((v - c) / h, i))), yy); if (!r) break;
        fitv = x.map((v) => r.coef.reduce((s, a, i) => s + a * Math.pow((v - c) / h, i), 0));
        const ny = yy.map((v, i) => Math.min(v, fitv[i])); if (ny.every((v, i) => Math.abs(v - yy[i]) < 1e-12)) break; yy = ny;
      }
      return fitv;
    }
    // asymmetric least squares (Eilers & Boelens): (W + λ DᵀD) z = W y, D = second difference; pentadiagonal solve
    const lam = o.lambda ?? 1e5, pp = o.p ?? 0.001; let w = new Array(n).fill(1), z = y.slice();
    const DtD = (i, j) => { // entries of DᵀD for second differences
      const d = Math.abs(i - j); if (d > 2) return 0;
      const rows = (k) => (k >= 0 && k <= n - 3 ? 1 : 0); let s = 0;
      for (let r = Math.max(0, Math.max(i, j) - 2); r <= Math.min(n - 3, Math.min(i, j)); r++) { const c = (q) => (q - r === 0 ? 1 : q - r === 1 ? -2 : q - r === 2 ? 1 : 0); s += c(i) * c(j) * rows(r); }
      return s;
    };
    const band = Array.from({ length: n }, (_, i) => [DtD(i, i), i + 1 < n ? DtD(i, i + 1) : 0, i + 2 < n ? DtD(i, i + 2) : 0]);
    for (let it = 0; it < (o.iterations || 10); it++) {
      // build symmetric banded matrix (bandwidth 2) and solve by banded Gaussian elimination
      const a = Array.from({ length: n }, (_, i) => { const r = new Float64Array(5); r[2] = w[i] + lam * band[i][0]; if (i + 1 < n) r[3] = lam * band[i][1]; if (i + 2 < n) r[4] = lam * band[i][2]; if (i >= 1) r[1] = lam * band[i - 1][1]; if (i >= 2) r[0] = lam * band[i - 2][2]; return r; });
      const b = y.map((v, i) => w[i] * v);
      for (let i = 0; i < n; i++) {
        for (let k = 1; k <= 2 && i + k < n; k++) {
          const f = a[i + k][2 - k] / a[i][2]; if (!f) continue;
          for (let j = 0; j <= 2 && i + j < n; j++) a[i + k][2 - k + j] -= f * a[i][2 + j];
          b[i + k] -= f * b[i];
        }
      }
      z = new Array(n);
      for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = 1; j <= 2 && i + j < n; j++) s -= a[i][2 + j] * z[i + j]; z[i] = s / a[i][2]; }
      w = y.map((v, i) => (v > z[i] ? pp : 1 - pp));
    }
    return z;
  }

  /* ====================================================================== */
  /* Multiple linear regression, surfaces, model comparison                  */
  /* ====================================================================== */
  function multipleLinear(X, y, o) {
    o = o || {}; const icpt = o.intercept !== false, rows = [], ys = [];
    X.forEach((r, i) => { if (r.every(fin) && fin(y[i])) { rows.push(icpt ? [1].concat(r) : r.slice()); ys.push(y[i]); } });
    const n = rows.length, k = rows[0] ? rows[0].length : 0; if (n <= k) throw new Error(`Need more complete rows (${n}) than coefficients (${k})`);
    const A = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => rows.reduce((s, r) => s + r[a] * r[b], 0))), inv = inverse(A);
    if (!inv) throw new Error('The independent variables are collinear');
    const g = Array.from({ length: k }, (_, a) => rows.reduce((s, r, i) => s + r[a] * ys[i], 0)), coef = inv.map((r) => r.reduce((s, v, j) => s + v * g[j], 0));
    const fitted = rows.map((r) => r.reduce((s, v, j) => s + v * coef[j], 0)), res = ys.map((v, i) => v - fitted[i]);
    const rss = res.reduce((s, v) => s + v * v, 0), ym = mean(ys), sst = icpt ? ys.reduce((s, v) => s + (v - ym) ** 2, 0) : ys.reduce((s, v) => s + v * v, 0);
    const dof = n - k, mse = rss / dof, se = inv.map((r, j) => Math.sqrt(Math.max(r[j] * mse, 0))), q = tq(o.level || 0.95, dof);
    const names = (icpt ? ['Intercept'] : []).concat(o.names || X[0].map((_, j) => 'x' + (j + 1)));
    const dfm = icpt ? k - 1 : k, F = ((sst - rss) / dfm) / mse;
    return { names, coefficients: coef, se, t: coef.map((c, j) => c / se[j]), p: coef.map((c, j) => pT(c / se[j], dof)), lcl: coef.map((c, j) => c - q * se[j]), ucl: coef.map((c, j) => c + q * se[j]),
      r2: 1 - rss / sst, adjR2: 1 - (rss / dof) / (sst / (n - (icpt ? 1 : 0))), rmse: Math.sqrt(mse), n, dof, rss, fitted, residuals: res,
      anova: { model: { df: dfm, ss: sst - rss, ms: (sst - rss) / dfm }, error: { df: dof, ss: rss, ms: mse }, total: { df: dfm + dof, ss: sst }, F, p: ST() ? 1 - ST().fCdf(F, dfm, dof) : NaN },
      predict: (r) => (icpt ? [1].concat(r) : r).reduce((s, v, j) => s + v * coef[j], 0) };
  }
  const SURF = {
    plane: { label: 'Plane', equation: 'z = z0 + a*x + b*y', params: ['z0', 'a', 'b'], f: (P, p) => p[0] + p[1] * P[0] + p[2] * P[1], basis: (P) => [1, P[0], P[1]] },
    poly2: { label: 'Poly2D (2nd order)', equation: 'z = z0 + a*x + b*y + c*x^2 + d*y^2 + f*x*y', params: ['z0', 'a', 'b', 'c', 'd', 'f'],
      f: (P, p) => p[0] + p[1] * P[0] + p[2] * P[1] + p[3] * P[0] * P[0] + p[4] * P[1] * P[1] + p[5] * P[0] * P[1], basis: (P) => [1, P[0], P[1], P[0] * P[0], P[1] * P[1], P[0] * P[1]] },
    gauss2d: { label: 'Gauss2D', equation: 'z = z0 + A*exp(-0.5*((x-xc)/w1)^2 - 0.5*((y-yc)/w2)^2)', params: ['z0', 'A', 'xc', 'w1', 'yc', 'w2'],
      f: (P, p) => p[0] + p[1] * Math.exp(-0.5 * ((P[0] - p[2]) / p[3]) ** 2 - 0.5 * ((P[1] - p[4]) / p[5]) ** 2) }
  };
  /** model: 'plane' | 'poly2' | 'gauss2d' | { expr, names, initial } (expr in x and y) */
  function fitSurface(x, y, z, model, o) {
    o = o || {}; const P = x.map((v, i) => [v, y[i]]);
    if (typeof model === 'object') {
      const g = compileArr(model.expr, ['x', 'y'].concat(model.names)), f = (Q, p) => g([Q[0], Q[1]].concat(p));
      const r = fitFunction(f, model.names, P, z, Object.assign({}, o, { initial: model.initial }));
      return Object.assign(r, { equation: 'z = ' + model.expr, predict2: (a, b) => r.predict([a, b]) });
    }
    const m = SURF[model]; if (!m) throw new Error('Unknown surface model');
    const init = (X, Z) => {
      if (m.basis) { const r = linLS(X.map(m.basis), Z); return r ? r.coef : m.params.map(() => 0); }
      let imax = 0, imin = 0; Z.forEach((v, i) => { if (v > Z[imax]) imax = i; if (v < Z[imin]) imin = i; });
      const z0 = [...Z].sort((a, b) => a - b)[Math.floor(Z.length * 0.1)], up = Z[imax] - z0 >= z0 - Z[imin], i = up ? imax : imin, A = Z[i] - z0;
      const wts = Z.map((v) => Math.max((v - z0) / A, 0)), sw = wts.reduce((s, v) => s + v, 0) || 1;
      const sx = Math.sqrt(X.reduce((s, q, k) => s + wts[k] * (q[0] - X[i][0]) ** 2, 0) / sw) || 1, sy = Math.sqrt(X.reduce((s, q, k) => s + wts[k] * (q[1] - X[i][1]) ** 2, 0) / sw) || 1;
      return [z0, A, X[i][0], sx, X[i][1], sy];
    };
    const r = fitFunction(m.f, m.params, P, z, Object.assign({}, o, { init }));
    return Object.assign(r, { model, label: m.label, equation: m.equation, predict2: (a, b) => r.predict([a, b]) });
  }
  /** Compare two fits of the same data (fewer parameters = simpler). Needs { rss, n, k } on each. */
  function compareModels(A, B) {
    if (A.n !== B.n) throw new Error('The two fits must use the same number of data points');
    const s = A.k <= B.k ? A : B, c = s === A ? B : A, df1 = c.k - s.k, df2 = c.n - c.k;
    const F = df1 > 0 ? ((s.rss - c.rss) / df1) / (c.rss / df2) : NaN, p = df1 > 0 && ST() ? 1 - ST().fCdf(F, df1, df2) : NaN;
    const ic = (r) => { const K = r.k + 1, base = r.n * Math.log(r.rss / r.n), aic = base + 2 * K; return { aic, aicc: r.n - K - 1 > 0 ? aic + 2 * K * (K + 1) / (r.n - K - 1) : NaN, bic: base + K * Math.log(r.n) }; };
    const a = ic(A), b = ic(B), m = Math.min(a.aicc, b.aicc), ea = Math.exp(-(a.aicc - m) / 2), eb = Math.exp(-(b.aicc - m) / 2);
    return { F, p, df1, df2, simpler: s === A ? 'A' : 'B', aicA: a.aic, aicB: b.aic, aiccA: a.aicc, aiccB: b.aicc, bicA: a.bic, bicB: b.bic,
      weightA: ea / (ea + eb), weightB: eb / (ea + eb), better: a.aicc <= b.aicc ? 'A' : 'B' };
  }

  const publicModels = {};
  Object.values(MODELS).forEach((m) => { publicModels[m.id] = { id: m.id, cat: m.cat, label: m.label, equation: m.equation, params: m.params.slice(), peak: !!m.peak, f: m.f }; });

  window.PlotFitX = { compile, compileArr, identifiers, models: publicModels, categories: CATEGORIES, shapes: Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, v.label])),
    surfaces: Object.fromEntries(Object.entries(SURF).map(([k, v]) => [k, { label: v.label, equation: v.equation, params: v.params.slice() }])),
    fit, fitCustom, fitFunction, initial, predictor, findX, findPeaks, multiPeak, baseline, multipleLinear, fitSurface, compareModels, lm, linLS };
})();
