/* PlotLab — curve fitting dialogs (owner: Claude). Uses window.PlotFitX (js/fitx.js).
   NLFit dialog (function categories, user-defined functions, parameter table with fixed values and bounds,
   weighting, confidence/prediction bands, residual plots, full report), Linear/Polynomial/Exponential/
   Sigmoidal/Peak fits, Multiple Peak Fit, Baseline subtraction, Nonlinear Surface Fit, Multiple Linear
   Regression, Compare Models, Find X/Y from Fit, Fitting Function Builder. Replaces App.fitDialog/App.runFit. */
(function () {
  'use strict';
  const App = window.App;
  const FX = () => window.PlotFitX;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const chk = (id, l, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${l}</label>`;
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const N = (v, d) => (typeof v !== 'number' ? String(v ?? '') : !fin(v) ? '—' : Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(d ?? 5).replace('e', 'E') : String(+v.toPrecision(d ?? 6)));
  const P = (p) => (!fin(p) ? '—' : p < 1e-4 ? p.toExponential(3).replace('e', 'E') : String(+p.toPrecision(4)));
  const LEGACY = { linear: 'line', poly2: 'poly2', poly3: 'poly3', exponential: 'Exp2PMod1', expdecay: 'ExpDec1', power: 'Allometric1', log: 'Ln', gaussian: 'GaussAmp', lorentzian: 'Lorentz', boltzmann: 'Boltzmann' };
  const isDataSeries = (s) => !['fit', 'histogram', 'box', 'violin', 'pie'].includes(s.type);

  /* ---------- user-defined functions (Fitting Function Builder) ---------- */
  const UKEY = 'plotlab.fitfuncs';
  const userFns = () => { try { return JSON.parse(localStorage.getItem(UKEY) || '[]'); } catch (e) { return []; } };
  const saveUserFns = (a) => localStorage.setItem(UKEY, JSON.stringify(a));
  function fnInfo(id) {
    if (id.startsWith('u:')) { const u = userFns().find((f) => 'u:' + f.name === id); return u ? { id, user: u, label: u.name, cat: 'User Defined', equation: 'y = ' + u.expr, params: u.params } : null; }
    const m = FX().models[LEGACY[id] || id]; return m ? { id: m.id, label: m.label, cat: m.cat, equation: m.equation, params: m.params } : null;
  }

  /* ---------- data sources ---------- */
  function sourcesFor(gr) {
    const out = [];
    if (gr) gr.series.filter(isDataSeries).forEach((s) => out.push([s.id, `${App.seriesName(s)}  —  ${App.colRef(s.y)}`]));
    return out;
  }
  function colSources() {
    const b = App.activeBook(); if (!b || b.matrix) return [];
    const sel = App.grids[b.id] ? App.grids[b.id].selection().cols : [], ys = b.columns.filter((c) => c.role === 'Y'), pick = ys.filter((c) => sel.includes(c.id));
    return (pick.length ? pick : ys).map((c) => ['col:' + c.id, App.colRef(c.id)]);
  }
  /** Resolve a source id to { gr, s }, making a scatter graph when the source is a worksheet column. */
  function resolveSource(gr, srcId) {
    if (!srcId.startsWith('col:')) return { gr, s: gr.series.find((x) => x.id === srcId) };
    const ng = App.makeGraph(); App.state.graphs.push(ng);
    const s = App.newSeries(ng, 'scatter', srcId.slice(4)); ng.series.push(s); App.autoLabels(ng);
    App.changed('items'); App.Win.open(ng.id);
    return { gr: ng, s };
  }
  function getXY(gr, s, o) {
    const d = App.seriesData(s, gr);
    if (!d || d.categorical) throw new Error('Cannot fit: the X values are text');
    const xs = [], ys = [], ws = [], rows = [];
    d.x.forEach((x, i) => {
      if (fin(o.x1) && x < o.x1) return; if (fin(o.x2) && x > o.x2) return;
      if (!fin(x) || !fin(d.y[i])) return;
      xs.push(x); ys.push(d.y[i]); rows.push(d.rowIdx[i]);
      ws.push(o.weight === 'inst' ? (d.ye && d.ye[i] > 0 ? 1 / (d.ye[i] * d.ye[i]) : 0) : o.weight === 'stat' ? (d.y[i] > 0 ? 1 / d.y[i] : 0) : 1);
    });
    if (o.weight === 'inst' && !d.ye) throw new Error('Instrumental weighting needs Y error bars on the data');
    return { xs, ys, ws, rows };
  }

  /* ====================================================================== */
  /* NLFit dialog                                                            */
  /* ====================================================================== */
  App.fitDialog = function (pre) {
    pre = pre || {};
    let gr = App.activeGraph();
    let sources = sourcesFor(gr);
    if (!sources.length) { sources = colSources(); gr = null; }
    if (!sources.length) return App.alert('Nonlinear Curve Fit', 'No data to fit. Select a Y column in a workbook, or activate a graph with X–Y data.');
    const m0 = fnInfo(pre.model || 'GaussAmp') || fnInfo('GaussAmp');
    const cats = FX().categories.concat(['User Defined']);
    App.dialog({
      title: 'NLFit — Nonlinear Curve Fit', width: 640,
      html: `<div class="nlfit">
        <fieldset><legend>Function Selection</legend>
          <div class="fx-row">${fld('Category', `<select id="nlCat">${opts(cats, pre.cat || m0.cat)}</select>`)}${fld('Function', '<select id="nlModel"></select>')}</div>
          <div class="eqn" id="nlEq"></div>
          <div class="fx-row"><button type="button" class="btn" id="nlInit">Initialize parameters</button><button type="button" class="btn" id="nlNew">New function…</button></div>
          <table class="kv fx-params" id="nlParams"></table>
        </fieldset>
        <fieldset><legend>Data Selection</legend>
          ${fld('Input data', `<select id="nlSrc">${opts(sources, pre.sid)}</select>`)}
          ${fld('X range', '<span class="pair"><input id="nlX1" placeholder="from (all)"><input id="nlX2" placeholder="to (all)"></span>')}
          ${fld('Weighting', `<select id="nlW">${opts([['none', 'No Weighting'], ['inst', 'Instrumental (1/err²)'], ['stat', 'Statistical (1/y)']], 'none')}</select>`)}
        </fieldset>
        <fieldset><legend>Fit Control</legend>
          <div class="fx-row">${fld('Max iterations', '<input id="nlIter" type="number" min="1" value="400">')}${fld('Tolerance', '<input id="nlTol" value="1e-10">')}${fld('Confidence level (%)', '<input id="nlLevel" type="number" min="50" max="99.99" step="any" value="95">')}</div>
          ${chk('nlScale', 'Scale parameter errors with √(reduced χ²)', true)}
        </fieldset>
        <fieldset><legend>Output</legend>
          <div class="fx-cols">
          ${chk('nlLabel', 'Results box on graph', true)}${chk('nlReport', 'Report window', true)}
          ${chk('nlConf', 'Confidence bands', false)}${chk('nlPred', 'Prediction bands', false)}
          ${chk('nlResPlot', 'Residual plot (vs independent)', false)}${chk('nlResid', 'Fitted values and residuals to workbook', false)}
          ${chk('nlLog', 'Write report to Results Log', true)}</div>
          ${fld('Fit curve points', '<input id="nlPts" type="number" min="10" max="5000" value="300">')}
        </fieldset></div>`,
      buttons: [{ label: 'Fit', value: 'fit', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const q = (s) => d.querySelector(s);
        const fillFns = (sel) => {
          const c = q('#nlCat').value;
          const list = c === 'User Defined' ? userFns().map((u) => ['u:' + u.name, u.name]) : Object.values(FX().models).filter((m) => m.cat === c).map((m) => [m.id, m.label]);
          q('#nlModel').innerHTML = list.length ? opts(list, sel) : '<option value="">(none — use New function…)</option>';
          show();
        };
        const show = () => {
          const m = fnInfo(q('#nlModel').value || '');
          q('#nlEq').textContent = m ? m.equation : '';
          q('#nlParams').innerHTML = !m ? '' : '<tr><th>Parameter</th><th>Value (blank = auto)</th><th>Fixed</th><th>Lower bound</th><th>Upper bound</th></tr>' +
            m.params.map((p) => `<tr><td>${esc(p)}</td><td><input data-p="${esc(p)}" placeholder="${m.user ? 'required' : 'auto'}" value="${m.user && m.user.initial && m.user.initial[p] != null ? esc(m.user.initial[p]) : ''}"></td><td><input type="checkbox" data-fix="${esc(p)}"></td><td><input data-lo="${esc(p)}" placeholder="none"></td><td><input data-hi="${esc(p)}" placeholder="none"></td></tr>`).join('');
        };
        q('#nlCat').onchange = () => fillFns();
        q('#nlModel').onchange = show;
        fillFns(m0.id);
        q('#nlInit').onclick = () => {
          try {
            const m = fnInfo(q('#nlModel').value); if (!m || m.user) throw new Error('Automatic initial values are available for built-in functions');
            const src = q('#nlSrc').value; let x, y;
            if (src.startsWith('col:')) { const c = App.colInfo(src.slice(4)); const xc = c.book.columns.find((k) => k.role === 'X'); y = App.num(src.slice(4)); x = xc ? App.num(xc.id) : y.map((_, i) => i + 1); }
            else { const dd = getXY(gr, gr.series.find((s) => s.id === src), { x1: parseFloat(q('#nlX1').value), x2: parseFloat(q('#nlX2').value) }); x = dd.xs; y = dd.ys; }
            const init = FX().initial(m.id, x, y);
            d.querySelectorAll('[data-p]').forEach((i) => { i.value = String(+init[i.dataset.p].toPrecision(6)); });
          } catch (e) { App.toast(e.message, true); }
        };
        q('#nlNew').onclick = () => App.fitFunctionDialog((name) => { q('#nlCat').value = 'User Defined'; fillFns('u:' + name); });
      },
      onButton(v, d) {
        if (v !== 'fit') return;
        const q = (s) => d.querySelector(s), m = fnInfo(q('#nlModel').value || '');
        if (!m) { App.toast('Choose a fitting function', true); return false; }
        const initial = {}, fixed = {}, lower = {}, upper = {};
        d.querySelectorAll('[data-p]').forEach((i) => { if (i.value.trim() !== '' && fin(+i.value)) initial[i.dataset.p] = +i.value; });
        d.querySelectorAll('[data-fix]').forEach((i) => { if (i.checked) fixed[i.dataset.fix] = true; });
        d.querySelectorAll('[data-lo]').forEach((i) => { if (i.value.trim() !== '' && fin(+i.value)) lower[i.dataset.lo] = +i.value; });
        d.querySelectorAll('[data-hi]').forEach((i) => { if (i.value.trim() !== '' && fin(+i.value)) upper[i.dataset.hi] = +i.value; });
        if (Object.keys(fixed).some((k) => !(k in initial))) { App.toast('Enter a value for every fixed parameter', true); return false; }
        let src;
        try { src = resolveSource(gr, q('#nlSrc').value); } catch (e) { App.toast(e.message, true); return false; }
        const res = App.runFitX(src.gr, src.s, m.id, {
          x1: parseFloat(q('#nlX1').value), x2: parseFloat(q('#nlX2').value), weight: q('#nlW').value, initial, fixed, lower, upper,
          maxIter: +q('#nlIter').value || 400, tol: +q('#nlTol').value || 1e-10, level: Math.min(Math.max(+q('#nlLevel').value || 95, 50), 99.99) / 100,
          scaleErrors: q('#nlScale').checked, label: q('#nlLabel').checked, report: q('#nlReport').checked, conf: q('#nlConf').checked, pred: q('#nlPred').checked,
          resPlot: q('#nlResPlot').checked, resid: q('#nlResid').checked, log: q('#nlLog').checked, points: +q('#nlPts').value || 300
        });
        if (!res) return false;
      }
    });
  };

  /* ====================================================================== */
  /* Running a fit                                                           */
  /* ====================================================================== */
  function sampleX(gr, a, b, n) {
    const logX = gr.g.xType === 'log' && a > 0;
    return Array.from({ length: n }, (_, i) => (logX ? Math.pow(10, Math.log10(a) + (Math.log10(b) - Math.log10(a)) * i / (n - 1)) : a + (b - a) * i / (n - 1)));
  }
  function freeColor(gr) {
    const used = new Set(gr.series.map((x) => (x.color || '').toLowerCase()));
    return ['#e41a1c', '#1f4fd8', '#008000', '#d400d4', '#ff8000', '#008080', '#800080', '#808000'].find((c) => !used.has(c)) || '#e41a1c';
  }
  function clearParts(gr, fsId) { gr.series = gr.series.filter((x) => x.fitPart !== fsId); }
  function partSeries(gr, fs, s, name, x, y, style) {
    const p = Object.assign({ id: App.newId('s'), type: 'fit', fitOf: s.id, fitPart: fs.id, color: fs.color, lineWidth: 1, dash: 'dash', yaxis: s.yaxis, layer: s.layer, visible: true, name, fitData: { x, y } }, style || {});
    gr.series.push(p); return p;
  }
  /** Fit one series with a built-in ('line', 'GaussAmp', legacy ids…) or user function ('u:name'). */
  App.runFitX = function (gr, s, fnId, o) {
    o = o || {};
    const info = fnInfo(fnId); if (!info) { App.alert('Fit failed', 'Unknown fitting function ' + esc(fnId)); return null; }
    let r, data;
    try {
      data = getXY(gr, s, o);
      const fo = { initial: o.initial, fixed: o.fixed, lower: o.lower, upper: o.upper, maxIter: o.maxIter, tol: o.tol, level: o.level || 0.95, scaleErrors: o.scaleErrors };
      if (o.weight && o.weight !== 'none') fo.weights = data.ws;
      r = info.user ? FX().fitCustom(info.user.expr, info.user.params, data.xs, data.ys, Object.assign(fo, { initial: Object.assign({}, info.user.initial || {}, o.initial || {}) }))
        : FX().fit(info.id, data.xs, data.ys, fo);
    } catch (err) { App.alert('Fit failed', esc(err.message)); return null; }
    const label = info.label, a = Math.min(...data.xs), b = Math.max(...data.xs), fx = sampleX(gr, a, b, Math.max(10, o.points || 300));
    const result = { model: info.id, label, equation: info.equation, params: r.params, errors: r.errors, t: r.t, p: r.p, lcl: r.lcl, ucl: r.ucl, fixed: r.fixed,
      r2: r.r2, adjR2: r.adjR2, chiSq: r.chiSq, rss: r.rss, rmse: r.rmse, aic: r.aic, aicc: r.aicc, bic: r.bic, n: r.n, k: r.k, dof: r.dof,
      iterations: r.iterations, converged: r.converged, level: r.level, spec: r.spec, xRange: [a, b], weight: o.weight || 'none' };
    let fs = gr.series.find((x) => x.type === 'fit' && !x.fitPart && x.fitOf === s.id && x.fitResult && x.fitResult.model === info.id);
    if (!fs) {
      fs = { id: App.newId('s'), type: 'fit', fitOf: s.id, color: freeColor(gr), lineWidth: 2, dash: 'solid',
        yaxis: s.yaxis, layer: s.layer, visible: true, name: `${label.replace(/\s*\(.*\)$/, '')} Fit of ${App.seriesName(s)}` };
      gr.series.push(fs);
    }
    fs.fitData = { x: fx, y: fx.map((x) => r.predict(x)) };
    fs.fitResult = result; fs.showLabel = o.label !== false;
    clearParts(gr, fs.id);
    const lv = Math.round(r.level * 1000) / 10;
    if (o.conf || o.pred) {
      const bands = fx.map((x) => r.band(x));
      if (o.conf) { partSeries(gr, fs, s, `Upper ${lv}% Confidence Limit`, fx, bands.map((q) => q.confHi), { dash: 'dash' }); partSeries(gr, fs, s, `Lower ${lv}% Confidence Limit`, fx, bands.map((q) => q.confLo), { dash: 'dash', showLegend: false }); }
      if (o.pred) { partSeries(gr, fs, s, `Upper ${lv}% Prediction Limit`, fx, bands.map((q) => q.predHi), { dash: 'dot' }); partSeries(gr, fs, s, `Lower ${lv}% Prediction Limit`, fx, bands.map((q) => q.predLo), { dash: 'dot', showLegend: false }); }
    }
    App.changed('graph', gr.id); App.emit('objects');

    if (o.resid || o.resPlot) {
      const ci = App.colInfo(s.y), xsAll = s.x ? App.num(s.x) : App.num(s.y).map((_, i) => i + 1), ysAll = App.num(s.y), inFit = new Set(data.rows);
      if (o.resid) {
        const fc = App.makeColumn('Y', 0, `Fitted ${ci.col.longName || App.colLetter(ci.index)}`), rc = App.makeColumn('Y', 0, 'Residual');
        fc.cells = xsAll.map((x, i) => (inFit.has(i) ? String(+r.predict(x).toPrecision(10)) : ''));
        rc.cells = xsAll.map((x, i) => (inFit.has(i) && fin(ysAll[i]) ? String(+(ysAll[i] - r.predict(x)).toPrecision(10)) : ''));
        fc.comment = rc.comment = `${label} fit`;
        ci.book.columns.push(fc, rc); App.normalizeRows(ci.book); App.changed('book', ci.book.id);
      }
      if (o.resPlot) {
        const nb = App.makeBook(App.nextName('Residuals'), 2, 0);
        Object.assign(nb.columns[0], { longName: 'Independent', role: 'X', cells: data.xs.map(String) });
        Object.assign(nb.columns[1], { longName: 'Residual', role: 'Y', cells: data.xs.map((x, i) => String(+(data.ys[i] - r.predict(x)).toPrecision(10))) });
        App.state.books.push(nb); App.normalizeRows(nb, 32);
        const rg = App.makeGraph(App.nextName('Residual Plot')); App.state.graphs.push(rg);
        const rs = App.newSeries(rg, 'scatter', nb.columns[1].id); rs.x = nb.columns[0].id; rg.series.push(rs);
        App.changed('items'); App.autoLabels(rg);
        rg.g.title = `Residuals of ${label} fit`; rg.g.refLines = [{ id: App.newId('rl'), axis: 'y', value: 0, color: '#888888', dash: 'dash', width: 1 }];
        App.changed('graph', rg.id); App.Win.open(rg.id);
      }
    }
    if (o.log !== false || o.report) fitReport(gr, s, result, r, { silent: !o.report, pearson: info.id === 'line' });
    App.status(`${label} fit: R² = ${App.fmt(r.r2)}${r.converged ? '' : ' (not converged — try more iterations)'}`);
    return result;
  };
  /* Legacy entry point used by quick fits, the toolbar and tests. */
  App.runFit = function (gr, s, model, o) {
    o = o || {};
    return App.runFitX(gr, s, LEGACY[model] || model, { x1: o.x1, x2: o.x2, weight: o.weighted ? 'inst' : 'none', initial: o.initial, label: o.label, resid: o.resid, log: o.log, report: false });
  };
  function fitReport(gr, s, res, r, o) {
    const nm = res.paramNames || Object.keys(res.params), lv = Math.round(res.level * 1000) / 10;
    const secs = [
      { title: 'Notes', head: ['Item', 'Value'], rows: [['Input data', App.colRef(s.y)], ['Function', res.label], ['Equation', res.equation], ['Weighting', { none: 'No weighting', inst: 'Instrumental', stat: 'Statistical' }[res.weight]],
        ['Iterations', res.iterations], ['Fit status', res.converged ? 'Converged (χ² tolerance reached)' : 'Maximum number of iterations reached'], ['X range', `${N(res.xRange[0])} to ${N(res.xRange[1])}`]] },
      { title: 'Parameters', head: ['Parameter', 'Value', 'Standard Error', 't-Value', 'Prob>|t|', `LCL (${lv}%)`, `UCL (${lv}%)`, 'Fixed'],
        rows: Object.keys(res.params).map((p) => [p, N(res.params[p]), N(res.errors[p]), N(res.t[p], 5), P(res.p[p]), N(res.lcl[p]), N(res.ucl[p]), res.fixed[p] ? 'Yes' : '']) },
      { title: 'Statistics', head: ['Number of Points', 'Degrees of Freedom', 'Reduced Chi-Sqr', 'Residual Sum of Squares', 'R-Square (COD)', 'Adj. R-Square', 'Root-MSE (SD)', 'AIC', 'AICc', 'BIC'].concat(o.pearson ? ["Pearson's r"] : []),
        rows: [[res.n, res.dof, N(res.chiSq), N(res.rss), N(res.r2), N(res.adjR2), N(res.rmse), N(res.aic, 5), N(res.aicc, 5), N(res.bic, 5)].concat(o.pearson ? [N(Math.sign(res.params.B) * Math.sqrt(Math.max(res.r2, 0)))] : [])] },
      { title: 'ANOVA', head: ['Source', 'DF', 'Sum of Squares', 'Mean Square', 'F Value', 'Prob>F'],
        rows: [[r.anova.corrected ? 'Regression' : 'Regression (uncorrected)', r.anova.model.df, N(r.anova.model.ss), N(r.anova.model.ms), N(r.anova.F, 5), P(r.anova.p)], ['Residual', r.anova.error.df, N(r.anova.error.ss), N(r.anova.error.ms), '', ''],
          [r.anova.corrected ? 'Corrected Total' : 'Uncorrected Total', r.anova.total.df, N(r.anova.total.ss), '', '', '']] }];
    if (nm.length > 1 && nm.length <= 12) secs.push({ title: 'Parameter correlation matrix', head: [''].concat(nm), rows: nm.map((a, i) => [a].concat(nm.map((_, j) => N(r.correlation[i][j], 4)))) });
    App.statReport(`"/${gr.name}" — NLFit (${res.label})`, secs, { silent: o.silent });
  }

  /* ====================================================================== */
  /* Fitting Function Builder / Organizer                                    */
  /* ====================================================================== */
  App.fitFunctionDialog = function (onSaved) {
    const list = () => userFns().map((u) => `<tr><td>${esc(u.name)}</td><td><code>y = ${esc(u.expr)}</code></td><td>${esc(u.params.join(', '))}</td><td><button type="button" class="btn" data-del="${esc(u.name)}">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No user-defined functions yet.</td></tr>';
    App.dialog({
      title: 'Fitting Function Builder', width: 600,
      html: `<fieldset><legend>New function</legend>
        ${fld('Function name', '<input id="ffName" placeholder="e.g. MyDecay">')}
        ${fld('Parameters (comma separated, blank = detect)', '<input id="ffParams" placeholder="A, k, c">')}
        ${fld('y =', '<input id="ffExpr" style="width:360px" placeholder="A*exp(-k*x) + c">')}
        ${fld('Initial values (name=value, comma separated)', '<input id="ffInit" placeholder="A=1, k=0.5, c=0">')}
        <p class="hint">Independent variable <b>x</b>. Operators + − * / ^; functions sin cos tan exp ln log (base 10) sqrt abs erf gamma …; constants pi, e.</p></fieldset>
        <fieldset><legend>Saved functions</legend><table class="kv" id="ffList">${list()}</table></fieldset>`,
      buttons: [{ label: 'Save', value: 'save', primary: true }, { label: 'Close', value: 'cancel' }],
      onOpen(d) { d.querySelector('#ffList').addEventListener('click', (e) => { const n = e.target.dataset && e.target.dataset.del; if (!n) return; saveUserFns(userFns().filter((u) => u.name !== n)); d.querySelector('#ffList').innerHTML = list(); }); },
      onButton(v, d) {
        if (v !== 'save') return;
        const q = (s) => d.querySelector(s).value.trim();
        try {
          const name = q('#ffName'); if (!/^[A-Za-z_][A-Za-z0-9_ ]*$/.test(name)) throw new Error('Enter a function name (letters, digits, spaces)');
          const expr = q('#ffExpr'); let params = q('#ffParams') ? q('#ffParams').split(/[,\s]+/).filter(Boolean) : FX().identifiers(expr).filter((n) => n !== 'x');
          if (!params.length) throw new Error('The expression needs at least one parameter');
          FX().compileArr(expr, ['x'].concat(params));
          const initial = {}; q('#ffInit').split(',').forEach((kv) => { const m = /^\s*([A-Za-z_]\w*)\s*=\s*(\S+)\s*$/.exec(kv); if (m && fin(+m[2])) initial[m[1]] = +m[2]; });
          saveUserFns(userFns().filter((u) => u.name !== name).concat([{ name, expr, params, initial }]));
          App.toast(`Saved fitting function "${name}"`);
          if (onSaved) onSaved(name);
        } catch (e) { App.toast(e.message, true); return false; }
      }
    });
  };

  /* ====================================================================== */
  /* Multiple Peak Fit / Peak Analyzer                                       */
  /* ====================================================================== */
  function needGraph() { const gr = App.activeGraph(); const src = sourcesFor(gr); if (!src.length) throw new Error('Activate a graph with X–Y data first'); return { gr, src }; }
  App.multiPeakDialog = function () {
    let g; try { g = needGraph(); } catch (e) { return App.toast(e.message, true); }
    App.dialog({
      title: 'Multiple Peak Fit', width: 520,
      html: `${fld('Input data', `<select id="mpSrc">${opts(g.src)}</select>`)}
        ${fld('Peak function', `<select id="mpShape">${opts(Object.entries(FX().shapes))}</select>`)}
        ${fld('Baseline', `<select id="mpBase">${opts([['constant', 'Constant'], ['linear', 'Linear'], ['none', 'None']], 'constant')}</select>`)}
        ${fld('Peak centres (blank = find automatically)', '<input id="mpCentres" style="width:240px" placeholder="e.g. 3, 6.2">')}
        ${fld('Number of peaks to find', '<input id="mpN" type="number" min="1" max="30" placeholder="auto">')}
        <div class="fx-row"><button type="button" class="btn" id="mpFind">Find peaks</button><span id="mpFound" class="muted"></span></div>
        ${chk('mpParts', 'Plot individual peaks and baseline', true)}${chk('mpReport', 'Report window', true)}`,
      buttons: [{ label: 'Fit', value: 'fit', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        d.querySelector('#mpFind').onclick = () => {
          try { const s = g.gr.series.find((x) => x.id === d.querySelector('#mpSrc').value), dd = getXY(g.gr, s, {});
            const pk = FX().findPeaks(dd.xs, dd.ys, { n: +d.querySelector('#mpN').value || undefined });
            d.querySelector('#mpCentres').value = pk.map((p) => +p.x.toPrecision(6)).join(', '); d.querySelector('#mpFound').textContent = `${pk.length} peak(s) found`;
          } catch (e) { App.toast(e.message, true); }
        };
      },
      onButton(v, d) {
        if (v !== 'fit') return;
        const q = (s) => d.querySelector(s);
        const centres = q('#mpCentres').value.split(/[,;\s]+/).filter(Boolean).map(Number).filter(fin);
        return App.runMultiPeak(g.gr, g.gr.series.find((x) => x.id === q('#mpSrc').value), { shape: q('#mpShape').value, baseline: q('#mpBase').value, peaks: centres.map((xc) => ({ xc })), n: +q('#mpN').value || undefined, parts: q('#mpParts').checked, report: q('#mpReport').checked }) ? undefined : false;
      }
    });
  };
  App.runMultiPeak = function (gr, s, o) {
    let r, dd;
    try { dd = getXY(gr, s, {}); r = FX().multiPeak(dd.xs, dd.ys, { shape: o.shape, baseline: o.baseline, peaks: o.peaks && o.peaks.length ? o.peaks : null, n: o.n }); }
    catch (e) { App.alert('Multiple Peak Fit failed', esc(e.message)); return null; }
    const a = Math.min(...dd.xs), b = Math.max(...dd.xs), fx = sampleX(gr, a, b, 600);
    let fs = gr.series.find((x) => x.type === 'fit' && !x.fitPart && x.fitOf === s.id && x.fitResult && x.fitResult.model === 'multipeak');
    if (!fs) { fs = { id: App.newId('s'), type: 'fit', fitOf: s.id, color: '#e41a1c', lineWidth: 2, dash: 'solid', yaxis: s.yaxis, layer: s.layer, visible: true, name: `Cumulative Fit Peak of ${App.seriesName(s)}` }; gr.series.push(fs); }
    fs.fitData = { x: fx, y: fx.map((x) => r.predict(x)) }; fs.showLabel = false;
    fs.fitResult = { model: 'multipeak', label: 'Multiple Peak Fit', equation: r.equation, params: r.params, errors: r.errors, r2: r.r2, adjR2: r.adjR2, chiSq: r.chiSq, rss: r.rss, n: r.n, k: r.k, dof: r.dof, iterations: r.iterations, spec: r.spec, xRange: [a, b], peaks: r.peaks };
    clearParts(gr, fs.id);
    if (o.parts !== false) {
      const pal = App.PALETTE;
      r.peaks.forEach((_, i) => partSeries(gr, fs, s, `Peak ${i + 1}`, fx, fx.map((x) => r.predictPeak(i, x) + r.predictBaseline(x)), { color: pal[(i + 2) % pal.length], dash: 'dash', lineWidth: 1.2 }));
      if (o.baseline !== 'none') partSeries(gr, fs, s, 'Baseline', fx, fx.map((x) => r.predictBaseline(x)), { color: '#808080', dash: 'dot' });
    }
    App.changed('graph', gr.id); App.emit('objects');
    const secs = [{ title: 'Peak properties', head: ['Peak', 'Centre', 'Centre SE', 'Height', 'FWHM', 'Area', 'Area %'].concat(o.shape === 'voigt' ? ['mu (Lorentz fraction)'] : []),
      rows: r.peaks.map((p, i) => [i + 1, N(p.xc), N(p.errors.xc), N(p.height), N(p.fwhm), N(p.area), N(p.areaPct, 4)].concat(o.shape === 'voigt' ? [N(p.mu, 4)] : [])) },
      { title: 'Parameters', head: ['Parameter', 'Value', 'Standard Error'], rows: Object.keys(r.params).map((k) => [k, N(r.params[k]), N(r.errors[k])]) },
      { title: 'Statistics', head: ['Number of Points', 'Degrees of Freedom', 'Reduced Chi-Sqr', 'R-Square (COD)', 'Adj. R-Square', 'Iterations'], rows: [[r.n, r.dof, N(r.chiSq), N(r.r2), N(r.adjR2), r.iterations]] }];
    App.statReport(`"/${gr.name}" — Multiple Peak Fit (${FX().shapes[o.shape]})`, secs, { silent: o.report === false });
    App.status(`${r.peaks.length} peak(s) fitted: R² = ${App.fmt(r.r2)}`);
    return r;
  };

  /* ====================================================================== */
  /* Baseline subtraction                                                    */
  /* ====================================================================== */
  App.baselineDialog = function () {
    let g; try { g = needGraph(); } catch (e) { return App.toast(e.message, true); }
    App.dialog({
      title: 'Baseline Subtraction', width: 480,
      html: `${fld('Input data', `<select id="blSrc">${opts(g.src)}</select>`)}
        ${fld('Method', `<select id="blM">${opts([['als', 'Asymmetric least squares (ALS)'], ['poly', 'Iterative polynomial'], ['line', 'Straight line between the ends'], ['constant', 'Constant (minimum)']], 'als')}</select>`)}
        ${fld('ALS smoothness λ', '<input id="blL" value="1e5">')}${fld('ALS asymmetry p', '<input id="blP" value="0.001">')}${fld('Polynomial order', '<input id="blO" type="number" min="0" max="9" value="2">')}
        ${chk('blShow', 'Show the baseline on the graph', true)}${chk('blPlot', 'Plot the subtracted data in a new graph', true)}`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (s) => d.querySelector(s);
        const r = App.runBaseline(g.gr, g.gr.series.find((x) => x.id === q('#blSrc').value), { method: q('#blM').value, lambda: +q('#blL').value || 1e5, p: +q('#blP').value || 0.001, order: +q('#blO').value, show: q('#blShow').checked, plot: q('#blPlot').checked });
        if (!r) return false;
      }
    });
  };
  App.runBaseline = function (gr, s, o) {
    try {
      const d = App.seriesData(s, gr); if (!d || d.categorical) throw new Error('Baseline needs numeric X values');
      const idx = d.x.map((_, i) => i).filter((i) => fin(d.x[i]) && fin(d.y[i])).sort((a, b) => d.x[a] - d.x[b]);
      const xs = idx.map((i) => d.x[i]), ys = idx.map((i) => d.y[i]), z = FX().baseline(xs, ys, o);
      const ci = App.colInfo(s.y), nrows = Math.max(...ci.book.columns.map((c) => c.cells.length));
      const bc = App.makeColumn('Y', 0, 'Baseline'), sc = App.makeColumn('Y', 0, `${ci.col.longName || App.colLetter(ci.index)} (baseline subtracted)`);
      bc.cells = new Array(nrows).fill(''); sc.cells = new Array(nrows).fill('');
      idx.forEach((i, k) => { const row = d.rowIdx[i]; bc.cells[row] = String(+z[k].toPrecision(10)); sc.cells[row] = String(+(ys[k] - z[k]).toPrecision(10)); });
      bc.comment = sc.comment = 'Baseline: ' + o.method;
      ci.book.columns.push(bc, sc); App.normalizeRows(ci.book); App.changed('book', ci.book.id);
      if (o.show !== false) {
        gr.series = gr.series.filter((x) => !(x.baselineOf === s.id));
        gr.series.push({ id: App.newId('s'), type: 'fit', fitOf: s.id, baselineOf: s.id, color: '#808080', lineWidth: 1.5, dash: 'dash', yaxis: s.yaxis, layer: s.layer, visible: true, name: 'Baseline of ' + App.seriesName(s), fitData: { x: xs, y: z } });
        App.changed('graph', gr.id);
      }
      if (o.plot) {
        const ng = App.makeGraph(App.nextName('Subtracted')); App.state.graphs.push(ng);
        const ns = App.newSeries(ng, 'line', sc.id); ns.x = s.x; ng.series.push(ns); App.changed('items'); App.autoLabels(ng); App.changed('graph', ng.id); App.Win.open(ng.id);
      }
      App.status('Baseline subtracted (' + o.method + ')');
      return { baseline: z, columns: [bc.id, sc.id] };
    } catch (e) { App.alert('Baseline failed', esc(e.message)); return null; }
  };

  /* ====================================================================== */
  /* Multiple linear regression, surface fit                                 */
  /* ====================================================================== */
  function curBook() { const b = App.activeBook(); if (!b || b.matrix) throw new Error('Activate a workbook first'); return b; }
  const numCols = (b) => b.columns.filter((c) => c.cells.some((v) => v !== '' && fin(App.toNum(v))));
  const colOpts = (b, pre, multi) => numCols(b).map((c) => `<option value="${c.id}"${(pre || []).includes(c.id) ? ' selected' : ''}>${esc(App.colRef(c.id))}</option>`).join('');
  App.mlrDialog = function () {
    let b; try { b = curBook(); } catch (e) { return App.toast(e.message, true); }
    const sel = App.grids[b.id] ? App.grids[b.id].selection().cols : [];
    App.dialog({
      title: 'Multiple Linear Regression', width: 480,
      html: `${fld('Dependent (Y)', `<select id="mlY">${colOpts(b, sel.slice(-1))}</select>`)}
        ${fld('Independent (X1, X2, …)', `<select id="mlX" multiple size="6" style="min-width:240px">${colOpts(b, sel.slice(0, -1))}</select>`)}
        ${chk('mlI', 'Include the intercept', true)}${chk('mlOut', 'Fitted values and residuals to workbook', false)}`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        try {
          const yid = d.querySelector('#mlY').value, xids = [...d.querySelector('#mlX').selectedOptions].map((o) => o.value).filter((id) => id !== yid);
          if (!xids.length) throw new Error('Choose one or more independent columns');
          const cols = xids.map((id) => App.num(id)), y = App.num(yid), n = Math.max(y.length, ...cols.map((c) => c.length));
          const X = [...Array(n).keys()].map((i) => cols.map((c) => c[i])), ys = [...Array(n).keys()].map((i) => y[i]);
          const r = FX().multipleLinear(X, ys, { names: xids.map((id) => App.colRef(id)), intercept: d.querySelector('#mlI').checked });
          App.statReport('Multiple Linear Regression — ' + App.colRef(yid), [
            { title: 'Parameters', head: ['Term', 'Value', 'Standard Error', 't-Value', 'Prob>|t|', 'LCL (95%)', 'UCL (95%)'], rows: r.names.map((nm, j) => [nm, N(r.coefficients[j]), N(r.se[j]), N(r.t[j], 5), P(r.p[j]), N(r.lcl[j]), N(r.ucl[j])]) },
            { title: 'Statistics', head: ['Number of Points', 'Degrees of Freedom', 'Residual Sum of Squares', 'R-Square (COD)', 'Adj. R-Square', 'Root-MSE (SD)'], rows: [[r.n, r.dof, N(r.rss), N(r.r2), N(r.adjR2), N(r.rmse)]] },
            { title: 'ANOVA', head: ['Source', 'DF', 'Sum of Squares', 'Mean Square', 'F Value', 'Prob>F'], rows: [['Model', r.anova.model.df, N(r.anova.model.ss), N(r.anova.model.ms), N(r.anova.F, 5), P(r.anova.p)], ['Error', r.anova.error.df, N(r.anova.error.ss), N(r.anova.error.ms), '', ''], ['Total', r.anova.total.df, N(r.anova.total.ss), '', '', '']] }]);
          if (d.querySelector('#mlOut').checked) {
            const fc = App.makeColumn('Y', 0, 'MLR fitted'), rc = App.makeColumn('Y', 0, 'MLR residual');
            fc.cells = X.map((row) => (row.every(fin) ? String(+r.predict(row).toPrecision(10)) : '')); rc.cells = X.map((row, i) => (row.every(fin) && fin(ys[i]) ? String(+(ys[i] - r.predict(row)).toPrecision(10)) : ''));
            b.columns.push(fc, rc); App.normalizeRows(b); App.changed('book', b.id);
          }
        } catch (e) { App.toast(e.message, true); return false; }
      }
    });
  };
  App.surfaceFitDialog = function () {
    let b; try { b = curBook(); } catch (e) { return App.toast(e.message, true); }
    const sel = App.grids[b.id] ? App.grids[b.id].selection().cols : [], nc = numCols(b);
    const pick = (k) => [sel[k] || (nc[k] && nc[k].id)];
    App.dialog({
      title: 'Nonlinear Surface Fit', width: 520,
      html: `${fld('X column', `<select id="sfX">${colOpts(b, pick(0))}</select>`)}${fld('Y column', `<select id="sfY">${colOpts(b, pick(1))}</select>`)}${fld('Z column', `<select id="sfZ">${colOpts(b, pick(2))}</select>`)}
        ${fld('Function', `<select id="sfM">${opts(Object.entries(FX().surfaces).map(([k, v]) => [k, `${v.label}:  ${v.equation}`]).concat([['custom', 'User-defined z = f(x, y)']]), 'gauss2d')}</select>`)}
        <div id="sfCustom" style="display:none">${fld('z =', '<input id="sfExpr" style="width:320px" placeholder="a*x^2 + b*y^2 + c">')}${fld('Initial values', '<input id="sfInit" style="width:240px" placeholder="a=1, b=1, c=0">')}</div>
        ${chk('sfOut', 'Fitted values and residuals to workbook', true)}`,
      buttons: [{ label: 'Fit', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) { const m = d.querySelector('#sfM'); m.onchange = () => { d.querySelector('#sfCustom').style.display = m.value === 'custom' ? '' : 'none'; }; },
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (s) => d.querySelector(s);
        try {
          const ids = ['#sfX', '#sfY', '#sfZ'].map((s) => q(s).value), [x, y, z] = ids.map((id) => App.num(id)), n = Math.min(x.length, y.length, z.length);
          const rows = [...Array(n).keys()].filter((i) => fin(x[i]) && fin(y[i]) && fin(z[i]));
          let model = q('#sfM').value;
          if (model === 'custom') {
            const expr = q('#sfExpr').value.trim(), initial = {};
            q('#sfInit').value.split(',').forEach((kv) => { const m = /^\s*([A-Za-z_]\w*)\s*=\s*(\S+)\s*$/.exec(kv); if (m) initial[m[1]] = +m[2]; });
            model = { expr, names: FX().identifiers(expr).filter((k) => k !== 'x' && k !== 'y'), initial };
          }
          const r = FX().fitSurface(rows.map((i) => x[i]), rows.map((i) => y[i]), rows.map((i) => z[i]), model);
          App.statReport('Nonlinear Surface Fit — ' + App.colRef(ids[2]), [
            { title: 'Parameters', head: ['Parameter', 'Value', 'Standard Error', 't-Value', 'Prob>|t|'], rows: Object.keys(r.params).map((k) => [k, N(r.params[k]), N(r.errors[k]), N(r.t[k], 5), P(r.p[k])]) },
            { title: 'Statistics', head: ['Equation', 'Number of Points', 'Degrees of Freedom', 'Reduced Chi-Sqr', 'R-Square (COD)', 'Adj. R-Square', 'Iterations'], rows: [[r.equation, r.n, r.dof, N(r.chiSq), N(r.r2), N(r.adjR2), r.iterations]] }]);
          if (q('#sfOut').checked) {
            const fc = App.makeColumn('Z', 0, 'Surface fitted'), rc = App.makeColumn('Y', 0, 'Surface residual');
            fc.cells = new Array(n).fill(''); rc.cells = new Array(n).fill('');
            rows.forEach((i) => { const f = r.predict2(x[i], y[i]); fc.cells[i] = String(+f.toPrecision(10)); rc.cells[i] = String(+(z[i] - f).toPrecision(10)); });
            b.columns.push(fc, rc); App.normalizeRows(b); App.changed('book', b.id);
          }
        } catch (e) { App.toast(e.message, true); return false; }
      }
    });
  };

  /* ====================================================================== */
  /* Compare models, Find X/Y                                                */
  /* ====================================================================== */
  const fitsOf = (gr) => (gr ? gr.series.filter((s) => s.type === 'fit' && !s.fitPart && s.fitResult && fin(s.fitResult.rss)) : []);
  App.compareModelsDialog = function () {
    const gr = App.activeGraph(), fits = fitsOf(gr);
    if (fits.length < 2) return App.toast('Fit the same data with two functions first (Analysis ▸ Fitting)', true);
    const o = fits.map((s) => [s.id, s.name]);
    App.dialog({ title: 'Compare Models', width: 480, html: fld('Model A', `<select id="cmA">${opts(o, o[0][0])}</select>`) + fld('Model B', `<select id="cmB">${opts(o, o[1][0])}</select>`),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const A = fits.find((s) => s.id === d.querySelector('#cmA').value), B = fits.find((s) => s.id === d.querySelector('#cmB').value);
        try {
          if (A === B) throw new Error('Choose two different fits');
          const a = A.fitResult, b = B.fitResult, c = FX().compareModels(a, b), nested = a.k !== b.k;
          App.statReport('Compare Models', [
            { title: 'Fit statistics', head: ['Model', 'Function', 'Parameters', 'N', 'RSS', 'Reduced χ²', 'R²', 'AIC', 'AICc', 'BIC', 'Akaike weight'],
              rows: [['A', a.label, a.k, a.n, N(a.rss), N(a.chiSq), N(a.r2), N(c.aicA, 5), N(c.aiccA, 5), N(c.bicA, 5), N(c.weightA, 4)], ['B', b.label, b.k, b.n, N(b.rss), N(b.chiSq), N(b.r2), N(c.aicB, 5), N(c.aiccB, 5), N(c.bicB, 5), N(c.weightB, 4)]] },
            { title: 'F-test (valid when the simpler model is nested in the other)', head: ['F', 'DF1', 'DF2', 'Prob>F'], rows: [[nested ? N(c.F, 5) : '—', nested ? c.df1 : '—', nested ? c.df2 : '—', nested ? P(c.p) : '—']] }],
          { conclusion: `By AICc, model ${c.better} (${(c.better === 'A' ? a : b).label}) is more likely to be correct (Akaike weight ${N(c.better === 'A' ? c.weightA : c.weightB, 3)}).` + (nested ? ` The F-test ${c.p < 0.05 ? 'favours' : 'does not favour'} the model with more parameters at the 0.05 level.` : '') });
        } catch (e) { App.toast(e.message, true); return false; }
      } });
  };
  App.findXYDialog = function () {
    const gr = App.activeGraph(), fits = fitsOf(gr).filter((s) => s.fitResult.spec);
    if (!fits.length) return App.toast('Fit a curve on the active graph first', true);
    App.dialog({ title: 'Find X/Y from Fit', width: 460,
      html: fld('Fit curve', `<select id="fyF">${opts(fits.map((s) => [s.id, s.name]))}</select>`) + fld('Find Y at X =', '<input id="fyX" style="width:220px" placeholder="e.g. 1, 2.5, 4">') + fld('Find X at Y =', '<input id="fyY" style="width:220px" placeholder="e.g. 0.5">'),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const s = fits.find((x) => x.id === d.querySelector('#fyF').value), pred = FX().predictor(s.fitResult.spec), [a, b] = s.fitResult.xRange || [Math.min(...s.fitData.x), Math.max(...s.fitData.x)];
        const list = (id) => d.querySelector(id).value.split(/[,;\s]+/).filter(Boolean).map(Number).filter(fin);
        const xs = list('#fyX'), ys = list('#fyY'), secs = [];
        if (xs.length) secs.push({ title: 'Y from X', head: ['X', 'Y'], rows: xs.map((x) => [N(x), N(pred(x))]) });
        if (ys.length) secs.push({ title: `X from Y (searched over ${N(a)} … ${N(b)})`, head: ['Y', 'X'], rows: ys.flatMap((y) => { const r = FX().findX(pred, y, a, b); return r.length ? r.map((x) => [N(y), N(x)]) : [[N(y), 'not reached']]; }) });
        if (!secs.length) { App.toast('Enter X or Y values', true); return false; }
        App.statReport('Find X/Y — ' + s.name, secs);
      } });
  };

  /* ---------- menus (picked up by app.js) ---------- */
  const guard = (fn) => () => { try { fn(); } catch (e) { App.toast(e.message, true); } };
  const open = (model, cat) => guard(() => App.fitDialog({ model, cat }));
  App.fitMenuItems = () => ['-',
    { label: 'Linear Fit (dialog)…', cmd: open('line') },
    { label: 'Polynomial Fit…', cmd: open('poly2') },
    { label: 'Exponential Fit…', cmd: open('ExpDec1') },
    { label: 'Sigmoidal Fit…', cmd: open('Boltzmann') },
    { label: 'Single Peak Fit…', cmd: open('GaussAmp') },
    { label: 'Multiple Peak Fit…', cmd: guard(App.multiPeakDialog) }, '-',
    { label: 'Nonlinear Surface Fit…', cmd: guard(App.surfaceFitDialog) },
    { label: 'Multiple Linear Regression…', cmd: guard(App.mlrDialog) }, '-',
    { label: 'Compare Models…', cmd: guard(App.compareModelsDialog) },
    { label: 'Find X/Y from Fit…', cmd: guard(App.findXYDialog) },
    { label: 'Fitting Function Builder…', cmd: guard(() => App.fitFunctionDialog()) }];
  App.peakMenuItems = () => [{ label: 'Multiple Peak Fit…', cmd: guard(App.multiPeakDialog) }, { label: 'Baseline Subtraction…', cmd: guard(App.baselineDialog) }];
})();
