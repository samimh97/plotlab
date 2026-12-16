/* PlotLab — extra graph types: 3D, contour/heatmap, polar, ternary, waterfall, bubble, color-mapped, error band,
   stacked lines, stem, pareto, funnel, 2D histogram/density, candlestick/OHLC  (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const COLORMAPS = ['Viridis', 'Jet', 'Rainbow', 'Hot', 'RdBu', 'Portland', 'Picnic', 'Electric', 'Earth', 'Blackbody', 'Bluered', 'YlOrRd', 'YlGnBu', 'Greys', 'Blues', 'Greens', 'Cividis'];
  const at = (id, rows) => { const v = App.num(id); return rows.map((i) => v[i]); };
  const cmap = (s) => s.colormap || 'Viridis';
  const colorbar = (s, title) => ({ title: { text: title || '', side: 'right' }, thickness: 14, len: 0.85, outlinewidth: 1 });

  /** Put scattered XYZ data on a grid. Uses the data's own grid when it is one, otherwise inverse-distance weighting. */
  function gridify(x, y, z, n) {
    const ux = [...new Set(x)].sort((a, b) => a - b), uy = [...new Set(y)].sort((a, b) => a - b);
    if (ux.length > 1 && uy.length > 1 && ux.length * uy.length <= 2.2 * x.length) {
      const ix = new Map(ux.map((v, i) => [v, i])), iy = new Map(uy.map((v, i) => [v, i]));
      const Z = uy.map(() => ux.map(() => null));
      x.forEach((xv, k) => { Z[iy.get(y[k])][ix.get(xv)] = z[k]; });
      return { x: ux, y: uy, z: Z };
    }
    n = n || 60;
    const x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
    const gx = [...Array(n).keys()].map((i) => x0 + (x1 - x0) * i / (n - 1)), gy = [...Array(n).keys()].map((i) => y0 + (y1 - y0) * i / (n - 1));
    const sx = (x1 - x0) || 1, sy = (y1 - y0) || 1;
    const Z = gy.map((yy) => gx.map((xx) => {
      let wsum = 0, vsum = 0;
      for (let k = 0; k < x.length; k++) {
        const d2 = ((x[k] - xx) / sx) ** 2 + ((y[k] - yy) / sy) ** 2;
        if (d2 < 1e-12) return z[k];
        const w = 1 / (d2 * d2); wsum += w; vsum += w * z[k];
      }
      return vsum / wsum;
    }));
    return { x: gx, y: gy, z: Z };
  }
  App.gridify = gridify;

  /** Z matrix for a series: from s.matrix (columns as a virtual matrix) or from X, Y, Z columns. */
  function matrixOf(s, d) {
    if (s.matBook && App.matrixData) { const m = App.matrixData(App.book(s.matBook), s.matSheet); if (m) return m; }
    if (s.matrix && s.matrix.length) {
      const cols = s.matrix.map((id) => App.colById(id)).filter(Boolean);
      const vals = s.matrix.map((id) => App.num(id));
      const n = Math.max(...vals.map((v) => v.length));
      let last = -1; for (let r = 0; r < n; r++) if (vals.some((v) => Number.isFinite(v[r]))) last = r;
      const rows = [...Array(last + 1).keys()];
      const xv = cols.map((c, j) => { const v = App.toNum(c.longName); return Number.isFinite(v) ? v : j + 1; });
      const yv = s.x ? at(s.x, rows) : rows.map((r) => r + 1);
      return { x: xv, y: yv, z: rows.map((r) => vals.map((v) => (Number.isFinite(v[r]) ? v[r] : null))) };
    }
    if (!s.z) return null;
    const z = at(s.z, d.rowIdx);
    const keep = z.map((v, i) => Number.isFinite(v) && Number.isFinite(d.x[i]));
    const X = d.x.filter((_, i) => keep[i]), Y = d.y.filter((_, i) => keep[i]), Z = z.filter((_, i) => keep[i]);
    if (X.length < 3) return null;
    return gridify(X, Y, Z, s.gridN || 60);
  }

  const T = {};
  const contourLike = (kind) => ({ s, base, xaxis, yaxis, d }) => {
    const m = matrixOf(s, d); if (!m) return null;
    const lab = s.z ? App.colLabel(s.z) : 'Z';
    const tr = Object.assign(base, { type: kind === 'heatmap' ? 'heatmap' : 'contour', x: m.x, y: m.y, z: m.z, colorscale: cmap(s), reversescale: !!s.reverseMap,
      colorbar: colorbar(s, lab), xaxis, yaxis, connectgaps: true, zsmooth: kind === 'heatmap' && s.smooth ? 'best' : false, showscale: s.showScale !== false });
    if (kind !== 'heatmap') {
      tr.contours = { coloring: kind === 'contourLines' ? 'lines' : s.coloring || 'fill', showlabels: !!s.contourLabels, labelfont: { size: 10 } };
      if (s.levels) tr.ncontours = +s.levels;
      tr.line = { width: kind === 'contourLines' ? 1.5 : (s.lineWidth ?? 0.5), color: kind === 'contourLines' ? undefined : '#333' };
    }
    if (s.zMin !== undefined && s.zMin !== '') tr.zmin = +s.zMin;
    if (s.zMax !== undefined && s.zMax !== '') tr.zmax = +s.zMax;
    return tr;
  };
  T.contour = contourLike('contour');
  T.contourLines = contourLike('contourLines');
  T.heatmap = contourLike('heatmap');

  T.surface3d = ({ s, base, d }) => {
    const m = matrixOf(s, d); if (!m) return null;
    return Object.assign(base, { type: 'surface', x: m.x, y: m.y, z: m.z, colorscale: cmap(s), reversescale: !!s.reverseMap, colorbar: colorbar(s, s.z ? App.colLabel(s.z) : 'Z'),
      showscale: s.showScale !== false, opacity: s.opacity ?? 1,
      contours: { z: { show: !!s.contourLabels || !!s.projectContour, usecolormap: true, project: { z: !!s.projectContour } } } });
  };
  T.wire3d = ({ s, base, d }) => {
    const m = matrixOf(s, d); if (!m) return null;
    return Object.assign(base, { type: 'surface', x: m.x, y: m.y, z: m.z, hidesurface: true, showscale: false,
      contours: { x: { show: true, color: s.color, width: 1 }, y: { show: true, color: s.color, width: 1 }, z: { show: false } } });
  };
  const xyz3 = (mode) => ({ s, base, d, marker, line }) => {
    if (!s.z) return null;
    const z = at(s.z, d.rowIdx);
    const mk = Object.assign({}, marker, { size: (s.markerSize ?? 8) * 0.6, line: { width: 0 } });
    if (s.colorByZ) Object.assign(mk, { color: z, colorscale: cmap(s), showscale: true, colorbar: colorbar(s, App.colLabel(s.z)) });
    return Object.assign(base, { type: 'scatter3d', mode, x: d.x, y: d.y, z, marker: mk, line: { color: s.color, width: (s.lineWidth ?? 1.5) * 2 } });
  };
  T.scatter3d = xyz3('markers');
  T.line3d = xyz3('lines');

  T.bubble = ({ s, scatter, marker, d }) => {
    const sz = s.sizeCol ? at(s.sizeCol, d.rowIdx).map((v) => (Number.isFinite(v) ? Math.abs(v) : 0)) : d.y.map(() => 10);
    const mx = Math.max(...sz, 1e-12);
    const mk = Object.assign({}, marker, { size: sz, sizemode: 'area', sizeref: 2 * mx / ((s.bubbleMax ?? 40) ** 2), sizemin: 2, opacity: s.fillAlpha ?? 0.7,
      line: { color: '#333', width: 0.8 }, symbol: s.symbol || 'circle' });
    if (s.colorCol) Object.assign(mk, { color: at(s.colorCol, d.rowIdx), colorscale: cmap(s), showscale: true, colorbar: colorbar(s, App.colLabel(s.colorCol)) });
    return scatter('markers', { marker: mk });
  };
  T.colormap = ({ s, scatter, marker, d }) => {
    if (!s.colorCol) return scatter('markers');
    const mk = Object.assign({}, marker, { color: at(s.colorCol, d.rowIdx), colorscale: cmap(s), reversescale: !!s.reverseMap, showscale: true, colorbar: colorbar(s, App.colLabel(s.colorCol)), line: { width: 0 } });
    return scatter(s.mapLine ? 'lines+markers' : 'markers', { marker: mk });
  };
  T.errband = ({ s, base, d, xaxis, yaxis, line, hexA }) => {
    const e = d.ye || d.y.map(() => 0);
    const up = d.y.map((v, i) => v + e[i]), lo = d.y.map((v, i) => v - e[i]);
    const fill = hexA(s.fillColor || s.color, s.fillAlpha ?? 0.25);
    return [
      { type: 'scatter', mode: 'lines', x: d.x, y: lo, line: { width: 0, color: fill }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
      { type: 'scatter', mode: 'lines', x: d.x, y: up, line: { width: 0, color: fill }, fill: 'tonexty', fillcolor: fill, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
      Object.assign(base, { type: 'scatter', mode: s.showSymbols ? 'lines+markers' : 'lines', x: d.x, y: d.y, line, xaxis, yaxis })
    ];
  };
  T.stackline = ({ s, scatter, line }) => scatter(s.showSymbols ? 'lines+markers' : 'lines', { stackgroup: 'lines' + (s.layer || 0), fill: 'none', line });
  T.waterfall = ({ s, gr, scatter, d }) => {
    const list = gr.series.filter((x) => x.type === 'waterfall' && (x.layer || 0) === (s.layer || 0));
    const k = list.indexOf(s);
    const dy = +(gr.g.wfOffsetY ?? 1), dx = +(gr.g.wfOffsetX ?? 0);
    const t = scatter('lines', { x: d.x.map((v) => (typeof v === 'number' ? v + k * dx : v)), y: d.y.map((v) => v + k * dy) });
    if (gr.g.wfFill) Object.assign(t, { fill: 'tozeroy', fillcolor: 'rgba(255,255,255,0.92)' });
    return t;
  };
  T.stem = ({ s, base, d, xaxis, yaxis, marker }) => {
    const b0 = +(s.baseline || 0), lx = [], ly = [];
    d.x.forEach((x, i) => { lx.push(x, x, null); ly.push(b0, d.y[i], null); });
    return [{ type: 'scatter', mode: 'lines', x: lx, y: ly, line: { color: s.color, width: s.lineWidth ?? 1.2 }, showlegend: false, hoverinfo: 'skip', xaxis, yaxis },
            Object.assign(base, { type: 'scatter', mode: 'markers', x: d.x, y: d.y, marker: Object.assign({}, marker, { symbol: s.symbol || 'circle' }), xaxis, yaxis })];
  };
  T.pareto = ({ s, base, d, xaxis, hexA }) => {
    const idx = d.y.map((_, i) => i).sort((a, b) => d.y[b] - d.y[a]);
    const xs = idx.map((i) => String(d.x[i])), ys = idx.map((i) => d.y[i]);
    const tot = ys.reduce((a, v) => a + v, 0) || 1;
    let c = 0; const cum = ys.map((v) => (c += v) / tot * 100);
    return [Object.assign(base, { type: 'bar', x: xs, y: ys, marker: { color: hexA(s.fillColor || s.color, 0.85), line: { color: s.color, width: 1 } }, xaxis, yaxis: 'y' }),
            { type: 'scatter', mode: 'lines+markers', x: xs, y: cum, name: 'Cumulative %', line: { color: '#d62728', width: 1.5 }, marker: { color: '#d62728', size: 6 }, xaxis, yaxis: 'y2' }];
  };
  T.funnel = ({ s, base, d }) => Object.assign(base, { type: 'funnel', y: d.x.map(String), x: d.y, marker: { color: d.y.map((_, i) => App.PALETTE[i % App.PALETTE.length]) }, textinfo: 'value+percent initial' });
  const hist2 = (kind) => ({ s, base, d, xaxis, yaxis }) => Object.assign(base, {
    type: kind, x: d.x, y: d.y, colorscale: cmap(s), reversescale: !!s.reverseMap, nbinsx: s.bins ? +s.bins : undefined, nbinsy: s.bins ? +s.bins : undefined,
    histnorm: s.histnorm || '', colorbar: colorbar(s, 'Counts'), xaxis, yaxis, contours: kind === 'histogram2dcontour' ? { coloring: 'fill', showlines: true } : undefined });
  T.hist2d = hist2('histogram2d');
  T.density2d = hist2('histogram2dcontour');
  const polar = (kind) => ({ s, base, d, line, marker, hexA }) => {
    const theta = d.x.map((v) => (typeof v === 'number' ? v : String(v)));
    if (kind === 'barpolar') return Object.assign(base, { type: 'barpolar', theta, r: d.y, marker: { color: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.8), line: { color: s.color, width: 1 } }, subplot: 'polar' });
    const close = kind === 'radar';
    const th = close ? theta.concat(theta.slice(0, 1)) : theta, r = close ? d.y.concat(d.y.slice(0, 1)) : d.y;
    return Object.assign(base, { type: 'scatterpolar', theta: th, r, mode: kind === 'radar' ? 'lines+markers' : s.polarMode || 'lines+markers', line, marker,
      fill: close ? 'toself' : undefined, fillcolor: close ? hexA(s.color, s.fillAlpha ?? 0.2) : undefined, subplot: 'polar' });
  };
  T.polar = polar('scatterpolar');
  T.radar = polar('radar');
  T.windrose = polar('barpolar');
  T.ternary = ({ s, base, d, marker, line }) => {
    if (!s.z) return null;
    const c = at(s.z, d.rowIdx);
    return Object.assign(base, { type: 'scatterternary', a: d.x, b: d.y, c, mode: s.ternLine ? 'lines+markers' : 'markers', marker, line, sum: +(s.ternSum || 0) || undefined });
  };
  const ohlc = (kind) => ({ s, base, d, xaxis, yaxis }) => {
    if (!s.ohlc || s.ohlc.length < 4) return null;
    const [o, h, l, c] = s.ohlc.map((id) => at(id, d.rowIdx));
    return Object.assign(base, { type: kind, x: d.x, open: o, high: h, low: l, close: c, xaxis, yaxis,
      increasing: { line: { color: s.upColor || '#2ca02c' } }, decreasing: { line: { color: s.downColor || '#d62728' } } });
  };
  T.candlestick = ohlc('candlestick');
  T.ohlc = ohlc('ohlc');
  App.TRACE_TYPES = T;

  /* ---- labels in the Plot Details type list ---- */
  const LABELS = { contour: 'Contour – Color Fill', contourLines: 'Contour – Lines', heatmap: 'Heatmap', surface3d: '3D Surface', wire3d: '3D Wire Frame',
    scatter3d: '3D Scatter', line3d: '3D Line', bubble: 'Bubble', colormap: 'Color-mapped Scatter', errband: 'Line + Error Band', stackline: 'Stacked Lines',
    waterfall: 'Waterfall (offset curves)', stem: 'Stem', pareto: 'Pareto', funnel: 'Funnel', hist2d: '2D Histogram', density2d: '2D Density (contour)',
    polar: 'Polar', radar: 'Radar / Spider', windrose: 'Wind Rose (polar bar)', ternary: 'Ternary', candlestick: 'Candlestick', ohlc: 'OHLC' };
  App.SPECIAL_LABELS = LABELS;
  Object.keys(LABELS).forEach((k) => { if (!App.PLOT_TYPES.some(([t]) => t === k)) App.PLOT_TYPES.push([k, LABELS[k]]); });

  /* ---- Plot Details tabs for the extra types ---- */
  const cmapPane = (h, withZ) => '<fieldset><legend>Color map</legend>' + h.fld('Palette', h.sI('colormap', COLORMAPS, 'Viridis')) + h.chk('Reverse', h.sI('reverseMap', 'check')) +
    (withZ ? h.fld('Z from', h.sI('zMin', 'text', '', 'placeholder="auto"')) + h.fld('Z to', h.sI('zMax', 'text', '', 'placeholder="auto"')) : '') +
    h.chk('Show color scale', h.sI('showScale', 'check', true)) + '</fieldset>';
  const zCol = (h, key, label) => h.fld(label, h.sI(key, 'col', null, '(none)'));
  App.SPECIAL = {
    contour: { tabs: ['Colormap/Contours'], pane: (tab, h) => cmapPane(h, true) + '<fieldset><legend>Contours</legend>' + zCol(h, 'z', 'Z column') + h.fld('Levels', h.sI('levels', 'number', '', 'min="2" max="100" placeholder="auto"')) +
      h.fld('Fill', h.sI('coloring', [['fill', 'Color fill'], ['heatmap', 'Smooth (heatmap)'], ['lines', 'Lines only'], ['none', 'None']], 'fill')) + h.chk('Contour labels', h.sI('contourLabels', 'check')) +
      h.fld('Grid size (scattered data)', h.sI('gridN', 'number', 60, 'min="10" max="200"')) + '</fieldset>' },
    contourLines: null, heatmap: { tabs: ['Colormap'], pane: (tab, h) => cmapPane(h, true) + '<fieldset><legend>Data</legend>' + zCol(h, 'z', 'Z column') + h.chk('Smooth', h.sI('smooth', 'check')) + '</fieldset>' },
    surface3d: { tabs: ['Colormap/Surface'], pane: (tab, h) => cmapPane(h, false) + '<fieldset><legend>Surface</legend>' + zCol(h, 'z', 'Z column') + h.chk('Contour lines on surface', h.sI('contourLabels', 'check')) +
      h.chk('Project contour to bottom', h.sI('projectContour', 'check')) + h.fld('Transparency', h.sI('opacity', 'number', 1, 'min="0.1" max="1" step="0.1"')) + '</fieldset>' },
    wire3d: { tabs: ['Mesh'], pane: (tab, h) => '<fieldset><legend>Wire frame</legend>' + h.fld('Color', h.sI('color', 'color')) + zCol(h, 'z', 'Z column') + '</fieldset>' },
    scatter3d: { tabs: ['Symbol/Color'], pane: (tab, h) => '<fieldset><legend>Symbol</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Size', h.sI('markerSize', 'number', 8, 'min="1" max="40"')) +
      zCol(h, 'z', 'Z column') + h.chk('Color map by Z', h.sI('colorByZ', 'check')) + h.fld('Palette', h.sI('colormap', COLORMAPS, 'Viridis')) + '</fieldset>' },
    bubble: { tabs: ['Size/Color'], pane: (tab, h) => '<fieldset><legend>Bubble</legend>' + zCol(h, 'sizeCol', 'Size column') + h.fld('Max size (px)', h.sI('bubbleMax', 'number', 40, 'min="5" max="120"')) +
      h.fld('Color', h.sI('color', 'color')) + h.fld('Opacity', h.sI('fillAlpha', 'number', 0.7, 'min="0.1" max="1" step="0.1"')) + zCol(h, 'colorCol', 'Color map column') + h.fld('Palette', h.sI('colormap', COLORMAPS, 'Viridis')) + '</fieldset>' },
    colormap: { tabs: ['Colormap'], pane: (tab, h) => cmapPane(h, false) + '<fieldset><legend>Symbol</legend>' + zCol(h, 'colorCol', 'Color map column') + h.fld('Size', h.sI('markerSize', 'number', 8, 'min="1" max="40"')) +
      h.chk('Connect with line', h.sI('mapLine', 'check')) + '</fieldset>' },
    errband: { tabs: ['Line/Band'], pane: (tab, h) => '<fieldset><legend>Line</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Width', h.sI('lineWidth', 'number', 1.5, 'min="0" step="0.5"')) +
      h.chk('Show symbols', h.sI('showSymbols', 'check')) + '</fieldset><fieldset><legend>Band</legend>' + zCol(h, 'yerr', 'Band (± column)') + h.fld('Band color', h.sI('fillColor', 'color')) + h.fld('Opacity', h.sI('fillAlpha', 'number', 0.25, 'min="0.05" max="1" step="0.05"')) + '</fieldset>' },
    stem: { tabs: ['Stem'], pane: (tab, h) => '<fieldset><legend>Stem</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Baseline', h.sI('baseline', 'number', 0, 'step="any"')) + h.fld('Line width', h.sI('lineWidth', 'number', 1.2, 'min="0.5" step="0.5"')) + h.fld('Symbol size', h.sI('markerSize', 'number', 8, 'min="1"')) + '</fieldset>' },
    hist2d: { tabs: ['Colormap/Bins'], pane: (tab, h) => cmapPane(h, false) + '<fieldset><legend>Bins</legend>' + h.fld('Bins per axis', h.sI('bins', 'number', '', 'min="2" placeholder="auto"')) +
      h.fld('Normalize', h.sI('histnorm', [['', 'Counts'], ['probability', 'Probability'], ['density', 'Density'], ['probability density', 'Probability density']], '')) + '</fieldset>' },
    polar: { tabs: ['Polar'], pane: (tab, h) => '<fieldset><legend>Polar</legend>' + h.fld('Color', h.sI('color', 'color')) + h.fld('Draw', h.sI('polarMode', [['lines+markers', 'Line + Symbol'], ['lines', 'Line'], ['markers', 'Scatter']], 'lines+markers')) + h.fld('Line width', h.sI('lineWidth', 'number', 1.5, 'min="0" step="0.5"')) + '</fieldset>' },
    ternary: { tabs: ['Ternary'], pane: (tab, h) => '<fieldset><legend>Ternary</legend>' + zCol(h, 'z', 'C (Z) column') + h.fld('Normalize sum to', h.sI('ternSum', 'number', '', 'placeholder="none"')) + h.chk('Connect with line', h.sI('ternLine', 'check')) + h.fld('Color', h.sI('color', 'color')) + '</fieldset>' },
    candlestick: { tabs: ['Colors'], pane: (tab, h) => '<fieldset><legend>Colors</legend>' + h.fld('Rising', h.sI('upColor', 'color', '#2ca02c')) + h.fld('Falling', h.sI('downColor', 'color', '#d62728')) + '</fieldset>' }
  };
  const S = App.SPECIAL;
  S.contourLines = S.contour; S.density2d = S.hist2d; S.radar = S.polar; S.windrose = { tabs: ['Fill'], pane: (tab, h) => '<fieldset><legend>Fill</legend>' + h.fld('Line color', h.sI('color', 'color')) + h.fld('Fill color', h.sI('fillColor', 'color')) + h.fld('Opacity', h.sI('fillAlpha', 'number', 0.8, 'min="0.1" max="1" step="0.1"')) + '</fieldset>' };
  S.line3d = S.scatter3d; S.ohlc = S.candlestick;
  Object.keys(S).forEach((k) => { if (!S[k]) delete S[k]; });

  /* ---- layout for non-Cartesian subplots ---- */
  App.layoutHooks = App.layoutHooks || [];
  App.layoutHooks.push((layout, gr, traces) => {
    const g = gr.g, dom = App.layerDomain(gr, 0);
    const font = { family: g.font, size: g.fontSize, color: g.fontColor };
    const ax = (title, type, rng) => ({ title: { text: title || '', font }, type: type === 'log' ? 'log' : 'linear', showbackground: g.scene3dBox !== false, backgroundcolor: '#f4f4f4',
      gridcolor: '#c8c8c8', showline: true, linecolor: g.fontColor, ticks: 'outside', tickfont: font, range: rng });
    const rng = (lo, hi) => (lo !== '' && lo != null && hi !== '' && hi != null ? [+lo, +hi] : undefined);
    if (traces.some((t) => t.type === 'surface' || t.type === 'scatter3d')) {
      layout.scene = { domain: { x: dom.x, y: dom.y }, xaxis: ax(g.xLabel, g.xType, rng(g.xMin, g.xMax)), yaxis: ax(g.yLabel, g.yType, rng(g.yMin, g.yMax)),
        zaxis: ax(g.zLabel, g.zType, rng(g.zMin, g.zMax)), aspectmode: g.aspect3d || 'cube', camera: g.camera || { eye: { x: 1.6, y: -1.6, z: 1.1 } }, dragmode: 'turntable' };
      layout.margin = { l: 10, r: 10, t: g.title ? 50 : 10, b: 10 };
    }
    if (traces.some((t) => t.subplot === 'polar')) {
      layout.polar = { domain: { x: dom.x, y: dom.y }, bgcolor: g.plotBg,
        angularaxis: { direction: g.polarDir || 'counterclockwise', rotation: +(g.polarRot ?? 0), thetaunit: g.polarUnit || 'degrees', linecolor: g.fontColor, tickfont: font, showgrid: true, gridcolor: '#ccc' },
        radialaxis: { title: { text: g.yLabel || '', font }, linecolor: g.fontColor, tickfont: font, gridcolor: '#ccc', type: g.yType === 'log' ? 'log' : 'linear' } };
    }
    if (traces.some((t) => t.type === 'scatterternary')) {
      const tern = (title) => ({ title: { text: title || '', font }, linecolor: g.fontColor, tickfont: font, gridcolor: '#ccc', ticks: 'outside' });
      layout.ternary = { domain: { x: dom.x, y: dom.y }, bgcolor: g.plotBg, aaxis: tern(g.xLabel), baxis: tern(g.yLabel), caxis: tern(g.zLabel), sum: +(g.ternSum || 0) || 0 };
    }
    if (traces.some((t) => t.yaxis === 'y2') && !layout.yaxis2 && layout.yaxis) {
      layout.yaxis2 = { overlaying: 'y', side: 'right', showgrid: false, showline: true, linecolor: g.fontColor, ticks: g.ticks === 'none' ? '' : g.ticks, tickfont: font,
        title: { text: g.y2Label || 'Cumulative %', font }, range: traces.some((t) => t.name === 'Cumulative %') ? [0, 105] : undefined, ticksuffix: traces.some((t) => t.name === 'Cumulative %') ? '%' : '' };
      layout.margin = Object.assign({}, layout.margin, { r: 70 });
    }
    if (traces.some((t) => ['candlestick', 'ohlc'].includes(t.type))) Object.keys(layout).filter((k) => /^xaxis/.test(k)).forEach((k) => { layout[k].rangeslider = { visible: !!g.rangeSlider }; });
  });

  /* ====================================================================== */
  /* Plotting from the worksheet selection                                   */
  /* ====================================================================== */
  function pick() {
    const b = App.activeBook();
    if (!b) throw new Error('Create or activate a workbook first');
    const ctl = App.grids[b.id], sel = ctl ? ctl.selection() : { cols: [], single: true };
    let cols = sel.single || !sel.cols.length ? b.columns : sel.cols.map((id) => App.colById(id)).filter(Boolean);
    const rows = sel.single ? null : sel.rows;
    const role = (r) => cols.filter((c) => c.role === r).map((c) => c.id);
    return { b, cols, rows, X: role('X'), Y: role('Y'), Z: role('Z'), all: cols.map((c) => c.id) };
  }
  const need = (ok, msg) => { if (!ok) throw new Error(msg); };

  /** Origin-style rules for which columns feed which role of each special plot. */
  App.plotSpecial = function (type) {
    const p = pick();
    const gr = App.makeGraph();
    const mk = (y, extra) => { const s = App.newSeries(gr, type, y); if (p.rows) s.rows = p.rows.slice(); if (p.X[0]) s.x = p.X[0]; return Object.assign(s, extra || {}); };
    const add = (s) => { gr.series.push(s); return s; };
    const zOrNextY = () => (p.Z[0] ? [p.Y[0], p.Z[0]] : [p.Y[0], p.Y[1]]);
    switch (type) {
      case 'contour': case 'contourLines': case 'heatmap': case 'surface3d': case 'wire3d': {
        if (!p.Z.length && p.Y.length >= 3) {             // columns as a virtual matrix
          add(mk(p.Y[0], { matrix: p.Y.slice() }));
          gr.g.xLabel = 'Column'; gr.g.yLabel = p.X[0] ? App.colLabel(p.X[0]) : 'Row'; gr.g.zLabel = 'Z';
        } else {
          const [y, z] = zOrNextY();
          need(y && z, 'Select X, Y and Z columns (set a column as Z with Column ▸ Set As ▸ Z), or three or more Y columns to plot as a matrix.');
          add(mk(y, { z }));
          gr.g.zLabel = App.colLabel(z);
        }
        gr.g.legend = false;                               // the color scale is the key for these
        break;
      }
      case 'scatter3d': case 'line3d': case 'ternary': {
        const [y, z] = zOrNextY();
        need(y && z, type === 'ternary' ? 'Select three columns: X (A), Y (B) and Z (C).' : 'Select X, Y and Z columns.');
        add(mk(y, { z, colorByZ: type === 'scatter3d' }));
        gr.g.zLabel = App.colLabel(z);
        break;
      }
      case 'bubble': case 'colormap': {
        need(p.Y.length >= 2 || (p.Y.length && p.Z.length), 'Select X and two Y columns: the second Y sets the ' + (type === 'bubble' ? 'bubble size' : 'color') + '.');
        const second = p.Z[0] || p.Y[1], third = p.Y[2];
        add(mk(p.Y[0], type === 'bubble' ? { sizeCol: second, colorCol: third || null, symbol: 'circle' } : { colorCol: second, symbol: 'circle' }));
        break;
      }
      case 'candlestick': case 'ohlc':
        need(p.Y.length >= 4, 'Select X (date) and four Y columns: Open, High, Low, Close.');
        add(mk(p.Y[3], { ohlc: p.Y.slice(0, 4) })); gr.g.legend = false;
        break;
      case 'hist2d': case 'density2d':
        need(p.Y.length >= 1, 'Select an X and a Y column.');
        add(mk(p.Y[0])); gr.g.legend = false;
        break;
      case 'pareto': case 'funnel': case 'windrose':
        need(p.Y.length >= 1, 'Select an X (categories) and a Y column.');
        add(mk(p.Y[0])); if (type !== 'windrose') gr.g.legend = false;
        if (type === 'pareto') gr.g.y2Label = 'Cumulative %';
        break;
      case 'waterfall': {
        need(p.Y.length >= 1, 'Select the Y columns for the curves.');
        p.Y.forEach((y) => add(mk(y)));
        const all = p.Y.flatMap((y) => App.num(y).filter(Number.isFinite));
        gr.g.wfOffsetY = all.length ? +((Math.max(...all) - Math.min(...all)) * 0.2).toPrecision(3) : 1;
        gr.g.wfOffsetX = 0; gr.g.wfFill = true;
        break;
      }
      default:
        need(p.Y.length >= 1, 'Select one or more Y columns.');
        p.Y.forEach((y) => add(mk(y)));
    }
    if (type === 'errband') gr.series.forEach((s) => need(s.yerr, 'An error band needs a Y error column (yEr±) right of the Y column.'));
    App.state.graphs.push(gr); App.changed('items');
    App.autoLabels(gr);
    App.changed('graph', gr.id);
    App.Win.open(gr.id);
    App.status(`${LABELS[type] || type}: plotted into ${gr.name}`);
    return gr;
  };
  App.SPECIAL_COLORMAPS = COLORMAPS;
})();

