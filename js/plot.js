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
    const masked = new Set([...(ycol.mask || []), ...((xcol && xcol.mask) || [])]);
    out.masked = { x: [], y: [] };
    for (let i = r1; i <= r2; i++) {
      if (!Number.isFinite(y[i])) continue;
      if (masked.has(i)) { if (Number.isFinite(xr[i]) || xCategorical) { out.masked.x.push(xr[i]); out.masked.y.push(y[i]); } continue; }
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
    const yaxis = App.yAxisId(s.layer || 0, s.yaxis);
    const xaxis = App.xAxisId(s.layer || 0);

    if (s.type === 'fit') {
      if (!s.fitData) return null;
      return Object.assign(base, { type: 'scatter', mode: 'lines', x: s.fitData.x, y: s.fitData.y, line, yaxis, xaxis,
                                   hovertemplate: 'Fit<br>x=%{x}<br>y=%{y}<extra></extra>' });
    }
    const d = seriesData(s, gr);
    if (!d) return null;
    const ebar = (arr) => (arr && s.showErr !== false ? { type: 'data', array: arr, visible: true, color: s.errColor || s.color, thickness: s.errWidth ?? 1, width: s.capWidth ?? 4 } : undefined);
    const errY = ebar(d.ye), errX = ebar(d.xe);
    const text = d.text || undefined;
    const scatter = (mode, extra) => Object.assign(base, {
      type: d.x.length > 20000 ? 'scattergl' : 'scatter', mode: s.showValues ? mode + '+text' : mode,
      x: d.x, y: d.y, line, marker, error_y: errY, error_x: errX, yaxis, xaxis,
      text: s.showValues ? (text || d.y.map(fmt)) : text, textposition: s.labelPos || 'top center', connectgaps: false
    }, extra || {});

    if (App.TRACE_TYPES && App.TRACE_TYPES[s.type]) return App.TRACE_TYPES[s.type]({ s, gr, g, base, line, marker, yaxis, xaxis, d, errY, errX, scatter, hexA, fmt });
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
          type: 'bar', orientation: h ? 'h' : 'v', x: h ? d.y : d.x, y: h ? d.x : d.y, yaxis, xaxis,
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
          marker: { color: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.7), line: { color: s.color, width: s.lineWidth ?? 1 } }, yaxis, xaxis
        });
      }
      case 'box':
        return Object.assign(base, { type: 'box', y: d.y, boxpoints: s.points ?? 'outliers', boxmean: s.boxMean ?? 'sd', jitter: 0.4, pointpos: 0,
                                     marker: { color: s.color, size: (s.markerSize ?? 8) * 0.7, symbol: s.symbol }, line: { color: s.color, width: s.lineWidth ?? 1.5 },
                                     fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.25), yaxis, xaxis });
      case 'violin':
        return Object.assign(base, { type: 'violin', y: d.y, points: s.points ?? 'outliers', box: { visible: true }, meanline: { visible: true },
                                     line: { color: s.color }, fillcolor: hexA(s.fillColor || s.color, s.fillAlpha ?? 0.3), marker: { color: s.color }, yaxis, xaxis });
      case 'pie':
        return Object.assign(base, { type: 'pie', values: d.y, labels: d.x, hole: s.hole ? +s.hole : 0, textinfo: 'label+percent', sort: false,
                                     marker: { colors: d.y.map((_, i) => App.PALETTE[(i + 1) % App.PALETTE.length]), line: { color: '#000', width: 1 } } });
      default: return scatter('lines');
    }
  }

  /* ---- per-object text styles: { font, size, color, bold, italic } ---- */
  const styleOf = (g, key) => (g.styles && g.styles[key]) || {};
  const fontOf = (g, st, size) => ({ family: st.font || g.font, size: st.size || size, color: st.color || g.fontColor });
  const deco = (text, st) => { if (!text) return text; let t = text; if (st.bold) t = `<b>${t}</b>`; if (st.italic) t = `<i>${t}</i>`; return t; };
  App.textStyle = { styleOf, fontOf, deco };

  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

  function axis(g, which) {
    const pick = (x, y, y2) => (which === 'x' ? x : which === 'y' ? y : y2);
    const type = pick(g.xType, g.yType, g.y2Type);
    const reverse = pick(g.xReverse, g.yReverse, false);
    const dtick = num(pick(g.xTickStep, g.yTickStep, ''));
    const tickformat = pick(g.tickFormatX, g.tickFormatY, '');
    const a = {
      title: { text: deco(pick(g.xLabel, g.yLabel, g.y2Label), styleOf(g, which + 'Title')), standoff: 8, font: fontOf(g, styleOf(g, which + 'Title'), g.fontSize) },
      tickfont: Object.assign(fontOf(g, styleOf(g, which + 'Ticks'), g.fontSize), styleOf(g, which + 'Ticks').bold ? { weight: 'bold' } : {}, styleOf(g, which + 'Ticks').italic ? { style: 'italic' } : {}),
      type: type === 'linear' ? 'linear' : type,
      showline: true, linecolor: g.fontColor, linewidth: g.axisWidth,
      mirror: g.frame ? (g.mirrorTicks ? 'ticks' : true) : false,
      ticks: g.ticks === 'none' ? '' : g.ticks, ticklen: g.tickLen, tickwidth: g.axisWidth, tickcolor: g.fontColor,
      showgrid: g.grid, gridcolor: g.gridColor, zeroline: g.zeroLine, zerolinecolor: '#999',
      tickformat: tickformat || undefined, exponentformat: 'power', automargin: true,
      showspikes: App.tool === 'reader', spikemode: 'across', spikethickness: 1, spikecolor: '#888', spikedash: 'dot'
    };
    if (dtick && type !== 'log') a.dtick = dtick;
    if (App.applyTickLabels) App.applyTickLabels(a, g['tl_' + which], type);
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

  function legendLayout(g) {
    const st = styleOf(g, 'legend');
    const font = Object.assign(fontOf(g, st, g.fontSize), st.bold ? { weight: 'bold' } : {}, st.italic ? { style: 'italic' } : {});
    const pos = g.legendPos === 'custom' && Number.isFinite(+g.legendX) && Number.isFinite(+g.legendY)
      ? { x: +g.legendX, y: +g.legendY, xanchor: g.legendXAnchor || 'left', yanchor: g.legendYAnchor || 'top' } : Object.assign({}, LEGEND[g.legendPos] || LEGEND.topleft);
    const bgA = g.legendBgOpacity != null && g.legendBgOpacity !== '' ? +g.legendBgOpacity : 0.85;
    const out = Object.assign({ font, bgcolor: g.legendBgNone ? 'rgba(0,0,0,0)' : hexA(g.legendBg || '#ffffff', bgA),
      bordercolor: g.legendBox ? (g.legendBorderColor || g.fontColor) : 'rgba(0,0,0,0)', borderwidth: g.legendBox ? +(g.legendBorderWidth || 1) : 0 }, pos);
    if (g.legendOrient) out.orientation = g.legendOrient;
    if (g.legendReverse) out.traceorder = 'reversed';
    if (g.legendTitle) out.title = { text: deco(g.legendTitle, st), font };
    if (g.legendItemWidth) out.itemwidth = Math.max(30, +g.legendItemWidth);
    if (g.legendGap != null && g.legendGap !== '') out.tracegroupgap = +g.legendGap;
    if (g.legendSymbolSize === 'constant') out.itemsizing = 'constant';
    out.itemclick = false; out.itemdoubleclick = false;   // Origin-style: clicking selects the legend instead of hiding plots
    return out;
  }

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
      const dom = App.layerDomain(gr, s.layer || 0);
      notes.push({ xref: 'paper', yref: 'paper', x: s.labelX ?? dom.x[1] - 0.02 * (dom.x[1] - dom.x[0]), y: s.labelY ?? (dom.y[1] - 0.02 - k * 0.32 * (dom.y[1] - dom.y[0])), xanchor: 'right', yanchor: 'top',
                   text: lines.join('<br>'), showarrow: false, align: 'left', bgcolor: 'rgba(255,255,255,0.9)',
                   bordercolor: '#000', borderwidth: 1, borderpad: 4, font: fontOf(g, s.labelStyle || {}, Math.round(g.fontSize * 0.75)), _fitId: s.id });
      if (s.labelStyle && (s.labelStyle.bold || s.labelStyle.italic)) notes[notes.length - 1].text = deco(notes[notes.length - 1].text, s.labelStyle);
      k++;
    });
    (g.notes || []).forEach((n) => {
      notes.push({ xref: 'paper', yref: 'paper', x: n.x, y: n.y, text: deco(n.text, n), showarrow: false, font: fontOf(g, n, g.fontSize),
                   textangle: -(+n.angle || 0), bgcolor: n.bg || 'rgba(0,0,0,0)', bordercolor: n.border || 'rgba(0,0,0,0)', borderwidth: n.border ? 1 : 0, borderpad: 3,
                   align: 'left', xanchor: 'left', yanchor: 'middle', _noteId: n.id });
    });
    (g.arrows || []).forEach((a) => {
      notes.push({ xref: a.xref || 'x', yref: a.yref || 'y', axref: a.xref || 'x', ayref: a.yref || 'y', x: a.x, y: a.y, ax: a.ax, ay: a.ay, text: '',
                   showarrow: true, arrowhead: a.head ?? 2, arrowsize: a.size ?? 1.2, arrowwidth: a.width ?? 1.5, arrowcolor: a.color || g.fontColor,
                   startarrowhead: a.head ?? 2, startarrowsize: a.size ?? 1.2, arrowside: a.both ? 'end+start' : 'end', _arrowId: a.id });
    });
    return notes;
  }

  /* ---- reference lines and drawn shapes ---- */
  function shapes(gr) {
    const g = gr.g, out = [];
    (g.refLines || []).forEach((r) => {
      const k = r.layer || 0, xa = App.xAxisId(k), ya = App.yAxisId(k, 'y');
      const line = { color: r.color || '#e41a1c', width: r.width ?? 1.5, dash: r.dash || 'dash' };
      out.push(r.axis === 'x' ? { type: 'line', xref: xa, yref: ya + ' domain', x0: +r.value, x1: +r.value, y0: 0, y1: 1, line, _refId: r.id }
                              : { type: 'line', xref: xa + ' domain', yref: ya, x0: 0, x1: 1, y0: +r.value, y1: +r.value, line, _refId: r.id });
    });
    (g.shapes || []).forEach((sh) => {
      const o = JSON.parse(JSON.stringify(sh));
      delete o.id;
      out.push(Object.assign(o, { editable: true, _shapeId: sh.id }));
    });
    return out;
  }
  function refLabels(gr) {
    return (gr.g.refLines || []).filter((r) => r.label).map((r) => {
      const k = r.layer || 0, xa = App.xAxisId(k), ya = App.yAxisId(k, 'y');
      return r.axis === 'x'
        ? { xref: xa, yref: ya + ' domain', x: +r.value, y: 1, text: r.label, showarrow: false, xanchor: 'left', yanchor: 'top', xshift: 3, font: { color: r.color || '#e41a1c', size: Math.round(gr.g.fontSize * 0.8) }, _refId: r.id }
        : { xref: xa + ' domain', yref: ya, x: 1, y: +r.value, text: r.label, showarrow: false, xanchor: 'right', yanchor: 'bottom', font: { color: r.color || '#e41a1c', size: Math.round(gr.g.fontSize * 0.8) }, _refId: r.id };
    });
  }

  function build(gr) {
    const g = gr.g;
    const traces = [];
    const ids = [];
    gr.series.forEach((s) => {
      const t = buildTrace(s, gr);
      [].concat(t || []).forEach((tr) => { traces.push(tr); ids.push(s.id); });
      const d = t && g.showMasked !== false && s.type !== 'fit' ? (seriesData(s, gr) || {}).masked : null;      // masked points drawn as red, Origin-style
      if (d && d.x.length && ['line', 'scatter', 'linesymbol', 'spline', 'step'].includes(s.type)) {
        traces.push({ type: 'scatter', mode: 'markers', x: d.x, y: d.y, name: 'masked', showlegend: false, hoverinfo: 'x+y',
                      marker: { color: '#ff0000', size: (s.markerSize ?? 8), symbol: s.symbol || 'square' }, xaxis: App.xAxisId(s.layer || 0), yaxis: App.yAxisId(s.layer || 0, s.yaxis) });
        ids.push(s.id);
      }
    });
    traceMap[gr.id] = ids;
    const NONCART = ['pie', 'surface', 'scatter3d', 'mesh3d', 'scatterpolar', 'scatterpolargl', 'barpolar', 'scatterternary', 'sunburst', 'treemap', 'funnelarea', 'sankey'].concat(App.NONCART_EXTRA || []);
    const hasPie = traces.length > 0 && traces.every((t) => NONCART.includes(t.type));
    const nL = 1 + (g.layers || []).length;
    const on = (k, ax) => gr.series.some((x) => (x.layer || 0) === k && (x.yaxis || 'y') === ax);
    const layout = {
      title: { text: deco(g.title, styleOf(g, 'title')), font: fontOf(g, styleOf(g, 'title'), g.titleSize) },
      font: { family: g.font, size: g.fontSize, color: g.fontColor },
      paper_bgcolor: g.bg, plot_bgcolor: g.plotBg,
      showlegend: g.legend && traces.length > 0,
      legend: legendLayout(g),
      margin: { l: 70, r: on(0, 'y2') || on(0, 'y3') ? 70 : 24, t: g.title ? 50 : 20, b: 60 },
      barmode: g.barMode, barnorm: g.barNorm || '', bargap: g.barGap != null && g.barGap !== '' ? +g.barGap : undefined, hovermode: App.tool === 'reader' ? 'closest' : g.hoverMode,
      dragmode: { zoom: 'zoom', pan: 'pan', line: 'drawline', arrow: 'drawline', rect: 'drawrect', ellipse: 'drawcircle', freehand: 'drawopenpath' }[App.tool] || false,
      newshape: { line: { color: g.drawColor || '#e41a1c', width: 2 }, fillcolor: 'rgba(0,0,0,0)', opacity: 1 },
      annotations: annotations(gr).concat(refLabels(gr)),
      shapes: shapes(gr),
      autosize: true
    };
    if (!hasPie) {
      for (let k = 0; k < nL; k++) {
        const L = App.layerAx(gr, k), dom = App.layerDomain(gr, k);
        const xid = App.xAxisId(k), yid = App.yAxisId(k, 'y');
        const xk = 'xaxis' + xid.slice(1), yk = 'yaxis' + yid.slice(1);
        const dx = dom.x.slice();
        const extraR = k === 0 && on(0, 'y3'), extraL = k === 0 && on(0, 'y4');
        if (extraR) dx[1] = dx[0] + (dx[1] - dx[0]) * 0.88;
        if (extraL) dx[0] = dx[0] + (dom.x[1] - dom.x[0]) * 0.1;
        layout[xk] = Object.assign(axis(L, 'x'), { domain: dx, anchor: yid });
        layout[yk] = Object.assign(axis(L, 'y'), { domain: dom.y, anchor: xid });
        if (L.hideXTickLabels) layout[xk].showticklabels = false;
        if (k > 0 && g.layers[k - 1].linkX) Object.assign(layout[xk], { matches: 'x' });
        if (on(k, 'y2')) {
          const y2 = App.yAxisId(k, 'y2');
          layout[yk].mirror = false;
          layout['yaxis' + y2.slice(1)] = Object.assign(axis(L, 'y2'), { overlaying: yid, side: 'right', anchor: xid, mirror: false, showgrid: false });
        }
        if (extraR || extraL) {
          layout[yk].mirror = false; layout[xk].mirror = false;
          [['y3', extraR, 'right', dom.x[1]], ['y4', extraL, 'left', dom.x[0]]].forEach(([ax, use, side, pos]) => {
            if (!use) return;
            const first = gr.series.find((x) => (x.layer || 0) === 0 && x.yaxis === ax);
            const a = axis(Object.assign({}, L, { y2Label: g[ax + 'Label'] || (first ? App.colLabel(first.y) : ''), y2Min: g[ax + 'Min'] || '', y2Max: g[ax + 'Max'] || '', y2Type: 'linear', tl_y2: g['tl_' + ax] }), 'y2');
            Object.assign(a, { overlaying: 'y', side, anchor: 'free', position: pos, mirror: false, showgrid: false, linecolor: first ? first.color : g.fontColor, tickcolor: first ? first.color : g.fontColor });
            a.title.font = Object.assign({}, a.title.font, { color: first ? first.color : g.fontColor });
            layout['yaxis' + ax.slice(1)] = a;
          });
        }
      }
    }
    (App.layoutHooks || []).forEach((fn) => fn(layout, gr, traces));
    return { traces, layout };
  }

  const config = {
    responsive: false, displaylogo: false, displayModeBar: false, scrollZoom: false, doubleClick: false,
    edits: { titleText: false, axisTitleText: false, legendPosition: true, annotationPosition: true, annotationTail: true, legendText: false, shapePosition: true }
  };

  function render(id) {
    const gr = App.graph(id);
    const el = document.getElementById('plot-' + id);
    if (!gr || !el) return;
    const { traces, layout } = build(gr);
    if (el.clientWidth > 20 && el.clientHeight > 20) { layout.autosize = false; layout.width = el.clientWidth; layout.height = el.clientHeight; }
    Plotly.react(el, traces, layout, config);
    el._plShapeCount = layout.shapes.length;
    if (App.paintTextSelection) App.paintTextSelection(id);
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
      if ('legend.x' in ev || 'legend.y' in ev) {          // the legend was dragged: keep it there
        const L = el.layout.legend || {};
        g.legendPos = 'custom'; g.legendX = +(ev['legend.x'] ?? L.x).toFixed(4); g.legendY = +(ev['legend.y'] ?? L.y).toFixed(4);
        g.legendXAnchor = ev['legend.xanchor'] || L.xanchor || 'left'; g.legendYAnchor = ev['legend.yanchor'] || L.yanchor || 'top';
        changed = true;
      }
      Object.keys(ev).forEach((k) => {
        const m = k.match(/^annotations\[(\d+)\]\.(x|y|ax|ay|text)$/);
        if (!m) return;
        const ann = el.layout.annotations[+m[1]];
        if (!ann) return;
        if (ann._fitId) {
          const s = gr.series.find((x) => x.id === ann._fitId);
          if (s && m[2] !== 'text') { s[m[2] === 'x' ? 'labelX' : 'labelY'] = ev[k]; changed = true; }
        } else if (ann._arrowId) {
          const a = (g.arrows || []).find((x) => x.id === ann._arrowId);
          if (a && m[2] !== 'text') { a[m[2]] = ev[k]; changed = true; }
        } else if (ann._noteId) {
          const n = g.notes.find((x) => x.id === ann._noteId);
          if (n) { n[m[2]] = ev[k]; changed = true; }
        }
      });
      // shapes moved / resized
      Object.keys(ev).forEach((k) => {
        const m = k.match(/^shapes\[(\d+)\]\.(x0|x1|y0|y1|path)$/);
        if (!m) return;
        const sh = el.layout.shapes[+m[1]];
        const mine = sh && sh._shapeId && (g.shapes || []).find((x) => x.id === sh._shapeId);
        if (mine) { mine[m[2]] = ev[k]; changed = true; }
      });
      // a new shape was drawn with a drawing tool
      if (Array.isArray(ev.shapes)) {
        const fresh = ev.shapes.slice(el._plShapeCount || 0);
        fresh.forEach((sh) => {
          const o = { id: App.newId('sh'), type: sh.type, xref: sh.xref, yref: sh.yref, line: { color: (sh.line && sh.line.color) || '#e41a1c', width: (sh.line && sh.line.width) || 2, dash: (sh.line && sh.line.dash) || 'solid' },
                      fillcolor: sh.fillcolor || 'rgba(0,0,0,0)', opacity: sh.opacity ?? 1 };
          if (sh.type === 'path') o.path = sh.path; else Object.assign(o, { x0: sh.x0, x1: sh.x1, y0: sh.y0, y1: sh.y1 });
          if (App.tool === 'arrow' && sh.type === 'line') {
            g.arrows = g.arrows || [];
            g.arrows.push({ id: App.newId('ar'), xref: sh.xref, yref: sh.yref, x: sh.x1, y: sh.y1, ax: sh.x0, ay: sh.y0, color: o.line.color, width: 1.5, head: 2, size: 1.2 });
          } else { g.shapes = g.shapes || []; g.shapes.push(o); }
        });
        if (fresh.length) { setTimeout(() => { App.setTool && App.setTool('pointer'); App.changed('graph', id); }); return; }
      }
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

  /* ---- layers: layer 0 lives in gr.g; layers 1.. in gr.g.layers[k-1] = { id, domain:{x,y}, ax:{axis settings}, linkX } ---- */
  App.AXIS_KEYS = ['xLabel', 'yLabel', 'y2Label', 'xType', 'yType', 'y2Type', 'xMin', 'xMax', 'yMin', 'yMax', 'y2Min', 'y2Max', 'xReverse', 'yReverse', 'xTickStep', 'yTickStep', 'tickFormatX', 'tickFormatY'];
  App.xAxisId = (k) => (k ? 'x' + k * 10 : 'x');
  App.yAxisId = (k, which) => (k ? 'y' + (k * 10 + (which === 'y2' ? 1 : 0)) : ({ y2: 'y2', y3: 'y3', y4: 'y4' }[which] || 'y'));
  App.layerAx = (gr, k) => (k ? Object.assign({}, gr.g, gr.g.layers[k - 1].ax) : gr.g);
  App.layerAxTarget = (gr, k) => (k ? gr.g.layers[k - 1].ax : gr.g);
  App.layerDomain = (gr, k) => (k ? gr.g.layers[k - 1].domain : (gr.g.domain || { x: [0, 1], y: [0, 1] }));
  App.newLayerAx = () => { const d = App.defaultGraph(), ax = {}; App.AXIS_KEYS.forEach((key) => { ax[key] = d[key]; }); return ax; };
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
