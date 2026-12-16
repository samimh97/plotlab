/* PlotLab — data exploration tools and gadgets (owner: Claude)
   Tools: Screen Reader, Vertical Cursor, Data Highlighter, Draw Data, Remove Bad Data Points, Mask Points (box), Data Info window,
   zoom in/out, rescale X/Y.  Gadgets (live regions of interest, recalculated when dragged): Statistics, Integrate, Quick Fit,
   Quick Peaks, Intersect, Rise Time, FFT, Differentiate, Interpolate (value at X), Cluster (2D box). */
(function () {
  'use strict';
  const App = window.App;
  const fin = Number.isFinite;
  const fmt = (v) => (fin(v) ? +v.toPrecision(6) + '' : '—');
  const axN = (k) => (k ? String(k * 10) : '');
  const svg = (p) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke-linecap="round">${p}</svg>`;
  const ICONS = {
    screen: svg('<circle cx="8" cy="8" r="4.5" stroke="#333"/><path d="M8 1v4M8 11v4M1 8h4M11 8h4" stroke="#c00"/>'),
    cursor: svg('<path d="M8 1v14" stroke="#c00" stroke-width="1.5"/><path d="M1 12l4-5 3 2 3-6 4 4" stroke="#1f77b4"/>'),
    roi: svg('<rect x="4" y="2" width="8" height="12" fill="#cfe3ff" stroke="#3a6ea5" stroke-dasharray="2 1"/><path d="M1 11l3-3 4 2 4-6 3 3" stroke="#333"/>'),
    highlight: svg('<circle cx="8" cy="8" r="5" fill="#ffe066" stroke="#b58900"/><circle cx="8" cy="8" r="1.8" fill="#333"/>'),
    drawdata: svg('<path d="M2 13l3-4 3 2 5-7" stroke="#1f77b4"/><circle cx="2" cy="13" r="1.5" fill="#1f77b4"/><circle cx="13" cy="4" r="1.5" fill="#1f77b4"/><path d="M11 13h4M13 11v4" stroke="#1a7f37" stroke-width="1.4"/>'),
    remove: svg('<rect x="2" y="2" width="12" height="12" stroke="#c00" stroke-dasharray="2 1"/><path d="M5 5l6 6M11 5l-6 6" stroke="#c00" stroke-width="1.6"/>'),
    maskbox: svg('<rect x="2" y="2" width="12" height="12" stroke="#d33" stroke-dasharray="2 1"/><circle cx="6" cy="9" r="1.6" fill="#d33"/><circle cx="10" cy="6" r="1.6" fill="#d33"/>')
  };
  Object.assign(App.ICONS, ICONS);

  /* ---------- coordinate helpers ---------- */
  const elOf = (gr) => document.getElementById('plot-' + gr.id);
  function axesAt(el, k) {
    const fl = el && el._fullLayout; if (!fl) return null;
    const xa = fl['xaxis' + axN(k)], ya = fl['yaxis' + axN(k)];
    return xa && ya ? { xa, ya } : null;
  }
  function toData(el, k, ev) {
    const a = axesAt(el, k); if (!a) return null;
    const r = el.getBoundingClientRect(), px = ev.clientX - r.left - a.xa._offset, py = ev.clientY - r.top - a.ya._offset;
    if (px < 0 || py < 0 || px > a.xa._length || py > a.ya._length) return null;
    return { x: a.xa.p2d(px), y: a.ya.p2d(py), px, py, a };
  }
  const layerOf = (gr) => gr.activeLayer || 0;
  const plotsIn = (gr, k) => gr.series.filter((s) => (s.layer || 0) === k && !s.fitOf && App.colById(s.y));

  /* ---------- floating info box ---------- */
  let box;
  function info(html, ev) {
    if (!box) { box = document.createElement('div'); box.id = 'xp-info'; box.style.cssText = 'position:fixed;z-index:9000;background:#ffffe8;border:1px solid #888;font:11px Arial;padding:4px 6px;box-shadow:2px 2px 4px rgba(0,0,0,.25);pointer-events:none;white-space:nowrap'; document.body.appendChild(box); }
    if (!html) { box.style.display = 'none'; return; }
    box.innerHTML = html; box.style.display = 'block';
    if (ev) { box.style.left = (ev.clientX + 14) + 'px'; box.style.top = (ev.clientY + 14) + 'px'; }
  }
  App.xpInfo = info;

  /* ---------- the tools ---------- */
  const TOOLS = { screen: 'Screen Reader — click to read X/Y coordinates', cursor: 'Vertical Cursor — read every curve at one X',
    roi: 'Region of Interest — drag a box to select data (then use Gadgets)', highlight: 'Data Highlighter — click a point to show its worksheet row',
    drawdata: 'Draw Data — click to add points (double-click to finish)', remove: 'Remove Bad Data Points — drag a box to delete the data', maskbox: 'Mask Points — drag a box to mask data' };
  App.EXPLORE_TOOLS = TOOLS;
  const BOXTOOLS = ['roi', 'remove', 'maskbox'];

  App.layoutHooks.push((layout, gr, traces) => {
    if (BOXTOOLS.includes(App.tool)) layout.dragmode = 'select';
    if (['screen', 'cursor', 'highlight', 'drawdata'].includes(App.tool)) layout.dragmode = false;
    if (['highlight', 'remove', 'maskbox'].includes(App.tool)) layout.hovermode = 'closest';
    setTimeout(() => attach(gr.id));
  });

  function attach(id) {
    const el = document.getElementById('plot-' + id);
    if (!el || el._xp || !el.on) return;
    el._xp = true;
    const gr = () => App.graph(id);
    el.addEventListener('click', (ev) => {
      const g = gr(); if (!g) return;
      if (App.tool === 'screen') {
        const p = toData(el, layerOf(g), ev); if (!p) return;
        const txt = `X = ${fmt(p.x)}<br>Y = ${fmt(p.y)}`;
        info('<b>Screen Reader</b><br>' + txt, ev);
        App.status(`Screen Reader: X = ${fmt(p.x)}, Y = ${fmt(p.y)}`);
        App.lastRead = { x: p.x, y: p.y };
      } else if (App.tool === 'drawdata') {
        const p = toData(el, layerOf(g), ev); if (!p) return;
        drawPoint(g, p.x, p.y);
      }
    }, true);
    el.addEventListener('dblclick', () => { if (App.tool === 'drawdata') { App.setTool('pointer'); App.status('Draw Data finished'); } }, true);
    el.addEventListener('mousemove', (ev) => { if (App.tool === 'cursor') cursorMove(el, gr(), ev); else if (App.dataInfoOn && App.tool !== 'screen') {} }, true);
    el.addEventListener('mouseleave', () => { if (App.tool === 'cursor') { info(''); cursorLine(el, null); } });
    el.on('plotly_click', (ev) => { if (App.tool === 'highlight' && ev.points && ev.points[0]) highlight(gr(), ev.points[0]); });
    el.on('plotly_hover', (ev) => { if (App.dataInfoOn && ev.points && ev.points[0]) dataInfo(gr(), ev.points[0]); });
    el.on('plotly_selected', (ev) => {
      const g = gr(); if (!g || !ev) return;
      const rng = ev.range ? Object.entries(ev.range) : [];
      const xr = (rng.find(([k]) => k[0] === 'x') || [])[1], yr = (rng.find(([k]) => k[0] === 'y') || [])[1];
      if (App.tool === 'roi' && xr) { App.lastROI = { gid: g.id, layer: layerOf(g), x0: Math.min(...xr), x1: Math.max(...xr), y0: yr ? Math.min(...yr) : null, y1: yr ? Math.max(...yr) : null }; App.status(`ROI: X ${fmt(App.lastROI.x0)} … ${fmt(App.lastROI.x1)} — choose a gadget from the Gadgets menu`); }
      if ((App.tool === 'remove' || App.tool === 'maskbox') && ev.points) boxEdit(g, ev.points, App.tool);
    });
    el.on('plotly_relayout', (ev) => {
      const g = gr(); if (!g) return;
      let moved = false;
      Object.keys(ev).forEach((k) => {
        const m = k.match(/^shapes\[(\d+)\]\.(x0|x1|y0|y1)$/); if (!m) return;
        const sh = el.layout.shapes[+m[1]]; if (!sh || !sh._gadgetId) return;
        const gd = (g.g.gadgets || []).find((o) => o.id === sh._gadgetId); if (!gd) return;
        gd[m[2]] = ev[k]; moved = true;
      });
      if (moved) setTimeout(() => App.changed('graph', g.id));
    });
  }

  /* vertical cursor: a DOM line + every curve's interpolated value */
  function cursorLine(el, px) {
    let ln = el.querySelector('.xp-vline');
    if (px == null) { if (ln) ln.remove(); return; }
    if (!ln) { ln = document.createElement('div'); ln.className = 'xp-vline'; ln.style.cssText = 'position:absolute;top:0;bottom:0;width:0;border-left:1px dashed #c00;pointer-events:none;z-index:5'; el.style.position = el.style.position || 'relative'; el.appendChild(ln); }
    ln.style.left = px + 'px';
  }
  const interp = (xs, ys, x) => {
    let best = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i], b = xs[i + 1];
      if (fin(a) && fin(b) && ((a <= x && x <= b) || (b <= x && x <= a)) && fin(ys[i]) && fin(ys[i + 1])) { best = a === b ? ys[i] : ys[i] + (ys[i + 1] - ys[i]) * (x - a) / (b - a); break; }
    }
    return best;
  };
  App.interpAt = interp;
  function cursorMove(el, gr, ev) {
    if (!gr) return;
    const k = layerOf(gr), p = toData(el, k, ev);
    if (!p) { info(''); cursorLine(el, null); return; }
    cursorLine(el, p.a.xa._offset + p.px);
    const rows = plotsIn(gr, k).map((s) => { const d = App.seriesData(s, gr); return d && !d.categorical ? `<tr><td style="color:${s.color}">■</td><td>${App.esc(App.colLabel(s.y))}</td><td align="right">${fmt(interp(d.x, d.y, p.x))}</td></tr>` : ''; }).join('');
    info(`<b>X = ${fmt(p.x)}</b><table style="border-collapse:collapse">${rows}</table>`, ev);
  }

  /* data highlighter / data info */
  function pointRow(gr, pt) {
    const sid = App.traceSeriesId(gr.id, pt.curveNumber);
    const s = gr.series.find((x) => x.id === sid);
    if (!s) return null;
    const d = App.seriesData(s, gr); if (!d) return null;
    return { s, row: d.rowIdx[pt.pointNumber], d };
  }
  function rowTable(s, row) {
    const c = App.colById(s.y); const book = App.state.books.find((b) => b.columns.includes(c));
    if (!book) return '';
    return book.columns.map((col) => `<tr><td>${App.esc(col.longName || col.name)}</td><td align="right">${App.esc(String(col.cells[row] ?? ''))}</td></tr>`).join('');
  }
  function dataInfo(gr, pt) {
    const r = pointRow(gr, pt); if (!r) return;
    const panel = infoPanel(); panel.querySelector('.xp-body').innerHTML = `<div><b>${App.esc(App.colLabel(r.s.y))}</b> — row ${r.row + 1}</div><table>${rowTable(r.s, r.row)}</table>`;
  }
  function highlight(gr, pt) {
    const r = pointRow(gr, pt); if (!r) return;
    const c = App.colById(r.s.y); const book = App.state.books.find((b) => b.columns.includes(c));
    if (book && App.grids[book.id] && App.grids[book.id].selectRows) { App.Win.open(book.id); App.grids[book.id].selectRows([r.row]); }
    App.status(`Data Highlighter: ${App.colLabel(r.s.y)} row ${r.row + 1}: X = ${fmt(pt.x)}, Y = ${fmt(pt.y)}`);
    App.xpHighlight = { gid: gr.id, sid: r.s.id, row: r.row };
    App.renderGraph(gr.id);
  }
  App.layoutHooks.push((layout, gr, traces) => {
    const h = App.xpHighlight; if (!h || h.gid !== gr.id) return;
    const s = gr.series.find((x) => x.id === h.sid); if (!s) return;
    const d = App.seriesData(s, gr); const i = d ? d.rowIdx.indexOf(h.row) : -1; if (i < 0) return;
    const k = s.layer || 0;
    traces.push({ type: 'scatter', mode: 'markers', x: [d.x[i]], y: [d.y[i]], xaxis: 'x' + axN(k), yaxis: s.yaxis && s.yaxis !== 'y' && !k ? s.yaxis : 'y' + axN(k), showlegend: false, hoverinfo: 'skip',
      marker: { size: 16, color: 'rgba(255,224,102,0.6)', line: { color: '#b58900', width: 2 } } });
  });
  function infoPanel() {
    let p = document.getElementById('xp-datainfo');
    if (!p) {
      p = document.createElement('div'); p.id = 'xp-datainfo';
      p.style.cssText = 'position:fixed;right:12px;top:120px;width:230px;max-height:60vh;overflow:auto;z-index:8000;background:#fff;border:1px solid #7a8ba3;box-shadow:2px 2px 6px rgba(0,0,0,.25);font:11px Arial';
      p.innerHTML = '<div style="background:#dfe7f3;padding:3px 6px;font-weight:bold;display:flex;justify-content:space-between">Data Info<span class="xp-x" style="cursor:pointer">✕</span></div><div class="xp-body" style="padding:4px 6px">Hover over a data point.</div>';
      p.querySelector('.xp-x').onclick = () => App.toggleDataInfo(false);
      document.body.appendChild(p);
    }
    return p;
  }
  App.toggleDataInfo = (on) => { App.dataInfoOn = on ?? !App.dataInfoOn; if (App.dataInfoOn) infoPanel().style.display = 'block'; else { const p = document.getElementById('xp-datainfo'); if (p) p.style.display = 'none'; } };

  /* remove bad data / mask with a box */
  function boxEdit(gr, points, tool) {
    const byCol = new Map();
    points.forEach((pt) => { const r = pointRow(gr, pt); if (!r || r.row == null) return; const c = App.colById(r.s.y); if (!byCol.has(c)) byCol.set(c, new Set()); byCol.get(c).add(r.row); });
    if (!byCol.size) return;
    let n = 0;
    byCol.forEach((rows, c) => {
      if (tool === 'remove') rows.forEach((r) => { c.cells[r] = ''; n++; });
      else { c.mask = [...new Set([...(c.mask || []), ...rows])].sort((a, b) => a - b); n += rows.size; }
    });
    const book = App.state.books.find((b) => b.columns.includes([...byCol.keys()][0]));
    if (book) App.changed('book', book.id);
    App.changed('graph', gr.id);
    App.status(tool === 'remove' ? `Removed ${n} data point(s) (Ctrl+Z to undo)` : `Masked ${n} data point(s)`);
  }

  /* draw data: clicks go into a "DrawData" workbook plotted as line + symbol */
  function drawPoint(gr, x, y) {
    let s = gr.series.find((q) => q._drawData && q.id === App.drawDataSid);
    if (!s) {
      const b = App.makeBook(App.nextName('DrawData'), 2, 0); b.columns[0].longName = 'X'; b.columns[1].longName = 'Y';
      App.state.books.push(b); App.changed('items');
      s = App.newSeries(gr, 'linesymbol', b.columns[1].id); s.x = b.columns[0].id; s._drawData = true; s.layer = layerOf(gr);
      gr.series.push(s); App.drawDataSid = s.id;
    }
    const cx = App.colById(s.x), cy = App.colById(s.y);
    cx.cells.push(String(+x.toPrecision(8))); cy.cells.push(String(+y.toPrecision(8)));
    const book = App.state.books.find((b) => b.columns.includes(cy));
    if (book) App.changed('book', book.id);
    App.changed('graph', gr.id);
    App.status(`Draw Data: point ${cy.cells.length} at (${fmt(x)}, ${fmt(y)}) — double-click to finish`);
  }
  const _setTool = App.setTool;
  App.setTool = function (t) { if (t !== 'drawdata') App.drawDataSid = null; info(''); document.querySelectorAll('.xp-vline').forEach((x) => x.remove()); return _setTool(t); };

  /* zoom / rescale */
  App.zoomGraph = function (factor, which) {
    const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first');
    const el = elOf(gr), a = axesAt(el, layerOf(gr)); if (!a) return;
    const k = layerOf(gr), L = App.layerAxTarget(gr, k);
    const zoom = (ax, lo, hi) => { const r = ax.range.map((v) => (ax.type === 'log' ? Math.pow(10, v) : v)); const isLog = ax.type === 'log';
      const c = isLog ? Math.sqrt(r[0] * r[1]) : (r[0] + r[1]) / 2; const h = isLog ? Math.pow(r[1] / r[0], 0.5 / factor) : (r[1] - r[0]) / 2 / factor;
      L[lo] = +(isLog ? c / h : c - h).toPrecision(6); L[hi] = +(isLog ? c * h : c + h).toPrecision(6); };
    if (which !== 'y') zoom(a.xa, 'xMin', 'xMax');
    if (which !== 'x') zoom(a.ya, 'yMin', 'yMax');
    App.changed('graph', gr.id);
  };
  App.rescaleAxis = function (which) {
    const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first');
    const k = layerOf(gr), L = App.layerAxTarget(gr, k);
    if (which !== 'y') { L.xMin = ''; L.xMax = ''; }
    if (which !== 'x') { L.yMin = ''; L.yMax = ''; }
    App.changed('graph', gr.id);
  };

  /* ====================================================================== */
  /* Gadgets                                                                */
  /* ====================================================================== */
  const GADGETS = { stats: 'Statistics', integrate: 'Integrate', quickfit: 'Quick Fit', peaks: 'Quick Peaks', intersect: 'Intersect', rise: 'Rise Time',
    fft: 'FFT', diff: 'Differentiate', interp: 'Interpolate (value at X)', cluster: 'Cluster (2D box)' };
  App.GADGETS = GADGETS;
  const median = (v) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  function inROI(d, gd) {
    const X = [], Y = [];
    d.x.forEach((x, i) => { const y = d.y[i]; if (fin(x) && fin(y) && x >= gd.x0 && x <= gd.x1 && (gd.kind !== 'cluster' || (y >= gd.y0 && y <= gd.y1))) { X.push(x); Y.push(y); } });
    const o = X.map((_, i) => i).sort((a, b) => X[a] - X[b]);
    return { x: o.map((i) => X[i]), y: o.map((i) => Y[i]) };
  }
  const trapz = (x, y) => { let a = 0, abs = 0; for (let i = 1; i < x.length; i++) { const h = x[i] - x[i - 1], m = (y[i] + y[i - 1]) / 2; a += h * m; abs += h * (Math.abs(y[i]) + Math.abs(y[i - 1])) / 2; } return { a, abs }; };
  function dft(y, dt) {
    const n = Math.min(y.length, 4096), m = y.slice(0, n).reduce((a, b) => a + b, 0) / n, half = Math.floor(n / 2);
    const f = [], amp = [];
    for (let k = 1; k <= half; k++) { let re = 0, im = 0; for (let t = 0; t < n; t++) { const ph = -2 * Math.PI * k * t / n; re += (y[t] - m) * Math.cos(ph); im += (y[t] - m) * Math.sin(ph); } f.push(k / (n * dt)); amp.push(2 * Math.hypot(re, im) / n); }
    return { f, amp };
  }
  const crossings = (x, y, level) => { const out = []; for (let i = 1; i < x.length; i++) { const a = y[i - 1] - level, b = y[i] - level; if (a === 0) out.push(x[i - 1]); else if (a * b < 0) out.push(x[i - 1] + (x[i] - x[i - 1]) * a / (a - b)); } return out; };
  function segIntersect(a, b) {
    const out = [];
    for (let i = 1; i < a.x.length; i++) for (let j = 1; j < b.x.length; j++) {
      const x1 = a.x[i - 1], y1 = a.y[i - 1], x2 = a.x[i], y2 = a.y[i], x3 = b.x[j - 1], y3 = b.y[j - 1], x4 = b.x[j], y4 = b.y[j];
      if (Math.max(x1, x2) < Math.min(x3, x4) || Math.max(x3, x4) < Math.min(x1, x2)) continue;
      const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (!den) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den, u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push({ x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) });
    }
    return out;
  }

  /** Compute one gadget: returns { lines: [[label, value]], traces: [] } */
  function compute(gr, gd) {
    const s = gr.series.find((q) => q.id === gd.sid) || plotsIn(gr, gd.layer || 0)[0];
    if (!s) return { lines: [['', 'no data plot']], traces: [] };
    const d = App.seriesData(s, gr); if (!d || d.categorical) return { lines: [['', 'needs numeric X']], traces: [] };
    const r = inROI(d, gd), n = r.x.length, k = gd.layer || 0;
    const xa = 'x' + axN(k), ya = (!k && s.yaxis && s.yaxis !== 'y') ? s.yaxis : 'y' + axN(k);
    const line = (x, y, color, dash, name, extra) => Object.assign({ type: 'scatter', mode: 'lines', x, y, xaxis: xa, yaxis: ya, showlegend: false, name: name || '', line: { color: color || '#d62728', width: 2, dash: dash || 'solid' }, hoverinfo: 'x+y' }, extra || {});
    const pts = (x, y, color, extra) => Object.assign({ type: 'scatter', mode: 'markers', x, y, xaxis: xa, yaxis: ya, showlegend: false, marker: { color: color || '#d62728', size: 10, symbol: 'x-thin', line: { width: 2, color: color || '#d62728' } } }, extra || {});
    const L = [['Data', App.colLabel(s.y)], ['Points', n]];
    const T = [];
    if (n < (gd.kind === 'interp' ? 2 : 1)) return { lines: L.concat([['', 'no points in the region']]), traces: T };
    const m = r.y.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(r.y.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
    switch (gd.kind) {
      case 'stats': L.push(['Mean', fmt(m)], ['SD', fmt(sd)], ['SE', fmt(sd / Math.sqrt(n))], ['Min', fmt(Math.min(...r.y))], ['Max', fmt(Math.max(...r.y))], ['Median', fmt(median(r.y))], ['Sum', fmt(m * n)], ['Range', fmt(Math.max(...r.y) - Math.min(...r.y))]);
        T.push(line([gd.x0, gd.x1], [m, m], '#1f3a93', 'dash')); break;
      case 'integrate': {
        const base = gd.baseline === 'line' ? (x) => r.y[0] + (r.y[n - 1] - r.y[0]) * (x - r.x[0]) / ((r.x[n - 1] - r.x[0]) || 1) : () => 0;
        const yb = r.y.map((y, i) => y - base(r.x[i])), t = trapz(r.x, yb);
        const im = yb.reduce((bi, v, i) => (Math.abs(v) > Math.abs(yb[bi]) ? i : bi), 0);
        const hm = yb[im] / 2, cr = crossings(r.x, yb, hm);
        L.push(['Area', fmt(t.a)], ['Abs. area', fmt(t.abs)], ['Peak X', fmt(r.x[im])], ['Peak height', fmt(yb[im])], ['FWHM', cr.length >= 2 ? fmt(cr[cr.length - 1] - cr[0]) : '—'], ['Centroid', fmt(trapz(r.x, yb.map((v, i) => v * r.x[i])).a / t.a)]);
        T.push(line(r.x.concat(r.x.slice().reverse()), r.y.concat(r.x.slice().reverse().map(base)), 'rgba(0,0,0,0)', 'solid', 'area', { fill: 'toself', fillcolor: 'rgba(31,119,180,0.3)', hoverinfo: 'skip' }));
        break;
      }
      case 'quickfit': {
        const model = gd.model || 'linear';
        if (!window.PlotFit) { L.push(['', 'fitting module missing']); break; }
        try {
          const f = window.PlotFit.fit(model, r.x, r.y);
          L.push(['Model', (window.PlotFit.models[model] || {}).equation || model]);
          Object.keys(f.params).forEach((p) => L.push([p, fmt(f.params[p]) + (f.errors && fin(f.errors[p]) ? ' ± ' + fmt(f.errors[p]) : '')]));
          L.push(['R²', fmt(f.r2)]);
          const lo = gd.extend ? Math.min(...d.x) : r.x[0], hi = gd.extend ? Math.max(...d.x) : r.x[n - 1];
          const xs = [...Array(200).keys()].map((i) => lo + (hi - lo) * i / 199);
          T.push(line(xs, xs.map(f.predict), '#d62728', 'solid', 'Fit'));
        } catch (e) { L.push(['', 'fit failed: ' + e.message]); }
        break;
      }
      case 'peaks': {
        const thr = +(gd.threshold ?? 0.2), lo = Math.min(...r.y), hi = Math.max(...r.y), cut = lo + thr * (hi - lo), px = [], py = [];
        for (let i = 1; i + 1 < n; i++) if (r.y[i] >= r.y[i - 1] && r.y[i] > r.y[i + 1] && r.y[i] >= cut) { px.push(r.x[i]); py.push(r.y[i]); }
        L.push(['Peaks found', px.length]); px.slice(0, 8).forEach((x, i) => L.push(['Peak ' + (i + 1), 'X = ' + fmt(x) + ', Y = ' + fmt(py[i])]));
        T.push(pts(px, py, '#d62728', { mode: 'markers+text', text: px.map((x) => fmt(x)), textposition: 'top center', marker: { symbol: 'triangle-down', size: 9, color: '#d62728' } }));
        break;
      }
      case 'intersect': {
        const others = plotsIn(gr, k).filter((q) => q.id !== s.id), all = [];
        others.forEach((q) => { const dq = App.seriesData(q, gr); if (dq && !dq.categorical) segIntersect(r, inROI(dq, gd)).forEach((p) => all.push(Object.assign(p, { with: App.colLabel(q.y) }))); });
        L.push(['Intersections', all.length]); all.slice(0, 8).forEach((p, i) => L.push([(i + 1) + ' × ' + p.with, '(' + fmt(p.x) + ', ' + fmt(p.y) + ')']));
        T.push(pts(all.map((p) => p.x), all.map((p) => p.y), '#000'));
        break;
      }
      case 'rise': {
        const lo = Math.min(...r.y), hi = Math.max(...r.y), a = lo + (hi - lo) * +(gd.low ?? 0.1), b = lo + (hi - lo) * +(gd.high ?? 0.9);
        const ca = crossings(r.x, r.y, a)[0], cb = crossings(r.x, r.y, b)[0];
        L.push(['Low level', fmt(a)], ['High level', fmt(b)], ['t(low)', fmt(ca)], ['t(high)', fmt(cb)], ['Rise time', fmt(cb - ca)], ['Slew rate', fmt((b - a) / (cb - ca))]);
        T.push(line([gd.x0, gd.x1], [a, a], '#2ca02c', 'dot'), line([gd.x0, gd.x1], [b, b], '#2ca02c', 'dot'), pts([ca, cb], [a, b], '#2ca02c'));
        break;
      }
      case 'fft': {
        const dt = n > 1 ? (r.x[n - 1] - r.x[0]) / (n - 1) : 1, sp = dft(r.y, dt);
        const top = sp.amp.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]).slice(0, 3);
        L.push(['Δt', fmt(dt)], ['Nyquist', fmt(0.5 / dt)]); top.forEach(([v, i], j) => L.push(['Peak ' + (j + 1), 'f = ' + fmt(sp.f[i]) + ', amp = ' + fmt(v)]));
        gd._spectrum = sp;
        break;
      }
      case 'diff': {
        const dx = [], dy = [];
        for (let i = 1; i + 1 < n; i++) { dx.push(r.x[i]); dy.push((r.y[i + 1] - r.y[i - 1]) / (r.x[i + 1] - r.x[i - 1])); }
        const mi = dy.reduce((bi, v, i) => (Math.abs(v) > Math.abs(dy[bi]) ? i : bi), 0);
        L.push(['Mean slope', fmt((r.y[n - 1] - r.y[0]) / (r.x[n - 1] - r.x[0]))], ['Max |slope|', fmt(dy[mi])], ['at X', fmt(dx[mi])]);
        const ymin = Math.min(...r.y), ymax = Math.max(...r.y), dmin = Math.min(...dy), dmax = Math.max(...dy);
        T.push(line(dx, dy.map((v) => ymin + (ymax - ymin) * (v - dmin) / ((dmax - dmin) || 1)), '#9467bd', 'solid', 'dy/dx (scaled)'));
        break;
      }
      case 'interp': {
        const x = gd.at != null && gd.at !== '' ? +gd.at : (gd.x0 + gd.x1) / 2, y = interp(r.x, r.y, x);
        L.push(['At X', fmt(x)], ['Y (linear)', fmt(y)]);
        T.push(pts([x], [y], '#d62728', { marker: { size: 11, symbol: 'circle-open', line: { width: 2, color: '#d62728' } } }));
        break;
      }
      case 'cluster': {
        const mx = r.x.reduce((a, b) => a + b, 0) / n;
        L.push(['Mean X', fmt(mx)], ['Mean Y', fmt(m)], ['SD Y', fmt(sd)], ['Min Y', fmt(Math.min(...r.y))], ['Max Y', fmt(Math.max(...r.y))]);
        T.push(pts(r.x, r.y, '#ff7f0e', { marker: { size: 9, symbol: 'circle-open', line: { width: 1.5, color: '#ff7f0e' } } }));
        break;
      }
    }
    return { lines: L, traces: T, s, data: r };
  }
  App.computeGadget = compute;

  App.layoutHooks.push((layout, gr, traces) => {
    const list = gr.g.gadgets || []; if (!list.length) return;
    layout.shapes = layout.shapes || []; layout.annotations = layout.annotations || [];
    list.forEach((gd) => {
      const k = gd.layer || 0, xr = 'x' + axN(k), yr = gd.kind === 'cluster' ? 'y' + axN(k) : 'paper';
      const dom = App.layerDomain(gr, k);
      layout.shapes.push({ type: 'rect', xref: xr, yref: yr, x0: gd.x0, x1: gd.x1, y0: gd.kind === 'cluster' ? gd.y0 : dom.y[0], y1: gd.kind === 'cluster' ? gd.y1 : dom.y[1],
        fillcolor: gd.color || 'rgba(255,200,0,0.13)', line: { color: '#b58900', width: 1, dash: 'dash' }, layer: 'below', _gadgetId: gd.id, editable: true });
      const res = compute(gr, gd);
      res.traces.forEach((t) => traces.push(t));
      if (gd.showBox !== false) {
        const text = '<b>' + GADGETS[gd.kind] + '</b><br>' + res.lines.map(([a, b]) => (a ? a + ': ' : '') + App.esc(String(b))).join('<br>');
        layout.annotations.push({ xref: xr, yref: 'paper', x: gd.x0, y: dom.y[1], xanchor: 'left', yanchor: 'top', text, align: 'left', showarrow: false,
          bgcolor: 'rgba(255,255,240,0.92)', bordercolor: '#b58900', borderwidth: 1, borderpad: 3, font: { size: 10, family: 'Arial', color: '#222' } });
      }
    });
  });

  App.addGadget = function (kind, opts) {
    const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first');
    const k = layerOf(gr), el = elOf(gr), a = axesAt(el, k);
    const roi = App.lastROI && App.lastROI.gid === gr.id ? App.lastROI : null;
    let x0, x1, y0 = null, y1 = null;
    if (roi) ({ x0, x1, y0, y1 } = roi);
    else if (a) { const r = a.xa.range.map((v) => (a.xa.type === 'log' ? Math.pow(10, v) : v)); x0 = r[0] + (r[1] - r[0]) * 0.3; x1 = r[0] + (r[1] - r[0]) * 0.7; const q = a.ya.range; y0 = q[0] + (q[1] - q[0]) * 0.3; y1 = q[0] + (q[1] - q[0]) * 0.7; }
    else throw new Error('The graph is not drawn yet');
    const sid = (opts && opts.sid) || (plotsIn(gr, k)[0] || {}).id;
    const gd = Object.assign({ id: App.newId('gd'), kind, layer: k, sid, x0: +(+x0).toPrecision(8), x1: +(+x1).toPrecision(8), y0, y1 }, opts || {});
    gr.g.gadgets = (gr.g.gadgets || []).concat([gd]);
    App.lastROI = null;
    App.changed('graph', gr.id);
    App.status(`${GADGETS[kind]} gadget added — drag or resize the yellow region to recalculate`);
    return gd;
  };

  App.gadgetDialog = function (kind) {
    const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first');
    const k = layerOf(gr), plots = plotsIn(gr, k);
    if (!plots.length) throw new Error('This layer has no data plots');
    const opt = (l, v) => `<option value="${App.esc(v)}">${App.esc(l)}</option>`;
    const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
    let extra = '';
    if (kind === 'quickfit') extra = fld('Model', `<select id="gd-model">${Object.entries(window.PlotFit ? window.PlotFit.models : { linear: { label: 'Linear' } }).map(([id, m]) => opt(m.label, id)).join('')}</select>`) + fld('Extend fit to full X range', '<input type="checkbox" id="gd-extend">');
    if (kind === 'peaks') extra = fld('Threshold (fraction of height)', '<input id="gd-threshold" type="number" value="0.2" min="0" max="1" step="0.05">');
    if (kind === 'rise') extra = fld('Low level (fraction)', '<input id="gd-low" type="number" value="0.1" step="0.05">') + fld('High level (fraction)', '<input id="gd-high" type="number" value="0.9" step="0.05">');
    if (kind === 'integrate') extra = fld('Baseline', '<select id="gd-baseline"><option value="zero">Y = 0</option><option value="line">Straight line between end points</option></select>');
    if (kind === 'interp') extra = fld('At X (blank = middle of region)', '<input id="gd-at" type="number" step="any">');
    App.dialog({ title: GADGETS[kind] + ' Gadget', html: fld('Data plot', `<select id="gd-sid">${plots.map((s) => opt(App.colLabel(s.y), s.id)).join('')}</select>`) + extra +
      fld('Show results box', '<input type="checkbox" id="gd-box" checked>') +
      '<p class="hint">The gadget uses the region of interest you last dragged with the ROI tool, or the middle of the X range. Drag or resize the yellow region later to recalculate.</p>',
    buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }], onButton(v, dlg) {
      if (v !== 'ok') return;
      const q = (id) => dlg.querySelector('#gd-' + id);
      const o = { sid: q('sid').value, showBox: q('box').checked };
      ['model', 'threshold', 'low', 'high', 'baseline', 'at'].forEach((id) => { if (q(id)) o[id] = q(id).value; });
      if (q('extend')) o.extend = q('extend').checked;
      const gd = App.addGadget(kind, o);
      const res = compute(gr, gd);
      App.log(GADGETS[kind] + ' gadget — ' + gr.name, res.lines.map(([a, b]) => (a ? a + ': ' : '') + b).join('\n'));
      if (kind === 'fft' && gd._spectrum) fftGraph(gr, gd);
    } });
  };
  function fftGraph(gr, gd) {
    const sp = gd._spectrum, b = App.makeBook(App.nextName('FFTGadget'), 2, 0);
    b.columns[0].longName = 'Frequency'; b.columns[1].longName = 'Amplitude';
    b.columns[0].cells = sp.f.map((v) => String(+v.toPrecision(8))); b.columns[1].cells = sp.amp.map((v) => String(+v.toPrecision(8)));
    App.state.books.push(b); App.changed('items');
    const g2 = App.makeGraph(); const s = App.newSeries(g2, 'line', b.columns[1].id); s.x = b.columns[0].id; g2.series.push(s);
    App.state.graphs.push(g2); App.changed('items'); App.autoLabels(g2); App.changed('graph', g2.id); App.Win.open(g2.id);
  }
  App.removeGadgets = function () { const gr = App.activeGraph(); if (!gr) return; gr.g.gadgets = []; App.changed('graph', gr.id); };
  App.gadgetsToSheet = function () {
    const gr = App.activeGraph(); if (!gr || !(gr.g.gadgets || []).length) throw new Error('The active graph has no gadgets');
    const b = App.makeBook(App.nextName('GadgetResults'), 3, 0); ['Gadget', 'Quantity', 'Value'].forEach((n, i) => { b.columns[i].longName = n; b.columns[i].role = i ? 'Y' : 'Label'; });
    gr.g.gadgets.forEach((gd) => compute(gr, gd).lines.forEach(([a, v]) => { b.columns[0].cells.push(GADGETS[gd.kind]); b.columns[1].cells.push(a); b.columns[2].cells.push(String(v)); }));
    App.state.books.push(b); App.changed('items'); App.Win.open(b.id);
  };

  /* ---------- menus: picked up by app.js ---------- */
  const tool = (t) => () => App.setTool(t);
  App.extraMenus = function (act) {
    if (!act || act.kind !== 'graph') return [];
    return [{ label: 'Gadgets', items: Object.keys(GADGETS).map((k) => ({ label: GADGETS[k] + '…', cmd: () => App.gadgetDialog(k) })).concat(['-',
      { label: 'Region of Interest Tool', cmd: tool('roi') }, { label: 'Gadget Results to Worksheet', cmd: () => App.gadgetsToSheet() }, { label: 'Remove All Gadgets', cmd: () => App.removeGadgets() }]) },
    { label: 'Explore', items: [{ label: 'Screen Reader', cmd: tool('screen') }, { label: 'Data Reader', cmd: tool('reader') }, { label: 'Vertical Cursor', cmd: tool('cursor') },
      { label: 'Data Highlighter', cmd: tool('highlight') }, { label: 'Data Info Window', checked: () => !!App.dataInfoOn, cmd: () => App.toggleDataInfo() }, '-',
      { label: 'Draw Data', cmd: tool('drawdata') }, { label: 'Remove Bad Data Points (box)', cmd: tool('remove') }, { label: 'Mask Points (box)', cmd: tool('maskbox') }, '-',
      { label: 'Zoom In', key: 'Ctrl+Up', cmd: () => App.zoomGraph(2) }, { label: 'Zoom Out', key: 'Ctrl+Down', cmd: () => App.zoomGraph(0.5) },
      { label: 'Zoom In X only', cmd: () => App.zoomGraph(2, 'x') }, { label: 'Zoom In Y only', cmd: () => App.zoomGraph(2, 'y') },
      { label: 'Rescale X', cmd: () => App.rescaleAxis('x') }, { label: 'Rescale Y', cmd: () => App.rescaleAxis('y') }, { label: 'Rescale XY', cmd: () => App.rescaleAxis() }] }];
  };

  /* toolbar buttons appended after the built-in tools */
  App.on('ready', () => {
    const bar = document.getElementById('toolsbar'); if (!bar) return;
    bar.insertAdjacentHTML('beforeend', '<span class="tsep"></span>');
    Object.keys(TOOLS).forEach((t) => {
      const b = document.createElement('button'); b.className = 'tb'; b.title = TOOLS[t]; b.dataset.id = t; b.innerHTML = ICONS[t];
      b.addEventListener('click', () => App.setTool(t)); bar.appendChild(b);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !App.activeGraph || !App.activeGraph()) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); App.zoomGraph(2); } else if (e.key === 'ArrowDown') { e.preventDefault(); App.zoomGraph(0.5); }
  });
})();