/* Graph-level options for waterfall, 3D, polar, ternary and stock graphs */
(function () {
  'use strict';
  const App = window.App;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${App.esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${App.esc(l)}</option>`).join('');
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  App.specialGraphDialog = function (gr) {
    const g = gr.g, v = (k, d) => App.esc(g[k] ?? d);
    App.dialog({
      title: 'Waterfall / 3D / Polar Options — ' + gr.name, width: 440,
      html: '<fieldset><legend>Waterfall</legend>' + fld('Y offset per curve', `<input data-k="wfOffsetY" type="number" step="any" value="${v('wfOffsetY', 1)}">`) +
        fld('X offset per curve', `<input data-k="wfOffsetX" type="number" step="any" value="${v('wfOffsetX', 0)}">`) +
        `<label class="chk"><input type="checkbox" data-k="wfFill"${g.wfFill ? ' checked' : ''}> Hide lines behind (fill under curves)</label></fieldset>` +
        '<fieldset><legend>3D</legend>' + fld('Z axis title', `<input data-k="zLabel" value="${v('zLabel', '')}">`) +
        fld('Z from', `<input data-k="zMin" value="${v('zMin', '')}" placeholder="auto">`) + fld('Z to', `<input data-k="zMax" value="${v('zMax', '')}" placeholder="auto">`) +
        fld('Aspect', `<select data-k="aspect3d">${opts([['cube', 'Cube'], ['data', 'Data ratio'], ['auto', 'Auto']], g.aspect3d || 'cube')}</select>`) +
        `<label class="chk"><input type="checkbox" data-k="scene3dBox"${g.scene3dBox !== false ? ' checked' : ''}> Show axis planes</label></fieldset>` +
        '<fieldset><legend>Polar</legend>' + fld('Direction', `<select data-k="polarDir">${opts([['counterclockwise', 'Counter-clockwise'], ['clockwise', 'Clockwise']], g.polarDir || 'counterclockwise')}</select>`) +
        fld('0° at', `<select data-k="polarRot">${opts([['0', 'East (right)'], ['90', 'North (top)'], ['180', 'West'], ['270', 'South']], String(g.polarRot ?? 0))}</select>`) +
        fld('Angle unit', `<select data-k="polarUnit">${opts([['degrees', 'Degrees'], ['radians', 'Radians']], g.polarUnit || 'degrees')}</select>`) + '</fieldset>' +
        '<fieldset><legend>Ternary / Stock</legend>' + fld('Ternary sum', `<input data-k="ternSum" type="number" value="${v('ternSum', '')}" placeholder="auto">`) +
        `<label class="chk"><input type="checkbox" data-k="rangeSlider"${g.rangeSlider ? ' checked' : ''}> Range slider under stock charts</label></fieldset>`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(b, d) {
        if (b !== 'ok') return;
        d.querySelectorAll('[data-k]').forEach((el) => { const k = el.dataset.k; g[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' && el.value !== '' ? +el.value : el.value; });
        App.changed('graph', gr.id);
      }
    });
  };
})();
