/* PlotLab — statistics maths (owner: Claude; took over Task F3/G1/G2 from the handoff, see AGENTS_HANDOFF.md)
   window.PlotStatsX: distributions, t-tests, ANOVA (one-way, two-way, repeated measures), multiple comparisons
   (Tukey, Bonferroni, Holm, Scheffé), nonparametric tests, normality and variance tests, outliers, correlation,
   contingency tables, power and sample size, ROC, Kaplan-Meier survival, PCA, k-means, hierarchical clustering. */
(function () {
  'use strict';
  const fin = Number.isFinite;
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const mean = (a) => sum(a) / a.length;
  const vari = (a) => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); };
  const sd = (a) => Math.sqrt(vari(a));
  const clean = (a) => Array.from(a || []).map(Number).filter(fin);
  const sorted = (a) => a.slice().sort((x, y) => x - y);
  const median = (a) => { const s = sorted(a), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

  /* ---------------- special functions ---------------- */
  function lgamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    const MAXIT = 300, EPS = 3e-16, FPMIN = 1e-300;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  /** Regularized incomplete beta I_x(a, b). */
  function ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  /** Regularized lower incomplete gamma P(a, x). */
  function igamma(a, x) {
    if (x <= 0) return 0;
    if (x < a + 1) { let ap = a, s = 1 / a, del = s; for (let n = 0; n < 500; n++) { ap++; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * 1e-15) break; } return s * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return 1 - Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  function erf(x) { const t = igamma(0.5, x * x); return x >= 0 ? t : -t; }
  const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const normPdf = (z) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  function normInv(p) {
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628274631];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    let x; const q = Math.min(p, 1 - p);
    if (q < 0.02425) { const r = Math.sqrt(-2 * Math.log(q)); x = (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1); if (p > 0.5) x = -x; }
    else { const r = p - 0.5, r2 = r * r; x = (((((a[0] * r2 + a[1]) * r2 + a[2]) * r2 + a[3]) * r2 + a[4]) * r2 + a[5]) * r / (((((b[0] * r2 + b[1]) * r2 + b[2]) * r2 + b[3]) * r2 + b[4]) * r2 + 1); }
    const e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);           // one Halley step
    return x - u / (1 + x * u / 2);
  }
  const tCdf = (t, df) => { const x = df / (df + t * t), p = 0.5 * ibeta(x, df / 2, 0.5); return t >= 0 ? 1 - p : p; };
  const fCdf = (F, d1, d2) => (F <= 0 ? 0 : ibeta(d1 * F / (d1 * F + d2), d1 / 2, d2 / 2));
  const chi2Cdf = (x, k) => igamma(k / 2, x / 2);
  function invert(cdf, p, lo, hi) { for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; if (hi - lo < 1e-12 * Math.max(1, Math.abs(m))) break; } return (lo + hi) / 2; }
  const tInv = (p, df) => invert((t) => tCdf(t, df), p, -1e4, 1e4);
  const fInv = (p, d1, d2) => invert((F) => fCdf(F, d1, d2), p, 0, 1e6);
  const chi2Inv = (p, k) => invert((x) => chi2Cdf(x, k), p, 0, 1e5);
  const tail2 = (cdfVal) => 2 * Math.min(cdfVal, 1 - cdfVal);
  const pT = (t, df, tail) => (tail === 'left' ? tCdf(t, df) : tail === 'right' ? 1 - tCdf(t, df) : tail2(tCdf(t, df)));
  const pZ = (z, tail) => (tail === 'left' ? normCdf(z) : tail === 'right' ? 1 - normCdf(z) : tail2(normCdf(z)));

  /** Studentized range distribution P(Q ≤ q) for k means and df degrees of freedom (numerical double integral). */
  function ptukey(q, k, df) {
    if (q <= 0) return 0;
    const inner = (w) => {              // P(range of k standard normals ≤ w)
      if (w <= 0) return 0;
      const N = 160, lo = -8, hi = 8, h = (hi - lo) / N; let s = 0;
      for (let i = 0; i <= N; i++) { const z = lo + i * h, f = normPdf(z) * Math.pow(normCdf(z) - normCdf(z - w), k - 1); s += f * (i === 0 || i === N ? 1 : i % 2 ? 4 : 2); }
      return Math.min(1, k * s * h / 3);
    };
    if (!fin(df) || df > 5000) return inner(q);
    const lc = (df / 2) * Math.log(df) - lgamma(df / 2) - (df / 2 - 1) * Math.log(2);
    const dens = (s) => Math.exp(lc + (df - 1) * Math.log(s) - df * s * s / 2);
    const sdv = 1 / Math.sqrt(2 * df), lo = Math.max(1e-6, 1 - 9 * sdv), hi = 1 + 9 * sdv + 0.5 / df, N = 160, h = (hi - lo) / N;
    let tot = 0, w8 = 0;
    for (let i = 0; i <= N; i++) { const s = lo + i * h, wt = i === 0 || i === N ? 1 : i % 2 ? 4 : 2, ds = dens(s); tot += wt * ds * inner(q * s); w8 += wt * ds; }
    return Math.min(1, tot / w8);
  }
  const qtukey = (p, k, df) => invert((q) => ptukey(q, k, df), p, 0, 100);

  /* ---------------- descriptive ---------------- */
  function quantile(a, p) { const s = sorted(a), h = (s.length - 1) * p, lo = Math.floor(h); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (h - lo); }
  function describe(a0) {
    const a = clean(a0), n = a.length; if (!n) return { n: 0 };
    const m = mean(a), s = n > 1 ? sd(a) : NaN, se = s / Math.sqrt(n), tc = n > 1 ? tInv(0.975, n - 1) : NaN;
    const m3 = sum(a.map((x) => (x - m) ** 3)) / n, m2 = sum(a.map((x) => (x - m) ** 2)) / n, m4 = sum(a.map((x) => (x - m) ** 4)) / n;
    const skew = n > 2 ? Math.sqrt(n * (n - 1)) / (n - 2) * m3 / Math.pow(m2, 1.5) : NaN;
    const kurt = n > 3 ? ((n + 1) * (m4 / (m2 * m2)) - 3 * (n - 1)) * (n - 1) / ((n - 2) * (n - 3)) : NaN;
    return { n, missing: Array.from(a0 || []).length - n, mean: m, sd: s, se, variance: s * s, sum: sum(a), min: Math.min(...a), max: Math.max(...a), range: Math.max(...a) - Math.min(...a),
      median: median(a), q1: quantile(a, 0.25), q3: quantile(a, 0.75), iqr: quantile(a, 0.75) - quantile(a, 0.25), skewness: skew, kurtosis: kurt,
      cv: s / m, ciLo: m - tc * se, ciHi: m + tc * se, geomean: a.every((x) => x > 0) ? Math.exp(mean(a.map(Math.log))) : NaN };
  }
  function frequency(a0, o) {
    const a = clean(a0); o = o || {};
    const lo = Math.min(...a), hi = Math.max(...a);
    const k = Math.max(1, Math.ceil(Math.log2(a.length) + 1));
    const bw = +o.binWidth || ((hi - lo) / k || 1), st = o.start != null && o.start !== '' ? +o.start : Math.floor(lo / bw) * bw;
    const nb = Math.max(1, Math.ceil((hi - st) / bw + 1e-9)), count = Array(nb).fill(0);
    a.forEach((x) => { const i = Math.min(nb - 1, Math.floor((x - st) / bw)); if (i >= 0) count[i]++; });
    let c = 0; const cumulative = count.map((x) => (c += x));
    return { start: count.map((_, i) => st + i * bw), end: count.map((_, i) => st + (i + 1) * bw), center: count.map((_, i) => st + (i + 0.5) * bw), count, cumulative, percent: count.map((x) => 100 * x / a.length) };
  }

  /* ---------------- t-tests ---------------- */
  function tTest1(a0, mu, o) {
    const a = clean(a0), n = a.length, m = mean(a), s = sd(a), se = s / Math.sqrt(n), t = (m - (+mu || 0)) / se, df = n - 1, lvl = (o && o.level) || 0.95, tc = tInv(1 - (1 - lvl) / 2, df);
    return { t, df, p: pT(t, df, o && o.tail), mean: m, sd: s, se, n, ci: [m - tc * se, m + tc * se], d: (m - (+mu || 0)) / s };
  }
  function tTest2(a0, b0, o) {
    o = o || {}; const a = clean(a0), b = clean(b0), na = a.length, nb = b.length, ma = mean(a), mb = mean(b), va = vari(a), vb = vari(b);
    let t, df, se;
    if (o.equalVar) { const sp = ((na - 1) * va + (nb - 1) * vb) / (na + nb - 2); se = Math.sqrt(sp * (1 / na + 1 / nb)); df = na + nb - 2; }
    else { se = Math.sqrt(va / na + vb / nb); df = (va / na + vb / nb) ** 2 / ((va / na) ** 2 / (na - 1) + (vb / nb) ** 2 / (nb - 1)); }
    t = (ma - mb - (+o.mu || 0)) / se;
    const tc = tInv(1 - (1 - (o.level || 0.95)) / 2, df), sp2 = Math.sqrt(((na - 1) * va + (nb - 1) * vb) / (na + nb - 2));
    return { t, df, p: pT(t, df, o.tail), meanA: ma, meanB: mb, sdA: Math.sqrt(va), sdB: Math.sqrt(vb), nA: na, nB: nb, diff: ma - mb, se, ci: [ma - mb - tc * se, ma - mb + tc * se], d: (ma - mb) / sp2 };
  }
  function tTestPaired(a0, b0, o) {
    const A = Array.from(a0 || []), B = Array.from(b0 || []);
    if (A.length !== B.length) throw new Error('Paired data need two columns of the same length');
    const d = []; A.forEach((x, i) => { const u = +x, v = +B[i]; if (fin(u) && fin(v)) d.push(u - v); });
    const r = tTest1(d, (o && o.mu) || 0, o);
    return Object.assign(r, { meanDiff: r.mean, sdDiff: r.sd });
  }

  /* ---------------- linear algebra ---------------- */
  function solve(A, b) {                     // Gaussian elimination with partial pivoting; returns null when singular
    const n = A.length, M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-12) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  function lsq(X, y) {                       // least squares via normal equations (with a tiny ridge for safety)
    const p = X[0].length, XtX = [...Array(p)].map(() => Array(p).fill(0)), Xty = Array(p).fill(0);
    X.forEach((r, i) => { for (let a = 0; a < p; a++) { Xty[a] += r[a] * y[i]; for (let b = 0; b < p; b++) XtX[a][b] += r[a] * r[b]; } });
    let beta = solve(XtX, Xty);
    if (!beta) { for (let a = 0; a < p; a++) XtX[a][a] += 1e-9; beta = solve(XtX, Xty) || Array(p).fill(0); }
    const sse = sum(X.map((r, i) => (y[i] - sum(r.map((v, j) => v * beta[j]))) ** 2));
    return { beta, sse, XtX };
  }
  function inverse(A) { const n = A.length; return A.map((_, i) => solve(A, A.map((__, j) => (i === j ? 1 : 0)))).reduce((M, col, j) => { col.forEach((v, i) => { M[i][j] = v; }); return M; }, [...Array(n)].map(() => Array(n).fill(0))); }
  function jacobiEigen(S) {                  // symmetric matrix → eigenvalues (descending) and eigenvectors (columns)
    const n = S.length, A = S.map((r) => r.slice()), V = [...Array(n)].map((_, i) => [...Array(n)].map((__, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
      if (off < 1e-22) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
      }
    }
    const order = [...Array(n).keys()].sort((i, j) => A[j][j] - A[i][i]);
    return { values: order.map((i) => A[i][i]), vectors: order.map((i) => V.map((r) => r[i])) };
  }

  /* ---------------- ANOVA ---------------- */
  function anova1(groups0) {
    const groups = groups0.map(clean).filter((g) => g.length);
    const all = groups.flat(), N = all.length, k = groups.length, gm = mean(all);
    const means = groups.map(mean), ns = groups.map((g) => g.length);
    const ssB = sum(groups.map((g, i) => ns[i] * (means[i] - gm) ** 2)), ssW = sum(groups.map((g, i) => sum(g.map((x) => (x - means[i]) ** 2))));
    const dfB = k - 1, dfW = N - k, msB = ssB / dfB, msW = ssW / dfW, F = msB / msW;
    return { F, p: 1 - fCdf(F, dfB, dfW), dfBetween: dfB, dfWithin: dfW, ssBetween: ssB, ssWithin: ssW, msBetween: msB, msWithin: msW, means, ns, sds: groups.map((g) => (g.length > 1 ? sd(g) : NaN)), grandMean: gm, k, N,
      ssTotal: ssB + ssW, etaSq: ssB / (ssB + ssW) };
  }
  /** Multiple comparisons after one-way ANOVA. method: tukey | bonferroni | holm | scheffe | lsd */
  function comparisons(groups0, method, alpha) {
    const groups = groups0.map(clean).filter((g) => g.length), a = anova1(groups), out = [], k = a.k, m = k * (k - 1) / 2;
    alpha = alpha || 0.05;
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
      const diff = a.means[i] - a.means[j], se = Math.sqrt(a.msWithin * (1 / a.ns[i] + 1 / a.ns[j]));
      let p, lo, hi, stat;
      if (method === 'tukey') { stat = Math.abs(diff) / (se / Math.SQRT2); p = 1 - ptukey(stat, k, a.dfWithin); const qc = qtukey(1 - alpha, k, a.dfWithin) * se / Math.SQRT2; lo = diff - qc; hi = diff + qc; }
      else if (method === 'scheffe') { stat = diff * diff / (se * se) / (k - 1); p = 1 - fCdf(stat, k - 1, a.dfWithin); const c = Math.sqrt((k - 1) * fInv(1 - alpha, k - 1, a.dfWithin)) * se; lo = diff - c; hi = diff + c; }
      else { stat = diff / se; p = tail2(tCdf(stat, a.dfWithin)); const tc = tInv(1 - (method === 'bonferroni' ? alpha / m : alpha) / 2, a.dfWithin) * se; lo = diff - tc; hi = diff + tc; if (method === 'bonferroni') p = Math.min(1, p * m); }
      out.push({ i, j, diff, se, stat, p, lo, hi });
    }
    if (method === 'holm') { const ord = out.map((o, i) => i).sort((x, y) => out[x].p - out[y].p); let run = 0; ord.forEach((idx, r) => { run = Math.max(run, Math.min(1, out[idx].p * (m - r))); out[idx].p = run; }); }
    out.forEach((o) => { o.sig = o.p < alpha; });
    return out;
  }
  /** Two-way ANOVA (Type III sums of squares, effect coding; works for unbalanced data). y: numbers; a, b: factor labels. */
  function anova2(y0, a0, b0, o) {
    o = o || {}; const inter = o.interaction !== false;
    const rows = []; Array.from(y0).forEach((v, i) => { const y = +v; if (fin(y) && a0[i] !== '' && a0[i] != null && b0[i] !== '' && b0[i] != null) rows.push([y, String(a0[i]), String(b0[i])]); });
    const la = [...new Set(rows.map((r) => r[1]))], lb = [...new Set(rows.map((r) => r[2]))];
    const code = (levels, v) => levels.slice(0, -1).map((l) => (v === l ? 1 : v === levels[levels.length - 1] ? -1 : 0));
    const cols = (r, use) => { const A = code(la, r[1]), B = code(lb, r[2]), AB = inter ? A.flatMap((x) => B.map((z) => x * z)) : []; return [1].concat(use.A ? A : [], use.B ? B : [], use.AB ? AB : []); };
    const y = rows.map((r) => r[0]), full = { A: true, B: true, AB: inter };
    const fitFull = lsq(rows.map((r) => cols(r, full)), y);
    const ssOf = (drop) => lsq(rows.map((r) => cols(r, Object.assign({}, full, { [drop]: false }))), y).sse - fitFull.sse;
    const N = rows.length, dfA = la.length - 1, dfB = lb.length - 1, dfAB = inter ? dfA * dfB : 0, dfE = N - 1 - dfA - dfB - dfAB, msE = fitFull.sse / dfE;
    const ym = mean(y), ssT = sum(y.map((v) => (v - ym) ** 2));
    const row = (source, df, ss) => ({ source, df, ss, ms: ss / df, F: ss / df / msE, p: 1 - fCdf(ss / df / msE, df, dfE) });
    const out = [row(o.nameA || 'A', dfA, ssOf('A')), row(o.nameB || 'B', dfB, ssOf('B'))];
    if (inter) out.push(row((o.nameA || 'A') + ' × ' + (o.nameB || 'B'), dfAB, ssOf('AB')));
    out.push({ source: 'Error', df: dfE, ss: fitFull.sse, ms: msE }, { source: 'Total', df: N - 1, ss: ssT });
    const cell = {}; rows.forEach((r) => { const k = r[1] + '\u0001' + r[2]; (cell[k] = cell[k] || []).push(r[0]); });
    return { rows: out, levelsA: la, levelsB: lb, cellMeans: la.map((a) => lb.map((b) => { const c = cell[a + '\u0001' + b]; return c ? mean(c) : NaN; })), N, r2: 1 - fitFull.sse / ssT };
  }
  /** One-way repeated-measures ANOVA. matrix: subjects × conditions (rows with missing values are dropped). */
  function anovaRM(matrix) {
    const M = matrix.filter((r) => r.every((v) => fin(+v))).map((r) => r.map(Number)), n = M.length, k = M[0] ? M[0].length : 0;
    if (n < 2 || k < 2) throw new Error('Need at least 2 subjects and 2 conditions');
    const gm = mean(M.flat()), cm = [...Array(k).keys()].map((j) => mean(M.map((r) => r[j]))), sm = M.map(mean);
    const ssC = n * sum(cm.map((m) => (m - gm) ** 2)), ssS = k * sum(sm.map((m) => (m - gm) ** 2)), ssT = sum(M.flat().map((v) => (v - gm) ** 2)), ssE = ssT - ssC - ssS;
    const df1 = k - 1, df2 = (n - 1) * (k - 1), F = (ssC / df1) / (ssE / df2);
    // Greenhouse–Geisser epsilon from the double-centred covariance matrix of the conditions
    const S = [...Array(k)].map((_, i) => [...Array(k)].map((__, j) => sum(M.map((r) => (r[i] - cm[i]) * (r[j] - cm[j]))) / (n - 1)));
    const mS = mean(S.flat()), rowM = S.map(mean), D = S.map((r, i) => r.map((v, j) => v - rowM[i] - rowM[j] + mS));
    const tr = sum(D.map((r, i) => r[i])), tr2 = sum(D.flat().map((v) => v * v)), eps = Math.min(1, tr * tr / (df1 * tr2));
    return { F, df1, df2, p: 1 - fCdf(F, df1, df2), ssConditions: ssC, ssSubjects: ssS, ssError: ssE, ssTotal: ssT, means: cm, n, k, ggEpsilon: eps, pGG: 1 - fCdf(F, df1 * eps, df2 * eps) };
  }

  /* ---------------- variance & normality ---------------- */
  function levene(groups0, center) {
    const groups = groups0.map(clean).filter((g) => g.length), c = center === 'mean' ? mean : median;
    const z = groups.map((g) => { const m = c(g); return g.map((x) => Math.abs(x - m)); }), a = anova1(z);
    return { stat: a.F, df1: a.dfBetween, df2: a.dfWithin, p: a.p };
  }
  function bartlett(groups0) {
    const g = groups0.map(clean).filter((x) => x.length > 1), k = g.length, ns = g.map((x) => x.length), N = sum(ns), vs = g.map(vari);
    const sp = sum(g.map((x, i) => (ns[i] - 1) * vs[i])) / (N - k);
    const stat = ((N - k) * Math.log(sp) - sum(ns.map((n, i) => (n - 1) * Math.log(vs[i])))) / (1 + (sum(ns.map((n) => 1 / (n - 1))) - 1 / (N - k)) / (3 * (k - 1)));
    return { stat, df: k - 1, p: 1 - chi2Cdf(stat, k - 1) };
  }
  function fTestVar(a0, b0) {
    const a = clean(a0), b = clean(b0), F = vari(a) / vari(b), d1 = a.length - 1, d2 = b.length - 1, c = fCdf(F, d1, d2);
    return { stat: F, df1: d1, df2: d2, p: tail2(c) };
  }
  /** Shapiro–Wilk W with Royston's (1995) p-value approximation, 3 ≤ n ≤ 5000. */
  function shapiroWilk(a0) {
    const x = sorted(clean(a0)), n = x.length;
    if (n < 3) throw new Error('Shapiro-Wilk needs at least 3 values');
    const m = [...Array(n).keys()].map((i) => normInv((i + 1 - 0.375) / (n + 0.25))), mm = sum(m.map((v) => v * v)), u = 1 / Math.sqrt(n);
    const poly = (c, z) => c.reduce((s, ci, i) => s + ci * z ** i, 0);
    const aN = poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056].map((v, i) => v), u) + m[n - 1] / Math.sqrt(mm);
    const a = Array(n).fill(0);
    if (n === 3) { a[0] = -Math.SQRT1_2; a[2] = Math.SQRT1_2; }
    else {
      let phi, aN1 = 0;
      if (n > 5) { aN1 = poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633], u) + m[n - 2] / Math.sqrt(mm); phi = (mm - 2 * m[n - 1] ** 2 - 2 * m[n - 2] ** 2) / (1 - 2 * aN ** 2 - 2 * aN1 ** 2); }
      else phi = (mm - 2 * m[n - 1] ** 2) / (1 - 2 * aN ** 2);
      for (let i = 0; i < n; i++) a[i] = m[i] / Math.sqrt(phi);
      a[n - 1] = aN; a[0] = -aN; if (n > 5) { a[n - 2] = aN1; a[1] = -aN1; }
    }
    const xm = mean(x), ssq = sum(x.map((v) => (v - xm) ** 2)), W = Math.min(1, sum(a.map((ai, i) => ai * x[i])) ** 2 / ssq);
    let p;
    if (n === 3) p = Math.max(0, Math.min(1, 6 / Math.PI * (Math.asin(Math.sqrt(W)) - Math.asin(Math.sqrt(0.75)))));
    else if (n <= 11) { const g = -2.273 + 0.459 * n, mu = poly([0.544, -0.39978, 0.025054, -6.714e-4], n), s = Math.exp(poly([1.3822, -0.77857, 0.062767, -0.0020322], n)); const w = -Math.log(g - Math.log(1 - W)); p = 1 - normCdf((w - mu) / s); }
    else { const ln = Math.log(n), mu = poly([-1.5861, -0.31082, -0.083751, 0.0038915], ln), s = Math.exp(poly([-0.4803, -0.082676, 0.0030302], ln)); p = 1 - normCdf((Math.log(1 - W) - mu) / s); }
    return { W, p, n };
  }
  /** Kolmogorov–Smirnov against a normal with the sample mean and SD (Lilliefors p, Dallal–Wilkinson approximation). */
  function kolmogorovSmirnov(a0) {
    const x = sorted(clean(a0)), n = x.length, m = mean(x), s = sd(x);
    let D = 0; x.forEach((v, i) => { const F = normCdf((v - m) / s); D = Math.max(D, (i + 1) / n - F, F - i / n); });
    let Kd = D, nd = n; if (n > 100) { Kd = D * Math.pow(n / 100, 0.49); nd = 100; }
    let p = Math.exp(-7.01256 * Kd * Kd * (nd + 2.78019) + 2.99587 * Kd * Math.sqrt(nd + 2.78019) - 0.122119 + 0.974598 / Math.sqrt(nd) + 1.67997 / nd);
    if (p > 0.1) { const KK = (Math.sqrt(n) - 0.01 + 0.85 / Math.sqrt(n)) * D; p = KK <= 0.302 ? 1 : KK <= 0.5 ? 2.76773 - 19.828315 * KK + 80.709644 * KK ** 2 - 138.55152 * KK ** 3 + 81.218052 * KK ** 4 : KK <= 0.9 ? -4.901232 + 40.662806 * KK - 97.490286 * KK ** 2 + 94.029866 * KK ** 3 - 32.355711 * KK ** 4 : KK <= 1.31 ? 6.198765 - 19.558097 * KK + 23.186922 * KK ** 2 - 12.234627 * KK ** 3 + 2.423045 * KK ** 4 : 0; }
    return { stat: D, p: Math.max(0, Math.min(1, p)), n };
  }
  function andersonDarling(a0) {
    const x = sorted(clean(a0)), n = x.length, m = mean(x), s = sd(x);
    let A = 0; x.forEach((v, i) => { const F = Math.min(1 - 1e-15, Math.max(1e-15, normCdf((v - m) / s))), G = Math.min(1 - 1e-15, Math.max(1e-15, normCdf((x[n - 1 - i] - m) / s))); A += (2 * i + 1) * (Math.log(F) + Math.log(1 - G)); });
    A = -n - A / n; const A2 = A * (1 + 0.75 / n + 2.25 / (n * n));
    const p = A2 >= 0.6 ? Math.exp(1.2937 - 5.709 * A2 + 0.0186 * A2 * A2) : A2 >= 0.34 ? Math.exp(0.9177 - 4.279 * A2 - 1.38 * A2 * A2) : A2 > 0.2 ? 1 - Math.exp(-8.318 + 42.796 * A2 - 59.938 * A2 * A2) : 1 - Math.exp(-13.436 + 101.14 * A2 - 223.73 * A2 * A2);
    return { stat: A2, p: Math.max(0, Math.min(1, p)), n };
  }
  function dagostinoK2(a0) {
    const x = clean(a0), n = x.length; if (n < 8) throw new Error("D'Agostino's test needs at least 8 values");
    const m = mean(x), m2 = sum(x.map((v) => (v - m) ** 2)) / n, b1 = sum(x.map((v) => (v - m) ** 3)) / n / Math.pow(m2, 1.5), b2 = sum(x.map((v) => (v - m) ** 4)) / n / (m2 * m2);
    const Y = b1 * Math.sqrt((n + 1) * (n + 3) / (6 * (n - 2))), B2 = 3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
    const W2 = -1 + Math.sqrt(2 * (B2 - 1)), dl = 1 / Math.sqrt(Math.log(Math.sqrt(W2))), al = Math.sqrt(2 / (W2 - 1)), Zs = dl * Math.log(Y / al + Math.sqrt((Y / al) ** 2 + 1));
    const E = 3 * (n - 1) / (n + 1), V = 24 * n * (n - 2) * (n - 3) / ((n + 1) ** 2 * (n + 3) * (n + 5)), xk = (b2 - E) / Math.sqrt(V);
    const bt = 6 * (n * n - 5 * n + 2) / ((n + 7) * (n + 9)) * Math.sqrt(6 * (n + 3) * (n + 5) / (n * (n - 2) * (n - 3))), A = 6 + 8 / bt * (2 / bt + Math.sqrt(1 + 4 / (bt * bt)));
    const Zk = ((1 - 2 / (9 * A)) - Math.cbrt((1 - 2 / A) / (1 + xk * Math.sqrt(2 / (A - 4))))) / Math.sqrt(2 / (9 * A));
    const K2 = Zs * Zs + Zk * Zk;
    return { stat: K2, p: 1 - chi2Cdf(K2, 2), zSkew: Zs, zKurt: Zk, n };
  }

  /* ---------------- outliers ---------------- */
  function grubbs(a0, o) {
    const x = clean(a0), n = x.length, m = mean(x), s = sd(x), alpha = (o && o.alpha) || 0.05;
    let idx = 0; x.forEach((v, i) => { if (Math.abs(v - m) > Math.abs(x[idx] - m)) idx = i; });
    const G = Math.abs(x[idx] - m) / s, t = Math.sqrt((n * (n - 2) * G * G) / ((n - 1) ** 2 - n * G * G)), p = Math.min(1, n * 2 * (1 - tCdf(t, n - 2)));
    const tc = tInv(1 - alpha / (2 * n), n - 2), Gc = (n - 1) / Math.sqrt(n) * Math.sqrt(tc * tc / (n - 2 + tc * tc));
    return { G, p: fin(p) ? p : 0, index: idx, value: x[idx], critical: Gc, outlier: G > Gc };
  }
  const DIXON95 = { 3: 0.970, 4: 0.829, 5: 0.710, 6: 0.625, 7: 0.568, 8: 0.526, 9: 0.493, 10: 0.466, 11: 0.444, 12: 0.426, 13: 0.410, 14: 0.396, 15: 0.384, 16: 0.374, 17: 0.365, 18: 0.356, 19: 0.349, 20: 0.342, 25: 0.317, 30: 0.298 };
  function dixonQ(a0) {
    const x = sorted(clean(a0)), n = x.length; if (n < 3) throw new Error('Dixon Q needs at least 3 values');
    const r = x[n - 1] - x[0], qlo = (x[1] - x[0]) / r, qhi = (x[n - 1] - x[n - 2]) / r, hi = qhi >= qlo;
    const key = Object.keys(DIXON95).map(Number).filter((k) => k <= n).pop();
    return { Q: hi ? qhi : qlo, value: hi ? x[n - 1] : x[0], critical95: DIXON95[key], outlier: (hi ? qhi : qlo) > DIXON95[key] };
  }

  /* ---------------- nonparametric ---------------- */
  function ranks(v) {                        // average ranks, plus the tie correction term Σ(t³ − t)
    const idx = v.map((x, i) => i).sort((i, j) => v[i] - v[j]), r = Array(v.length); let ties = 0;
    for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++; const rk = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k]] = rk; const t = j - i + 1; ties += t * t * t - t; i = j + 1; }
    return { r, ties };
  }
  /** Exact null distribution counts for the Wilcoxon signed-rank statistic (ranks 1…n). */
  function signedRankCounts(n) { const max = n * (n + 1) / 2, c = Array(max + 1).fill(0); c[0] = 1; for (let k = 1; k <= n; k++) for (let w = max; w >= k; w--) c[w] += c[w - k]; return c; }
  /** Exact null distribution counts of U for sample sizes m, n. */
  function mwCounts(m, n) {
    let prev = [...Array(n + 1)].map(() => [1]);                    // f(0, j, u) = [u === 0]
    for (let i = 1; i <= m; i++) {
      const cur = [Array(i * 0 + 1).fill(1)];                         // f(i, 0, u) = [u === 0]
      for (let j = 1; j <= n; j++) { const len = i * j + 1, a = cur[j - 1], b = prev[j], f = Array(len).fill(0); for (let u = 0; u < len; u++) f[u] = (u < a.length ? a[u] : 0) + (u - j >= 0 && u - j < b.length ? b[u - j] : 0); cur.push(f); }
      prev = cur;
    }
    return prev[n];
  }
  function exactP(counts, stat, tail) {
    const tot = counts.reduce((x, y) => x + y, 0), le = counts.slice(0, Math.floor(stat + 1e-9) + 1).reduce((x, y) => x + y, 0) / tot, ge = counts.slice(Math.ceil(stat - 1e-9)).reduce((x, y) => x + y, 0) / tot;
    return tail === 'left' ? le : tail === 'right' ? ge : Math.min(1, 2 * Math.min(le, ge));
  }
  function mannWhitney(a0, b0, o) {
    const a = clean(a0), b = clean(b0), n1 = a.length, n2 = b.length, { r, ties } = ranks(a.concat(b));
    const R1 = sum(r.slice(0, n1)), U1 = R1 - n1 * (n1 + 1) / 2, U = Math.min(U1, n1 * n2 - U1), N = n1 + n2;
    const mu = n1 * n2 / 2, s = Math.sqrt(n1 * n2 / 12 * ((N + 1) - ties / (N * (N - 1))));
    const cc = (o && o.correct === false) ? 0 : 0.5, z = (U1 - mu - Math.sign(U1 - mu) * cc) / s;
    const exact = !ties && n1 <= 50 && n2 <= 50 && !(o && o.exact === false);
    return { U, U1, z, p: exact ? exactP(mwCounts(n1, n2), U1, o && o.tail) : pZ(z, o && o.tail), method: exact ? 'exact' : 'normal approximation', medianA: median(a), medianB: median(b), nA: n1, nB: n2 };
  }
  function wilcoxonSignedRank(a0, b0, o) {
    o = o || {}; let d;
    if (b0) { const A = Array.from(a0), B = Array.from(b0); d = A.map((x, i) => +x - +B[i]).filter(fin); } else d = clean(a0).map((x) => x - (+o.mu || 0));
    d = d.filter((x) => x !== 0); const n = d.length; const { r, ties } = ranks(d.map(Math.abs));
    const Wp = sum(r.filter((_, i) => d[i] > 0)), mu = n * (n + 1) / 4, s = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - ties / 48);
    const z = (Wp - mu - Math.sign(Wp - mu) * 0.5) / s;
    const exact = !ties && n <= 50 && o.exact !== false;
    return { W: Wp, z, p: exact ? exactP(signedRankCounts(n), Wp, o.tail) : pZ(z, o.tail), method: exact ? 'exact' : 'normal approximation', n };
  }
  function kruskalWallis(groups0) {
    const g = groups0.map(clean).filter((x) => x.length), all = g.flat(), N = all.length, { r, ties } = ranks(all);
    let off = 0, H = 0; g.forEach((x) => { const R = sum(r.slice(off, off + x.length)); H += R * R / x.length; off += x.length; });
    H = (12 / (N * (N + 1)) * H - 3 * (N + 1)) / (1 - ties / (N * N * N - N));
    return { H, df: g.length - 1, p: 1 - chi2Cdf(H, g.length - 1), medians: g.map(median) };
  }
  function friedman(matrix) {
    const M = matrix.filter((rw) => rw.every((v) => fin(+v))).map((rw) => rw.map(Number)), n = M.length, k = M[0].length;
    const R = Array(k).fill(0); let tieSum = 0;
    M.forEach((rw) => { const rk = ranks(rw); rk.r.forEach((v, j) => { R[j] += v; }); tieSum += rk.ties; });
    const Q = (12 * sum(R.map((x) => x * x)) / (n * k * (k + 1)) - 3 * n * (k + 1)) / (1 - tieSum / (n * (k * k * k - k)));
    return { Q, df: k - 1, p: 1 - chi2Cdf(Q, k - 1), rankSums: R, n };
  }
  function signTest(a0, mu) {
    const x = clean(a0).map((v) => v - (+mu || 0)).filter((v) => v !== 0), n = x.length, k = x.filter((v) => v > 0).length, s = Math.min(k, n - k);
    let p = 0; for (let i = 0; i <= s; i++) p += Math.exp(lgamma(n + 1) - lgamma(i + 1) - lgamma(n - i + 1) - n * Math.LN2);
    return { stat: k, n, p: Math.min(1, 2 * p) };
  }

  /* ---------------- contingency ---------------- */
  function chiSquareTest(table, o) {
    const R = table.length, C = table[0].length, rs = table.map(sum), cs = table[0].map((_, j) => sum(table.map((r) => r[j]))), N = sum(rs);
    const expected = table.map((r, i) => r.map((_, j) => rs[i] * cs[j] / N));
    const yates = o && o.yates && R === 2 && C === 2;
    const chi2 = sum(table.map((r, i) => sum(r.map((v, j) => (yates ? Math.max(0, Math.abs(v - expected[i][j]) - 0.5) : v - expected[i][j]) ** 2 / expected[i][j]))));
    const df = (R - 1) * (C - 1);
    return { chi2, df, p: 1 - chi2Cdf(chi2, df), expected, N, cramersV: Math.sqrt(chi2 / (N * (Math.min(R, C) - 1))) };
  }
  function fisherExact2x2(t) {
    const [[a, b], [c, d]] = t, n = a + b + c + d, r1 = a + b, c1 = a + c;
    const lf = (x) => lgamma(x + 1), pr = (x) => Math.exp(lf(r1) + lf(n - r1) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(n - r1 - c1 + x));
    const p0 = pr(a); let p = 0;
    for (let x = Math.max(0, r1 + c1 - n); x <= Math.min(r1, c1); x++) { const q = pr(x); if (q <= p0 * (1 + 1e-7)) p += q; }
    return { p: Math.min(1, p), oddsRatio: (a * d) / (b * c) };
  }

  /* ---------------- correlation ---------------- */
  const pairs = (x0, y0) => { const X = [], Y = []; Array.from(x0).forEach((v, i) => { const a = +v, b = +Array.from(y0)[i]; if (fin(a) && fin(b)) { X.push(a); Y.push(b); } }); return [X, Y]; };
  function pearson(x0, y0) {
    const [x, y] = pairs(x0, y0), n = x.length, mx = mean(x), my = mean(y);
    const r = sum(x.map((v, i) => (v - mx) * (y[i] - my))) / Math.sqrt(sum(x.map((v) => (v - mx) ** 2)) * sum(y.map((v) => (v - my) ** 2)));
    const t = r * Math.sqrt((n - 2) / (1 - r * r)), z = Math.atanh(r), se = 1 / Math.sqrt(n - 3);
    return { r, n, t, p: Math.abs(r) >= 1 ? 0 : tail2(tCdf(t, n - 2)), ci: [Math.tanh(z - 1.959964 * se), Math.tanh(z + 1.959964 * se)] };
  }
  function spearman(x0, y0) { const [x, y] = pairs(x0, y0), r = pearson(ranks(x).r, ranks(y).r); return { r: r.r, n: r.n, p: r.p }; }
  function kendall(x0, y0) {
    const [x, y] = pairs(x0, y0), n = x.length; let c = 0, d = 0, tx = 0, ty = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = Math.sign(x[i] - x[j]), b = Math.sign(y[i] - y[j]); if (a && b) { if (a === b) c++; else d++; } else if (a) ty++; else if (b) tx++; }
    const tau = (c - d) / Math.sqrt((c + d + tx) * (c + d + ty)), z = 3 * (c - d) / Math.sqrt(n * (n - 1) * (2 * n + 5) / 2);
    return { r: tau, n, z, p: tail2(normCdf(z)) };
  }
  function partialCorr(x, y, controls) {
    const n = Math.min(x.length, y.length), X = [...Array(n).keys()].map((i) => [1].concat(controls.map((c) => +c[i])));
    const res = (v) => { const f = lsq(X, v.slice(0, n).map(Number)); return v.slice(0, n).map((t, i) => +t - sum(X[i].map((u, j) => u * f.beta[j]))); };
    const r = pearson(res(Array.from(x)), res(Array.from(y))), df = n - 2 - controls.length, t = r.r * Math.sqrt(df / (1 - r.r * r.r));
    return { r: r.r, n, p: tail2(tCdf(t, df)) };
  }

  /* ---------------- power & sample size (noncentral t by numerical integration) ---------------- */
  function nctCdf(t, df, delta) {             // P(T' ≤ t)
    const lc = (df / 2) * Math.log(df / 2) - lgamma(df / 2) + Math.log(2);
    const N = 400, hi = Math.sqrt(df) * 0 + 1 + 10 / Math.sqrt(2 * df) + 2, lo = Math.max(1e-9, 1 - 10 / Math.sqrt(2 * df)), h = (hi - lo) / N;
    let s = 0, w8 = 0;
    for (let i = 0; i <= N; i++) { const u = lo + i * h, wt = i === 0 || i === N ? 1 : i % 2 ? 4 : 2, dens = Math.exp(lc + (df - 1) * Math.log(u) - df * u * u / 2); s += wt * dens * normCdf(t * u - delta); w8 += wt * dens; }
    return s / w8;
  }
  function powerTTest(o) {
    const type = o.type || 'two', alpha = o.alpha ?? 0.05, sides = o.sides || 2, n = +o.n;
    const df = type === 'two' ? 2 * n - 2 : n - 1, ncp = (+o.delta / +o.sd) * (type === 'two' ? Math.sqrt(n / 2) : Math.sqrt(n));
    const tc = tInv(1 - alpha / sides, df);
    const power = sides === 2 ? 1 - nctCdf(tc, df, ncp) + nctCdf(-tc, df, ncp) : 1 - nctCdf(tc, df, ncp);
    return { power, df, ncp };
  }
  function sampleSizeTTest(o) {
    for (let n = 2; n < 100000; n = n < 200 ? n + 1 : Math.ceil(n * 1.02)) { const p = powerTTest(Object.assign({}, o, { n })).power; if (p >= (o.power ?? 0.8)) return { n, power: p }; }
    return { n: NaN };
  }

  /* ---------------- ROC ---------------- */
  function roc(scores0, labels0, o) {
    const pts = []; Array.from(scores0).forEach((s, i) => { const v = +s, l = labels0[i]; if (fin(v) && l !== '' && l != null) pts.push([v, l]); });
    const levels = [...new Set(pts.map((p) => String(p[1])))].sort();
    const pos = o && o.positive != null ? String(o.positive) : levels[levels.length - 1];
    const P = pts.filter((p) => String(p[1]) === pos).map((p) => p[0]), Nn = pts.filter((p) => String(p[1]) !== pos).map((p) => p[0]);
    const higher = !(o && o.lowerIsPositive);
    const th = [...new Set(pts.map((p) => p[0]))].sort((a, b) => (higher ? b - a : a - b));
    const fpr = [0], tpr = [0], thresholds = [Infinity];
    th.forEach((t) => { const tp = P.filter((v) => (higher ? v >= t : v <= t)).length, fp = Nn.filter((v) => (higher ? v >= t : v <= t)).length; fpr.push(fp / Nn.length); tpr.push(tp / P.length); thresholds.push(t); });
    let auc = 0; for (let i = 1; i < fpr.length; i++) auc += (fpr[i] - fpr[i - 1]) * (tpr[i] + tpr[i - 1]) / 2;
    const q1 = auc / (2 - auc), q2 = 2 * auc * auc / (1 + auc), se = Math.sqrt((auc * (1 - auc) + (P.length - 1) * (q1 - auc * auc) + (Nn.length - 1) * (q2 - auc * auc)) / (P.length * Nn.length));
    const z = (auc - 0.5) / se;
    let best = 0; tpr.forEach((t, i) => { if (t - fpr[i] > tpr[best] - fpr[best]) best = i; });
    return { fpr, tpr, thresholds, auc, aucSE: se, p: tail2(normCdf(z)), ci: [auc - 1.959964 * se, auc + 1.959964 * se], positive: pos, nPos: P.length, nNeg: Nn.length, bestThreshold: thresholds[best], sensitivity: tpr[best], specificity: 1 - fpr[best] };
  }

  /* ---------------- survival ---------------- */
  function kaplanMeier(time0, event0, group0) {
    const rows = []; Array.from(time0).forEach((t, i) => { const v = +t, e = +Array.from(event0)[i]; if (fin(v) && fin(e)) rows.push({ t: v, e: e ? 1 : 0, g: group0 ? String(group0[i] ?? '') : 'All' }); });
    const groups = [...new Set(rows.map((r) => r.g))];
    const curve = (rs) => {
      const ts = [...new Set(rs.map((r) => r.t))].sort((a, b) => a - b); let S = 1, v = 0, atRisk = rs.length;
      const out = { t: [0], S: [1], lo: [1], hi: [1], atRisk: [atRisk], events: [0], censored: [] };
      ts.forEach((t) => {
        const d = rs.filter((r) => r.t === t && r.e).length, c = rs.filter((r) => r.t === t && !r.e).length;
        if (d) { S *= 1 - d / atRisk; v += d / (atRisk * (atRisk - d || 1)); const se = S * Math.sqrt(v); out.t.push(t); out.S.push(S); out.lo.push(Math.max(0, S - 1.959964 * se)); out.hi.push(Math.min(1, S + 1.959964 * se)); out.atRisk.push(atRisk); out.events.push(d); }
        if (c) out.censored.push({ t, S });
        atRisk -= d + c;
      });
      const half = out.S.findIndex((s) => s <= 0.5); out.median = half >= 0 ? out.t[half] : NaN;
      return out;
    };
    const res = { groups, curves: groups.map((g) => curve(rows.filter((r) => r.g === g))) };
    if (groups.length > 1) {                    // log-rank test
      const ts = [...new Set(rows.filter((r) => r.e).map((r) => r.t))].sort((a, b) => a - b), k = groups.length;
      const O = Array(k).fill(0), E = Array(k).fill(0), V = [...Array(k)].map(() => Array(k).fill(0));
      ts.forEach((t) => {
        const n = groups.map((g) => rows.filter((r) => r.g === g && r.t >= t).length), d = groups.map((g) => rows.filter((r) => r.g === g && r.t === t && r.e).length);
        const N = sum(n), D = sum(d); if (N < 2) return;
        for (let i = 0; i < k; i++) { O[i] += d[i]; E[i] += D * n[i] / N; for (let j = 0; j < k; j++) V[i][j] += D * (N - D) / (N - 1) * (n[i] / N) * ((i === j ? 1 : 0) - n[j] / N); }
      });
      const m = k - 1, dv = O.slice(0, m).map((o, i) => o - E[i]), Vi = inverse(V.slice(0, m).map((r) => r.slice(0, m)));
      const chi2 = sum(dv.map((x, i) => x * sum(dv.map((y, j) => Vi[i][j] * y))));
      res.logRank = { chi2, df: m, p: 1 - chi2Cdf(chi2, m), observed: O, expected: E };
    }
    return res;
  }

  /* ---------------- multivariate ---------------- */
  function pca(matrix, o) {
    const std = !(o && o.standardize === false), X = matrix.filter((r) => r.every((v) => fin(+v))).map((r) => r.map(Number)), n = X.length, p = X[0].length;
    const mu = [...Array(p).keys()].map((j) => mean(X.map((r) => r[j]))), sg = [...Array(p).keys()].map((j) => sd(X.map((r) => r[j])));
    const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / (std ? sg[j] || 1 : 1)));
    const C = [...Array(p)].map((_, i) => [...Array(p)].map((__, j) => sum(Z.map((r) => r[i] * r[j])) / (n - 1)));
    const e = jacobiEigen(C), tot = sum(e.values);
    e.vectors.forEach((v) => { const big = v.reduce((bi, x, i) => (Math.abs(x) > Math.abs(v[bi]) ? i : bi), 0); if (v[big] < 0) v.forEach((x, i) => { v[i] = -x; }); });
    const scores = Z.map((r) => e.vectors.map((v) => sum(r.map((x, j) => x * v[j]))));
    let c = 0;
    return { eigenvalues: e.values, explained: e.values.map((v) => 100 * v / tot), cumulative: e.values.map((v) => (c += 100 * v / tot)), loadings: e.vectors, scores, n, p };
  }
  function kmeans(matrix, k, o) {
    o = o || {}; let seed = o.seed ?? 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const X = matrix.map((r) => r.map(Number)), n = X.length, d2 = (a, b) => sum(a.map((v, i) => (v - b[i]) ** 2));
    const centers = [X[Math.floor(rnd() * n)].slice()];
    while (centers.length < k) { const D = X.map((x) => Math.min(...centers.map((c) => d2(x, c)))), tot = sum(D); let r = rnd() * tot, i = 0; while (i < n - 1 && (r -= D[i]) > 0) i++; centers.push(X[i].slice()); }
    let labels = Array(n).fill(0);
    for (let it = 0; it < (o.maxIter || 100); it++) {
      const nl = X.map((x) => centers.reduce((bi, c, j) => (d2(x, c) < d2(x, centers[bi]) ? j : bi), 0));
      const same = nl.every((l, i) => l === labels[i]); labels = nl;
      centers.forEach((c, j) => { const m = X.filter((_, i) => labels[i] === j); if (m.length) c.forEach((_, q) => { c[q] = mean(m.map((r) => r[q])); }); });
      if (same && it) break;
    }
    const withinSS = centers.map((c, j) => sum(X.filter((_, i) => labels[i] === j).map((x) => d2(x, c))));
    return { labels, centers, withinSS, totalWithinSS: sum(withinSS), sizes: centers.map((_, j) => labels.filter((l) => l === j).length) };
  }
  function hcluster(matrix, o) {
    const link = (o && o.linkage) || 'average', X = matrix.map((r) => r.map(Number)), n = X.length;
    const dist = (a, b) => Math.sqrt(sum(a.map((v, i) => (v - b[i]) ** 2)));
    let clusters = X.map((_, i) => ({ id: i, members: [i], size: 1 }));
    const D = new Map(), key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) D.set(key(i, j), link === 'ward' ? dist(X[i], X[j]) ** 2 / 2 : dist(X[i], X[j]));
    const merges = []; let next = n;
    while (clusters.length > 1) {
      let best = null;
      for (let a = 0; a < clusters.length; a++) for (let b = a + 1; b < clusters.length; b++) { const v = D.get(key(clusters[a].id, clusters[b].id)); if (!best || v < best.v) best = { a, b, v }; }
      const A = clusters[best.a], B = clusters[best.b], C = { id: next++, members: A.members.concat(B.members), size: A.size + B.size };
      merges.push([A.id, B.id, link === 'ward' ? Math.sqrt(2 * best.v) : best.v, C.size]);
      clusters = clusters.filter((c, i) => i !== best.a && i !== best.b);
      clusters.forEach((K) => {
        const da = D.get(key(A.id, K.id)), db = D.get(key(B.id, K.id));
        const v = link === 'single' ? Math.min(da, db) : link === 'complete' ? Math.max(da, db) : link === 'ward' ? ((A.size + K.size) * da + (B.size + K.size) * db - K.size * best.v) / (A.size + B.size + K.size) : (A.size * da + B.size * db) / (A.size + B.size);
        D.set(key(C.id, K.id), v);
      });
      clusters.push(C);
    }
    const order = []; const walk = (id) => { if (id < n) { order.push(id); return; } const m = merges[id - n]; walk(m[0]); walk(m[1]); }; walk(next - 1);
    return { merges, order, n };
  }
  /** Cut a hierarchical tree into k clusters → labels 0…k−1 */
  function cutTree(h, k) {
    const parent = new Map(); h.merges.forEach((m, i) => { parent.set(m[0], h.n + i); parent.set(m[1], h.n + i); });
    const keep = h.merges.length - (k - 1), root = (i) => { let r = i; while (parent.has(r) && parent.get(r) - h.n < keep) r = parent.get(r); return r; };
    const ids = [...Array(h.n).keys()].map(root), uniq = [...new Set(ids)];
    return ids.map((r) => uniq.indexOf(r));
  }

  window.PlotStatsX = { lgamma, ibeta, igamma, erf, normCdf, normPdf, normInv, tCdf, tInv, fCdf, fInv, chi2Cdf, chi2Inv, ptukey, qtukey, nctCdf,
    describe, frequency, quantile, median, tTest1, tTest2, tTestPaired, anova1, comparisons, anova2, anovaRM, levene, bartlett, fTestVar, shapiroWilk, kolmogorovSmirnov,
    andersonDarling, dagostinoK2, grubbs, dixonQ, mannWhitney, wilcoxonSignedRank, kruskalWallis, friedman, signTest, chiSquareTest, fisherExact2x2, pearson, spearman, kendall,
    partialCorr, powerTTest, sampleSizeTTest, roc, kaplanMeier, pca, kmeans, hcluster, cutTree, lsq, ranks };
})();
