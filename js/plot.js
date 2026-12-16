/* PlotLab — graph rendering with Plotly, one figure per graph window (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const traceMap = {};   // graphId -> [seriesId per trace index]
  App.tool = 'pointer';  // pointer | zoom | pan | reader | text

  const fmt = (v) => {
    if (typeof v !== 'number') return String(v);
    if (!Number.isFinite(v)) return String(v);
    const a = Math.abs(v);
    return (a !== 0 && (a < 1e-3 || a >= 1e5)) ? v.toExponential(4) : (+v.toPrecision(6)).toString();
  };
  App.fmt = fmt;

  function hexA(hex, a) {
    const h = String(hex || '#000').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  App.hexA = hexA;

  /** Aligned x / y / error arrays for one series (rows with missing values dropped). */
  function seriesData(s, gr) {
    const g = gr ? gr.g : App.defaultGraph();
    const ycol = App.colById(s.y);
    if (!ycol) return null;
    const y = App.num(s.y);
    const xcol = s.x ? App.colById(s.x) : null;
    const xCategorical = !!xcol && (xcol.role === 'Label' || g.xType === 'category' || g.xType === 'date' ||
      (xcol.cells.some((v) => v !== '') && xcol.cells.every((v) => v === '' || Number.isNaN(App.toNum(v)))));
    const xr = xcol ? (xCategorical ? xcol.cells : App.num(s.x)) : y.map((_, i) => i + 1);
    const ye = s.yerr ? App.num(s.yerr) : null;
    const xe = s.xerr ? App.num(s.xerr) : null;
    const lab = s.labels ? App.raw(s.labels) : null;
    const out = { x: [], y: [], ye: ye ? [] : null, xe: xe ? [] : null, text: lab ? [] : null, rowIdx: [], categorical: xCategorical };
    const needX = !['histogram', 'box', 'violin'].includes(s.type);
    const r1 = s.rows ? Math.max(0, s.rows[0]) : 0;
    const r2 = s.rows ? Math.min(y.length - 1, s.rows[1]) : y.length - 1;
    for (let i = r1; i <= r2; i++) {
      if (!Number.isFinite(y[i])) continue;
      if (needX && (xCategorical ? (xr[i] === '' || xr[i] == null) : !Number.isFinite(xr[i]))) continue;
      out.x.push(xr[i]); out.y.push(y[i]); out.rowIdx.push(i);
      if (ye) out.ye.push(Number.isFinite(ye[i]) ? ye[i] : 0);
      if (xe) out.xe.push(Number.isFinite(xe[i]) ? xe[i] : 0);
      if (lab) out.text.push(lab[i]);
    }
    return out;
  }
  App.seriesData = seriesData;

  function seriesName(s) {
    if (s.name) return s.name;
    if (s.type === 'fit') return 'Fit';
    const c = App.colById(s.y);
    return c ? (c.longName || App.colShort(s.y)) : '(deleted)';
  }
  App.colShort = (id) => { const ci = App.colInfo(id); return ci ? App.colLetter(ci.index) : '?'; };
  App.seriesName = seriesName;

  function buildTrace(s, gr) {
    const g = gr.g;
    const base = { name: seriesName(s), visible: s.visible === false ? 'legendonly' : true, opacity: s.opacity ?? 1, showlegend: s.showLegend !== false };
    const line = { color: s.color, width: s.lineWidth ?? 1.5, dash: s.dash || 'solid' };
    const marker = { color: s.symbolFill === false ? 'rgba(0,0,0,0)' : s.color, size: s.markerSize ?? 8, symbol: s.symbol || 'square',
                     line: { color: s.markerEdge || s.color, width: s.markerEdgeWidth ?? (s.symbolFill === false ? 1.5 : 0) } };
    const yaxis = s.yaxis === 'y2' ? 'y2' : 'y';

    if (s.type === 'fit') {
      if (!s.fitData) return null;
      return Object.assign(base, { type: 'scatter', mode: 'lines', x: s.fitData.x, y: s.fitData.y, line, yaxis,
                                   hovertemplate: 'Fit<br>x=%{x}<br>y=%{y}<extra></extra>' });
    }
    const d = seriesData(s, gr);
    if (!d) return null;
    const ebar = (arr) => (arr && s.showErr !== false ? { type: 'data', array: arr, visible: true, color: s.errColor || s.color, thickness: s.errWidth ?? 1, width: s.capWidth ?? 4 } : undefined);
    const errY = ebar(d.ye), errX = ebar(d.xe);
    const text = d.text || undefined;
    const scatter = (mode, extra) => Object.assign(base, {
      type: d.x.length > 20000 ? 'scattergl' : 'scatter', mode: s.showValues ? mode + '+text' : mode,
      x: d.x, y: d.y, line, marker, error_y: errY, error_x: errX, yaxis,
      text: s.showValues ? (text || d.y.map(fmt)) : text, textposition: s.labelPos || 'top center', connectgaps: false
    }, extra || {});

    switch (s.type) {
      case 'line': return scatter('lines');
      case 'scatter': return scatter('markers');
      case 'linesymbol': return scatter('lines+markers');
      case 'spline': return scatter(s.showSymbols ? 'lines+markers' : 'lines', { line: Object.assign(line, { shape: 'spline', smoothing: 1 }) });
      case 'step': return scatter('lines', { line: Object.assign(line, { shape: s.stepShape || 'hv' }) });
      case 'area': return scatter('lines', { fill: s.fillTo || 'tozeroy', fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.35), stackgroup: s.stack ? 'stack' : undefined });
      case 'bar':
      case 'hbar': {
        const h = s.type === 'hbar';
        return Object.assign(base, {
          type: 'bar', orientation: h ? 'h' : 'v', x: h ? d.y : d.x, y: h ? d.x : d.y, yaxis,
          marker: { color: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.85), line: { color: s.color, width: s.lineWidth ?? 1 }, pattern: s.pattern ? { shape: s.pattern } : undefined },
          error_y: h ? undefined : errY, error_x: h ? errY : undefined,
          text: s.showValues ? d.y.map(fmt) : text, textposition: s.showValues ? 'outside' : undefined,
          width: s.barWidth ? +s.barWidth : undefined
        });
      }
      case 'histogram': {
        const bins = +(s.bins || g.histBins) || undefined;
        return Object.assign(base, {
          type: 'histogram', x: d.y, nbinsx: bins, histnorm: s.histnorm || '', cumulative: { enabled: !!s.cumulative },
          marker: { color: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.7), line: { color: s.color, width: s.lineWidth ?? 1 } }, yaxis
        });
      }
      case 'box':
        return Object.assign(base, { type: 'box', y: d.y, boxpoints: s.points ?? 'outliers', boxmean: s.boxMean ?? 'sd', jitter: 0.4, pointpos: 0,
                                     marker: { color: s.color, size: (s.markerSize ?? 8) * 0.7, symbol: s.symbol }, line: { color: s.color, width: s.lineWidth ?? 1.5 },
                                     fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.25), yaxis });
      case 'violin':
        return Object.assign(base, { type: 'violin', y: d.y, points: s.points ?? 'outliers', box: { visible: true }, meanline: { visible: true },
                                     line: { color: s.color }, fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.3), marker: { color: s.color }, yaxis });
      case 'pie':
        return Object.assign(base, { type: 'pie', values: d.y, labels: d.x, hole: s.hole ? +s.hole : 0, textinfo: 'label+percent', sort: false,
                                     marker: { colors: d.y.map((_, i) => App.PALETTE[(i + 1) % App.PALETTE.length]), line: { color: '#000', width: 1 } } });
      default: return scatter('lines');
    }
  }

  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

  function axis(g, which) {
    const pick = (x, y, y2) => (which === 'x' ? x : which === 'y' ? y : y2);
    const type = pick(g.xType, g.yType, g.y2Type);
    const reverse = pick(g.xReverse, g.yReverse, false);
    const dtick = num(pick(g.xTickStep, g.yTickStep, ''));
    const tickformat = pick(g.tickFormatX, g.tickFormatY, '');
    const a = {
      title: { text: pick(g.xLabel, g.yLabel, g.y2Label), standoff: 8 },
      type: type === 'linear' ? 'linear' : type,
      showline: true, linecolor: g.fontColor, linewidth: g.axisWidth,
      mirror: g.frame ? (g.mirrorTicks ? 'ticks' : true) : false,
      ticks: g.ticks === 'none' ? '' : g.ticks, ticklen: g.tickLen, tickwidth: g.axisWidth, tickcolor: g.fontColor,
      showgrid: g.grid, gridcolor: g.gridColor, zeroline: g.zeroLine, zerolinecolor: '#999',
      tickformat: tickformat || undefined, exponentformat: 'power', automargin: true,
      showspikes: App.tool === 'reader', spikemode: 'across', spikethickness: 1, spikecolor: '#888', spikedash: 'dot'
    };
    if (dtick && type !== 'log') a.dtick = dtick;
    if (g.minorTicks && g.ticks !== 'none' && type !== 'category') {
      a.minor = { ticks: g.ticks, ticklen: Math.max(2, g.tickLen / 2), tickcolor: g.fontColor, showgrid: g.minorGrid, gridcolor: hexA(g.gridColor, 0.5) };
    }
    let lo = num(pick(g.xMin, g.yMin, g.y2Min)), hi = num(pick(g.xMax, g.yMax, g.y2Max));
    if (type === 'log') { lo = lo > 0 ? Math.log10(lo) : null; hi = hi > 0 ? Math.log10(hi) : null; }
    if (lo != null && hi != null) { a.range = reverse ? [hi, lo] : [lo, hi]; a.autorange = false; }
    else if (lo != null) { a.range = [lo, null]; a.autorange = reverse ? 'max reversed' : 'max'; }
    else if (hi != null) { a.range = [null, hi]; a.autorange = reverse ? 'min reversed' : 'min'; }
    else if (reverse) a.autorange = 'reversed';
    return a;
  }

  const LEGEND = {
    topright: { x: 0.98, y: 0.98, xanchor: 'right', yanchor: 'top' },
    topleft: { x: 0.02, y: 0.98, xanchor: 'left', yanchor: 'top' },
    bottomright: { x: 0.98, y: 0.02, xanchor: 'right', yanchor: 'bottom' },
    bottomleft: { x: 0.02, y: 0.02, xanchor: 'left', yanchor: 'bottom' },
    outside: { x: 1.04, y: 1, xanchor: 'left', yanchor: 'top' },
    below: { x: 0.5, y: -0.18, xanchor: 'center', yanchor: 'top', orientation: 'h' }
  };

  function annotations(gr) {
    const g = gr.g;
    const notes = [];
    let k = 0;
    gr.series.forEach((s) => {
      if (s.type !== 'fit' || !s.showLabel || !s.fitResult) return;
      const r = s.fitResult;
      const lines = [`<b>${s.name || 'Fit'}</b>`, r.equation];
      Object.keys(r.params).forEach((p) => {
        const e = r.errors && Number.isFinite(r.errors[p]) ? ` ± ${fmt(r.errors[p])}` : '';
        lines.push(`${p} = ${fmt(r.params[p])}${e}`);
      });
      lines.push(`R² = ${fmt(r.r2)}`);
      notes.push({ xref: 'paper', yref: 'paper', x: s.labelX ?? 0.98, y: s.labelY ?? (0.98 - k * 0.32), xanchor: 'right', yanchor: 'top',
                   text: lines.join('<br>'), showarrow: false, align: 'left', bgcolor: 'rgba(255,255,255,0.9)',
                   bordercolor: '#000', borderwidth: 1, borderpad: 4, font: { size: Math.round(g.fontSize * 0.75) }, _fitId: s.id });
      k++;
    });
    (g.notes || []).forEach((n) => {
      notes.push({ xref: 'paper', yref: 'paper', x: n.x, y: n.y, text: n.text, showarrow: false, font: { size: n.size || g.fontSize, color: n.color || g.fontColor },
                   xanchor: 'left', yanchor: 'middle', _noteId: n.id });
    });
    return notes;
  }

  function build(gr) {
    const g = gr.g;
    const traces = [];
    const ids = [];
    gr.series.forEach((s) => { const t = buildTrace(s, gr); if (t) { traces.push(t); ids.push(s.id); } });
    traceMap[gr.id] = ids;
    const hasPie = traces.some((t) => t.type === 'pie');
    const hasY2 = gr.series.some((s) => s.yaxis === 'y2');
    const layout = {
      title: { text: g.title, font: { size: g.titleSize } },
      font: { family: g.font, size: g.fontSize, color: g.fontColor },
      paper_bgcolor: g.bg, plot_bgcolor: g.plotBg,
      showlegend: g.legend && traces.length > 0,
      legend: Object.assign({ bgcolor: 'rgba(255,255,255,0.85)', bordercolor: g.legendBox ? g.fontColor : 'rgba(0,0,0,0)', borderwidth: g.legendBox ? 1 : 0 },
                            LEGEND[g.legendPos] || LEGEND.topleft),
      margin: { l: 70, r: hasY2 ? 70 : 24, t: g.title ? 50 : 20, b: 60 },
      barmode: g.barMode, hovermode: App.tool === 'reader' ? 'closest' : g.hoverMode,
      dragmode: App.tool === 'zoom' ? 'zoom' : App.tool === 'pan' ? 'pan' : false,
      annotations: annotations(gr),
      autosize: true
    };
    if (!hasPie) {
      layout.xaxis = axis(g, 'x');
      layout.yaxis = axis(g, 'y');
      if (hasY2) {
        layout.yaxis.mirror = false;
        layout.yaxis2 = Object.assign(axis(g, 'y2'), { overlaying: 'y', side: 'right', mirror: false, showgrid: false });
      }
    }
    return { traces, layout };
  }

  const config = {
    responsive: false, displaylogo: false, displayModeBar: false, scrollZoom: false, doubleClick: false,
    edits: { titleText: false, axisTitleText: true, legendPosition: true, annotationPosition: true, legendText: true }
  };

  function render(id) {
    const gr = App.graph(id);
    const el = document.getElementById('plot-' + id);
    if (!gr || !el) return;
    const { traces, layout } = build(gr);
    if (el.clientWidth > 20 && el.clientHeight > 20) { layout.autosize = false; layout.width = el.clientWidth; layout.height = el.clientHeight; }
    Plotly.react(el, traces, layout, config);
    if (!el._plSync) attachSync(el, gr.id);
  }

  function attachSync(el, id) {
    el._plSync = true;
    el.on('plotly_relayout', (ev) => {
      const gr = App.graph(id);
      if (!gr) return;
      const g = gr.g;
      let changed = false;
      const map = { 'title.text': 'title', 'xaxis.title.text': 'xLabel', 'yaxis.title.text': 'yLabel', 'yaxis2.title.text': 'y2Label' };
      Object.keys(map).forEach((k) => { if (k in ev) { g[map[k]] = ev[k]; changed = true; } });
      if ('legend.x' in ev) { /* user dragged the legend: keep Plotly's position until next style change */ }
      Object.keys(ev).forEach((k) => {
        const m = k.match(/^annotations\[(\d+)\]\.(x|y|text)$/);
        if (!m) return;
        const ann = el.layout.annotations[+m[1]];
        if (!ann) return;
        if (ann._fitId) {
          const s = gr.series.find((x) => x.id === ann._fitId);
          if (s && m[2] !== 'text') { s[m[2] === 'x' ? 'labelX' : 'labelY'] = ev[k]; changed = true; }
        } else if (ann._noteId) {
          const n = g.notes.find((x) => x.id === ann._noteId);
          if (n) { n[m[2]] = ev[k]; changed = true; }
        }
      });
      if (changed) App.emit('changed', { kind: 'graph', id });
    });
    el.on('plotly_restyle', (ev) => {
      const [upd, idx] = ev;
      const gr = App.graph(id);
      if (gr && upd && upd.name && idx) {
        idx.forEach((i, j) => { const s = gr.series.find((x) => x.id === traceMap[id][i]); if (s) s.name = Array.isArray(upd.name) ? upd.name[j] : upd.name; });
        App.emit('changed', { kind: 'graph', id });
        App.emit('objects');
      }
    });
  }

  /** Paper coordinates (0..1) of a client point over a graph, or null when outside the plot area. */
  App.paperCoords = function (id, clientX, clientY) {
    const el = document.getElementById('plot-' + id);
    if (!el || !el._fullLayout) return null;
    const b = el.getBoundingClientRect(), sz = el._fullLayout._size;
    return { x: (clientX - b.left - sz.l) / sz.w, y: 1 - (clientY - b.top - sz.t) / sz.h };
  };

  App.traceSeriesId = (gid, i) => (traceMap[gid] || [])[i];
  App.renderGraph = render;
  App.renderAllGraphs = () => App.state.graphs.forEach((g) => render(g.id));
  App.resizeGraph = (id) => { const el = document.getElementById('plot-' + id); if (el && el._fullLayout) render(id); };

  App.exportImage = function (id, format) {
    const gr = App.graph(id);
    const el = document.getElementById('plot-' + id);
    if (!gr || !el) return Promise.reject(new Error('Open the graph window first'));
    return Plotly.downloadImage(el, { format, filename: gr.name, scale: format === 'svg' ? 1 : (+gr.g.exportScale || 3),
                                      width: +gr.g.pageW || el.clientWidth, height: +gr.g.pageH || el.clientHeight });
  };
  App.graphImage = function (id) {
    const gr = App.graph(id);
    const el = document.getElementById('plot-' + id);
    return Plotly.toImage(el, { format: 'png', scale: 2, width: +gr.g.pageW || el.clientWidth, height: +gr.g.pageH || el.clientHeight });
  };

  App.on('graph', (id) => render(id));
  const usesBook = (gr, bookId) => {
    const b = App.book(bookId);
    if (!b) return true;
    const ids = new Set(b.columns.map((c) => c.id));
    return gr.series.some((s) => ids.has(s.y) || ids.has(s.x) || ids.has(s.yerr) || ids.has(s.xerr) || ids.has(s.labels));
  };
  ['cells', 'book'].forEach((evt) => App.on(evt, (bookId) => App.state.graphs.forEach((gr) => { if (usesBook(gr, bookId)) render(gr.id); })));
})();
