/* PlotLab — more graph types (owner: Claude): doughnut, sunburst, treemap, icicle, Sankey/alluvial, parallel coordinates,
   parallel sets, scatter matrix, Smith chart, split violin, ridgeline, strip/beeswarm, Bland-Altman, Q-Q plot, fill area between
   two curves, floating column, Gantt, 3D bars, vector XYAM / XYXY, function plots */
(function () {
  'use strict';
  const App = window.App;
  const T = App.TRACE_TYPES;
  const at = (id, rows) => { const v = App.num(id); return rows.map((i) => v[i]); };
  const txt = (id) => { const c = App.colById(id); return c ? c.cells.map((v) => (v == null ? '' : String(v))) : []; };
  const pal = (i) => App.PALETTE[i % App.PALETTE.length];
  const fin = Number.isFinite;
  const allRows = (s, n) => (s.rows && s.rows.length ? s.rows.filter((r) => r < n) : [...Array(n).keys()]);
  const nRows = (ids) => Math.max(0, ...ids.map((id) => (App.colById(id) || { cells: [] }).cells.length));

  const LABELS = { sunburst: 'Sunburst', treemap: 'Treemap', icicle: 'Icicle', sankey: 'Sankey / Alluvial', parcoords: 'Parallel Coordinates',
    parcats: 'Parallel Sets', splom: 'Scatter Matrix', smith: 'Smith Chart', splitviolin: 'Split Violin', ridgeline: 'Ridgeline',
    strip: 'Strip / Beeswarm', bland: 'Bland-Altman', qq: 'Q-Q Plot (normal)', fillbetween: 'Fill Area Between Curves', floatbar: 'Floating Column',
    gantt: 'Gantt Chart', bar3d: '3D Bars', vectorAM: 'Vector XYAM', vectorXY: 'Vector XYXY' };
  Object.assign(App.SPECIAL_LABELS, LABELS);
  Object.keys(LABELS).forEach((k) => { if (!App.PLOT_TYPES.some(([t]) => t === k)) App.PLOT_TYPES.push([k, LABELS[k]]); });
  App.NONCART_EXTRA = (App.NONCART_EXTRA || []).concat(['parcoords', 'parcats', 'splom', 'scattersmith', 'icicle']);

  /* ---- maths helpers ---- */
  function normInv(p) {                       // Acklam's rational approximation
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628274631];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const dd = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const q = Math.min(p, 1 - p);
    let x;
    if (q < 0.02425) { const r = Math.sqrt(-2 * Math.log(q)); x = (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((dd[0] * r + dd[1]) * r + dd[2]) * r + dd[3]) * r + 1); if (p > 0.5) x = -x; } else {
      const r = p - 0.5, r2 = r * r;
      x = (((((a[0] * r2 + a[1]) * r2 + a[2]) * r2 + a[3]) * r2 + a[4]) * r2 + a[5]) * r / (((((b[0] * r2 + b[1]) * r2 + b[2]) * r2 + b[3]) * r2 + b[4]) * r2 + 1);
    }
    return x;
  }
  App.normInv = normInv;
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const sd = (v) => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); };
  function kde(v, n, bw) {
    const lo = Math.min(...v), hi = Math.max(...v);
    const h = bw || 1.06 * (sd(v) || 1) * v.length ** -0.2;
    const xs = [...Array(n).keys()].map((i) => lo - 3 * h + (hi - lo + 6 * h) * i / (n - 1));
    const k = 1 / (v.length * h * Math.sqrt(2 * Math.PI));
    return { x: xs, y: xs.map((x) => k * v.reduce((a, b) => a + Math.exp(-0.5 * ((x - b) / h) ** 2), 0)) };
  }
  App.kde = kde;

  /* ---- hierarchy charts: levels = text columns, value = numeric column (or count) ---- */
  function hierarchy(s) {
    const lv = (s.levels || []).map(txt), n = nRows(s.levels || []);
    const vals = s.valueCol ? App.num(s.valueCol) : null;
    const nodes = new Map();
    allRows(s, n).forEach((r) => {
      const path = lv.map((c) => (c[r] || '').trim()).filter(Boolean);
      const v = vals ? vals[r] : 1;
      if (!path.length || !fin(v)) return;
      path.forEach((p, k) => {
        const id = path.slice(0, k + 1).join(' / ');
        if (!nodes.has(id)) nodes.set(id, { id, label: p, parent: k ? path.slice(0, k).join(' / ') : '', value: 0 });
        if (k === path.length - 1) nodes.get(id).value += v;
      });
    });
    const list = [...nodes.values()];
    return { ids: list.map((o) => o.id), labels: list.map((o) => o.label), parents: list.map((o) => o.parent), values: list.map((o) => o.value) };
  }
  const hier = (type) => ({ s, base }) => {
    const h = hierarchy(s); if (!h.ids.length) return null;
    return Object.assign(base, { type, branchvalues: 'remainder', ids: h.ids, labels: h.labels, parents: h.parents, values: h.values,
      textinfo: s.hierText || 'label+percent root', marker: { colorscale: s.colorByValue ? s.colormap || 'Viridis' : undefined, line: { color: '#fff', width: 1 } },
      maxdepth: s.maxDepth ? +s.maxDepth : undefined });
  };
  T.sunburst = hier('sunburst'); T.treemap = hier('treemap'); T.icicle = hier('icicle');

  /* ---- Sankey / alluvial: consecutive text columns are stages ---- */
  T.sankey = ({ s, base }) => {
    const lv = (s.levels || []).map(txt), n = nRows(s.levels || []);
    if (lv.length < 2) return null;
    const vals = s.valueCol ? App.num(s.valueCol) : null;
    const idx = new Map(), label = [], color = [];
    const node = (k, name) => { const key = k + '\u0001' + name; if (!idx.has(key)) { idx.set(key, label.length); label.push(name); color.push(pal(idx.size)); } return idx.get(key); };
    const links = new Map();
    allRows(s, n).forEach((r) => {
      const v = vals ? vals[r] : 1; if (!fin(v)) return;
      for (let k = 0; k + 1 < lv.length; k++) {
        const a = (lv[k][r] || '').trim(), b = (lv[k + 1][r] || '').trim(); if (!a || !b) continue;
        const key = node(k, a) + ',' + node(k + 1, b);
        links.set(key, (links.get(key) || 0) + v);
      }
    });
    const src = [], tgt = [], val = [];
    links.forEach((v, k) => { const [a, b] = k.split(',').map(Number); src.push(a); tgt.push(b); val.push(v); });
    return Object.assign(base, { type: 'sankey', arrangement: s.arrange || 'snap', orientation: s.orient || 'h',
      node: { label, color, pad: +(s.nodePad ?? 15), thickness: +(s.nodeWidth ?? 18), line: { color: '#333', width: 0.5 } },
      link: { source: src, target: tgt, value: val, color: src.map((a) => App.hexA ? App.hexA(color[a], 0.35) : 'rgba(120,120,120,0.35)') } });
  };

  /* ---- parallel coordinates, parallel sets, scatter matrix ---- */
  T.parcoords = ({ s, base }) => {
    const dims = s.dims || []; const n = nRows(dims); const rows = allRows(s, n);
    const cols = dims.map((id) => at(id, rows));
    const ok = rows.map((_, i) => cols.every((c) => fin(c[i])));
    const dimensions = dims.map((id, j) => ({ label: App.colLabel(id), values: cols[j].filter((_, i) => ok[i]) }));
    if (!dimensions.length || !dimensions[0].values.length) return null;
    const cidx = Math.min(dims.length - 1, +(s.colorDim ?? dims.length - 1));
    return { type: 'parcoords', name: base.name, dimensions, line: { color: dimensions[cidx].values, colorscale: s.colormap || 'Viridis', showscale: s.showScale !== false,
      colorbar: { title: { text: dimensions[cidx].label }, thickness: 14 } } };
  };
  T.parcats = ({ s, base }) => {
    const lv = s.levels || []; const n = nRows(lv); const rows = allRows(s, n);
    if (!lv.length) return null;
    const vals = s.valueCol ? App.num(s.valueCol) : null;
    const cols = lv.map(txt);
    const keep = rows.filter((r) => cols.every((c) => (c[r] || '').trim()));
    const first = cols[0], cats = [...new Set(keep.map((r) => first[r]))];
    return { type: 'parcats', name: base.name, dimensions: lv.map((id, j) => ({ label: App.colLabel(id), values: keep.map((r) => cols[j][r]) })),
      counts: vals ? keep.map((r) => (fin(vals[r]) ? vals[r] : 0)) : 1, hoveron: 'color', arrangement: 'freeform',
      line: { color: keep.map((r) => cats.indexOf(first[r])), colorscale: cats.map((_, i) => [cats.length > 1 ? i / (cats.length - 1) : 0, pal(i + 1)]).concat(cats.length === 1 ? [[1, pal(1)]] : []), shape: s.curved ? 'hspline' : 'linear' } };
  };
  T.splom = ({ s, base }) => {
    const dims = s.dims || []; const n = nRows(dims); const rows = allRows(s, n);
    return { type: 'splom', name: base.name, dimensions: dims.map((id) => ({ label: App.colLabel(id), values: at(id, rows) })), showupperhalf: s.upperHalf !== false,
      diagonal: { visible: s.diagonal !== false }, marker: { color: s.color || pal(1), size: +(s.markerSize ?? 5), opacity: 0.8, line: { color: '#fff', width: 0.3 } } };
  };

  /* ---- Smith chart: X = real, Y = imaginary part of the normalized impedance ---- */
  T.smith = ({ s, base, d }) => Object.assign(base, { type: 'scattersmith', real: d.x, imag: d.y, mode: s.polarMode || 'lines+markers',
    line: { color: s.color, width: s.lineWidth ?? 1.5 }, marker: { color: s.color, size: s.markerSize ?? 6 } });

  /* ---- distributions ---- */
  T.splitviolin = ({ s, base, d, hexA, xaxis, yaxis }) => Object.assign(base, { type: 'violin', x0: s.group || 'Data', y: d.y, side: s.side || 'negative',
    line: { color: s.color }, fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.5), meanline: { visible: true }, points: false, box: { visible: !!s.showBox },
    scalegroup: 'split', xaxis, yaxis });
  T.strip = ({ s, base, d, xaxis, yaxis }) => Object.assign(base, { type: 'box', y: d.y, boxpoints: 'all', jitter: +(s.jitter ?? 0.6), pointpos: 0, fillcolor: 'rgba(0,0,0,0)',
    line: { width: s.showBox ? 1 : 0, color: s.color }, marker: { color: s.color, size: s.markerSize ?? 6, symbol: s.symbol, opacity: 0.85 }, hoveron: 'points', xaxis, yaxis });
  T.ridgeline = ({ s, gr, base, d, hexA, xaxis, yaxis }) => {
    const v = d.y.filter(fin); if (v.length < 2) return null;
    const k = kde(v, 200, s.bandwidth ? +s.bandwidth : 0);
    const peak = Math.max(...k.y) || 1, idx = s.ridgeIdx || 0, h = +(gr.g.ridgeOverlap ?? 1.4);
    const off = idx, yy = k.y.map((y) => off + h * y / peak);
    return [Object.assign({}, base, { type: 'scatter', mode: 'lines', x: k.x, y: k.x.map(() => off), line: { width: 0 }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis }),
      Object.assign(base, { type: 'scatter', mode: 'lines', x: k.x, y: yy, fill: 'tonexty', fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.6),
        line: { color: s.lineColor || '#222', width: s.lineWidth ?? 1 }, xaxis, yaxis, hovertemplate: '%{x}<extra>' + base.name + '</extra>' })];
  };
  T.qq = ({ s, base, d, xaxis, yaxis }) => {
    const v = d.y.filter(fin).sort((a, b) => a - b), n = v.length; if (n < 3) return null;
    const z = v.map((_, i) => normInv((i + 1 - 0.375) / (n + 0.25))), m = mean(v), sdev = sd(v);
    return [Object.assign(base, { type: 'scatter', mode: 'markers', x: z, y: v, marker: { color: s.color, size: s.markerSize ?? 7, symbol: s.symbol }, xaxis, yaxis }),
      { type: 'scatter', mode: 'lines', x: [z[0], z[n - 1]], y: [m + sdev * z[0], m + sdev * z[n - 1]], name: 'Reference line', line: { color: '#d62728', width: 1.5, dash: 'dash' }, xaxis, yaxis, showlegend: false }];
  };
  T.bland = ({ s, base, d, xaxis, yaxis }) => {
    const b = at(s.y2, d.rowIdx);
    const mm = [], df = [];
    d.y.forEach((a, i) => { if (fin(a) && fin(b[i])) { mm.push((a + b[i]) / 2); df.push(a - b[i]); } });
    if (mm.length < 2) return null;
    const md = mean(df), sdd = sd(df), lo = Math.min(...mm), hi = Math.max(...mm);
    const hl = (y, name, dash, color) => ({ type: 'scatter', mode: 'lines+text', x: [lo, hi], y: [y, y], name, line: { color, dash, width: 1.5 }, text: ['', name + ' = ' + y.toPrecision(4)],
      textposition: 'top left', textfont: { size: 11, color }, xaxis, yaxis, showlegend: false, hoverinfo: 'y+name' });
    return [Object.assign(base, { type: 'scatter', mode: 'markers', x: mm, y: df, marker: { color: s.color, size: s.markerSize ?? 7, symbol: s.symbol }, xaxis, yaxis }),
      hl(md, 'Mean', 'solid', '#1f3a93'), hl(md + 1.96 * sdd, '+1.96 SD', 'dash', '#d62728'), hl(md - 1.96 * sdd, '−1.96 SD', 'dash', '#d62728')];
  };

  /* ---- two-column bar/area types ---- */
  T.fillbetween = ({ s, base, d, hexA, xaxis, yaxis }) => {
    const b = at(s.y2, d.rowIdx);
    const lower = Object.assign({}, base, { type: 'scatter', mode: 'lines', x: d.x, y: b, line: { color: s.color2 || '#555', width: s.lineWidth ?? 1.5 }, name: App.colLabel(s.y2), xaxis, yaxis });
    if (!s.twoColor) return [lower, Object.assign(base, { type: 'scatter', mode: 'lines', x: d.x, y: d.y, fill: 'tonexty', fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.35), line: { color: s.color, width: s.lineWidth ?? 1.5 }, xaxis, yaxis })];
    const above = d.y.map((v, i) => Math.max(v, b[i])), below = d.y.map((v, i) => Math.min(v, b[i]));
    return [lower,
      { type: 'scatter', mode: 'lines', x: d.x, y: above, fill: 'tonexty', fillcolor: hexA(s.fillColor || '#2ca02c', s.fillAlpha ?? 0.45), line: { width: 0 }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
      { type: 'scatter', mode: 'lines', x: d.x, y: b, line: { width: 0 }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
      { type: 'scatter', mode: 'lines', x: d.x, y: below, fill: 'tonexty', fillcolor: hexA(s.fillColor2 || '#d62728', s.fillAlpha ?? 0.45), line: { width: 0 }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
      Object.assign(base, { type: 'scatter', mode: 'lines', x: d.x, y: d.y, line: { color: s.color, width: s.lineWidth ?? 1.5 }, xaxis, yaxis })];
  };
  T.floatbar = ({ s, base, d, hexA, xaxis, yaxis }) => {
    const b = at(s.y2, d.rowIdx);
    return Object.assign(base, { type: 'bar', x: d.x, base: d.y, y: d.y.map((v, i) => b[i] - v), marker: { color: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.8), line: { color: s.color, width: 1 } },
      customdata: b, hovertemplate: '%{x}: %{base} → %{customdata}<extra></extra>', xaxis, yaxis });
  };
  T.gantt = ({ s, base, d, hexA, xaxis, yaxis }) => {
    const b = at(s.y2, d.rowIdx), labs = s.labelCol ? txt(s.labelCol) : null;
    const task = d.rowIdx.map((r, i) => (labs ? labs[r] || 'Row ' + (r + 1) : 'Task ' + (i + 1)));
    return Object.assign(base, { type: 'bar', orientation: 'h', y: task, base: d.y, x: d.y.map((v, i) => b[i] - v),
      marker: { color: task.map((_, i) => hexA(s.byRowColor === false ? s.color : pal(i + 1), 0.85)), line: { color: '#333', width: 1 } },
      hovertemplate: '%{y}: %{base} → %{x}<extra></extra>', xaxis, yaxis });
  };

  /* ---- 3D bars ---- */
  T.bar3d = ({ s, base, d }) => {
    if (!s.z) return null;
    const z = at(s.z, d.rowIdx);
    const step = (v) => { const u = [...new Set(v)].sort((a, b) => a - b); let m = Infinity; for (let i = 1; i < u.length; i++) m = Math.min(m, u[i] - u[i - 1]); return fin(m) ? m : 1; };
    const wx = step(d.x) * +(s.barWidth ?? 0.7) / 2, wy = step(d.y) * +(s.barWidth ?? 0.7) / 2;
    const X = [], Y = [], Z = [], I = [], J = [], K = [], C = [];
    const F = [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    d.x.forEach((x, i) => {
      const y = d.y[i], h = z[i]; if (!fin(x) || !fin(y) || !fin(h)) return;
      const o = X.length;
      [[x - wx, y - wy, 0], [x + wx, y - wy, 0], [x + wx, y + wy, 0], [x - wx, y + wy, 0], [x - wx, y - wy, h], [x + wx, y - wy, h], [x + wx, y + wy, h], [x - wx, y + wy, h]]
        .forEach(([a, b, c]) => { X.push(a); Y.push(b); Z.push(c); C.push(h); });
      F.forEach(([a, b, c]) => { I.push(o + a); J.push(o + b); K.push(o + c); });
    });
    if (!X.length) return null;
    return Object.assign(base, { type: 'mesh3d', x: X, y: Y, z: Z, i: I, j: J, k: K, intensity: C, colorscale: s.colormap || 'Viridis', flatshading: true,
      showscale: s.showScale !== false, colorbar: { title: { text: App.colLabel(s.z) }, thickness: 14 }, lighting: { ambient: 0.6, diffuse: 0.8 } });
  };

  /* ---- vectors ---- */
  function arrows(x0, y0, x1, y1, headFrac) {
    const X = [], Y = [];
    for (let i = 0; i < x0.length; i++) {
      if (![x0[i], y0[i], x1[i], y1[i]].every(fin)) continue;
      const dx = x1[i] - x0[i], dy = y1[i] - y0[i], L = Math.hypot(dx, dy); if (!L) continue;
      const a = Math.atan2(dy, dx), h = L * headFrac;
      X.push(x0[i], x1[i], null, x1[i] - h * Math.cos(a - 0.45), x1[i], x1[i] - h * Math.cos(a + 0.45), null);
      Y.push(y0[i], y1[i], null, y1[i] - h * Math.sin(a - 0.45), y1[i], y1[i] - h * Math.sin(a + 0.45), null);
    }
    return { X, Y };
  }
  const vecTrace = (base, s, a, xaxis, yaxis) => Object.assign(base, { type: 'scatter', mode: 'lines', x: a.X, y: a.Y, line: { color: s.color, width: s.lineWidth ?? 1.2 }, xaxis, yaxis, hoverinfo: 'skip' });
  T.vectorAM = ({ s, base, d, xaxis, yaxis }) => {
    const ang = at(s.angleCol, d.rowIdx), mag = at(s.magCol, d.rowIdx), sc = +(s.vecScale ?? 1), deg = s.angleUnit !== 'rad';
    const x1 = d.x.map((x, i) => x + sc * mag[i] * Math.cos(deg ? ang[i] * Math.PI / 180 : ang[i])), y1 = d.y.map((y, i) => y + sc * mag[i] * Math.sin(deg ? ang[i] * Math.PI / 180 : ang[i]));
    return vecTrace(base, s, arrows(d.x, d.y, x1, y1, +(s.headSize ?? 0.25)), xaxis, yaxis);
  };
  T.vectorXY = ({ s, base, d, xaxis, yaxis }) => vecTrace(base, s, arrows(d.x, d.y, at(s.x2, d.rowIdx), at(s.y2, d.rowIdx), +(s.headSize ?? 0.2)), xaxis, yaxis);

  /* ---- Plot Details panes ---- */
  const cm = (h) => h.fld('Palette', h.sI('colormap', App.SPECIAL_COLORMAPS, 'Viridis'));
  const SP = App.SPECIAL;
  const hierPane = { tabs: ['Hierarchy'], pane: (tab, h) => '<fieldset><legend>Labels</legend>' + h.fld('Show', h.sI('hierText', [['label+percent root', 'Label + % of total'], ['label+value', 'Label + value'], ['label+percent parent', 'Label + % of parent'], ['label', 'Label only']], 'label+percent root')) +
    h.fld('Max depth', h.sI('maxDepth', 'number', '', 'min="1" placeholder="all"')) + '</fieldset>' };
  SP.sunburst = SP.treemap = SP.icicle = hierPane;
  SP.sankey = { tabs: ['Nodes/Links'], pane: (tab, h) => '<fieldset><legend>Sankey</legend>' + h.fld('Orientation', h.sI('orient', [['h', 'Horizontal'], ['v', 'Vertical']], 'h')) +
    h.fld('Node arrangement', h.sI('arrange', [['snap', 'Snap'], ['perpendicular', 'Perpendicular'], ['freeform', 'Free'], ['fixed', 'Fixed']], 'snap')) +
    h.fld('Node width', h.sI('nodeWidth', 'number', 18, 'min="2"')) + h.fld('Node gap', h.sI('nodePad', 'number', 15, 'min="0"')) + '</fieldset>' };
  SP.parcoords = { tabs: ['Colormap'], pane: (tab, h) => '<fieldset><legend>Lines</legend>' + cm(h) + h.fld('Color by axis #', h.sI('colorDim', 'number', '', 'min="0" placeholder="last"')) + h.chk('Show color scale', h.sI('showScale', 'check', true)) + '</fieldset>' };
  SP.parcats = { tabs: ['Ribbons'], pane: (tab, h) => '<fieldset><legend>Ribbons</legend>' + h.chk('Curved ribbons', h.sI('curved', 'check')) + '</fieldset>' };
  SP.splom = { tabs: ['Matrix'], pane: (tab, h) => '<fieldset><legend>Scatter matrix</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Symbol size', h.sI('markerSize', 'number', 5, 'min="1"')) +
    h.chk('Show upper half', h.sI('upperHalf', 'check', true)) + h.chk('Show diagonal', h.sI('diagonal', 'check', true)) + '</fieldset>' };
  SP.ridgeline = { tabs: ['Ridge'], pane: (tab, h) => '<fieldset><legend>Ridge</legend>' + h.fld('Fill color', h.sI('fillColor', 'color')) + h.fld('Opacity', h.sI('fillAlpha', 'number', 0.6, 'min="0.05" max="1" step="0.05"')) +
    h.fld('Bandwidth', h.sI('bandwidth', 'number', '', 'step="any" placeholder="auto (Silverman)"')) + '</fieldset>' };
  SP.splitviolin = { tabs: ['Violin'], pane: (tab, h) => '<fieldset><legend>Violin</legend>' + h.fld('Side', h.sI('side', [['negative', 'Left'], ['positive', 'Right'], ['both', 'Both']], 'negative')) +
    h.fld('Fill color', h.sI('fillColor', 'color')) + h.chk('Show box', h.sI('showBox', 'check')) + h.fld('Group name', h.sI('group', 'text', 'Data')) + '</fieldset>' };
  SP.strip = { tabs: ['Points'], pane: (tab, h) => '<fieldset><legend>Strip</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Jitter (0–1)', h.sI('jitter', 'number', 0.6, 'min="0" max="1" step="0.1"')) + h.chk('Show box', h.sI('showBox', 'check')) + '</fieldset>' };
  SP.fillbetween = { tabs: ['Fill'], pane: (tab, h) => '<fieldset><legend>Fill</legend>' + h.fld('Fill color', h.sI('fillColor', 'color')) + h.chk('Two colors (above / below)', h.sI('twoColor', 'check')) +
    h.fld('Below color', h.sI('fillColor2', 'color', '#d62728')) + h.fld('Opacity', h.sI('fillAlpha', 'number', 0.35, 'min="0.05" max="1" step="0.05"')) + '</fieldset>' };
  SP.bar3d = { tabs: ['Bars'], pane: (tab, h) => '<fieldset><legend>Bars</legend>' + cm(h) + h.fld('Bar width (fraction)', h.sI('barWidth', 'number', 0.7, 'min="0.1" max="1" step="0.05"')) + h.chk('Show color scale', h.sI('showScale', 'check', true)) + '</fieldset>' };
  SP.vectorAM = SP.vectorXY = { tabs: ['Vector'], pane: (tab, h) => '<fieldset><legend>Arrows</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Line width', h.sI('lineWidth', 'number', 1.2, 'min="0.5" step="0.5"')) +
    h.fld('Head size (fraction)', h.sI('headSize', 'number', 0.25, 'min="0" max="1" step="0.05"')) + h.fld('Length scale (XYAM)', h.sI('vecScale', 'number', 1, 'step="any"')) +
    h.fld('Angle unit (XYAM)', h.sI('angleUnit', [['deg', 'Degrees'], ['rad', 'Radians']], 'deg')) + '</fieldset>' };

  /* ---- layout for Smith charts / 3D bars ---- */
  App.layoutHooks.push((layout, gr, traces) => {
    const g = gr.g, dom = App.layerDomain(gr, 0);
    if (traces.some((t) => t.type === 'scattersmith')) layout.smith = { domain: { x: dom.x, y: dom.y }, bgcolor: g.plotBg, realaxis: { gridcolor: '#bbb' }, imaginaryaxis: { gridcolor: '#bbb' } };
    if (traces.some((t) => t.type === 'mesh3d') && !layout.scene) {
      const font = { family: g.font, size: g.fontSize, color: g.fontColor };
      const ax = (t) => ({ title: { text: t || '', font }, backgroundcolor: '#f4f4f4', showbackground: true, gridcolor: '#c8c8c8', tickfont: font });
      layout.scene = { domain: { x: dom.x, y: dom.y }, xaxis: ax(g.xLabel), yaxis: ax(g.yLabel), zaxis: ax(g.zLabel), aspectmode: g.aspect3d || 'cube', camera: g.camera || { eye: { x: 1.6, y: -1.6, z: 1.1 } } };
      layout.margin = { l: 10, r: 10, t: g.title ? 50 : 10, b: 10 };
    }
    if (gr.series.some((x) => x.type === 'splitviolin')) layout.violinmode = 'overlay';
    const ridges = gr.series.filter((x) => x.type === 'ridgeline');
    if (ridges.length && layout.yaxis) Object.assign(layout.yaxis, { tickmode: 'array', tickvals: ridges.map((x) => x.ridgeIdx || 0), ticktext: ridges.map((x) => App.colLabel(x.y)), zeroline: false });
    if (traces.some((t) => ['parcoords', 'parcats', 'sankey'].includes(t.type))) layout.margin = Object.assign({}, layout.margin, { l: 80, r: 80, t: g.title ? 60 : 40, b: 30 });
  });

  /* ====================================================================== */
  /* Creating the graphs from the worksheet selection                        */
  /* ====================================================================== */
  function pick() {
    const b = App.activeBook();
    if (!b) throw new Error('Create or activate a workbook first');
    const ctl = App.grids[b.id], sel = ctl ? ctl.selection() : { cols: [], single: true };
    const cols = sel.single || !sel.cols.length ? b.columns : sel.cols.map((id) => App.colById(id)).filter(Boolean);
    const role = (r) => cols.filter((c) => c.role === r).map((c) => c.id);
    const isText = (c) => { const v = c.cells.filter((x) => x !== '' && x != null); return v.length > 0 && v.filter((x) => !fin(App.toNum(x))).length > v.length / 2; };
    const used = cols.filter((c) => c.role !== 'Disregard');
    return { b, rows: sel.single ? null : sel.rows, X: role('X'), Y: role('Y'), Z: role('Z'), Label: role('Label'),
      text: used.filter(isText).map((c) => c.id), numeric: used.filter((c) => !isText(c)).map((c) => c.id), numY: used.filter((c) => !isText(c) && c.role !== 'X').map((c) => c.id) };
  }
  const need = (ok, msg) => { if (!ok) throw new Error(msg); };

  App.plotSpecial2 = function (type) {
    const p = pick();
    const gr = App.makeGraph();
    const mk = (y, extra, noX) => { const s = App.newSeries(gr, type, y); if (p.rows) s.rows = p.rows.slice(); if (!noX && p.X[0]) s.x = p.X[0]; else s.x = null; gr.series.push(s); return Object.assign(s, extra || {}); };
    const Ys = p.numY, Y2 = () => need(Ys.length >= 2, 'Select an X and two Y columns.');
    switch (type) {
      case 'sunburst': case 'treemap': case 'icicle': case 'sankey': case 'parcats':
        need(p.text.length >= (type === 'sankey' ? 2 : 1), type === 'sankey' ? 'Select two or more text columns (source → target → …) and, optionally, a value column.' : 'Select one or more text (category) columns, outer level first, and optionally a value column.');
        mk(p.numeric[0] || p.text[0], { levels: p.text.slice(), valueCol: p.numeric[0] || null }, true);
        gr.g.legend = false; break;
      case 'parcoords': case 'splom':
        need(p.numeric.length >= 2, 'Select two or more numeric columns.');
        mk(p.numeric[0], { dims: p.numeric.slice() }, true); gr.g.legend = false; break;
      case 'splitviolin':
        Y2(); mk(Ys[0], { side: 'negative', group: 'Data' }, true); mk(Ys[1], { side: 'positive', group: 'Data' }, true);
        gr.g.violinMode = 'overlay'; break;
      case 'ridgeline':
        need(Ys.length >= 1, 'Select one or more Y columns.');
        Ys.forEach((y, i) => mk(y, { ridgeIdx: i }, true));
        gr.g.yLabel = ''; gr.g.legend = true; break;
      case 'strip': case 'qq':
        need(Ys.length >= 1, 'Select one or more Y columns.');
        Ys.forEach((y) => mk(y, {}, true));
        if (type === 'qq') { gr.g.xLabel = 'Theoretical quantiles (normal)'; gr.g.yLabel = 'Data quantiles'; }
        break;
      case 'bland':
        Y2(); mk(Ys[0], { y2: Ys[1] }, true);
        gr.g.xLabel = 'Mean of ' + App.colLabel(Ys[0]) + ' and ' + App.colLabel(Ys[1]); gr.g.yLabel = 'Difference (' + App.colLabel(Ys[0]) + ' − ' + App.colLabel(Ys[1]) + ')';
        break;
      case 'fillbetween': case 'floatbar':
        Y2(); mk(Ys[0], { y2: Ys[1] }); break;
      case 'gantt':
        Y2(); mk(Ys[0], { y2: Ys[1], labelCol: p.text[0] || p.Label[0] || null }, true);
        gr.g.legend = false; gr.g.yType = 'category'; break;
      case 'bar3d': {
        need(p.X[0] && Ys.length >= 2, 'Select X, Y and Z columns (Z = bar height).');
        const z = p.Z[0] || Ys[1];
        mk(p.Z[0] ? Ys[0] : Ys[0], { z }); gr.g.zLabel = App.colLabel(z); gr.g.legend = false; break;
      }
      case 'vectorAM':
        need(p.X[0] && Ys.length >= 3, 'Select X, Y, Angle and Magnitude columns.');
        mk(Ys[0], { angleCol: Ys[1], magCol: Ys[2] }); break;
      case 'vectorXY':
        need(p.numeric.length >= 4, 'Select four columns: X start, Y start, X end, Y end.');
        { const [x1, y1, x2, y2] = p.numeric; const s = mk(y1, { x2, y2 }); s.x = x1; }
        break;
      case 'smith':
        need(Ys.length >= 1, 'Select X (real part) and Y (imaginary part) columns.');
        mk(Ys[0]); gr.g.legend = false; break;
      default: throw new Error('Unknown plot type ' + type);
    }
    App.state.graphs.push(gr); App.changed('items');
    App.autoLabels(gr);
    if (type === 'bland' || type === 'qq') {
      if (type === 'bland') { gr.g.xLabel = 'Mean of ' + App.colLabel(Ys[0]) + ' and ' + App.colLabel(Ys[1]); gr.g.yLabel = 'Difference (' + App.colLabel(Ys[0]) + ' − ' + App.colLabel(Ys[1]) + ')'; }
      else { gr.g.xLabel = 'Theoretical quantiles (normal)'; gr.g.yLabel = 'Data quantiles'; }
    }
    if (type === 'gantt') { gr.g.xLabel = 'Time'; gr.g.yLabel = ''; }
    if (type === 'ridgeline') { gr.g.xLabel = 'Value'; gr.g.yLabel = ''; }
    App.changed('graph', gr.id);
    App.Win.open(gr.id);
    App.status(`${LABELS[type] || type}: plotted into ${gr.name}`);
    return gr;
  };

  /* ---- Function plots: y = f(x), parametric 2D, z = f(x, y) ---- */
  const compile = (expr, vars) => new Function(...vars, 'with (Math) { return (' + expr.replace(/\^/g, '**') + '); }');   // eslint-disable-line no-new-func
  App.functionPlotDialog = function (kind) {
    kind = kind || 'xy';
    const defs = { xy: { title: 'Plot Function: y = f(x)', f: 'sin(x)*exp(-x/10)', a: 0, b: 30, n: 400 },
      param: { title: 'Plot 2D Parametric Function', fx: 'cos(3*t)', fy: 'sin(2*t)', a: 0, b: 6.283185, n: 600 },
      xyz: { title: 'Plot 3D Function: z = f(x, y)', f: 'sin(sqrt(x^2+y^2))/sqrt(x^2+y^2+0.01)', a: -10, b: 10, c: -10, d: 10, n: 50 } }[kind];
    const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
    const inp = (id, v) => `<input id="fn-${id}" value="${App.esc(String(v))}" style="width:100%">`;
    const html = (kind === 'param' ? fld('x(t) =', inp('fx', defs.fx)) + fld('y(t) =', inp('fy', defs.fy)) : fld(kind === 'xyz' ? 'z(x, y) =' : 'y(x) =', inp('f', defs.f))) +
      fld(kind === 'param' ? 't from' : 'x from', inp('a', defs.a)) + fld('to', inp('b', defs.b)) +
      (kind === 'xyz' ? fld('y from', inp('c', defs.c)) + fld('to', inp('d', defs.d)) : '') + fld('Points' + (kind === 'xyz' ? ' per axis' : ''), inp('n', defs.n)) +
      '<p class="hint">Use JavaScript Math functions: sin, cos, tan, exp, log, sqrt, abs, pow, PI, E … and ^ for powers.</p>';
    App.dialog({ title: defs.title, html, buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }], onButton(v, dlg) {
      if (v !== 'ok') return;
      const q = (id) => dlg.querySelector('#fn-' + id).value;
      try {
        const a = +q('a'), b = +q('b'), n = Math.max(2, Math.min(kind === 'xyz' ? 300 : 100000, Math.round(+q('n'))));
        need([a, b].every(fin) && b !== a, 'Enter a valid range.');
        const book = App.makeBook(App.nextName('Function'), kind === 'xy' ? 2 : 3, kind === 'xyz' ? n * n : n);
        App.state.books.push(book);
        const set = (col, vals, name, role) => { col.cells = vals.map((v) => (fin(v) ? String(+v.toPrecision(12)) : '')); col.longName = name; col.role = role; };
        const ensure = () => book.columns;
        const lin = (lo, hi, m) => [...Array(m).keys()].map((i) => lo + (hi - lo) * i / (m - 1));
        let gr;
        if (kind === 'xyz') {
          const c = +q('c'), d2 = +q('d'); const f = compile(q('f'), ['x', 'y']);
          const xs = lin(a, b, n), ys = lin(c, d2, n), X = [], Y = [], Z = [];
          ys.forEach((y) => xs.forEach((x) => { X.push(x); Y.push(y); Z.push(f(x, y)); }));
          const cols = ensure(3); set(cols[0], X, 'x', 'X'); set(cols[1], Y, 'y', 'Y'); set(cols[2], Z, 'z = ' + q('f'), 'Z');
          gr = App.makeGraph(); const s = App.newSeries(gr, 'surface3d', cols[1].id); s.x = cols[0].id; s.z = cols[2].id; gr.series.push(s);
          gr.g.zLabel = 'z'; gr.g.legend = false;
        } else if (kind === 'param') {
          const fx = compile(q('fx'), ['t']), fy = compile(q('fy'), ['t']), ts = lin(a, b, n);
          const cols = ensure(3); set(cols[0], ts, 't', 'Disregard'); set(cols[1], ts.map(fx), 'x(t) = ' + q('fx'), 'X'); set(cols[2], ts.map(fy), 'y(t) = ' + q('fy'), 'Y');
          gr = App.makeGraph(); const s = App.newSeries(gr, 'line', cols[2].id); s.x = cols[1].id; gr.series.push(s);
        } else {
          const f = compile(q('f'), ['x']), xs = lin(a, b, n);
          const cols = ensure(2); set(cols[0], xs, 'x', 'X'); set(cols[1], xs.map(f), 'y = ' + q('f'), 'Y');
          gr = App.makeGraph(); const s = App.newSeries(gr, 'line', cols[1].id); s.x = cols[0].id; gr.series.push(s);
        }
        App.state.graphs.push(gr); App.changed('items'); App.autoLabels(gr); App.changed('graph', gr.id); App.Win.open(gr.id);
        App.status(defs.title + ': plotted into ' + gr.name + ' (data in ' + book.name + ')');
      } catch (e) { App.status('Function plot: ' + e.message); alert(e.message); return false; }
    } });
  };

  /* ---- menus (picked up by app.js) ---- */
  const sp = (t) => () => App.plotSpecial2(t);
  App.EXTRA_PLOT_MENUS = [
    { label: 'Statistical (more)', sub: [{ label: 'Split Violin', cmd: sp('splitviolin') }, { label: 'Ridgeline', cmd: sp('ridgeline') }, { label: 'Strip / Beeswarm (jitter)', cmd: sp('strip') },
      { label: 'Q-Q Plot (normal)', cmd: sp('qq') }, { label: 'Bland-Altman', cmd: sp('bland') }, { label: 'Scatter Matrix', cmd: sp('splom') }] },
    { label: 'Area / Bar (more)', sub: [{ label: 'Fill Area Between Two Curves', cmd: sp('fillbetween') }, { label: 'Floating Column', cmd: sp('floatbar') }, { label: 'Gantt Chart', cmd: sp('gantt') },
      { label: 'Doughnut', cmd: () => { const gr = App.plot('pie', 'new'); if (gr) { gr.series.forEach((s) => { s.hole = 0.5; }); App.changed('graph', gr.id); } } }] },
    { label: 'Categorical / Flow', sub: [{ label: 'Sunburst', cmd: sp('sunburst') }, { label: 'Treemap', cmd: sp('treemap') }, { label: 'Icicle', cmd: sp('icicle') }, '-',
      { label: 'Sankey / Alluvial', cmd: sp('sankey') }, { label: 'Parallel Sets', cmd: sp('parcats') }, { label: 'Parallel Coordinates', cmd: sp('parcoords') }] },
    { label: '3D / Vector (more)', sub: [{ label: '3D Bars', cmd: sp('bar3d') }, '-', { label: 'Vector XYAM', cmd: sp('vectorAM') }, { label: 'Vector XYXY', cmd: sp('vectorXY') }, '-', { label: 'Smith Chart', cmd: sp('smith') }] },
    { label: 'Function Plot', sub: [{ label: 'y = f(x)…', cmd: () => App.functionPlotDialog('xy') }, { label: '2D Parametric x(t), y(t)…', cmd: () => App.functionPlotDialog('param') },
      { label: '3D Surface z = f(x, y)…', cmd: () => App.functionPlotDialog('xyz') }] }
  ];
})();
