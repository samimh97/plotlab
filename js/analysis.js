/* PlotLab — signal analysis: smoothing, calculus, interpolation, FFT, peaks, correlation (owner: Antigravity) */
(function () {
  'use strict';

  function checkSeries(arr, name, minLen) {
    if (!Array.isArray(arr)) {
      throw new Error(`${name} must be an array of numbers`);
    }
    if (minLen && arr.length < minLen) {
      throw new Error(`${name} must contain at least ${minLen} point(s)`);
    }
    for (let i = 0; i < arr.length; i++) {
      if (typeof arr[i] !== 'number' || !Number.isFinite(arr[i])) {
        throw new Error(`${name} contains non-finite value at index ${i}`);
      }
    }
  }

  function checkXY(x, y, minLen, requireIncreasing) {
    checkSeries(x, 'x', minLen);
    checkSeries(y, 'y', minLen);
    if (x.length !== y.length) {
      throw new Error(`x (${x.length}) and y (${y.length}) must have equal length`);
    }
    if (requireIncreasing) {
      for (let i = 1; i < x.length; i++) {
        if (x[i] <= x[i - 1]) {
          throw new Error('x values must be strictly increasing');
        }
      }
    }
  }

  /* ---------- 1. Smoothing ---------- */

  /**
   * Build the projection matrix H = Q * Q^T (pts x pts) via Modified Gram-Schmidt
   * on Vandermonde columns 1, t, ..., t^order over centered t = 0..pts-1.
   * Row k of H gives the exact Savitzky-Golay filter weights for evaluating at index k.
   */
  function savgolMatrix(pts, order) {
    const m = order + 1;
    const mid = (pts - 1) / 2;
    const scale = mid > 0 ? mid : 1;
    const Q = new Array(m);
    for (let k = 0; k < m; k++) {
      const col = new Array(pts);
      for (let i = 0; i < pts; i++) {
        col[i] = Math.pow((i - mid) / scale, k);
      }
      for (let j = 0; j < k; j++) {
        let dot = 0;
        for (let i = 0; i < pts; i++) dot += col[i] * Q[j][i];
        for (let i = 0; i < pts; i++) col[i] -= dot * Q[j][i];
      }
      let normSq = 0;
      for (let i = 0; i < pts; i++) normSq += col[i] * col[i];
      const norm = Math.sqrt(normSq);
      if (!(norm > 0)) throw new Error('Singular Savitzky-Golay basis');
      for (let i = 0; i < pts; i++) col[i] /= norm;
      Q[k] = col;
    }

    const H = new Array(pts);
    for (let r = 0; r < pts; r++) {
      const row = new Array(pts).fill(0);
      for (let c = 0; c < pts; c++) {
        let s = 0;
        for (let k = 0; k < m; k++) s += Q[k][r] * Q[k][c];
        row[c] = s;
      }
      H[r] = row;
    }
    return H;
  }

  function smooth(y, opts) {
    checkSeries(y, 'y', 1);
    const options = opts || {};
    const method = options.method || 'savgol';
    let pts = options.points == null ? 5 : Math.floor(Number(options.points));
    if (!Number.isFinite(pts) || pts < 3) {
      throw new Error('Window points must be at least 3');
    }
    if (pts % 2 === 0) pts += 1;
    if (pts > y.length) {
      throw new Error(`Window points (${pts}) cannot exceed data length (${y.length})`);
    }

    const n = y.length;
    const half = (pts - 1) / 2;
    const out = new Array(n);

    if (method === 'savgol') {
      const order = options.order == null ? 2 : Math.floor(Number(options.order));
      if (!Number.isFinite(order) || order < 0 || order >= pts) {
        throw new Error(`Polynomial order (${order}) must be between 0 and ${pts - 1}`);
      }
      const H = savgolMatrix(pts, order);
      const midRow = H[half];

      // Left boundary: fit on [0 .. pts - 1]
      for (let i = 0; i < half; i++) {
        const w = H[i];
        let s = 0;
        for (let j = 0; j < pts; j++) s += w[j] * y[j];
        out[i] = s;
      }
      // Interior
      for (let i = half; i < n - half; i++) {
        const base = i - half;
        let s = 0;
        for (let j = 0; j < pts; j++) s += midRow[j] * y[base + j];
        out[i] = s;
      }
      // Right boundary: fit on [n - pts .. n - 1]
      const rightStart = n - pts;
      for (let i = n - half; i < n; i++) {
        const w = H[i - rightStart];
        let s = 0;
        for (let j = 0; j < pts; j++) s += w[j] * y[rightStart + j];
        out[i] = s;
      }
      return out;
    }

    if (method === 'adjacent') {
      for (let i = 0; i < n; i++) {
        const lo = Math.max(0, i - half);
        const hi = Math.min(n - 1, i + half);
        let s = 0;
        for (let j = lo; j <= hi; j++) s += y[j];
        out[i] = s / (hi - lo + 1);
      }
      return out;
    }

    if (method === 'median') {
      for (let i = 0; i < n; i++) {
        const lo = Math.max(0, i - half);
        const hi = Math.min(n - 1, i + half);
        const win = y.slice(lo, hi + 1).sort((a, b) => a - b);
        const m = win.length;
        const mid = m >> 1;
        out[i] = (m & 1) ? win[mid] : 0.5 * (win[mid - 1] + win[mid]);
      }
      return out;
    }

    throw new Error(`Unknown smoothing method "${method}"`);
  }

  /* ---------- 2. Differentiate ---------- */

  function differentiate(x, y) {
    checkXY(x, y, 2, true);
    const n = x.length;
    const out = new Array(n);

    out[0] = (y[1] - y[0]) / (x[1] - x[0]);
    for (let i = 1; i < n - 1; i++) {
      const h1 = x[i] - x[i - 1];
      const h2 = x[i + 1] - x[i];
      if (h1 === h2) {
        out[i] = (y[i + 1] - y[i - 1]) / (h1 + h2);
      } else {
        // 3-point Lagrange derivative for non-uniform spacing
        const h12 = h1 + h2;
        out[i] =
          y[i - 1] * (-h2 / (h1 * h12)) +
          y[i] * ((h2 - h1) / (h1 * h2)) +
          y[i + 1] * (h1 / (h2 * h12));
      }
    }
    out[n - 1] = (y[n - 1] - y[n - 2]) / (x[n - 1] - x[n - 2]);
    return out;
  }

  /* ---------- 3. Integrate ---------- */

  function integrate(x, y) {
    checkXY(x, y, 2, true);
    const n = x.length;
    const cumulative = new Array(n);
    cumulative[0] = 0;
    for (let i = 1; i < n; i++) {
      cumulative[i] = cumulative[i - 1] + 0.5 * (y[i - 1] + y[i]) * (x[i] - x[i - 1]);
    }
    return {
      cumulative,
      area: cumulative[n - 1]
    };
  }

  /* ---------- 4. Interpolate ---------- */

  function findSegment(x, xv) {
    let lo = 0;
    let hi = x.length - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (xv < x[mid]) hi = mid - 1;
      else if (xv > x[mid + 1]) lo = mid + 1;
      else return mid;
    }
    return Math.max(0, Math.min(x.length - 2, lo));
  }

  function interpolate(x, y, xNew, opts) {
    checkXY(x, y, 2, true);
    checkSeries(xNew, 'xNew', 0);
    const method = (opts && opts.method) || 'linear';
    const n = x.length;

    if (method === 'linear') {
      return xNew.map((xv) => {
        let seg;
        if (xv <= x[0]) seg = 0;
        else if (xv >= x[n - 1]) seg = n - 2;
        else seg = findSegment(x, xv);
        const dx = x[seg + 1] - x[seg];
        return y[seg] + ((xv - x[seg]) / dx) * (y[seg + 1] - y[seg]);
      });
    }

    if (method === 'spline') {
      if (n === 2) {
        return interpolate(x, y, xNew, { method: 'linear' });
      }
      const h = new Array(n - 1);
      for (let i = 0; i < n - 1; i++) h[i] = x[i + 1] - x[i];

      // Natural cubic spline tridiagonal system for second derivatives M[1..n-2]
      const m = n - 2;
      const a = new Array(m);
      const b = new Array(m);
      const c = new Array(m);
      const rhs = new Array(m);
      for (let i = 0; i < m; i++) {
        const idx = i + 1;
        a[i] = h[idx - 1];
        b[i] = 2 * (h[idx - 1] + h[idx]);
        c[i] = h[idx];
        rhs[i] = 6 * ((y[idx + 1] - y[idx]) / h[idx] - (y[idx] - y[idx - 1]) / h[idx - 1]);
      }

      // Thomas algorithm
      for (let i = 1; i < m; i++) {
        const w = a[i] / b[i - 1];
        b[i] -= w * c[i - 1];
        rhs[i] -= w * rhs[i - 1];
      }
      const M = new Array(n).fill(0);
      M[m] = rhs[m - 1] / b[m - 1];
      for (let i = m - 2; i >= 0; i--) {
        M[i + 1] = (rhs[i] - c[i] * M[i + 2]) / b[i];
      }

      const coeffs = new Array(n - 1);
      for (let i = 0; i < n - 1; i++) {
        const hi = h[i];
        coeffs[i] = {
          a: y[i],
          b: (y[i + 1] - y[i]) / hi - hi * (2 * M[i] + M[i + 1]) / 6,
          c: M[i] * 0.5,
          d: (M[i + 1] - M[i]) / (6 * hi)
        };
      }

      return xNew.map((xv) => {
        let seg;
        if (xv <= x[0]) seg = 0;
        else if (xv >= x[n - 1]) seg = n - 2;
        else seg = findSegment(x, xv);
        const dt = xv - x[seg];
        const k = coeffs[seg];
        return k.a + dt * (k.b + dt * (k.c + dt * k.d));
      });
    }

    throw new Error(`Unknown interpolation method "${method}"`);
  }

  /* ---------- 5. FFT (radix-2 Cooley-Tukey, zero-padded to power of 2) ---------- */

  function radix2FFT(re, im) {
    const N = re.length;
    // Bit-reversal permutation
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const tr = re[i]; re[i] = re[j]; re[j] = tr;
        const ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }

    // Cooley-Tukey butterflies
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1;
      const angle = (-2 * Math.PI) / len;
      const wStepRe = Math.cos(angle);
      const wStepIm = Math.sin(angle);
      for (let i = 0; i < N; i += len) {
        let wRe = 1;
        let wIm = 0;
        for (let j = 0; j < half; j++) {
          const u = i + j;
          const v = u + half;
          const tRe = re[v] * wRe - im[v] * wIm;
          const tIm = re[v] * wIm + im[v] * wRe;
          re[v] = re[u] - tRe;
          im[v] = im[u] - tIm;
          re[u] += tRe;
          im[u] += tIm;
          const nextWRe = wRe * wStepRe - wIm * wStepIm;
          wIm = wRe * wStepIm + wIm * wStepRe;
          wRe = nextWRe;
        }
      }
    }
  }

  function fft(y, opts) {
    checkSeries(y, 'y', 2);
    const options = opts || {};
    const dt = options.dt == null ? 1 : Number(options.dt);
    if (!Number.isFinite(dt) || dt <= 0) {
      throw new Error('Sampling interval dt must be a positive number');
    }
    const winName = options.window || 'rect';
    const N = y.length;

    let Npad = 1;
    while (Npad < N) Npad <<= 1;

    const re = new Array(Npad).fill(0);
    const im = new Array(Npad).fill(0);
    let winSum = 0;

    for (let i = 0; i < N; i++) {
      let w;
      const t = N > 1 ? i / (N - 1) : 0;
      switch (winName) {
        case 'rect':
          w = 1;
          break;
        case 'hanning':
          w = 0.5 * (1 - Math.cos(2 * Math.PI * t));
          break;
        case 'hamming':
          w = 0.54 - 0.46 * Math.cos(2 * Math.PI * t);
          break;
        case 'blackman':
          w = 0.42 - 0.5 * Math.cos(2 * Math.PI * t) + 0.08 * Math.cos(4 * Math.PI * t);
          break;
        default:
          throw new Error(`Unknown FFT window "${winName}"`);
      }
      re[i] = y[i] * w;
      winSum += w;
    }
    if (!(winSum > 0)) winSum = N;

    radix2FFT(re, im);

    const bins = (Npad >> 1) + 1;
    const freq = new Array(bins);
    const amplitude = new Array(bins);
    const phase = new Array(bins);
    const power = new Array(bins);
    const df = 1 / (Npad * dt);

    for (let k = 0; k < bins; k++) {
      freq[k] = k * df;
      const mag = Math.hypot(re[k], im[k]);
      const scale = (k === 0 || k === bins - 1) ? 1 / winSum : 2 / winSum;
      const amp = mag * scale;
      amplitude[k] = amp;
      phase[k] = Math.atan2(im[k], re[k]);
      power[k] = amp * amp;
    }

    return { freq, amplitude, phase, power };
  }

  /* ---------- 6. Find Peaks ---------- */

  function localMaximaWithProminence(vals) {
    const n = vals.length;
    const peaks = [];
    let i = 1;
    while (i < n - 1) {
      if (vals[i] > vals[i - 1]) {
        let j = i;
        while (j < n - 1 && vals[j + 1] === vals[i]) j++;
        if (j < n - 1 && vals[j] > vals[j + 1]) {
          const idx = Math.floor((i + j) / 2);
          const h = vals[idx];

          let leftMin = h;
          for (let l = idx - 1; l >= 0; l--) {
            if (vals[l] > h) break;
            if (vals[l] < leftMin) leftMin = vals[l];
          }
          let rightMin = h;
          for (let r = idx + 1; r < n; r++) {
            if (vals[r] > h) break;
            if (vals[r] < rightMin) rightMin = vals[r];
          }
          const prominence = h - Math.max(leftMin, rightMin);
          peaks.push({ index: idx, prominence });
        }
        i = j + 1;
      } else {
        i++;
      }
    }
    return peaks;
  }

  function findPeaks(x, y, opts) {
    checkXY(x, y, 1, true);
    if (x.length < 3) return [];

    const options = opts || {};
    const direction = options.direction || 'max';
    if (!['max', 'min', 'both'].includes(direction)) {
      throw new Error(`Unknown peak direction "${direction}"`);
    }

    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < y.length; i++) {
      if (y[i] < yMin) yMin = y[i];
      if (y[i] > yMax) yMax = y[i];
    }
    const yRange = yMax - yMin;

    const hasMinH = options.minHeight !== undefined && options.minHeight !== null && Number.isFinite(Number(options.minHeight));
    const minHeight = hasMinH ? Number(options.minHeight) : undefined;

    const hasMinP = options.minProminence !== undefined && options.minProminence !== null && Number.isFinite(Number(options.minProminence));
    const minProminence = hasMinP ? Number(options.minProminence) : 0.05 * yRange;

    const minDistance = (options.minDistance !== undefined && options.minDistance !== null && Number.isFinite(Number(options.minDistance)))
      ? Math.max(1, Math.floor(Number(options.minDistance)))
      : 1;

    const candidates = [];

    if (direction === 'max' || direction === 'both') {
      const maxPeaks = localMaximaWithProminence(y);
      for (let i = 0; i < maxPeaks.length; i++) {
        const p = maxPeaks[i];
        const yv = y[p.index];
        if (hasMinH && yv < minHeight) continue;
        if (p.prominence < minProminence) continue;
        candidates.push({ index: p.index, x: x[p.index], y: yv, prominence: p.prominence });
      }
    }

    if (direction === 'min' || direction === 'both') {
      const negY = y.map((v) => -v);
      const minPeaks = localMaximaWithProminence(negY);
      for (let i = 0; i < minPeaks.length; i++) {
        const p = minPeaks[i];
        const yv = y[p.index];
        if (hasMinH && yv > minHeight) continue;
        if (p.prominence < minProminence) continue;
        candidates.push({ index: p.index, x: x[p.index], y: yv, prominence: p.prominence });
      }
    }

    // Enforce minDistance (in index points), keeping the more prominent peak
    let selected = candidates;
    if (minDistance > 1 && candidates.length > 1) {
      const byProm = candidates.slice().sort((a, b) => (b.prominence - a.prominence) || (a.index - b.index));
      selected = [];
      for (let i = 0; i < byProm.length; i++) {
        const cand = byProm[i];
        let tooClose = false;
        for (let j = 0; j < selected.length; j++) {
          if (Math.abs(cand.index - selected[j].index) < minDistance) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) selected.push(cand);
      }
    }

    selected.sort((a, b) => a.x - b.x);
    return selected;
  }

  /* ---------- 7. Correlation ---------- */

  function pearson(a, b) {
    const n = a.length;
    let ma = 0;
    let mb = 0;
    for (let i = 0; i < n; i++) {
      ma += a[i];
      mb += b[i];
    }
    ma /= n;
    mb /= n;

    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - ma;
      const db = b[i] - mb;
      sxx += da * da;
      syy += db * db;
      sxy += da * db;
    }
    if (!(sxx > 0) || !(syy > 0)) return NaN;
    const r = sxy / Math.sqrt(sxx * syy);
    return Math.max(-1, Math.min(1, r));
  }

  function averageRanks(vals) {
    const n = vals.length;
    const idx = new Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    idx.sort((i, j) => vals[i] - vals[j]);

    const ranks = new Array(n);
    let i = 0;
    while (i < n) {
      let j = i + 1;
      while (j < n && vals[idx[j]] === vals[idx[i]]) j++;
      const avgRank = 0.5 * (i + j - 1) + 1;
      for (let k = i; k < j; k++) ranks[idx[k]] = avgRank;
      i = j;
    }
    return ranks;
  }

  function correlation(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) {
      throw new Error('correlation expects two arrays');
    }
    if (a.length !== b.length) {
      throw new Error(`Arrays must have equal length (${a.length} vs ${b.length})`);
    }
    const xa = [];
    const xb = [];
    for (let i = 0; i < a.length; i++) {
      if (typeof a[i] === 'number' && Number.isFinite(a[i]) &&
          typeof b[i] === 'number' && Number.isFinite(b[i])) {
        xa.push(a[i]);
        xb.push(b[i]);
      }
    }
    const n = xa.length;
    if (n < 2) {
      throw new Error('Correlation requires at least 2 valid numeric pairs');
    }

    const r = pearson(xa, xb);
    const r2 = Number.isFinite(r) ? r * r : NaN;
    const spearman = pearson(averageRanks(xa), averageRanks(xb));

    return { r, r2, spearman, n };
  }

  window.PlotAnalysis = {
    smooth,
    differentiate,
    integrate,
    interpolate,
    fft,
    findPeaks,
    correlation
  };
})();
