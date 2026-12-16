/* PlotLab — signal processing engine (owner: Claude). window.PlotSignalX
   Complex FFT (radix-2 + Bluestein for any length), windows, spectra (amplitude / power / PSD / dB, Welch),
   STFT spectrogram, ideal FFT filters, IIR design (Butterworth, Chebyshev I, Bessel; low/high/band-pass/stop)
   as second-order sections with zero-phase filtfilt and frequency response, Hilbert transform & envelope,
   convolution / deconvolution / correlation / coherence, discrete wavelet transform (Haar, db2, db4) with
   reconstruction and denoising, decimation & resampling, median filter, and curve maths (polygon area,
   averaging curves, subtracting a line, 2D integration, curve intersections, rise / fall time). */
(function () {
  'use strict';
  const fin = Number.isFinite, PI = Math.PI;

  /* ====================================================================== */
  /* FFT                                                                     */
  /* ====================================================================== */
  function fft2(re, im, inv) {                // in place, length must be a power of 2
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (inv ? 2 : -2) * PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k, b = a + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }
  /** Complex DFT of any length. Returns { re, im } (unnormalized forward; inverse divides by n). */
  function fft(re, im, inv) {
    const n = re.length; im = im || new Array(n).fill(0);
    if (!n) return { re: [], im: [] };
    if ((n & (n - 1)) === 0) { const r = Float64Array.from(re), i = Float64Array.from(im); fft2(r, i, inv); if (inv) for (let k = 0; k < n; k++) { r[k] /= n; i[k] /= n; } return { re: Array.from(r), im: Array.from(i) }; }
    // Bluestein chirp-z
    let m = 1; while (m < 2 * n - 1) m <<= 1;
    const s = inv ? 1 : -1, wr = new Float64Array(n), wi = new Float64Array(n);
    for (let k = 0; k < n; k++) { const a = s * PI * ((k * k) % (2 * n)) / n; wr[k] = Math.cos(a); wi[k] = Math.sin(a); }
    const ar = new Float64Array(m), ai = new Float64Array(m), br = new Float64Array(m), bi = new Float64Array(m);
    for (let k = 0; k < n; k++) { ar[k] = re[k] * wr[k] - im[k] * wi[k]; ai[k] = re[k] * wi[k] + im[k] * wr[k]; }
    br[0] = wr[0]; bi[0] = -wi[0];
    for (let k = 1; k < n; k++) { br[k] = br[m - k] = wr[k]; bi[k] = bi[m - k] = -wi[k]; }
    fft2(ar, ai, false); fft2(br, bi, false);
    for (let k = 0; k < m; k++) { const r = ar[k] * br[k] - ai[k] * bi[k]; ai[k] = ar[k] * bi[k] + ai[k] * br[k]; ar[k] = r; }
    fft2(ar, ai, true);
    const or = new Array(n), oi = new Array(n);
    for (let k = 0; k < n; k++) { const r = ar[k] / m, i = ai[k] / m; or[k] = r * wr[k] - i * wi[k]; oi[k] = r * wi[k] + i * wr[k]; if (inv) { or[k] /= n; oi[k] /= n; } }
    return { re: or, im: oi };
  }
  const ifft = (re, im) => fft(re, im, true);

  /* windows */
  function besselI0(x) { let s = 1, t = 1; for (let k = 1; k < 50; k++) { t *= (x / (2 * k)) ** 2; s += t; if (t < 1e-16 * s) break; } return s; }
  const WINDOWS = {
    rect: () => 1, hann: (k, n) => 0.5 - 0.5 * Math.cos(2 * PI * k / (n - 1)), hamming: (k, n) => 0.54 - 0.46 * Math.cos(2 * PI * k / (n - 1)),
    blackman: (k, n) => 0.42 - 0.5 * Math.cos(2 * PI * k / (n - 1)) + 0.08 * Math.cos(4 * PI * k / (n - 1)),
    bartlett: (k, n) => 1 - Math.abs((k - (n - 1) / 2) / ((n - 1) / 2)), welch: (k, n) => 1 - ((k - (n - 1) / 2) / ((n - 1) / 2)) ** 2,
    flattop: (k, n) => { const a = 2 * PI * k / (n - 1); return 0.21557895 - 0.41663158 * Math.cos(a) + 0.277263158 * Math.cos(2 * a) - 0.083578947 * Math.cos(3 * a) + 0.006947368 * Math.cos(4 * a); },
    kaiser: (k, n, beta) => besselI0((beta ?? 8.6) * Math.sqrt(1 - (2 * k / (n - 1) - 1) ** 2)) / besselI0(beta ?? 8.6)
  };
  function windowFn(name, n, beta, periodic) { const f = WINDOWS[name || 'rect']; if (!f) throw new Error('Unknown window ' + name); const m = periodic ? n + 1 : n; return Array.from({ length: n }, (_, k) => (m === 1 ? 1 : f(k, m, beta))); }
  const meanOf = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  function detrend(y, how) {
    if (!how || how === 'none') return y.slice();
    if (how === 'mean') { const m = meanOf(y); return y.map((v) => v - m); }
    const n = y.length, xm = (n - 1) / 2, ym = meanOf(y); let sxy = 0, sxx = 0; y.forEach((v, i) => { sxy += (i - xm) * (v - ym); sxx += (i - xm) ** 2; });
    const b = sxx ? sxy / sxx : 0; return y.map((v, i) => v - ym - b * (i - xm));
  }
  /** One-sided spectrum. o: { dt, window, detrend:'none'|'mean'|'linear', scaling:'amplitude'|'power'|'psd'|'db', nfft } */
  function spectrum(y, o) {
    o = o || {}; const dt = o.dt || 1, n = y.length; if (n < 2) throw new Error('Need at least 2 points');
    const w = windowFn(o.window || 'rect', n, o.beta, o.periodic), yd = detrend(y, o.detrend || 'mean');
    const N = Math.max(n, o.nfft || n), re = new Array(N).fill(0); for (let i = 0; i < n; i++) re[i] = yd[i] * w[i];
    const F = fft(re), half = Math.floor(N / 2), sw = w.reduce((s, v) => s + v, 0), sw2 = w.reduce((s, v) => s + v * v, 0);
    const f = [], amp = [], phase = [], power = [], psd = [];
    for (let k = 0; k <= half; k++) {
      const mag = Math.hypot(F.re[k], F.im[k]), one = k === 0 || (N % 2 === 0 && k === half) ? 1 : 2;
      f.push(k / (N * dt)); amp.push(one * mag / sw); phase.push(Math.atan2(F.im[k], F.re[k]));
      power.push(one * mag * mag / (sw * sw)); psd.push(one * mag * mag * dt / sw2);
    }
    const sc = o.scaling || 'amplitude';
    const value = sc === 'power' ? power : sc === 'psd' ? psd : sc === 'db' ? amp.map((a) => 20 * Math.log10(Math.max(a, 1e-300))) : amp;
    return { f, amp, phase, power, psd, value, re: F.re.slice(0, half + 1), im: F.im.slice(0, half + 1) };
  }
  /** Welch averaged PSD. o: { dt, size, overlap (0..0.95), window, detrend } */
  function welch(y, o) {
    o = o || {}; const n = y.length, size = Math.min(o.size || 256, n), step = Math.max(1, Math.round(size * (1 - (o.overlap ?? 0.5))));
    let acc = null, cnt = 0, f;
    for (let s = 0; s + size <= n; s += step) { const sp = spectrum(y.slice(s, s + size), Object.assign({}, o, { window: o.window || 'hann', periodic: true })); f = sp.f; acc = acc ? acc.map((v, i) => v + sp.psd[i]) : sp.psd.slice(); cnt++; }
    return { f, psd: acc.map((v) => v / cnt), segments: cnt };
  }
  /** Short-time Fourier transform. → { t, f, power[f][t] (dB if o.db) } */
  function stft(y, o) {
    o = o || {}; const dt = o.dt || 1, n = y.length, size = Math.min(o.size || 256, n), step = Math.max(1, Math.round(size * (1 - (o.overlap ?? 0.5))));
    const t = [], cols = [];
    for (let s = 0; s + size <= n; s += step) { const sp = spectrum(y.slice(s, s + size), { dt, window: o.window || 'hann', periodic: true, detrend: 'mean', scaling: 'psd' }); t.push((s + size / 2) * dt); cols.push(sp.psd); }
    const f = cols.length ? spectrum(y.slice(0, size), { dt }).f : [];
    const power = f.map((_, i) => cols.map((c) => (o.db === false ? c[i] : 10 * Math.log10(Math.max(c[i], 1e-300)))));
    return { t, f, power };
  }

  /* ====================================================================== */
  /* FFT filter                                                              */
  /* ====================================================================== */
  /** Ideal frequency-domain filter. o: { dt, type:'lowpass'|'highpass'|'bandpass'|'bandstop', cutoff, cutoff2 } */
  function fftFilter(y, o) {
    o = o || {}; const n = y.length, dt = o.dt || 1, type = o.type || 'lowpass', c1 = +o.cutoff, c2 = +o.cutoff2;
    if (!(c1 > 0)) throw new Error('Enter a cutoff frequency');
    if ((type === 'bandpass' || type === 'bandstop') && !(c2 > c1)) throw new Error('The upper cutoff must be above the lower cutoff');
    const m = meanOf(y), F = fft(y.map((v) => v - m));
    const keep = (f) => (type === 'lowpass' ? f <= c1 : type === 'highpass' ? f >= c1 : type === 'bandpass' ? f >= c1 && f <= c2 : f < c1 || f > c2);
    for (let k = 0; k < n; k++) { const f = Math.min(k, n - k) / (n * dt); if (!keep(f)) { F.re[k] = 0; F.im[k] = 0; } }
    const r = ifft(F.re, F.im).re, add = type === 'highpass' || type === 'bandpass' ? 0 : m;
    return r.map((v) => v + add);
  }

  /* ====================================================================== */
  /* IIR design                                                              */
  /* ====================================================================== */
  const C = (re, im) => ({ re, im: im || 0 });
  const cadd = (a, b) => C(a.re + b.re, a.im + b.im), csub = (a, b) => C(a.re - b.re, a.im - b.im);
  const cmul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
  const csqrt = (a) => { const r = Math.hypot(a.re, a.im), x = Math.sqrt((r + a.re) / 2), y = Math.sqrt(Math.max((r - a.re) / 2, 0)); return C(x, a.im < 0 ? -y : y); };
  const cabs = (a) => Math.hypot(a.re, a.im);
  function besselPoles(n) {
    // reverse Bessel polynomial θn(s) coefficients a_k = (2n-k)! / (2^(n-k) k! (n-k)!)
    const fact = (k) => { let v = 1; for (let i = 2; i <= k; i++) v *= i; return v; };
    const a = Array.from({ length: n + 1 }, (_, k) => fact(2 * n - k) / (Math.pow(2, n - k) * fact(k) * fact(n - k)));   // coefficient of s^k
    // Durand-Kerner on monic polynomial
    const mon = a.map((v) => v / a[n]); let z = Array.from({ length: n }, (_, k) => cmul(C(0.4, 0.9), C(Math.cos(2 * PI * k / n), Math.sin(2 * PI * k / n))));
    const ev = (s) => { let v = C(0, 0); for (let k = n; k >= 0; k--) v = cadd(cmul(v, s), C(mon[k])); return v; };
    for (let it = 0; it < 500; it++) { let delta = 0; z = z.map((zi, i) => { let den = C(1); z.forEach((zj, j) => { if (j !== i) den = cmul(den, csub(zi, zj)); }); const d = cdiv(ev(zi), den); delta = Math.max(delta, cabs(d)); return csub(zi, d); }); if (delta < 1e-14) break; }
    // scale so |H(j·1)| = 1/√2  (H(s) = a0 / θ(s))
    const mag = (w) => { let v = C(1); z.forEach((p) => { v = cmul(v, csub(C(0, w), p)); }); return Math.abs(a[0] / a[n]) / cabs(v); };
    let lo = 0.01, hi = 100; for (let it = 0; it < 200; it++) { const mid = Math.sqrt(lo * hi); if (mag(mid) > Math.SQRT1_2) lo = mid; else hi = mid; }
    const w3 = Math.sqrt(lo * hi); return z.map((p) => C(p.re / w3, p.im / w3));
  }
  function prototype(design, n, ripple) {
    if (design === 'butterworth') return { poles: Array.from({ length: n }, (_, k) => C(Math.cos(PI * (2 * k + n + 1) / (2 * n)), Math.sin(PI * (2 * k + n + 1) / (2 * n)))), dcGain: 1 };
    if (design === 'chebyshev1') {
      const eps = Math.sqrt(Math.pow(10, (ripple || 1) / 10) - 1), mu = Math.asinh(1 / eps) / n;
      return { poles: Array.from({ length: n }, (_, k) => { const th = PI * (2 * k + 1) / (2 * n); return C(-Math.sinh(mu) * Math.sin(th), Math.cosh(mu) * Math.cos(th)); }), dcGain: n % 2 ? 1 : 1 / Math.sqrt(1 + eps * eps) };
    }
    if (design === 'bessel') return { poles: besselPoles(n), dcGain: 1 };
    throw new Error('Filter design must be butterworth, chebyshev1 or bessel');
  }
  /** Design a digital IIR filter. o: { dt, type, order, cutoff, cutoff2, design, ripple } → { sos:[[b0,b1,b2,a0=1,a1,a2]…], order, … } */
  function iirDesign(o) {
    o = o || {}; const fs = 1 / (o.dt || 1), nyq = fs / 2, n = Math.max(1, Math.min(20, Math.round(o.order || 4))), type = o.type || 'lowpass', design = o.design || 'butterworth';
    const f1 = +o.cutoff, f2 = +o.cutoff2, band = type === 'bandpass' || type === 'bandstop';
    if (!(f1 > 0 && f1 < nyq)) throw new Error(`The cutoff must be between 0 and the Nyquist frequency (${+nyq.toPrecision(6)})`);
    if (band && !(f2 > f1 && f2 < nyq)) throw new Error('The upper cutoff must be above the lower cutoff and below Nyquist');
    const warp = (f) => 2 * fs * Math.tan(PI * f / fs), proto = prototype(design, n, o.ripple);
    let poles = [], zeros = [];
    const w1 = warp(f1);
    if (type === 'lowpass') poles = proto.poles.map((p) => C(p.re * w1, p.im * w1));
    else if (type === 'highpass') { poles = proto.poles.map((p) => cdiv(C(w1), p)); zeros = proto.poles.map(() => C(0)); }
    else {
      const w2 = warp(f2), bw = w2 - w1, w0sq = w1 * w2;
      proto.poles.forEach((p) => {
        const q = type === 'bandpass' ? cmul(p, C(bw / 2)) : cdiv(C(bw / 2), p), d = csqrt(csub(cmul(q, q), C(w0sq)));
        poles.push(cadd(q, d), csub(q, d));
      });
      zeros = type === 'bandpass' ? proto.poles.map(() => C(0)) : proto.poles.flatMap(() => [C(0, Math.sqrt(w0sq)), C(0, -Math.sqrt(w0sq))]);
    }
    // bilinear transform; zeros at infinity → z = -1
    const bl = (s) => cdiv(cadd(C(2 * fs), s), csub(C(2 * fs), s));
    const zp = poles.map(bl), zz = zeros.map(bl); while (zz.length < zp.length) zz.push(C(-1));
    const sos = pairSections(zz, zp);
    // normalise the gain at the reference frequency
    const fref = type === 'lowpass' || type === 'bandstop' ? 0 : type === 'highpass' ? nyq : (fs / PI) * Math.atan(Math.sqrt(warp(f1) * warp(f2)) / (2 * fs));
    const target = design === 'chebyshev1' && n % 2 === 0 ? proto.dcGain : 1;
    const g = respAt(sos, fref, fs); const k = target / g; sos[0][0] *= k; sos[0][1] *= k; sos[0][2] *= k;
    return { sos, order: n, type, design, fs, cutoff: f1, cutoff2: band ? f2 : undefined };
  }
  function pairSections(zz, zp) {
    const take = (list) => {               // conjugate pairs first, then real roots paired up
      const cx = [], re = []; const used = new Array(list.length).fill(false);
      list.forEach((r, i) => { if (used[i]) return; if (Math.abs(r.im) < 1e-10) { re.push(r.re); used[i] = true; return; } used[i] = true; let best = -1, bd = Infinity; list.forEach((s, j) => { if (!used[j]) { const d = Math.hypot(s.re - r.re, s.im + r.im); if (d < bd) { bd = d; best = j; } } }); if (best >= 0) used[best] = true; cx.push([1, -2 * r.re, r.re * r.re + r.im * r.im]); });
      re.sort((a, b) => Math.abs(b) - Math.abs(a)); for (let i = 0; i < re.length; i += 2) cx.push(i + 1 < re.length ? [1, -(re[i] + re[i + 1]), re[i] * re[i + 1]] : [1, -re[i], 0]);
      return cx;
    };
    const A = take(zp), B = take(zz);
    // sort sections: poles closest to the unit circle last (better numerics)
    const order = A.map((a, i) => [Math.sqrt(Math.abs(a[2])), i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    return order.map((i, k) => (B[k] || [1, 0, 0]).concat(A[i])).map((s) => [s[0], s[1], s[2], 1, s[4], s[5]]);
  }
  function respAt(sos, f, fs) {
    const w = 2 * PI * f / fs, z1 = C(Math.cos(-w), Math.sin(-w)), z2 = cmul(z1, z1); let h = C(1);
    sos.forEach((s) => { const num = cadd(cadd(C(s[0]), cmul(C(s[1]), z1)), cmul(C(s[2]), z2)), den = cadd(cadd(C(s[3]), cmul(C(s[4]), z1)), cmul(C(s[5]), z2)); h = cmul(h, cdiv(num, den)); });
    return cabs(h);
  }
  /** Frequency response → { f, mag, db, phase } */
  function freqz(filt, n) {
    n = n || 512; const f = [], mag = [], db = [], phase = [];
    for (let i = 0; i < n; i++) {
      const fr = (filt.fs / 2) * i / (n - 1), w = 2 * PI * fr / filt.fs, z1 = C(Math.cos(-w), Math.sin(-w)), z2 = cmul(z1, z1); let h = C(1);
      filt.sos.forEach((s) => { h = cmul(h, cdiv(cadd(cadd(C(s[0]), cmul(C(s[1]), z1)), cmul(C(s[2]), z2)), cadd(cadd(C(s[3]), cmul(C(s[4]), z1)), cmul(C(s[5]), z2)))); });
      f.push(fr); mag.push(cabs(h)); db.push(Math.max(20 * Math.log10(Math.max(cabs(h), 1e-300)), -150)); phase.push(Math.atan2(h.im, h.re));
    }
    return { f, mag, db, phase: unwrap(phase) };
  }
  function sosfilt(sos, x, zi) {
    let y = x.slice();
    sos.forEach((s, k) => {
      let z1 = zi ? zi[k][0] : 0, z2 = zi ? zi[k][1] : 0; const [b0, b1, b2, , a1, a2] = s, out = new Array(y.length);
      for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; out[i] = o; }
      y = out;
    });
    return y;
  }
  function steadyState(sos, x0) {    // initial conditions for a constant input x0
    let u = x0; return sos.map((s) => { const g = (s[0] + s[1] + s[2]) / (1 + s[4] + s[5]), y = g * u, z2 = s[2] * u - s[5] * y, z1 = y - s[0] * u; u = y; return [z1, z2]; });
  }
  /** Apply an IIR filter (o.zeroPhase default true → forward-backward with odd-reflection padding). */
  function iirFilter(y, o) {
    o = o || {}; const filt = o.sos ? o : iirDesign(o), sos = filt.sos, n = y.length;
    if (o.zeroPhase === false) return sosfilt(sos, y, steadyState(sos, y[0]));
    const zs = Math.min(sos.filter((s) => s[2] === 0).length, sos.filter((s) => s[5] === 0).length), pad = Math.min(n - 1, o.padlen ?? 3 * (2 * sos.length + 1 - zs));
    const ext = []; for (let i = pad; i >= 1; i--) ext.push(2 * y[0] - y[i]); ext.push(...y); for (let i = n - 2; i >= n - 1 - pad; i--) ext.push(2 * y[n - 1] - y[i]);
    let f = sosfilt(sos, ext, steadyState(sos, ext[0]));
    f.reverse(); f = sosfilt(sos, f, steadyState(sos, f[0])); f.reverse();
    return f.slice(pad, pad + n);
  }
  function unwrap(ph) { const out = ph.slice(); let off = 0; for (let i = 1; i < ph.length; i++) { const d = ph[i] - ph[i - 1]; if (d > PI) off -= 2 * PI; else if (d < -PI) off += 2 * PI; out[i] = ph[i] + off; } return out; }

  /* ====================================================================== */
  /* Hilbert, envelope                                                       */
  /* ====================================================================== */
  /** Analytic signal → { hilbert (imag part), envelope, phase (unwrapped, rad), frequency (instantaneous, needs dt) } */
  function hilbert(y, o) {
    o = o || {}; const n = y.length, F = fft(y.slice());
    for (let k = 0; k < n; k++) { const h = k === 0 || (n % 2 === 0 && k === n / 2) ? 1 : k < n / 2 ? 2 : 0; F.re[k] *= h; F.im[k] *= h; }
    const a = ifft(F.re, F.im), env = a.re.map((r, i) => Math.hypot(r, a.im[i])), ph = unwrap(a.re.map((r, i) => Math.atan2(a.im[i], r))), dt = o.dt || 1;
    const freq = ph.map((_, i) => { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); return (ph[i1] - ph[i0]) / ((i1 - i0) * dt * 2 * PI); });
    return { hilbert: a.im, envelope: env, phase: ph, frequency: freq };
  }
  /** Envelope by 'hilbert' or 'peaks' (linear interpolation through local maxima of |y − mean|). Returns { upper, lower } */
  function envelope(x, y, o) {
    o = o || {}; const n = y.length;
    if ((o.method || 'hilbert') === 'hilbert') { const m = meanOf(y), h = hilbert(y.map((v) => v - m)); return { upper: h.envelope.map((v) => m + v), lower: h.envelope.map((v) => m - v) }; }
    const ext = (cmp) => { const idx = [0]; for (let i = 1; i < n - 1; i++) if (cmp(y[i], y[i - 1]) && cmp(y[i], y[i + 1]) || (cmp(y[i], y[i - 1]) && y[i] === y[i + 1])) idx.push(i); idx.push(n - 1);
      return x.map((xv) => { let k = 0; while (k < idx.length - 2 && x[idx[k + 1]] < xv) k++; const a = idx[k], b = idx[k + 1]; return x[b] === x[a] ? y[a] : y[a] + (y[b] - y[a]) * (xv - x[a]) / (x[b] - x[a]); }); };
    return { upper: ext((a, b) => a > b), lower: ext((a, b) => a < b) };
  }

  /* ====================================================================== */
  /* Convolution & correlation                                               */
  /* ====================================================================== */
  function convolve(a, b, o) {
    o = o || {}; const na = a.length, nb = b.length, N = na + nb - 1; let full;
    if (na * nb < 4e5) { full = new Array(N).fill(0); for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) full[i + j] += a[i] * b[j]; }
    else { let m = 1; while (m < N) m <<= 1; const A = fft(a.concat(new Array(m - na).fill(0))), B = fft(b.concat(new Array(m - nb).fill(0))); const re = A.re.map((r, k) => r * B.re[k] - A.im[k] * B.im[k]), im = A.re.map((r, k) => r * B.im[k] + A.im[k] * B.re[k]); full = ifft(re, im).re.slice(0, N); }
    if (o.normalize) { const s = b.reduce((t, v) => t + v, 0) || 1; full = full.map((v) => v / s); }
    const mode = o.mode || 'full';
    if (mode === 'same') { const st = Math.floor((nb - 1) / 2); return full.slice(st, st + na); }
    if (mode === 'valid') return full.slice(nb - 1, na);
    return full;
  }
  /** Polynomial deconvolution (inverse of full convolution): a = conv(b, q) + r → { quotient, remainder } */
  function deconvolve(a, b) {
    if (!b.length || b[0] === 0) throw new Error('The response must start with a non-zero value');
    const r = a.slice(), nq = a.length - b.length + 1; if (nq < 1) return { quotient: [0], remainder: r };
    const q = new Array(nq).fill(0);
    for (let i = 0; i < nq; i++) { q[i] = r[i] / b[0]; for (let j = 0; j < b.length; j++) r[i + j] -= q[i] * b[j]; }
    return { quotient: q, remainder: r };
  }
  /** Cross-correlation r[k] = Σ a[i+k]·b[i]. o: { normalize:'none'|'biased'|'unbiased'|'coeff', maxLag, demean } → { lag, r } */
  function xcorr(a, b, o) {
    o = o || {}; b = b || a; const n = Math.max(a.length, b.length), demean = o.demean !== false && o.normalize === 'coeff';
    const ma = demean ? meanOf(a) : 0, mb = demean ? meanOf(b) : 0, A = a.map((v) => v - ma), B = b.map((v) => v - mb);
    const L = Math.min(o.maxLag ?? n - 1, n - 1), lag = [], r = [];
    const ea = Math.sqrt(A.reduce((s, v) => s + v * v, 0)), eb = Math.sqrt(B.reduce((s, v) => s + v * v, 0));
    for (let k = -L; k <= L; k++) {
      let s = 0, c = 0; for (let i = 0; i < B.length; i++) { const j = i + k; if (j >= 0 && j < A.length) { s += A[j] * B[i]; c++; } }
      const nm = o.normalize || 'none'; lag.push(k); r.push(nm === 'biased' ? s / n : nm === 'unbiased' ? (c ? s / c : 0) : nm === 'coeff' ? s / (ea * eb || 1) : s);
    }
    return { lag, r };
  }
  /** Magnitude-squared coherence (Welch). → { f, C } */
  function coherence(a, b, o) {
    o = o || {}; const n = Math.min(a.length, b.length), size = Math.min(o.size || 256, n), step = Math.max(1, Math.round(size * (1 - (o.overlap ?? 0.5)))), w = windowFn(o.window || 'hann', size, undefined, true);
    let Pxx = null, Pyy, Pxyr, Pxyi;
    for (let s = 0; s + size <= n; s += step) {
      const da = detrend(a.slice(s, s + size), 'mean').map((v, i) => v * w[i]), db = detrend(b.slice(s, s + size), 'mean').map((v, i) => v * w[i]), A = fft(da), B = fft(db), h = Math.floor(size / 2) + 1;
      if (!Pxx) { Pxx = new Array(h).fill(0); Pyy = new Array(h).fill(0); Pxyr = new Array(h).fill(0); Pxyi = new Array(h).fill(0); }
      for (let k = 0; k < h; k++) { Pxx[k] += A.re[k] ** 2 + A.im[k] ** 2; Pyy[k] += B.re[k] ** 2 + B.im[k] ** 2; Pxyr[k] += A.re[k] * B.re[k] + A.im[k] * B.im[k]; Pxyi[k] += A.im[k] * B.re[k] - A.re[k] * B.im[k]; }
    }
    const dt = o.dt || 1;
    return { f: Pxx.map((_, k) => k / (size * dt)), C: Pxx.map((p, k) => (p * Pyy[k] > 0 ? (Pxyr[k] ** 2 + Pxyi[k] ** 2) / (p * Pyy[k]) : 0)) };
  }

  /* ====================================================================== */
  /* Wavelets                                                                */
  /* ====================================================================== */
  const S3 = Math.sqrt(3);
  const WAVELETS = {
    haar: [Math.SQRT1_2, Math.SQRT1_2],
    db2: [(1 + S3) / (4 * Math.SQRT2), (3 + S3) / (4 * Math.SQRT2), (3 - S3) / (4 * Math.SQRT2), (1 - S3) / (4 * Math.SQRT2)],
    db4: [0.2303778133088964, 0.7148465705529154, 0.6308807679298587, -0.0279837694168599, -0.1870348117190931, 0.0308413818355607, 0.0328830116668852, -0.0105974017850690]
  };
  function filters(name) {
    const h = WAVELETS[name || 'db4']; if (!h) throw new Error('Wavelet must be haar, db2 or db4');
    const L = h.length, g = h.map((_, k) => (k % 2 ? -1 : 1) * h[L - 1 - k]); return { h, g, L };
  }
  function dwtStep(a, f) {   // periodized
    const n = a.length, half = n >> 1, ca = new Array(half).fill(0), cd = new Array(half).fill(0);
    for (let i = 0; i < half; i++) for (let k = 0; k < f.L; k++) { const v = a[(2 * i + k) % n]; ca[i] += f.h[k] * v; cd[i] += f.g[k] * v; }
    return { ca, cd };
  }
  function idwtStep(ca, cd, f) {
    const half = ca.length, n = 2 * half, out = new Array(n).fill(0);
    for (let i = 0; i < half; i++) for (let k = 0; k < f.L; k++) { const j = (2 * i + k) % n; out[j] += f.h[k] * ca[i] + f.g[k] * cd[i]; }
    return out;
  }
  /** Multi-level DWT. → { approx, details: [level1 (finest) … levelN], wavelet, n, padded } */
  function dwt(y, o) {
    o = o || {}; const f = filters(o.wavelet), n = y.length, maxLev = Math.max(1, Math.floor(Math.log2(n / Math.max(f.L - 1, 1))));
    const lev = Math.max(1, Math.min(o.levels || Math.min(maxLev, 5), maxLev, 15)), m = Math.ceil(n / (1 << lev)) * (1 << lev);
    const a0 = y.slice(); for (let i = n; i < m; i++) a0.push(y[2 * n - 2 - i] ?? y[n - 1]);    // symmetric padding
    let a = a0; const details = [];
    for (let l = 0; l < lev; l++) { const s = dwtStep(a, f); details.push(s.cd); a = s.ca; }
    return { approx: a, details, wavelet: o.wavelet || 'db4', n, padded: m, levels: lev };
  }
  function idwt(c) {
    const f = filters(c.wavelet); let a = c.approx.slice();
    for (let l = c.details.length - 1; l >= 0; l--) a = idwtStep(a, c.details[l], f);
    return a.slice(0, c.n);
  }
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  /** o: { wavelet, levels, threshold:'universal'|number, mode:'soft'|'hard' } → { y, threshold, sigma } */
  function waveletDenoise(y, o) {
    o = o || {}; const c = dwt(y, o), sigma = median(c.details[0].map(Math.abs)) / 0.6745;
    const thr = typeof o.threshold === 'number' ? o.threshold : sigma * Math.sqrt(2 * Math.log(y.length));
    const hard = o.mode === 'hard', sh = (v) => (hard ? (Math.abs(v) > thr ? v : 0) : Math.sign(v) * Math.max(Math.abs(v) - thr, 0));
    c.details = c.details.map((d) => d.map(sh));
    return { y: idwt(c), threshold: thr, sigma };
  }
  /** Reconstruct keeping only some parts: o.keepApprox, o.keepDetails (array of 1-based levels) */
  function waveletReconstruct(y, o) {
    const c = dwt(y, o); const keep = new Set(o.keepDetails || []);
    if (o.keepApprox === false) c.approx = c.approx.map(() => 0);
    c.details = c.details.map((d, i) => (keep.has(i + 1) ? d : d.map(() => 0)));
    return idwt(c);
  }

  /* ====================================================================== */
  /* Resampling & simple filters                                             */
  /* ====================================================================== */
  function interp(xs, ys, xv) {
    let lo = 0, hi = xs.length - 1; if (xv <= xs[0]) return ys[0]; if (xv >= xs[hi]) return ys[hi];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= xv) lo = m; else hi = m; }
    return xs[hi] === xs[lo] ? ys[lo] : ys[lo] + (ys[hi] - ys[lo]) * (xv - xs[lo]) / (xs[hi] - xs[lo]);
  }
  function sortXY(x, y) { const idx = x.map((_, i) => i).filter((i) => fin(x[i]) && fin(y[i])).sort((a, b) => x[a] - x[b]); return { x: idx.map((i) => x[i]), y: idx.map((i) => y[i]) }; }
  /** Decimate by an integer factor with an anti-alias Chebyshev I (order 8, 0.05 dB) zero-phase filter. */
  function decimate(y, factor, o) {
    o = o || {}; const q = Math.max(1, Math.round(factor)); if (q === 1) return y.slice();
    const f = o.filter === false ? y : iirFilter(y, { dt: 1, type: 'lowpass', order: 8, design: 'chebyshev1', ripple: 0.05, cutoff: 0.8 / (2 * q) });
    return f.filter((_, i) => i % q === 0);
  }
  /** Linear resampling onto n evenly spaced x values. → { x, y } */
  function resample(x, y, n, o) {
    o = o || {}; const s = sortXY(x, y), a = o.from ?? s.x[0], b = o.to ?? s.x[s.x.length - 1], N = Math.max(2, Math.round(n));
    const xs = Array.from({ length: N }, (_, i) => a + (b - a) * i / (N - 1)); return { x: xs, y: xs.map((v) => interp(s.x, s.y, v)) };
  }
  function medianFilter(y, k) { const h = Math.max(1, Math.floor((k || 5) / 2)); return y.map((_, i) => median(y.slice(Math.max(0, i - h), Math.min(y.length, i + h + 1)))); }
  /** Replace spikes (|y − median| > t·MAD) by the running median. → { y, replaced } */
  function despike(y, o) {
    o = o || {}; const m = medianFilter(y, o.window || 7), dev = y.map((v, i) => Math.abs(v - m[i])), mad = median(dev) * 1.4826 || 1e-300, t = o.threshold || 4; let replaced = 0;
    return { y: y.map((v, i) => (dev[i] > t * mad ? (replaced++, m[i]) : v)), replaced };
  }

  /* ====================================================================== */
  /* Curve maths                                                             */
  /* ====================================================================== */
  /** Shoelace area of the polygon (x, y) closed back to the first point. → { area (signed), absArea, centroid:{x,y}, perimeter } */
  function polygonArea(x, y) {
    const n = x.length; let a = 0, cx = 0, cy = 0, per = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = x[i] * y[j] - x[j] * y[i]; a += c; cx += (x[i] + x[j]) * c; cy += (y[i] + y[j]) * c; per += Math.hypot(x[j] - x[i], y[j] - y[i]); }
    a /= 2; return { area: a, absArea: Math.abs(a), centroid: { x: a ? cx / (6 * a) : NaN, y: a ? cy / (6 * a) : NaN }, perimeter: per };
  }
  /** Average curves sampled on different x. curves: [{x, y}], o: { n, range:'common'|'all' } → { x, y, sd, se, count } */
  function averageCurves(curves, o) {
    o = o || {}; const cs = curves.map((c) => sortXY(c.x, c.y)).filter((c) => c.x.length >= 2); if (cs.length < 2) throw new Error('Need at least two curves');
    const lo = o.range === 'all' ? Math.min(...cs.map((c) => c.x[0])) : Math.max(...cs.map((c) => c.x[0])), hi = o.range === 'all' ? Math.max(...cs.map((c) => c.x[c.x.length - 1])) : Math.min(...cs.map((c) => c.x[c.x.length - 1]));
    if (!(hi > lo)) throw new Error('The curves do not overlap in X');
    const N = Math.max(2, o.n || Math.max(...cs.map((c) => c.x.length))), xs = Array.from({ length: N }, (_, i) => lo + (hi - lo) * i / (N - 1));
    const out = { x: xs, y: [], sd: [], se: [], count: [] };
    xs.forEach((xv) => { const v = cs.filter((c) => xv >= c.x[0] && xv <= c.x[c.x.length - 1]).map((c) => interp(c.x, c.y, xv)), m = meanOf(v), sd = v.length > 1 ? Math.sqrt(v.reduce((s, q) => s + (q - m) ** 2, 0) / (v.length - 1)) : NaN; out.y.push(m); out.sd.push(sd); out.se.push(sd / Math.sqrt(v.length)); out.count.push(v.length); });
    return out;
  }
  const subtractLine = (x, y, x0, y0, x1, y1) => x.map((xv, i) => y[i] - (y0 + (y1 - y0) * (xv - x0) / ((x1 - x0) || 1)));
  /** Subtract a reference curve (linearly interpolated at x). */
  function subtractCurve(x, y, rx, ry) { const s = sortXY(rx, ry); return x.map((xv, i) => y[i] - interp(s.x, s.y, xv)); }
  /** Trapezoidal volume under a matrix Z[row][col] with spacing dx, dy. */
  function integrate2D(Z, dx, dy) {
    const R = Z.length, Cn = R ? Z[0].length : 0; let v = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < Cn; j++) { const wi = i === 0 || i === R - 1 ? 0.5 : 1, wj = j === 0 || j === Cn - 1 ? 0.5 : 1; if (fin(Z[i][j])) v += wi * wj * Z[i][j]; }
    return v * (dx || 1) * (dy || 1);
  }
  /** Intersections of two piecewise-linear curves. → [{ x, y }] */
  function intersect(x1, y1, x2, y2) {
    const out = [];
    for (let i = 0; i < x1.length - 1; i++) {
      const ax = x1[i], ay = y1[i], bx = x1[i + 1], by = y1[i + 1]; if (![ax, ay, bx, by].every(fin)) continue;
      const minx = Math.min(ax, bx), maxx = Math.max(ax, bx), miny = Math.min(ay, by), maxy = Math.max(ay, by);
      for (let j = 0; j < x2.length - 1; j++) {
        const cx = x2[j], cy = y2[j], dx = x2[j + 1], dy = y2[j + 1]; if (![cx, cy, dx, dy].every(fin)) continue;
        if (Math.max(cx, dx) < minx || Math.min(cx, dx) > maxx || Math.max(cy, dy) < miny || Math.min(cy, dy) > maxy) continue;
        const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!den) continue;
        const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { const p = { x: ax + t * (bx - ax), y: ay + t * (by - ay) }; if (!out.some((q) => Math.abs(q.x - p.x) < 1e-12 && Math.abs(q.y - p.y) < 1e-12)) out.push(p); }
      }
    }
    return out.sort((a, b) => a.x - b.x);
  }
  /** Rise (or fall) time between lo and hi fractions of the step. → { t, start, end, base, top, direction, overshoot } */
  function riseTime(x, y, o) {
    o = o || {}; const s = sortXY(x, y), n = s.x.length, k = Math.max(1, Math.round(n * 0.05));
    const base = o.base ?? meanOf(s.y.slice(0, k)), top = o.top ?? meanOf(s.y.slice(-k)), up = top >= base, amp = top - base;
    const lv = (f) => base + f * amp, L = lv(o.lo ?? 0.1), H = lv(o.hi ?? 0.9);
    const cross = (level, from) => { for (let i = Math.max(1, from); i < n; i++) { const a = s.y[i - 1] - level, b = s.y[i] - level; if ((up ? a < 0 && b >= 0 : a > 0 && b <= 0)) return s.x[i - 1] + (s.x[i] - s.x[i - 1]) * a / (a - b); } return NaN; };
    const t0 = cross(L, 1); const i0 = s.x.findIndex((v) => v >= t0); const t1 = cross(H, i0 < 0 ? 1 : i0);
    const peak = up ? Math.max(...s.y) : Math.min(...s.y);
    return { t: t1 - t0, start: t0, end: t1, base, top, direction: up ? 'rise' : 'fall', lowLevel: L, highLevel: H, overshoot: amp ? 100 * (peak - top) / amp : NaN };
  }

  window.PlotSignalX = { fft, ifft, windowFn, windows: Object.keys(WINDOWS), detrend, spectrum, welch, stft, fftFilter, iirDesign, iirFilter, freqz, sosfilt, unwrap,
    hilbert, envelope, convolve, deconvolve, xcorr, coherence, wavelets: Object.keys(WAVELETS), dwt, idwt, waveletDenoise, waveletReconstruct,
    decimate, resample, medianFilter, despike, interp, polygonArea, averageCurves, subtractLine, subtractCurve, integrate2D, intersect, riseTime };
})();
