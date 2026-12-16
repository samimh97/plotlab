/* PlotLab — signal processing & curve maths dialogs (owner: Claude). Uses window.PlotSignalX (js/sigx.js).
   IIR filter (Butterworth / Chebyshev / Bessel) with frequency response, FFT filter, spectrum (FFT / Welch PSD),
   STFT spectrogram, Hilbert transform & envelope, convolution, deconvolution, correlation, coherence, wavelet
   decomposition / denoising / smoothing, decimation, resampling, median filter & despike; Mathematics: polygon
   area, average multiple curves, subtract straight line / reference, curve intersections, rise / fall time,
   2D volume integration of a matrix. */
(function () {
  'use strict';
  const App = window.App;
  const SX = () => window.PlotSignalX;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const chk = (id, l, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${l}</label>`;
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const N = (v, d) => (typeof v !== 'number' ? String(v ?? '') : !fin(v) ? '—' : Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(d ?? 5).replace('e', 'E') : String(+v.toPrecision(d ?? 6)));
  const str = (v) => (fin(v) ? String(+v.toPrecision(12)) : '');
  const WIN = [['rect', 'Rectangle (none)'], ['hann', 'Hanning'], ['hamming', 'Hamming'], ['blackman', 'Blackman'], ['bartlett', 'Bartlett'], ['welch', 'Welch'], ['flattop', 'Flat Top'], ['kaiser', 'Kaiser (β = 8.6)']];
  const WAV = [['haar', 'Haar (db1)'], ['db2', 'Daubechies 2 (db2)'], ['db4', 'Daubechies 4 (db4)']];

  /* ---------- inputs ---------- */
  function sources() {
    const list = [], b = App.activeBook(), gr = App.activeGraph(); let def = null;
    if (gr) { const s = gr.series.find((x) => x.y && x.type !== 'fit'); if (s) def = s.y; }
    if (b && !b.matrix && App.grids[b.id] && App.activeItem() === b) { const sel = App.grids[b.id].selection().cols.filter((id) => (App.colById(id) || {}).role === 'Y'); if (sel.length) def = sel[0]; }
    App.state.books.forEach((bk) => { if (!bk.matrix) bk.columns.forEach((c) => { if (c.role === 'Y') list.push([c.id, App.colRef(c.id)]); }); });
    return { list, def: def || (list[0] && list[0][0]) };
  }
  /** Signal from a Y column: rows with finite x and y, sorted by x, plus the sampling interval. */
  function input(yId) {
    const xId = App.findX(yId), Y = App.num(yId), X = xId ? App.num(xId) : Y.map((_, i) => i + 1);
    let pts = []; Y.forEach((y, i) => { if (fin(y) && fin(X[i])) pts.push({ x: X[i], y, i }); });
    pts.sort((a, b) => a.x - b.x);
    if (pts.length < 2) throw new Error('The input needs at least 2 numeric points');
    const x = pts.map((p) => p.x), dx = x.slice(1).map((v, i) => v - x[i]).filter((v) => v > 0).sort((a, b) => a - b);
    const dt = dx.length ? dx[dx.length >> 1] : 1, uneven = dx.length && (dx[dx.length - 1] - dx[0]) > 0.01 * dt;
    return { yId, xId, x, y: pts.map((p) => p.y), rows: pts.map((p) => p.i), dt, uneven, name: (App.colById(yId).longName || App.colLetter(App.colInfo(yId).index)) };
  }

  /* ---------- outputs ---------- */
  /** Add result columns aligned with the input rows, right after the source column. Returns the new column ids. */
  function sameX(inp, cols) {
    const ci = App.colInfo(inp.yId), n = Math.max(...ci.book.columns.map((c) => c.cells.length));
    const made = cols.map((c) => { const col = App.makeColumn('Y', 0, c.name); col.cells = new Array(n).fill(''); inp.rows.forEach((r, k) => { col.cells[r] = str(c.values[k]); }); col.comment = c.comment || ''; return col; });
    let at = ci.index + 1; while (at < ci.book.columns.length && ['Yerr', 'Xerr'].includes(ci.book.columns[at].role)) at++;
    ci.book.columns.splice(at, 0, ...made); App.normalizeRows(ci.book); App.changed('book', ci.book.id);
    return made.map((c) => c.id);
  }
  /** New workbook from [{ name, role, values, unit }]. */
  function newBook(name, cols) {
    const b = App.makeBook(App.nextName(name), cols.length, 0);
    cols.forEach((c, i) => Object.assign(b.columns[i], { longName: c.name, role: c.role || (i ? 'Y' : 'X'), unit: c.unit || '', cells: Array.from(c.values, (v) => (typeof v === 'number' ? str(v) : String(v ?? ''))) }));
    App.state.books.push(b); App.normalizeRows(b, 32); App.changed('items');
    return b;
  }
  /** Plot ids (y column ids, optional x id per series) into the active or a new graph. */
  function plotCols(where, specs, g) {
    if (!where) return null;
    let gr = where === 'active' ? App.activeGraph() : null;
    if (!gr) { gr = App.makeGraph(); App.state.graphs.push(gr); App.changed('items'); }
    specs.forEach((sp) => { const s = App.newSeries(gr, sp.type || 'line', sp.y); if (sp.x !== undefined) s.x = sp.x; s.lineWidth = 1.5; Object.assign(s, sp.extra || {}); gr.series.push(s); });
    App.autoLabels(gr); Object.assign(gr.g, g || {}); App.changed('graph', gr.id); App.Win.open(gr.id);
    return gr;
  }
  const shows = (yId) => { const gr = App.activeGraph(); return !!(gr && gr.series.some((x) => x.y === yId && x.type !== 'fit')); };
  const plotSel = (def, yId) => fld('Plot result', `<select id="sg-plot">${opts([['', 'Do not plot'], ['active', 'Add to active graph'], ['new', 'New graph']], def ?? (shows(yId) ? 'active' : 'new'))}</select>`);

  /* ---------- generic dialog ---------- */
  function sigDialog(title, o) {
    const src = sources(); if (!src.list.length) return App.alert(title, "No Y columns found. Set a column's designation to Y first.");
    const in1 = fld(o.in1Label || 'Input (Y)', `<select id="sg-in">${opts(src.list, src.def)}</select>`) + '<div class="muted" id="sg-x"></div>';
    const in2 = o.two ? fld(o.in2Label || 'Second input', `<select id="sg-in2">${o.twoOptional ? '<option value="">(same as input — auto)</option>' : ''}${opts(src.list, o.twoOptional ? '' : (src.list.find((l) => l[0] !== src.def) || src.list[0])[0])}</select>`) : '';
    App.dialog({
      title, width: o.width || 500,
      html: `<fieldset><legend>Input</legend>${in1}${in2}</fieldset><fieldset><legend>Options</legend>${o.form()}</fieldset>${o.noPlot ? '' : `<fieldset><legend>Output</legend>${plotSel(o.plotDefault, src.def)}${o.outForm ? o.outForm() : ''}</fieldset>`}`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const show = () => { try { const p = input(d.querySelector('#sg-in').value); d.querySelector('#sg-x').textContent = `X: ${p.xId ? App.colRef(p.xId) : 'row number'} · ${p.y.length} points · Δx = ${N(p.dt)}${p.uneven ? ' (uneven spacing: median used)' : ''}`; } catch (e) { d.querySelector('#sg-x').textContent = e.message; } };
        d.querySelector('#sg-in').addEventListener('change', () => { show(); const p = d.querySelector('#sg-plot'); if (p && !o.plotDefault && p.value) p.value = shows(d.querySelector('#sg-in').value) ? 'active' : 'new'; }); show();
        if (o.onOpen) o.onOpen(d);
      },
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (id) => d.querySelector('#sg-' + id);
        try {
          const inp = input(q('in').value), i2 = o.two && q('in2').value ? input(q('in2').value) : null;
          o.run(q, inp, i2, q('plot') ? q('plot').value : '');
        } catch (e) { App.toast(e.message, true); console.error(e); return false; }
      }
    });
  }
  const num = (q, id, dflt) => { const v = parseFloat(q(id).value); return fin(v) ? v : dflt; };

  /* ====================================================================== */
  /* Filters                                                                 */
  /* ====================================================================== */
  App.iirFilterDialog = function () {
    sigDialog('IIR Filter', {
      form: () => fld('Design', `<select id="sg-design">${opts([['butterworth', 'Butterworth'], ['chebyshev1', 'Chebyshev Type I'], ['bessel', 'Bessel']], 'butterworth')}</select>`) +
        fld('Filter type', `<select id="sg-type">${opts([['lowpass', 'Low-pass'], ['highpass', 'High-pass'], ['bandpass', 'Band-pass'], ['bandstop', 'Band-stop']], 'lowpass')}</select>`) +
        fld('Order', '<input id="sg-order" type="number" min="1" max="20" value="4">') + fld('Cutoff frequency', '<input id="sg-c1" type="number" step="any">') +
        fld('Upper cutoff (band filters)', '<input id="sg-c2" type="number" step="any">') + fld('Passband ripple (dB, Chebyshev)', '<input id="sg-rip" type="number" step="any" value="1">') +
        chk('sg-zp', 'Zero phase (filter forward and backward)', true),
      outForm: () => chk('sg-resp', 'Plot the frequency response', false),
      onOpen(d) { try { const p = input(d.querySelector('#sg-in').value); d.querySelector('#sg-c1').value = +(0.1 / p.dt).toPrecision(4); d.querySelector('#sg-c2').value = +(0.2 / p.dt).toPrecision(4); } catch (e) { /* no data */ } },
      run(q, inp, _, plot) {
        const o = { dt: inp.dt, design: q('design').value, type: q('type').value, order: num(q, 'order', 4), cutoff: num(q, 'c1'), cutoff2: num(q, 'c2'), ripple: num(q, 'rip', 1) };
        const filt = SX().iirDesign(o), out = SX().iirFilter(inp.y, Object.assign({ zeroPhase: q('zp').checked }, filt));
        const lab = { butterworth: 'Butterworth', chebyshev1: 'Chebyshev I', bessel: 'Bessel' }[o.design];
        const [id] = sameX(inp, [{ name: `${inp.name} ${lab} ${o.type}`, values: out, comment: `${lab} ${o.type}, order ${o.order}, cutoff ${o.cutoff}${o.cutoff2 && /band/.test(o.type) ? '–' + o.cutoff2 : ''}` }]);
        plotCols(plot, [{ y: id, x: inp.xId }]);
        if (q('resp').checked) {
          const fz = SX().freqz(filt, 512), b = newBook('FilterResponse', [{ name: 'Frequency', values: fz.f }, { name: 'Gain (dB)', values: fz.db }, { name: 'Magnitude', values: fz.mag }, { name: 'Phase (rad)', values: fz.phase }]);
          plotCols('new', [{ y: b.columns[1].id, x: b.columns[0].id }], { title: `${lab} ${o.type} response (order ${o.order})` });
        }
      }
    });
  };
  App.fftFilterDialog = function () {
    sigDialog('FFT Filter', {
      form: () => fld('Filter type', `<select id="sg-type">${opts([['lowpass', 'Low-pass'], ['highpass', 'High-pass'], ['bandpass', 'Band-pass'], ['bandstop', 'Band-stop']], 'lowpass')}</select>`) +
        fld('Cutoff frequency', '<input id="sg-c1" type="number" step="any">') + fld('Upper cutoff (band filters)', '<input id="sg-c2" type="number" step="any">') +
        '<p class="hint">Ideal filter: frequency components outside the pass band are set to zero. The mean is kept for low-pass and band-stop.</p>',
      onOpen(d) { try { const p = input(d.querySelector('#sg-in').value); d.querySelector('#sg-c1').value = +(0.1 / p.dt).toPrecision(4); d.querySelector('#sg-c2').value = +(0.2 / p.dt).toPrecision(4); } catch (e) { /* no data */ } },
      run(q, inp, _, plot) {
        const out = SX().fftFilter(inp.y, { dt: inp.dt, type: q('type').value, cutoff: num(q, 'c1'), cutoff2: num(q, 'c2') });
        const [id] = sameX(inp, [{ name: `${inp.name} FFT ${q('type').value}`, values: out }]); plotCols(plot, [{ y: id, x: inp.xId }]);
      }
    });
  };
  App.medianFilterDialog = function () {
    sigDialog('Median Filter / Despike', {
      form: () => fld('Method', `<select id="sg-m">${opts([['median', 'Median filter'], ['despike', 'Despike (replace outliers by the running median)']], 'median')}</select>`) +
        fld('Window (points)', '<input id="sg-w" type="number" min="3" step="2" value="7">') + fld('Despike threshold (× MAD)', '<input id="sg-t" type="number" step="any" value="4">'),
      run(q, inp, _, plot) {
        let out, note = '';
        if (q('m').value === 'median') out = SX().medianFilter(inp.y, num(q, 'w', 7));
        else { const r = SX().despike(inp.y, { window: num(q, 'w', 7), threshold: num(q, 't', 4) }); out = r.y; note = `${r.replaced} point(s) replaced`; App.status(note); }
        const [id] = sameX(inp, [{ name: `${inp.name} ${q('m').value}`, values: out, comment: note }]); plotCols(plot, [{ y: id, x: inp.xId }]);
      }
    });
  };

  /* ====================================================================== */
  /* Spectra                                                                 */
  /* ====================================================================== */
  App.spectrumDialog = function () {
    sigDialog('Spectrum Analysis', {
      form: () => fld('Window', `<select id="sg-win">${opts(WIN, 'hann')}</select>`) + fld('Detrend', `<select id="sg-dt">${opts([['mean', 'Remove mean'], ['linear', 'Remove linear trend'], ['none', 'None']], 'mean')}</select>`) +
        fld('Scaling', `<select id="sg-sc">${opts([['amplitude', 'Amplitude'], ['power', 'Power (amplitude²)'], ['psd', 'Power spectral density'], ['db', 'Amplitude in dB']], 'amplitude')}</select>`) +
        chk('sg-welch', 'Welch averaging (PSD of overlapping segments)', false) + fld('Segment size', '<input id="sg-size" type="number" min="8" value="256">') + fld('Overlap (%)', '<input id="sg-ov" type="number" min="0" max="95" value="50">'),
      plotDefault: 'new',
      run(q, inp, _, plot) {
        let cols, ttl;
        if (q('welch').checked) { const w = SX().welch(inp.y, { dt: inp.dt, size: num(q, 'size', 256), overlap: num(q, 'ov', 50) / 100, window: q('win').value, detrend: q('dt').value }); cols = [{ name: 'Frequency', values: w.f }, { name: 'PSD', values: w.psd }]; ttl = `Welch PSD of ${inp.name} (${w.segments} segments)`; }
        else { const s = SX().spectrum(inp.y, { dt: inp.dt, window: q('win').value, detrend: q('dt').value, scaling: q('sc').value }); cols = [{ name: 'Frequency', values: s.f }, { name: { amplitude: 'Amplitude', power: 'Power', psd: 'PSD', db: 'Amplitude (dB)' }[q('sc').value], values: s.value }, { name: 'Phase (rad)', values: s.phase }, { name: 'Real', values: s.re }, { name: 'Imaginary', values: s.im }]; ttl = `Spectrum of ${inp.name}`; }
        const b = newBook('Spectrum', cols); plotCols(plot || null, [{ y: b.columns[1].id, x: b.columns[0].id }], { title: ttl, yType: q('welch').checked || q('sc').value === 'psd' ? 'log' : undefined });
        if (!plot) App.Win.open(b.id);
      }
    });
  };
  App.stftDialog = function () {
    sigDialog('Short-Time Fourier Transform (Spectrogram)', {
      form: () => fld('Window', `<select id="sg-win">${opts(WIN, 'hann')}</select>`) + fld('Window size (points)', '<input id="sg-size" type="number" min="8" value="128">') + fld('Overlap (%)', '<input id="sg-ov" type="number" min="0" max="95" value="50">') + chk('sg-db', 'Power in dB', true),
      noPlot: true,
      run(q, inp) {
        const st = SX().stft(inp.y, { dt: inp.dt, size: num(q, 'size', 128), overlap: num(q, 'ov', 50) / 100, window: q('win').value, db: q('db').checked });
        if (st.t.length < 2) throw new Error('The signal is too short for this window size');
        App.newMatrix('STFT', st.f.length, st.t.length, st.power, { x1: st.t[0], x2: st.t[st.t.length - 1], y1: st.f[0], y2: st.f[st.f.length - 1], xName: 'Time', yName: 'Frequency', zName: q('db').checked ? 'Power (dB)' : 'Power', palette: 'Viridis' });
        if (App.plotMatrix) App.plotMatrix('heatmap');
      }
    });
  };
  App.hilbertDialog = function () {
    sigDialog('Hilbert Transform / Envelope', {
      form: () => chk('sg-h', 'Hilbert transform (imaginary part)', true) + chk('sg-env', 'Envelope (amplitude)', true) + chk('sg-ph', 'Instantaneous phase (rad)', false) + chk('sg-fr', 'Instantaneous frequency', false) +
        fld('Envelope method', `<select id="sg-em">${opts([['hilbert', 'Hilbert (analytic signal)'], ['peaks', 'Through local maxima / minima']], 'hilbert')}</select>`),
      run(q, inp, _, plot) {
        const h = SX().hilbert(inp.y, { dt: inp.dt }), cols = [];
        if (q('h').checked) cols.push({ name: `Hilbert(${inp.name})`, values: h.hilbert });
        if (q('env').checked) { if (q('em').value === 'peaks') { const e = SX().envelope(inp.x, inp.y, { method: 'peaks' }); cols.push({ name: 'Upper envelope', values: e.upper }, { name: 'Lower envelope', values: e.lower }); } else cols.push({ name: 'Envelope', values: h.envelope }); }
        if (q('ph').checked) cols.push({ name: 'Instantaneous phase', values: h.phase });
        if (q('fr').checked) cols.push({ name: 'Instantaneous frequency', values: h.frequency });
        if (!cols.length) throw new Error('Choose at least one output');
        const ids = sameX(inp, cols), show = ids.filter((_, i) => !/Instantaneous/.test(cols[i].name));
        plotCols(plot, (show.length ? show : ids.slice(0, 1)).map((y) => ({ y, x: inp.xId })));
      }
    });
  };

  /* ====================================================================== */
  /* Convolution & correlation                                               */
  /* ====================================================================== */
  App.convolutionDialog = function (kind) {
    const titles = { conv: 'Convolution', deconv: 'Deconvolution', corr: 'Correlation', coh: 'Coherence' };
    sigDialog(titles[kind], {
      two: true, twoOptional: kind === 'corr', in1Label: kind === 'conv' || kind === 'deconv' ? 'Signal' : 'Signal 1', in2Label: kind === 'conv' ? 'Response (kernel)' : kind === 'deconv' ? 'Response to remove' : kind === 'corr' ? 'Signal 2 (blank = autocorrelation)' : 'Signal 2', plotDefault: 'new',
      form: () => (kind === 'conv' ? fld('Mode', `<select id="sg-mode">${opts([['same', 'Same length as the signal'], ['full', 'Full (linear convolution)'], ['valid', 'Valid (no edge effects)']], 'same')}</select>`) + chk('sg-norm', 'Normalize the response to unit area', true)
        : kind === 'corr' ? fld('Normalization', `<select id="sg-norm">${opts([['coeff', 'Correlation coefficient (−1…1)'], ['biased', 'Biased (÷N)'], ['unbiased', 'Unbiased (÷(N−|k|))'], ['none', 'None']], 'coeff')}</select>`) + fld('Maximum lag (points)', '<input id="sg-lag" type="number" min="1" placeholder="all">')
        : kind === 'coh' ? fld('Segment size', '<input id="sg-size" type="number" min="8" value="128">') + fld('Overlap (%)', '<input id="sg-ov" type="number" min="0" max="95" value="50">')
        : '<p class="hint">Polynomial (exact) deconvolution: removes a response that was applied by full convolution.</p>'),
      run(q, a, b, plot) {
        let cols, title;
        if (kind === 'conv') { const m = q('mode').value, r = SX().convolve(a.y, b.y, { mode: m, normalize: q('norm').checked }); const x0 = m === 'full' ? a.x[0] - Math.floor((b.y.length - 1) / 2) * a.dt : m === 'valid' ? a.x[0] + (b.y.length - 1) * a.dt / 2 : a.x[0];
          cols = [{ name: 'X', values: r.map((_, i) => x0 + i * a.dt) }, { name: `${a.name} ⊗ ${b.name}`, values: r }]; title = 'Convolution'; }
        else if (kind === 'deconv') { const r = SX().deconvolve(a.y, b.y); cols = [{ name: 'X', values: r.quotient.map((_, i) => a.x[0] + i * a.dt) }, { name: `${a.name} deconvolved`, values: r.quotient }]; title = 'Deconvolution'; }
        else if (kind === 'corr') { const r = SX().xcorr(a.y, b ? b.y : a.y, { normalize: q('norm').value, maxLag: num(q, 'lag') }); cols = [{ name: 'Lag', values: r.lag.map((k) => k * a.dt) }, { name: b ? `Corr(${a.name}, ${b.name})` : `Autocorr(${a.name})`, values: r.r }];
          const k = r.r.reduce((m, v, i) => (v > r.r[m] ? i : m), 0); title = (b ? 'Cross' : 'Auto') + '-correlation'; App.status(`Peak correlation ${N(r.r[k], 4)} at lag ${N(r.lag[k] * a.dt)}`); }
        else { const r = SX().coherence(a.y, b.y, { dt: a.dt, size: num(q, 'size', 128), overlap: num(q, 'ov', 50) / 100 }); cols = [{ name: 'Frequency', values: r.f }, { name: 'Coherence', values: r.C }]; title = 'Magnitude-squared coherence'; }
        const nb = newBook(titles[kind], cols); plotCols(plot, [{ y: nb.columns[1].id, x: nb.columns[0].id }], { title }); if (!plot) App.Win.open(nb.id);
      }
    });
  };

  /* ====================================================================== */
  /* Wavelets, decimation, resampling                                        */
  /* ====================================================================== */
  App.waveletDialog = function (kind) {
    const titles = { decomp: 'Wavelet Decomposition', denoise: 'Wavelet Denoise', smooth: 'Wavelet Smooth' };
    sigDialog(titles[kind], {
      plotDefault: kind === 'decomp' ? 'new' : undefined,
      form: () => fld('Wavelet', `<select id="sg-w">${opts(WAV, 'db4')}</select>`) + fld('Levels', '<input id="sg-lev" type="number" min="1" max="15" placeholder="auto">') +
        (kind === 'denoise' ? fld('Threshold', `<select id="sg-thr">${opts([['universal', 'Universal (σ·√(2 ln N))'], ['value', 'Fixed value']], 'universal')}</select>`) + fld('Fixed threshold value', '<input id="sg-tv" type="number" step="any">') + fld('Thresholding', `<select id="sg-mode">${opts([['soft', 'Soft'], ['hard', 'Hard']], 'soft')}</select>`) : '') +
        (kind === 'smooth' ? fld('Keep detail levels (finest = 1)', '<input id="sg-keep" placeholder="e.g. 4, 5   (blank = approximation only)">') : ''),
      run(q, inp, _, plot) {
        const o = { wavelet: q('w').value, levels: num(q, 'lev') };
        if (inp.uneven) App.toast('Note: X spacing is uneven; the wavelet transform treats points as evenly spaced');
        if (kind === 'decomp') {
          const c = SX().dwt(inp.y, o), cols = [{ name: 'Index (approx.)', values: c.approx.map((_, i) => i + 1), role: 'X' }, { name: `Approximation A${c.levels}`, values: c.approx }];
          c.details.forEach((d, i) => cols.push({ name: `Index (D${i + 1})`, values: d.map((_, k) => k + 1), role: 'X' }, { name: `Detail D${i + 1}`, values: d }));
          const nb = newBook('Wavelet', cols); App.Win.open(nb.id);
          if (plot) { const gr = plotCols(plot, [{ y: nb.columns[1].id, x: nb.columns[0].id }], { title: `${q('w').value} decomposition of ${inp.name}` }); return gr; }
          return nb;
        }
        let out, note;
        if (kind === 'denoise') { const r = SX().waveletDenoise(inp.y, Object.assign(o, { threshold: q('thr').value === 'value' ? num(q, 'tv') : 'universal', mode: q('mode').value })); out = r.y; note = `threshold ${N(r.threshold, 4)}, noise σ ≈ ${N(r.sigma, 4)}`; App.status('Wavelet denoise: ' + note); }
        else out = SX().waveletReconstruct(inp.y, Object.assign(o, { keepDetails: q('keep').value.split(/[,;\s]+/).map(Number).filter((v) => v > 0) }));
        const [id] = sameX(inp, [{ name: `${inp.name} wavelet ${kind}`, values: out, comment: note || '' }]); plotCols(plot, [{ y: id, x: inp.xId }]);
      }
    });
  };
  App.decimateDialog = function (kind) {
    sigDialog(kind === 'resample' ? 'Resample (evenly spaced)' : 'Decimate', {
      plotDefault: 'new',
      form: () => (kind === 'resample' ? fld('Number of points', '<input id="sg-n" type="number" min="2" value="100">') + fld('From X', '<input id="sg-a" type="number" step="any" placeholder="first X">') + fld('To X', '<input id="sg-b" type="number" step="any" placeholder="last X">')
        : fld('Factor', '<input id="sg-f" type="number" min="2" value="2">') + chk('sg-aa', 'Anti-alias filter first (Chebyshev I, order 8)', true)),
      run(q, inp, _, plot) {
        let x, y;
        if (kind === 'resample') { const r = SX().resample(inp.x, inp.y, num(q, 'n', 100), { from: num(q, 'a'), to: num(q, 'b') }); x = r.x; y = r.y; }
        else { const f = Math.max(2, Math.round(num(q, 'f', 2))); y = SX().decimate(inp.y, f, { filter: q('aa').checked }); x = inp.x.filter((_, i) => i % f === 0); }
        const nb = newBook(kind === 'resample' ? 'Resampled' : 'Decimated', [{ name: App.findX(inp.yId) ? App.colById(App.findX(inp.yId)).longName || 'X' : 'X', values: x }, { name: inp.name, values: y }]);
        plotCols(plot, [{ y: nb.columns[1].id, x: nb.columns[0].id }]); if (!plot) App.Win.open(nb.id);
      }
    });
  };

  /* ====================================================================== */
  /* Mathematics                                                             */
  /* ====================================================================== */
  App.polygonAreaDialog = function () {
    sigDialog('Polygon Area', { noPlot: true, form: () => '<p class="hint">The points (in row order) are joined and closed back to the first point.</p>',
      run(q, inp) {
        const Y = App.num(inp.yId), X = inp.xId ? App.num(inp.xId) : Y.map((_, i) => i + 1), idx = Y.map((_, i) => i).filter((i) => fin(X[i]) && fin(Y[i]));
        const r = SX().polygonArea(idx.map((i) => X[i]), idx.map((i) => Y[i]));
        App.statReport('Polygon Area — ' + inp.name, [{ title: 'Closed polygon', head: ['Points', 'Area', 'Signed area', 'Centroid X', 'Centroid Y', 'Perimeter'], rows: [[idx.length, N(r.absArea), N(r.area), N(r.centroid.x), N(r.centroid.y), N(r.perimeter)]] }],
          { conclusion: r.area >= 0 ? 'The points run counter-clockwise.' : 'The points run clockwise.' });
      } });
  };
  App.averageCurvesDialog = function () {
    const src = sources(); if (src.list.length < 2) return App.toast('Need at least two Y columns', true);
    const gr = App.activeGraph(), pre = gr ? gr.series.filter((s) => s.y && s.type !== 'fit').map((s) => s.y) : [];
    App.dialog({ title: 'Average Multiple Curves', width: 500,
      html: fld('Curves (Y columns)', `<select id="ac-cols" multiple size="8" style="min-width:300px">${src.list.map(([id, l]) => `<option value="${id}"${pre.includes(id) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`) +
        fld('X range', `<select id="ac-r">${opts([['common', 'Common (overlapping) range'], ['all', 'Combined range']], 'common')}</select>`) + fld('Number of points', '<input id="ac-n" type="number" min="2" placeholder="auto">') + chk('ac-plot', 'Plot the mean with SD error bars', true),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        try {
          const ids = [...d.querySelector('#ac-cols').selectedOptions].map((o) => o.value); if (ids.length < 2) throw new Error('Choose two or more curves');
          const r = SX().averageCurves(ids.map((id) => { const p = input(id); return { x: p.x, y: p.y }; }), { range: d.querySelector('#ac-r').value, n: +d.querySelector('#ac-n').value || undefined });
          const nb = newBook('AveragedCurves', [{ name: 'X', values: r.x }, { name: 'Mean', values: r.y }, { name: 'SD', values: r.sd, role: 'Yerr' }, { name: 'SE', values: r.se, role: 'Yerr' }, { name: 'Count', values: r.count }]);
          if (d.querySelector('#ac-plot').checked) plotCols('new', [{ y: nb.columns[1].id, x: nb.columns[0].id, extra: { yerr: nb.columns[2].id } }], { title: `Average of ${ids.length} curves` }); else App.Win.open(nb.id);
        } catch (e) { App.toast(e.message, true); return false; }
      } });
  };
  App.subtractDialog = function () {
    sigDialog('Subtract Straight Line / Reference', {
      two: true, twoOptional: true, in2Label: 'Reference curve (blank = straight line)',
      form: () => '<p class="hint">With no reference curve, a straight line through the two points below is subtracted (blank = first and last data points).</p>' +
        fld('Point 1 (x, y)', '<span class="pair"><input id="sg-x0" type="number" step="any"><input id="sg-y0" type="number" step="any"></span>') + fld('Point 2 (x, y)', '<span class="pair"><input id="sg-x1" type="number" step="any"><input id="sg-y1" type="number" step="any"></span>'),
      run(q, inp, ref, plot) {
        let out, note;
        if (ref) { out = SX().subtractCurve(inp.x, inp.y, ref.x, ref.y); note = 'minus ' + ref.name; }
        else { const n = inp.x.length, x0 = num(q, 'x0', inp.x[0]), y0 = num(q, 'y0', inp.y[0]), x1 = num(q, 'x1', inp.x[n - 1]), y1 = num(q, 'y1', inp.y[n - 1]); out = SX().subtractLine(inp.x, inp.y, x0, y0, x1, y1); note = `minus line (${N(x0)}, ${N(y0)})–(${N(x1)}, ${N(y1)})`; }
        const [id] = sameX(inp, [{ name: `${inp.name} subtracted`, values: out, comment: note }]); plotCols(plot, [{ y: id, x: inp.xId }]);
      }
    });
  };
  App.intersectDialog = function () {
    sigDialog('Find Curve Intersections', {
      two: true, in1Label: 'Curve 1', in2Label: 'Curve 2', plotDefault: 'active', form: () => '<p class="hint">Both curves are treated as straight segments between their points.</p>',
      run(q, a, b, plot) {
        const pts = SX().intersect(a.x, a.y, b.x, b.y);
        App.statReport('Curve Intersections', [{ title: `${a.name} × ${b.name}`, head: ['#', 'X', 'Y'], rows: pts.length ? pts.map((p, i) => [i + 1, N(p.x), N(p.y)]) : [['—', 'No intersections', '']] }]);
        if (pts.length) { const nb = newBook('Intersections', [{ name: 'X', values: pts.map((p) => p.x) }, { name: 'Y', values: pts.map((p) => p.y) }]); plotCols(plot, [{ y: nb.columns[1].id, x: nb.columns[0].id, type: 'scatter', extra: { symbol: 'circle-open', markerSize: 11, color: '#e41a1c', name: 'Intersections' } }]); }
      }
    });
  };
  App.riseTimeDialog = function () {
    sigDialog('Rise / Fall Time', { noPlot: true,
      form: () => fld('Low level (%)', '<input id="sg-lo" type="number" min="0" max="100" value="10">') + fld('High level (%)', '<input id="sg-hi" type="number" min="0" max="100" value="90">') +
        fld('Base value', '<input id="sg-base" type="number" step="any" placeholder="auto (start of data)">') + fld('Top value', '<input id="sg-top" type="number" step="any" placeholder="auto (end of data)">'),
      run(q, inp) {
        const r = SX().riseTime(inp.x, inp.y, { lo: num(q, 'lo', 10) / 100, hi: num(q, 'hi', 90) / 100, base: num(q, 'base'), top: num(q, 'top') });
        App.statReport('Rise / Fall Time — ' + inp.name, [{ title: r.direction === 'rise' ? 'Rise time' : 'Fall time', head: ['Direction', `${r.direction === 'rise' ? 'Rise' : 'Fall'} time`, 'Start (X)', 'End (X)', 'Base', 'Top', 'Low level', 'High level', 'Overshoot (%)'],
          rows: [[r.direction, N(r.t), N(r.start), N(r.end), N(r.base), N(r.top), N(r.lowLevel), N(r.highLevel), N(r.overshoot, 4)]] }]);
      } });
  };
  App.integrate2DDialog = function () {
    const b = App.activeBook();
    if (!b || !b.matrix || !App.matrixData) return App.toast('Activate a matrix book first', true);
    const m = App.matrixData(b), dx = m.x.length > 1 ? (m.x[m.x.length - 1] - m.x[0]) / (m.x.length - 1) : 1, dy = m.y.length > 1 ? (m.y[m.y.length - 1] - m.y[0]) / (m.y.length - 1) : 1;
    const vol = SX().integrate2D(m.z, dx, dy), flat = m.z.flat().filter(fin);
    App.statReport('2D Volume Integration — ' + b.name, [{ title: 'Matrix integration (trapezoidal)', head: ['Rows', 'Columns', 'Δx', 'Δy', 'Volume', 'Z min', 'Z max', 'Z mean'],
      rows: [[m.z.length, m.z[0] ? m.z[0].length : 0, N(dx), N(dy), N(vol), N(Math.min(...flat)), N(Math.max(...flat)), N(flat.reduce((s, v) => s + v, 0) / flat.length)]] }]);
    return vol;
  };

  /* ---------- menus (picked up by app.js) ---------- */
  const guard = (fn) => () => { try { fn(); } catch (e) { App.toast(e.message, true); } };
  App.signalMenuItems = () => ['-',
    { label: 'IIR Filter (Butterworth / Chebyshev / Bessel)…', cmd: guard(App.iirFilterDialog) }, { label: 'FFT Filter…', cmd: guard(App.fftFilterDialog) }, { label: 'Median Filter / Despike…', cmd: guard(App.medianFilterDialog) }, '-',
    { label: 'Spectrum Analysis (FFT / Welch PSD)…', cmd: guard(App.spectrumDialog) }, { label: 'Short-Time FFT (Spectrogram)…', cmd: guard(App.stftDialog) }, { label: 'Hilbert Transform / Envelope…', cmd: guard(App.hilbertDialog) }, '-',
    { label: 'Convolution…', cmd: guard(() => App.convolutionDialog('conv')) }, { label: 'Deconvolution…', cmd: guard(() => App.convolutionDialog('deconv')) },
    { label: 'Correlation (cross / auto)…', cmd: guard(() => App.convolutionDialog('corr')) }, { label: 'Coherence…', cmd: guard(() => App.convolutionDialog('coh')) }, '-',
    { label: 'Wavelet', sub: [{ label: 'Decomposition…', cmd: guard(() => App.waveletDialog('decomp')) }, { label: 'Denoise…', cmd: guard(() => App.waveletDialog('denoise')) }, { label: 'Smooth / Reconstruct…', cmd: guard(() => App.waveletDialog('smooth')) }] },
    { label: 'Decimate…', cmd: guard(() => App.decimateDialog('decimate')) }, { label: 'Resample…', cmd: guard(() => App.decimateDialog('resample')) }];
  App.mathMenuItems = () => ['-',
    { label: 'Polygon Area…', cmd: guard(App.polygonAreaDialog) }, { label: 'Average Multiple Curves…', cmd: guard(App.averageCurvesDialog) }, { label: 'Subtract Straight Line / Reference…', cmd: guard(App.subtractDialog) },
    { label: 'Find Curve Intersections…', cmd: guard(App.intersectDialog) }, { label: 'Rise / Fall Time…', cmd: guard(App.riseTimeDialog) }, { label: '2D Volume Integration (matrix)', cmd: guard(App.integrate2DDialog) }];
})();
