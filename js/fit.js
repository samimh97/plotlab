/* PlotLab — curve fitting: exact linear least squares & Levenberg-Marquardt (owner: Antigravity) */
(function () {
  'use strict';

  const MODELS = {
    linear: {
      label: 'Linear',
      equation: 'y = a + b*x',
      params: ['a', 'b'],
      linear: true
    },
    poly2: {
      label: 'Polynomial (2nd order)',
      equation: 'y = a + b*x + c*x^2',
      params: ['a', 'b', 'c'],
      linear: true
    },
    poly3: {
      label: 'Polynomial (3rd order)',
      equation: 'y = a + b*x + c*x^2 + d*x^3',
      params: ['a', 'b', 'c', 'd'],
      linear: true
    },
    exponential: {
      label: 'Exponential growth',
      equation: 'y = A*exp(B*x)',
      params: ['A', 'B']
    },
    expdecay: {
      label: 'Exponential decay (offset)',
      equation: 'y = y0 + A*exp(-x/t)',
      params: ['y0', 'A', 't']
    },
    power: {
      label: 'Power',
      equation: 'y = A*x^B',
      params: ['A', 'B']
    },
    log: {
      label: 'Logarithmic',
      equation: 'y = a + b*ln(x)',
      params: ['a', 'b'],
      linear: true
    },
    gaussian: {
      label: 'Gaussian',
      equation: 'y = y0 + A*exp(-(x-xc)^2/(2*w^2))',
      params: ['y0', 'A', 'xc', 'w']
    },
    lorentzian: {
      label: 'Lorentzian',
      equation: 'y = y0 + (2*A/pi)*(w/(4*(x-xc)^2 + w^2))',
      params: ['y0', 'A', 'xc', 'w']
    },
    boltzmann: {
      label: 'Boltzmann (sigmoid)',
      equation: 'y = A2 + (A1-A2)/(1+exp((x-x0)/dx))',
      params: ['A1', 'A2', 'x0', 'dx']
    }
  };

  /* ---------- Linear algebra helpers ---------- */

  /** Solve A * x = b for a p x p matrix A using Gaussian elimination with partial pivoting. */
  function solveLinear(A, b) {
    const p = b.length;
    const M = new Array(p);
    const rhs = b.slice();
    for (let i = 0; i < p; i++) M[i] = A[i].slice();

    for (let col = 0; col < p; col++) {
      let piv = col;
      let maxAbs = Math.abs(M[col][col]);
      for (let r = col + 1; r < p; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxAbs) { maxAbs = v; piv = r; }
      }
      if (!(maxAbs > 0) || !Number.isFinite(maxAbs)) return null;
      if (piv !== col) {
        const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp;
        const t = rhs[col]; rhs[col] = rhs[piv]; rhs[piv] = t;
      }
      const diag = M[col][col];
      for (let r = col + 1; r < p; r++) {
        const factor = M[r][col] / diag;
        if (factor === 0) continue;
        for (let c = col; c < p; c++) M[r][c] -= factor * M[col][c];
        rhs[r] -= factor * rhs[col];
      }
    }

    const x = new Array(p);
    for (let i = p - 1; i >= 0; i--) {
      let s = rhs[i];
      for (let c = i + 1; c < p; c++) s -= M[i][c] * x[c];
      x[i] = s / M[i][i];
      if (!Number.isFinite(x[i])) return null;
    }
    return x;
  }

  /** Invert a p x p matrix via Gauss-Jordan elimination with partial pivoting. */
  function invertMatrix(A) {
    const p = A.length;
    const M = new Array(p);
    const inv = new Array(p);
    for (let i = 0; i < p; i++) {
      M[i] = A[i].slice();
      inv[i] = new Array(p).fill(0);
      inv[i][i] = 1;
    }

    for (let col = 0; col < p; col++) {
      let piv = col;
      let maxAbs = Math.abs(M[col][col]);
      for (let r = col + 1; r < p; r++) {
        const v = Math.abs(M[r][col]);
        if (v > maxAbs) { maxAbs = v; piv = r; }
      }
      if (!(maxAbs > 1e-300) || !Number.isFinite(maxAbs)) return null;
      if (piv !== col) {
        const tm = M[col]; M[col] = M[piv]; M[piv] = tm;
        const ti = inv[col]; inv[col] = inv[piv]; inv[piv] = ti;
      }
      const diag = M[col][col];
      for (let c = 0; c < p; c++) {
        M[col][c] /= diag;
        inv[col][c] /= diag;
      }
      for (let r = 0; r < p; r++) {
        if (r === col) continue;
        const factor = M[r][col];
        if (factor === 0) continue;
        for (let c = 0; c < p; c++) {
          M[r][c] -= factor * M[col][c];
          inv[r][c] -= factor * inv[col][c];
        }
      }
    }
    return inv;
  }

  /**
   * Weighted linear least squares min || sqrt(W) * (X * theta - y) ||^2
   * using Householder QR decomposition.
   * X is n x p (n >= p). Returns { theta, covBase } or null if rank-deficient.
   */
  function qrLeastSquares(X, y, w) {
    const n = y.length;
    const p = X[0].length;
    const A = new Array(n);
    const b = new Array(n);
    for (let i = 0; i < n; i++) {
      const sw = Math.sqrt(w[i]);
      A[i] = new Array(p);
      for (let j = 0; j < p; j++) A[i][j] = sw * X[i][j];
      b[i] = sw * y[i];
    }

    const v = new Array(n);
    for (let col = 0; col < p; col++) {
      let normSq = 0;
      for (let i = col; i < n; i++) normSq += A[i][col] * A[i][col];
      const norm = Math.sqrt(normSq);
      if (!(norm > 0) || !Number.isFinite(norm)) return null;

      const s = A[col][col] >= 0 ? -norm : norm;
      const v0 = A[col][col] - s;
      v[col] = v0;
      let vNormSq = v0 * v0;
      for (let i = col + 1; i < n; i++) {
        v[i] = A[i][col];
        vNormSq += v[i] * v[i];
      }
      if (!(vNormSq > 0)) continue;
      const beta = 2 / vNormSq;

      A[col][col] = s;
      for (let i = col + 1; i < n; i++) A[i][col] = 0;

      for (let j = col + 1; j < p; j++) {
        let dot = 0;
        for (let i = col; i < n; i++) dot += v[i] * A[i][j];
        const scale = beta * dot;
        for (let i = col; i < n; i++) A[i][j] -= scale * v[i];
      }

      let dotB = 0;
      for (let i = col; i < n; i++) dotB += v[i] * b[i];
      const scaleB = beta * dotB;
      for (let i = col; i < n; i++) b[i] -= scaleB * v[i];
    }

    // Check R diagonal condition
    let maxR = 0;
    for (let i = 0; i < p; i++) maxR = Math.max(maxR, Math.abs(A[i][i]));
    if (!(maxR > 0)) return null;
    for (let i = 0; i < p; i++) {
      if (Math.abs(A[i][i]) <= 1e-13 * maxR) return null;
    }

    // Back-substitution for theta
    const theta = new Array(p);
    for (let i = p - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < p; j++) s -= A[i][j] * theta[j];
      theta[i] = s / A[i][i];
      if (!Number.isFinite(theta[i])) return null;
    }

    // Invert upper triangular R -> Rinv, then covBase = Rinv * Rinv^T
    const Rinv = new Array(p);
    for (let i = 0; i < p; i++) Rinv[i] = new Array(p).fill(0);
    for (let col = 0; col < p; col++) {
      Rinv[col][col] = 1 / A[col][col];
      for (let i = col - 1; i >= 0; i--) {
        let s = 0;
        for (let k = i + 1; k <= col; k++) s -= A[i][k] * Rinv[k][col];
        Rinv[i][col] = s / A[i][i];
      }
    }

    const covBase = new Array(p);
    for (let i = 0; i < p; i++) {
      covBase[i] = new Array(p).fill(0);
      for (let j = i; j < p; j++) {
        let s = 0;
        for (let k = j; k < p; k++) s += Rinv[i][k] * Rinv[j][k];
        covBase[i][j] = s;
      }
    }
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < i; j++) covBase[i][j] = covBase[j][i];
    }

    return { theta, covBase };
  }

  /** Fast 2-parameter linear fit y = c0 + c1 * phi(x) used in initial-guess estimation. */
  function linear2Fit(phi, y, w) {
    let s00 = 0, s01 = 0, s11 = 0, b0 = 0, b1 = 0;
    for (let i = 0; i < y.length; i++) {
      const wi = w[i];
      const pi = phi[i];
      const yi = y[i];
      if (!Number.isFinite(pi)) return null;
      s00 += wi;
      s01 += wi * pi;
      s11 += wi * pi * pi;
      b0 += wi * yi;
      b1 += wi * pi * yi;
    }
    const det = s00 * s11 - s01 * s01;
    if (!(Math.abs(det) > 1e-30 * (s00 * s11 + 1))) return null;
    const c0 = (s11 * b0 - s01 * b1) / det;
    const c1 = (-s01 * b0 + s00 * b1) / det;
    if (!Number.isFinite(c0) || !Number.isFinite(c1)) return null;
    let ssr = 0;
    for (let i = 0; i < y.length; i++) {
      const r = y[i] - (c0 + c1 * phi[i]);
      ssr += w[i] * r * r;
    }
    return { c0, c1, ssr };
  }

  /* ---------- Exact linear & polynomial fitting ---------- */

  function fitAffineBasis(uVals, deg, y, w) {
    // Fit y = sum_{k=0}^deg c_k * u^k where u = s*x + t
    const n = y.length;
    const p = deg + 1;
    let sumW = 0, meanU = 0;
    for (let i = 0; i < n; i++) {
      sumW += w[i];
      meanU += w[i] * uVals[i];
    }
    meanU /= sumW;
    let varU = 0;
    for (let i = 0; i < n; i++) {
      const d = uVals[i] - meanU;
      varU += w[i] * d * d;
    }
    const stdU = Math.sqrt(varU / sumW);
    if (!(stdU > 0)) return null;

    const s = 1 / stdU;
    const t = -meanU / stdU;

    const X = new Array(n);
    for (let i = 0; i < n; i++) {
      const z = s * uVals[i] + t;
      const row = new Array(p);
      row[0] = 1;
      for (let k = 1; k < p; k++) row[k] = row[k - 1] * z;
      X[i] = row;
    }

    const res = qrLeastSquares(X, y, w);
    if (!res) return null;

    // Transform back from z = s*u + t to u: M[j][k] = C(k,j) * s^j * t^(k-j)
    const M = new Array(p);
    for (let j = 0; j < p; j++) M[j] = new Array(p).fill(0);
    const binom = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
    for (let k = 0; k < p; k++) {
      for (let j = 0; j <= k; j++) {
        M[j][k] = binom[k][j] * Math.pow(s, j) * Math.pow(t, k - j);
      }
    }

    const theta = new Array(p).fill(0);
    for (let j = 0; j < p; j++) {
      for (let k = j; k < p; k++) theta[j] += M[j][k] * res.theta[k];
    }

    // Cov_u = M * Cov_z * M^T
    const MC = new Array(p);
    for (let i = 0; i < p; i++) {
      MC[i] = new Array(p).fill(0);
      for (let j = 0; j < p; j++) {
        let sum = 0;
        for (let k = i; k < p; k++) sum += M[i][k] * res.covBase[k][j];
        MC[i][j] = sum;
      }
    }
    const covBase = new Array(p);
    for (let i = 0; i < p; i++) {
      covBase[i] = new Array(p).fill(0);
      for (let j = 0; j < p; j++) {
        let sum = 0;
        for (let k = j; k < p; k++) sum += MC[i][k] * M[j][k];
        covBase[i][j] = sum;
      }
    }

    return { theta, covBase };
  }

  /* ---------- Nonlinear model evaluators & initial guesses ---------- */

  function makeSorted(x, y, w) {
    const idx = new Array(x.length);
    for (let i = 0; i < x.length; i++) idx[i] = i;
    idx.sort((a, b) => x[a] - x[b]);
    return {
      sx: idx.map((i) => x[i]),
      sy: idx.map((i) => y[i]),
      sw: idx.map((i) => w[i])
    };
  }

  function estimateFWHM(sx, sy, peakIdx, baseline, isPeak) {
    const n = sx.length;
    const amp = sy[peakIdx] - baseline;
    const half = baseline + 0.5 * amp;
    const cmp = isPeak ? (v) => v <= half : (v) => v >= half;

    let xLeft = null;
    for (let i = peakIdx - 1; i >= 0; i--) {
      if (cmp(sy[i])) {
        const dy = sy[i + 1] - sy[i];
        const frac = dy !== 0 ? (half - sy[i]) / dy : 0.5;
        xLeft = sx[i] + frac * (sx[i + 1] - sx[i]);
        break;
      }
    }

    let xRight = null;
    for (let i = peakIdx + 1; i < n; i++) {
      if (cmp(sy[i])) {
        const dy = sy[i] - sy[i - 1];
        const frac = dy !== 0 ? (half - sy[i - 1]) / dy : 0.5;
        xRight = sx[i - 1] + frac * (sx[i] - sx[i - 1]);
        break;
      }
    }

    if (xLeft !== null && xRight !== null) return Math.max(xRight - xLeft, 1e-9);
    if (xLeft !== null) return Math.max(2 * (sx[peakIdx] - xLeft), 1e-9);
    if (xRight !== null) return Math.max(2 * (xRight - sx[peakIdx]), 1e-9);
    const span = sx[n - 1] - sx[0];
    return span > 0 ? span / 4 : 1;
  }

  const NONLINEAR = {
    exponential: {
      evalAndJac(x, p, jacRow) {
        const A = p[0], B = p[1];
        const bx = B * x;
        if (bx > 700) return NaN;
        const e = Math.exp(bx);
        if (jacRow) {
          jacRow[0] = e;
          jacRow[1] = A * x * e;
        }
        return A * e;
      },
      predict(x, p) {
        return p[0] * Math.exp(p[1] * x);
      },
      initial(x, y, w) {
        const posX = [], posY = [], posW = [];
        const negX = [], negY = [], negW = [];
        for (let i = 0; i < x.length; i++) {
          if (y[i] > 0) { posX.push(x[i]); posY.push(Math.log(y[i])); posW.push(w[i]); }
          else if (y[i] < 0) { negX.push(x[i]); negY.push(Math.log(-y[i])); negW.push(w[i]); }
        }
        if (posX.length >= 2 && posX.length >= negX.length) {
          const fit = fitAffineBasis(posX, 1, posY, posW);
          if (fit && fit.theta[0] < 700) return [Math.exp(fit.theta[0]), fit.theta[1]];
        }
        if (negX.length >= 2) {
          const fit = fitAffineBasis(negX, 1, negY, negW);
          if (fit && fit.theta[0] < 700) return [-Math.exp(fit.theta[0]), fit.theta[1]];
        }
        return [y[0] || 1, 0];
      }
    },

    expdecay: {
      evalAndJac(x, p, jacRow) {
        const y0 = p[0], A = p[1], t = p[2];
        if (t === 0 || !Number.isFinite(t)) return NaN;
        const arg = -x / t;
        if (arg > 700) return NaN;
        const u = Math.exp(arg);
        if (jacRow) {
          jacRow[0] = 1;
          jacRow[1] = u;
          jacRow[2] = A * u * (x / (t * t));
        }
        return y0 + A * u;
      },
      predict(x, p) {
        return p[0] + p[1] * Math.exp(-x / p[2]);
      },
      normalize(p) {
        return p;
      },
      initial(x, y, w) {
        let xMin = Infinity, xMax = -Infinity;
        for (let i = 0; i < x.length; i++) {
          if (x[i] < xMin) xMin = x[i];
          if (x[i] > xMax) xMax = x[i];
        }
        const span = Math.max(xMax - xMin, 1e-6);

        // Separable least squares over candidate time constants t (both + and -)
        let bestSSR = Infinity;
        let best = null;
        const nGrid = 30;
        const tMin = 0.02 * span;
        const tMax = 5 * span;
        const ratio = tMax / tMin;
        const phi = new Array(x.length);

        for (let sign = 1; sign >= -1; sign -= 2) {
          for (let g = 0; g < nGrid; g++) {
            const t = sign * tMin * Math.pow(ratio, g / (nGrid - 1));
            let ok = true;
            for (let i = 0; i < x.length; i++) {
              const arg = -(x[i] - xMin) / t;
              if (arg > 500) { ok = false; break; }
              phi[i] = Math.exp(arg);
            }
            if (!ok) continue;
            const fit = linear2Fit(phi, y, w);
            if (!fit) continue;
            const shiftArg = xMin / t;
            if (shiftArg > 500) continue;
            const A = fit.c1 * Math.exp(shiftArg);
            if (!Number.isFinite(A)) continue;
            if (fit.ssr < bestSSR) {
              bestSSR = fit.ssr;
              best = [fit.c0, A, t];
            }
          }
        }
        return best || [y[y.length - 1] || 0, (y[0] - y[y.length - 1]) || 1, span / 2];
      }
    },

    power: {
      evalAndJac(x, p, jacRow) {
        const A = p[0], B = p[1];
        if (x < 0) return NaN;
        if (x === 0) {
          if (B < 0) return NaN;
          if (B === 0) {
            if (jacRow) { jacRow[0] = 1; jacRow[1] = 0; }
            return A;
          }
          if (jacRow) { jacRow[0] = 0; jacRow[1] = 0; }
          return 0;
        }
        const lx = Math.log(x);
        const arg = B * lx;
        if (arg > 700) return NaN;
        const xb = Math.exp(arg);
        if (jacRow) {
          jacRow[0] = xb;
          jacRow[1] = A * xb * lx;
        }
        return A * xb;
      },
      predict(x, p) {
        return p[0] * Math.pow(x, p[1]);
      },
      initial(x, y, w) {
        const posLX = [], posLY = [], posW = [];
        const negLX = [], negLY = [], negW = [];
        for (let i = 0; i < x.length; i++) {
          if (x[i] > 0 && y[i] > 0) { posLX.push(Math.log(x[i])); posLY.push(Math.log(y[i])); posW.push(w[i]); }
          else if (x[i] > 0 && y[i] < 0) { negLX.push(Math.log(x[i])); negLY.push(Math.log(-y[i])); negW.push(w[i]); }
        }
        if (posLX.length >= 2 && posLX.length >= negLX.length) {
          const fit = fitAffineBasis(posLX, 1, posLY, posW);
          if (fit && fit.theta[0] < 700) return [Math.exp(fit.theta[0]), fit.theta[1]];
        }
        if (negLX.length >= 2) {
          const fit = fitAffineBasis(negLX, 1, negLY, negW);
          if (fit && fit.theta[0] < 700) return [-Math.exp(fit.theta[0]), fit.theta[1]];
        }
        return [1, 1];
      }
    },

    gaussian: {
      evalAndJac(x, p, jacRow) {
        const y0 = p[0], A = p[1], xc = p[2], w = p[3];
        if (w === 0 || !Number.isFinite(w)) return NaN;
        const dx = x - xc;
        const z = dx / w;
        const e = Math.exp(-0.5 * z * z);
        if (jacRow) {
          jacRow[0] = 1;
          jacRow[1] = e;
          jacRow[2] = A * e * (dx / (w * w));
          jacRow[3] = A * e * (dx * dx / (w * w * w));
        }
        return y0 + A * e;
      },
      predict(x, p) {
        const z = (x - p[2]) / p[3];
        return p[0] + p[1] * Math.exp(-0.5 * z * z);
      },
      normalize(p) {
        if (p[3] < 0) return [p[0], p[1], p[2], -p[3]];
        return p;
      },
      initial(x, y, w) {
        const { sx, sy } = makeSorted(x, y, w);
        const n = sx.length;
        const span = Math.max(sx[n - 1] - sx[0], 1e-6);
        let iMin = 0, iMax = 0;
        for (let i = 1; i < n; i++) {
          if (sy[i] < sy[iMin]) iMin = i;
          if (sy[i] > sy[iMax]) iMax = i;
        }
        const edgeN = Math.max(1, Math.min(3, Math.floor(n / 6)));
        let yEdge = 0;
        for (let i = 0; i < edgeN; i++) yEdge += sy[i] + sy[n - 1 - i];
        yEdge /= 2 * edgeN;

        const candidates = [];
        const fwhmMax = estimateFWHM(sx, sy, iMax, Math.min(sy[iMin], yEdge), true);
        const wMax = Math.max(fwhmMax / 2.354820045, span * 1e-3);
        const fwhmMin = estimateFWHM(sx, sy, iMin, Math.max(sy[iMax], yEdge), false);
        const wMin = Math.max(fwhmMin / 2.354820045, span * 1e-3);

        [0.5, 1, 2].forEach((m) => {
          candidates.push([sx[iMax], wMax * m]);
          candidates.push([sx[iMin], wMin * m]);
        });
        candidates.push([0.5 * (sx[0] + sx[n - 1]), span / 4]);

        let bestSSR = Infinity;
        let best = null;
        const phi = new Array(n);
        for (let c = 0; c < candidates.length; c++) {
          const xc = candidates[c][0];
          const wc = candidates[c][1];
          for (let i = 0; i < n; i++) {
            const z = (x[i] - xc) / wc;
            phi[i] = Math.exp(-0.5 * z * z);
          }
          const fit = linear2Fit(phi, y, w);
          if (fit && fit.ssr < bestSSR) {
            bestSSR = fit.ssr;
            best = [fit.c0, fit.c1, xc, wc];
          }
        }
        return best || [yEdge, sy[iMax] - yEdge, sx[iMax], span / 5];
      }
    },

    lorentzian: {
      evalAndJac(x, p, jacRow) {
        const y0 = p[0], A = p[1], xc = p[2], w = p[3];
        if (w === 0 || !Number.isFinite(w)) return NaN;
        const dx = x - xc;
        const denom = 4 * dx * dx + w * w;
        if (denom === 0) return NaN;
        const c = 2 / Math.PI;
        const cw = c * w / denom;
        if (jacRow) {
          const invD2 = 1 / (denom * denom);
          jacRow[0] = 1;
          jacRow[1] = cw;
          jacRow[2] = c * A * w * (8 * dx) * invD2;
          jacRow[3] = c * A * (4 * dx * dx - w * w) * invD2;
        }
        return y0 + A * cw;
      },
      predict(x, p) {
        const dx = x - p[2];
        return p[0] + (2 * p[1] / Math.PI) * (p[3] / (4 * dx * dx + p[3] * p[3]));
      },
      normalize(p) {
        // Negating both A and w keeps the curve identical while enforcing w > 0
        if (p[3] < 0) return [p[0], -p[1], p[2], -p[3]];
        return p;
      },
      initial(x, y, w) {
        const { sx, sy } = makeSorted(x, y, w);
        const n = sx.length;
        const span = Math.max(sx[n - 1] - sx[0], 1e-6);
        let iMin = 0, iMax = 0;
        for (let i = 1; i < n; i++) {
          if (sy[i] < sy[iMin]) iMin = i;
          if (sy[i] > sy[iMax]) iMax = i;
        }
        const edgeN = Math.max(1, Math.min(3, Math.floor(n / 6)));
        let yEdge = 0;
        for (let i = 0; i < edgeN; i++) yEdge += sy[i] + sy[n - 1 - i];
        yEdge /= 2 * edgeN;

        const candidates = [];
        const wMax = Math.max(estimateFWHM(sx, sy, iMax, Math.min(sy[iMin], yEdge), true), span * 1e-3);
        const wMin = Math.max(estimateFWHM(sx, sy, iMin, Math.max(sy[iMax], yEdge), false), span * 1e-3);

        [0.5, 1, 2].forEach((m) => {
          candidates.push([sx[iMax], wMax * m]);
          candidates.push([sx[iMin], wMin * m]);
        });
        candidates.push([0.5 * (sx[0] + sx[n - 1]), span / 4]);

        let bestSSR = Infinity;
        let best = null;
        const phi = new Array(n);
        const c2pi = 2 / Math.PI;
        for (let c = 0; c < candidates.length; c++) {
          const xc = candidates[c][0];
          const wc = candidates[c][1];
          for (let i = 0; i < n; i++) {
            const dx = x[i] - xc;
            phi[i] = c2pi * wc / (4 * dx * dx + wc * wc);
          }
          const fit = linear2Fit(phi, y, w);
          if (fit && fit.ssr < bestSSR) {
            bestSSR = fit.ssr;
            best = [fit.c0, fit.c1, xc, wc];
          }
        }
        return best || [yEdge, (sy[iMax] - yEdge) * Math.PI * wMax / 2, sx[iMax], wMax];
      }
    },

    boltzmann: {
      evalAndJac(x, p, jacRow) {
        const A1 = p[0], A2 = p[1], x0 = p[2], dx = p[3];
        if (dx === 0 || !Number.isFinite(dx)) return NaN;
        const u = (x - x0) / dx;
        let s, ds;
        if (u > 500) {
          s = 0; ds = 0;
        } else if (u < -500) {
          s = 1; ds = 0;
        } else {
          const e = Math.exp(u);
          s = 1 / (1 + e);
          ds = s * (1 - s);
        }
        if (jacRow) {
          const diff = A1 - A2;
          jacRow[0] = s;
          jacRow[1] = 1 - s;
          jacRow[2] = diff * ds / dx;
          jacRow[3] = diff * ds * (u / dx);
        }
        return A2 + (A1 - A2) * s;
      },
      predict(x, p) {
        const u = (x - p[2]) / p[3];
        if (u > 500) return p[1];
        if (u < -500) return p[0];
        return p[1] + (p[0] - p[1]) / (1 + Math.exp(u));
      },
      initial(x, y, w) {
        const { sx, sy } = makeSorted(x, y, w);
        const n = sx.length;
        const span = Math.max(sx[n - 1] - sx[0], 1e-6);
        const kEdge = Math.max(1, Math.min(4, Math.floor(n / 6)));
        let a1 = 0, a2 = 0;
        for (let i = 0; i < kEdge; i++) {
          a1 += sy[i];
          a2 += sy[n - 1 - i];
        }
        a1 /= kEdge;
        a2 /= kEdge;

        const yMid = 0.5 * (a1 + a2);
        let x0 = 0.5 * (sx[0] + sx[n - 1]);
        let bestDist = Infinity;
        for (let i = 0; i < n - 1; i++) {
          const d1 = sy[i] - yMid;
          const d2 = sy[i + 1] - yMid;
          if ((d1 <= 0 && d2 >= 0) || (d1 >= 0 && d2 <= 0)) {
            const denom = sy[i + 1] - sy[i];
            x0 = denom !== 0 ? sx[i] + (yMid - sy[i]) * (sx[i + 1] - sx[i]) / denom : 0.5 * (sx[i] + sx[i + 1]);
            break;
          }
          if (Math.abs(d1) < bestDist) { bestDist = Math.abs(d1); x0 = sx[i]; }
        }

        // Estimate width from 25%..75% transition points
        const y25 = a1 + 0.25 * (a2 - a1);
        const y75 = a1 + 0.75 * (a2 - a1);
        const findCross = (target) => {
          for (let i = 0; i < n - 1; i++) {
            const d1 = sy[i] - target;
            const d2 = sy[i + 1] - target;
            if ((d1 <= 0 && d2 >= 0) || (d1 >= 0 && d2 <= 0)) {
              const denom = sy[i + 1] - sy[i];
              return denom !== 0 ? sx[i] + (target - sy[i]) * (sx[i + 1] - sx[i]) / denom : sx[i];
            }
          }
          return null;
        };
        const x25 = findCross(y25);
        const x75 = findCross(y75);
        let dxEst = (x25 !== null && x75 !== null && Math.abs(x75 - x25) > 0)
          ? Math.abs(x75 - x25) / (2 * Math.log(3))
          : span / 10;
        dxEst = Math.max(dxEst, span * 1e-3);

        // Linearly refine (A1, A2) over candidate (x0, dx)
        let bestSSR = Infinity;
        let best = null;
        const phi = new Array(n);
        const x0Cands = [x0, 0.5 * (sx[0] + sx[n - 1])];
        const dxMults = [0.25, 0.5, 1, 2, 4];
        for (let xi = 0; xi < x0Cands.length; xi++) {
          for (let di = 0; di < dxMults.length; di++) {
            const xc = x0Cands[xi];
            const dxc = dxEst * dxMults[di];
            for (let i = 0; i < n; i++) {
              const u = (x[i] - xc) / dxc;
              phi[i] = u > 500 ? 0 : u < -500 ? 1 : 1 / (1 + Math.exp(u));
            }
            // y = A2 + (A1 - A2) * s => c0 = A2, c1 = A1 - A2 => A1 = c0 + c1, A2 = c0
            const fit = linear2Fit(phi, y, w);
            if (fit && fit.ssr < bestSSR) {
              bestSSR = fit.ssr;
              best = [fit.c0 + fit.c1, fit.c0, xc, dxc];
            }
          }
        }
        return best || [a1, a2, x0, dxEst];
      }
    }
  };

  /* ---------- Levenberg-Marquardt optimizer ---------- */

  function levenbergMarquardt(spec, x, y, w, theta0, maxIter) {
    const n = x.length;
    const p = theta0.length;
    let theta = theta0.slice();

    const evalModel = (th, computeJac) => {
      const r = new Array(n);
      const J = computeJac ? new Array(n) : null;
      const jacRow = computeJac ? new Array(p) : null;
      let ssr = 0;
      for (let i = 0; i < n; i++) {
        const yHat = spec.evalAndJac(x[i], th, jacRow);
        if (!Number.isFinite(yHat)) return null;
        const res = y[i] - yHat;
        const sw = Math.sqrt(w[i]);
        r[i] = sw * res;
        ssr += w[i] * res * res;
        if (computeJac) {
          const row = new Array(p);
          for (let j = 0; j < p; j++) {
            if (!Number.isFinite(jacRow[j])) return null;
            row[j] = sw * jacRow[j];
          }
          J[i] = row;
        }
      }
      if (!Number.isFinite(ssr)) return null;
      return { r, J, ssr };
    };

    let cur = evalModel(theta, true);
    if (!cur) {
      throw new Error('Initial parameter values produced non-finite results');
    }

    let yScaleSq = 0;
    for (let i = 0; i < n; i++) yScaleSq += w[i] * y[i] * y[i];
    yScaleSq /= Math.max(n, 1);

    let lambda = 1e-3;
    const ftol = 1e-12;
    const xtol = 1e-10;
    const gtol = 1e-12;

    let iterations = 0;
    let converged = false;

    if (cur.ssr <= 1e-28 * (1 + yScaleSq * n)) {
      converged = true;
    }

    while (!converged && iterations < maxIter) {
      iterations++;

      // Build J^T * J and g = J^T * r
      const JTJ = new Array(p);
      const g = new Array(p).fill(0);
      for (let j = 0; j < p; j++) JTJ[j] = new Array(p).fill(0);

      for (let i = 0; i < n; i++) {
        const row = cur.J[i];
        const ri = cur.r[i];
        for (let j = 0; j < p; j++) {
          const rowj = row[j];
          g[j] += rowj * ri;
          for (let k = j; k < p; k++) {
            JTJ[j][k] += rowj * row[k];
          }
        }
      }
      for (let j = 0; j < p; j++) {
        for (let k = 0; k < j; k++) JTJ[j][k] = JTJ[k][j];
      }

      let gInf = 0;
      for (let j = 0; j < p; j++) gInf = Math.max(gInf, Math.abs(g[j]));
      if (gInf <= gtol * (1 + cur.ssr)) {
        converged = true;
        break;
      }

      let accepted = false;
      for (let sub = 0; sub < 20; sub++) {
        const A = new Array(p);
        for (let j = 0; j < p; j++) {
          A[j] = JTJ[j].slice();
          const diag = Math.max(JTJ[j][j], 1e-12);
          A[j][j] += lambda * diag;
        }

        const delta = solveLinear(A, g);
        if (!delta) {
          lambda *= 10;
          if (lambda > 1e15) break;
          continue;
        }

        let relStep = 0;
        const cand = new Array(p);
        for (let j = 0; j < p; j++) {
          cand[j] = theta[j] + delta[j];
          relStep = Math.max(relStep, Math.abs(delta[j]) / (1e-12 + Math.abs(theta[j])));
        }

        if (relStep <= 1e-13 && gInf <= 1e-6 * (1 + cur.ssr)) {
          converged = true;
          break;
        }

        const trial = evalModel(cand, false);
        if (trial && trial.ssr <= cur.ssr) {
          const dSSR = Math.abs(cur.ssr - trial.ssr);
          theta = spec.normalize ? spec.normalize(cand) : cand;
          cur = evalModel(theta, true);
          if (!cur) throw new Error('Model evaluation failed during optimization');
          lambda = Math.max(lambda * 0.2, 1e-12);
          accepted = true;

          if (cur.ssr <= 1e-28 * (1 + yScaleSq * n) ||
              (dSSR <= ftol * (1 + cur.ssr) && relStep <= xtol) ||
              relStep <= 1e-14) {
            converged = true;
          }
          break;
        } else {
          lambda *= 10;
          if (lambda > 1e15) break;
        }
      }

      if (!accepted && !converged) {
        if (lambda > 1e15) break;
      }
    }

    if (!converged) {
      throw new Error(`Curve fit did not converge within ${maxIter} iterations`);
    }

    // Covariance base = (J^T J)^-1 at final solution
    const JTJ = new Array(p);
    for (let j = 0; j < p; j++) JTJ[j] = new Array(p).fill(0);
    for (let i = 0; i < n; i++) {
      const row = cur.J[i];
      for (let j = 0; j < p; j++) {
        for (let k = j; k < p; k++) JTJ[j][k] += row[j] * row[k];
      }
    }
    for (let j = 0; j < p; j++) {
      for (let k = 0; k < j; k++) JTJ[j][k] = JTJ[k][j];
    }
    const covBase = invertMatrix(JTJ);

    return { theta, covBase, iterations };
  }

  /* ---------- Main fit entry point ---------- */

  function fit(modelId, x, y, opts) {
    const model = MODELS[modelId];
    if (!model) {
      throw new Error(`Unknown fit model "${modelId}"`);
    }
    if (!Array.isArray(x) || !Array.isArray(y)) {
      throw new Error('x and y must be arrays of numbers');
    }
    if (x.length !== y.length) {
      throw new Error(`x (${x.length}) and y (${y.length}) arrays must have equal length`);
    }

    const options = opts || {};
    const hasWeights = options.weights !== undefined && options.weights !== null;
    if (hasWeights) {
      if (!Array.isArray(options.weights) || options.weights.length !== x.length) {
        throw new Error('weights array must have the same length as x and y');
      }
    }

    const fx = [];
    const fy = [];
    const fw = [];
    let positiveWeights = 0;

    for (let i = 0; i < x.length; i++) {
      const xi = x[i];
      const yi = y[i];
      if (typeof xi !== 'number' || !Number.isFinite(xi) ||
          typeof yi !== 'number' || !Number.isFinite(yi)) {
        continue;
      }
      let wi = 1;
      if (hasWeights) {
        wi = options.weights[i];
        if (typeof wi !== 'number' || !Number.isFinite(wi)) continue;
        if (wi < 0) throw new Error('Weights must be non-negative');
      }
      fx.push(xi);
      fy.push(yi);
      fw.push(wi);
      if (wi > 0) positiveWeights++;
    }

    const n = fx.length;
    const p = model.params.length;
    if (n < p) {
      throw new Error(`Not enough valid data points (${n}) for ${model.label} (requires at least ${p})`);
    }
    if (positiveWeights < p) {
      throw new Error(`Not enough points with positive weight (${positiveWeights}) for ${model.label} (requires at least ${p})`);
    }

    // Domain validation
    if (modelId === 'log') {
      for (let i = 0; i < n; i++) {
        if (fx[i] <= 0) throw new Error('Logarithmic fit requires all x values to be > 0');
      }
    } else if (modelId === 'power') {
      let hasPosX = false;
      for (let i = 0; i < n; i++) {
        if (fx[i] < 0) throw new Error('Power fit requires x >= 0');
        if (fx[i] > 0) hasPosX = true;
      }
      if (!hasPosX) throw new Error('Power fit requires positive x values');
    }

    let theta, covBase, iterations, predictFn;

    if (model.linear) {
      let res;
      if (modelId === 'linear') {
        res = fitAffineBasis(fx, 1, fy, fw);
        predictFn = (xv) => theta[0] + theta[1] * xv;
      } else if (modelId === 'poly2') {
        res = fitAffineBasis(fx, 2, fy, fw);
        predictFn = (xv) => theta[0] + xv * (theta[1] + xv * theta[2]);
      } else if (modelId === 'poly3') {
        res = fitAffineBasis(fx, 3, fy, fw);
        predictFn = (xv) => theta[0] + xv * (theta[1] + xv * (theta[2] + xv * theta[3]));
      } else if (modelId === 'log') {
        const lx = fx.map(Math.log);
        res = fitAffineBasis(lx, 1, fy, fw);
        predictFn = (xv) => theta[0] + theta[1] * Math.log(xv);
      }

      if (!res) {
        throw new Error(`Cannot fit ${model.label}: x values are degenerate or singular`);
      }
      theta = res.theta;
      covBase = res.covBase;
      iterations = 1;
    } else {
      const spec = NONLINEAR[modelId];
      const maxIter = Number.isInteger(options.maxIter) && options.maxIter > 0 ? options.maxIter : 200;

      // Determine initial guess (automatic unless overridden in opts.initial)
      const autoInit = spec.initial(fx, fy, fw);
      const theta0 = autoInit.slice();
      if (options.initial && typeof options.initial === 'object') {
        for (let j = 0; j < p; j++) {
          const pname = model.params[j];
          if (pname in options.initial && Number.isFinite(options.initial[pname])) {
            theta0[j] = options.initial[pname];
          }
        }
      }

      const lmRes = levenbergMarquardt(spec, fx, fy, fw, theta0, maxIter);
      theta = lmRes.theta;
      covBase = lmRes.covBase;
      iterations = lmRes.iterations;
      predictFn = (xv) => spec.predict(xv, theta);
    }

    // Goodness-of-fit statistics (weighted if weights provided)
    let sumW = 0;
    let sumWY = 0;
    for (let i = 0; i < n; i++) {
      sumW += fw[i];
      sumWY += fw[i] * fy[i];
    }
    const yMean = sumWY / sumW;

    let ssr = 0;
    let sst = 0;
    for (let i = 0; i < n; i++) {
      const yHat = predictFn(fx[i]);
      const r = fy[i] - yHat;
      const d = fy[i] - yMean;
      ssr += fw[i] * r * r;
      sst += fw[i] * d * d;
    }

    const dof = n - p;
    const r2 = sst === 0 ? (ssr === 0 ? 1 : 0) : 1 - ssr / sst;
    const adjR2 = (dof > 0 && n > 1) ? 1 - (1 - r2) * (n - 1) / dof : NaN;
    const chiSq = dof > 0 ? ssr / dof : NaN;

    const params = {};
    const errors = {};
    for (let j = 0; j < p; j++) {
      const pname = model.params[j];
      params[pname] = theta[j];
      if (covBase && dof > 0 && Number.isFinite(chiSq)) {
        const v = covBase[j][j] * chiSq;
        errors[pname] = v >= 0 && Number.isFinite(v) ? Math.sqrt(v) : NaN;
      } else {
        errors[pname] = NaN;
      }
    }

    return {
      model: modelId,
      params,
      errors,
      r2,
      adjR2,
      chiSq,
      dof,
      n,
      iterations,
      equation: model.equation,
      predict: predictFn
    };
  }

  const publicModels = {};
  Object.keys(MODELS).forEach((k) => {
    const m = MODELS[k];
    publicModels[k] = { label: m.label, equation: m.equation, params: m.params.slice() };
  });

  window.PlotFit = {
    models: publicModels,
    fit
  };
})();
