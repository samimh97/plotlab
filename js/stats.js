/* PlotLab — descriptive statistics (owner: Antigravity) */
(function () {
  'use strict';

  function quantile(sorted, p) {
    const n = sorted.length;
    if (n === 0) return NaN;
    if (n === 1) return sorted[0];
    const pos = p * (n - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    const frac = pos - lo;
    return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
  }

  function describe(values) {
    if (!Array.isArray(values)) {
      throw new Error('PlotStats.describe expects an array of numbers');
    }

    const finite = [];
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        finite.push(v);
      }
    }

    const n = finite.length;
    const missing = values.length - n;

    if (n === 0) {
      return {
        n: 0,
        missing,
        sum: NaN,
        mean: NaN,
        sd: NaN,
        se: NaN,
        variance: NaN,
        min: NaN,
        max: NaN,
        range: NaN,
        median: NaN,
        q1: NaN,
        q3: NaN
      };
    }

    const sorted = finite.slice().sort((a, b) => a - b);

    // Kahan summation for numerical stability
    let sum = 0;
    let c = 0;
    for (let i = 0; i < n; i++) {
      const y = sorted[i] - c;
      const t = sum + y;
      c = (t - sum) - y;
      sum = t;
    }

    const mean = sum / n;
    const min = sorted[0];
    const max = sorted[n - 1];
    const range = max - min;

    let variance = NaN;
    let sd = NaN;
    let se = NaN;
    if (n > 1) {
      let sq = 0;
      for (let i = 0; i < n; i++) {
        const d = sorted[i] - mean;
        sq += d * d;
      }
      variance = sq / (n - 1);
      sd = Math.sqrt(variance);
      se = sd / Math.sqrt(n);
    }

    return {
      n,
      missing,
      sum,
      mean,
      sd,
      se,
      variance,
      min,
      max,
      range,
      median: quantile(sorted, 0.5),
      q1: quantile(sorted, 0.25),
      q3: quantile(sorted, 0.75)
    };
  }

  window.PlotStats = { describe };
})();
