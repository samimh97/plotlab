/* PlotLab — Plot Details, fitting, formulas, statistics and analysis dialogs (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(s);
  const opts = (list, cur) => list.map((o) => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`;
  }).join('');
  const fld = (label, input) => `<label class="fld"><span>${label}</span>${input}</label>`;

  const TYPES = [['line', 'Line'], ['scatter', 'Scatter'], ['linesymbol', 'Line + Symbol'], ['spline', 'Spline'], ['step', 'Step'], ['area', 'Area'],
                 ['bar', 'Column'], ['hbar', 'Bar'], ['histogram', 'Histogram'], ['box', 'Box Chart'], ['violin', 'Violin'], ['pie', 'Pie']];
  const DASHES = [['solid', 'Solid'], ['dash', 'Dash'], ['dot', 'Dot'], ['dashdot', 'Dash Dot'], ['longdash', 'Long Dash'], ['longdashdot', 'Long Dash Dot']];
  const FONTS = ['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Calibri', 'Verdana', 'Tahoma', 'Courier New', 'system-ui'];
  const AXTYPES = [['linear', 'Linear'], ['log', 'Log10'], ['date', 'Date'], ['category', 'Category']];
  const NUMFMT = [['', 'Auto'], ['.0f', '1'], ['.1f', '1.0'], ['.2f', '1.00'], ['.3f', '1.000'], ['.1e', '1.0E+0'], ['.2e', '1.00E+0'], ['.2s', 'Engineering (1.0k)'], ['.0%', 'Percent']];
  const PRESETS = {
    'Origin classic': { font: 'Arial', fontSize: 14, fontColor: '#000000', bg: '#ffffff', plotBg: '#ffffff', ticks: 'inside', frame: true, grid: false, minorTicks: true, legendBox: true, axisWidth: 1.2 },
    Journal: { font: 'Times New Roman', fontSize: 16, fontColor: '#000000', bg: '#ffffff', plotBg: '#ffffff', ticks: 'inside', frame: true, mirrorTicks: true, grid: false, minorTicks: true, legendBox: false, axisWidth: 1.5 },
    'Light grids': { font: 'Arial', fontSize: 13, fontColor: '#222222', bg: '#ffffff', plotBg: '#ffffff', ticks: 'outside', frame: true, grid: true, minorGrid: false, minorTicks: false, legendBox: true, axisWidth: 1, gridColor: '#dddddd' },
    Dark: { font: 'Arial', fontSize: 13, fontColor: '#e6e6e6', bg: '#1e1f24', plotBg: '#25272e', ticks: 'outside', frame: false, grid: true, minorTicks: false, legendBox: false, axisWidth: 1, gridColor: '#3a3d47' }
  };
  App.PLOT_TYPES = TYPES;

  const colOpts = (cur, none) => {
    const list = none !== undefined ? [['', none]] : [];
    App.state.books.forEach((b) => b.columns.forEach((c) => list.push([c.id, `[${b.name}] ${App.colName(c.id)}`])));
    return opts(list, cur || '');
  };

  /* ====================================================================== */
  /* Plot Details                                                            */
  /* ====================================================================== */
  App.plotDetails = function (graphId, start) {
    const gr = App.graph(graphId);
    if (!gr) return;
    const snapshot = JSON.stringify({ series: gr.series, g: gr.g });
    let node = start && start.sid ? { kind: 'plot', sid: start.sid } : { kind: (start && start.node) || 'layer', k: (start && start.k) || 0 };
    const axT = () => App.layerAxTarget(gr, node.kind === 'layer' ? node.k || 0 : 0);      // where axis settings of the selected layer live
    const isAxKey = (k) => App.AXIS_KEYS.includes(k);
    let tab = (start && start.tab) || null;
    let axSel = (start && start.axis) || 'x';

    const dlg = App.dialog({
      title: 'Plot Details - ' + gr.name, width: 720, modal: false, focus: false,
      html: '<div class="pd"><div class="pd-tree"></div><div class="pd-main"><div class="pd-tabs"></div><div class="pd-pane"></div></div></div>',
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }, { label: 'Apply', value: 'apply' }],
      onButton(v) {
        if (v === 'apply') return false;
        if (v === 'cancel') { const o = JSON.parse(snapshot); gr.series = o.series; gr.g = o.g; App.changed('graph', gr.id); App.emit('objects'); }
      }
    });
    const el = dlg.el;
    const tree = el.querySelector('.pd-tree'), tabs = el.querySelector('.pd-tabs'), pane = el.querySelector('.pd-pane');

    function renderTree() {
      const nL = App.Layers.count(gr);
      const byLayer = (k) => gr.series.map((s, i) => [s, i]).filter(([s]) => (s.layer || 0) === k).map(([s, i]) => `<div class="pd-node leaf${node.kind === 'plot' && node.sid === s.id ? ' sel' : ''}" data-sid="${s.id}"><span class="sw" style="background:${s.color}"></span>${i + 1}. ${esc(App.seriesName(s))}${s.type === 'fit' ? '' : `<span class="muted"> ${esc(s.y ? App.colRef(s.y) : '')}</span>`}</div>`).join('');
      tree.innerHTML = `<div class="pd-node${node.kind === 'page' ? ' sel' : ''}" data-node="page">${App.ICONS.graph}${esc(gr.name)}</div>` +
        [...Array(nL).keys()].map((k) => `<div class="pd-node l1${node.kind === 'layer' && (node.k || 0) === k ? ' sel' : ''}" data-node="layer" data-k="${k}">${App.ICONS.details}Layer${k + 1}</div>${byLayer(k)}`).join('');
    }

    function tabList() {
      if (node.kind === 'page') return ['Print/Dimensions', 'Display', 'Legend/Title'];
      if (node.kind === 'layer') return ['Scale', 'Title', 'Size', 'Ticks', 'Grids', 'Frame/Background', 'Stack'];
      const s = cur();
      if (!s) return [];
      if (s.type === 'fit') return ['Line', 'Fit'];
      const t = s.type, list = ['Data'];
      if (App.SPECIAL && App.SPECIAL[t]) return list.concat(App.SPECIAL[t].tabs, ['Group']);
      if (['line', 'linesymbol', 'spline', 'step', 'area'].includes(t)) list.push('Line');
      if (['scatter', 'linesymbol', 'spline', 'box'].includes(t)) list.push('Symbol');
      if (['area', 'bar', 'hbar', 'histogram', 'box', 'violin'].includes(t)) list.push('Pattern');
      if (['line', 'scatter', 'linesymbol', 'spline', 'step', 'area', 'bar', 'hbar'].includes(t)) list.push('Error Bar', 'Labels');
      if (['histogram', 'box', 'violin', 'pie'].includes(t)) list.push(t === 'histogram' ? 'Binning' : t === 'pie' ? 'Pie Geometry' : 'Box');
      list.push('Group');
      return list;
    }
    const cur = () => gr.series.find((s) => s.id === node.sid);

    const gI = (k, kind, extra) => {
      const v = isAxKey(k) ? axT()[k] : gr.g[k];
      if (kind === 'check') return `<input type="checkbox" data-g="${k}"${v ? ' checked' : ''}>`;
      if (kind === 'color') return `<input type="color" data-g="${k}" value="${esc(v)}">`;
      if (kind === 'number') return `<input type="number" data-g="${k}" value="${esc(v)}" ${extra || ''}>`;
      if (Array.isArray(kind)) return `<select data-g="${k}">${opts(kind, v)}</select>`;
      return `<input data-g="${k}" value="${esc(v)}" ${extra || ''}>`;
    };
    const sI = (k, kind, def, extra) => {
      const s = cur(), v = s[k] ?? def;
      if (kind === 'check') return `<input type="checkbox" data-s="${k}"${v ? ' checked' : ''}>`;
      if (kind === 'color') return `<input type="color" data-s="${k}" value="${esc(v)}">`;
      if (kind === 'number') return `<input type="number" data-s="${k}" value="${v ?? ''}" ${extra || ''}>`;
      if (kind === 'col') return `<select data-s="${k}" data-col="1">${colOpts(v, extra)}</select>`;
      if (Array.isArray(kind)) return `<select data-s="${k}">${opts(kind, v)}</select>`;
      return `<input data-s="${k}" value="${esc(v)}" ${extra || ''}>`;
    };
    const chk = (label, input) => `<label class="chk">${input} ${label}</label>`;

    function paneHtml() {
      const g = gr.g;
      if (node.kind === 'page') {
        if (tab === 'Print/Dimensions') return '<fieldset><legend>Page size (pixels)</legend>' + fld('Width', gI('pageW', 'number', 'min="100" max="4000"')) + fld('Height', gI('pageH', 'number', 'min="100" max="4000"')) +
          `<div class="row-btns"><button data-size="640x480">4:3</button><button data-size="800x450">16:9</button><button data-size="600x600">Square</button><button data-size="480x640">Portrait</button></div></fieldset>` +
          '<fieldset><legend>Export</legend>' + fld('Image scale', gI('exportScale', [[1, '1× (72 dpi)'], [2, '2×'], [3, '3× (≈216 dpi)'], [4, '4× (≈300 dpi)'], [6, '6× (≈430 dpi)']])) + '</fieldset>';
        if (tab === 'Display') return '<fieldset><legend>Color</legend>' + fld('Page background', gI('bg', 'color')) + fld('Text & axis color', gI('fontColor', 'color')) + '</fieldset>' +
          '<fieldset><legend>Font</legend>' + fld('Font', gI('font', FONTS)) + fld('Size', gI('fontSize', 'number', 'min="6" max="48"')) + '</fieldset>' +
          `<fieldset><legend>Theme</legend><div class="row-btns">${Object.keys(PRESETS).map((k) => `<button data-preset="${esc(k)}">${esc(k)}</button>`).join('')}</div></fieldset>`;
        return '<fieldset><legend>Graph title</legend>' + fld('Title', gI('title', 'text', 'placeholder="(none)"')) + fld('Title size', gI('titleSize', 'number', 'min="6" max="60"')) + '</fieldset>' +
          '<fieldset><legend>Legend</legend>' + chk('Show legend', gI('legend', 'check')) + fld('Position', gI('legendPos', [['topleft', 'Inside top-left'], ['topright', 'Inside top-right'], ['bottomleft', 'Inside bottom-left'], ['bottomright', 'Inside bottom-right'], ['outside', 'Outside right'], ['below', 'Below']])) + chk('Border', gI('legendBox', 'check')) + '</fieldset>';
      }
      if (node.kind === 'layer') {
        const axSelect = `<div class="pd-axsel">${[['x', 'Horizontal (Bottom X)'], ['y', 'Vertical (Left Y)'], ['y2', 'Right Y (Y2)']].map(([k, l]) => `<button data-ax="${k}" class="${axSel === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
        const P = { x: { min: 'xMin', max: 'xMax', type: 'xType', rev: 'xReverse', step: 'xTickStep', fmt: 'tickFormatX', label: 'xLabel' },
                    y: { min: 'yMin', max: 'yMax', type: 'yType', rev: 'yReverse', step: 'yTickStep', fmt: 'tickFormatY', label: 'yLabel' },
                    y2: { min: 'y2Min', max: 'y2Max', type: 'y2Type', label: 'y2Label' } }[axSel];
        if (tab === 'Size') {
          const dom = App.layerDomain(gr, node.k || 0);
          const pct = (v) => Math.round(v * 1000) / 10;
          return '<fieldset><legend>Layer area (% of page)</legend>' + fld('Left', `<input type="number" data-dom="x0" step="1" value="${pct(dom.x[0])}">`) + fld('Right', `<input type="number" data-dom="x1" step="1" value="${pct(dom.x[1])}">`) +
            fld('Bottom', `<input type="number" data-dom="y0" step="1" value="${pct(dom.y[0])}">`) + fld('Top', `<input type="number" data-dom="y1" step="1" value="${pct(dom.y[1])}">`) + '</fieldset>' +
            `<div class="row-btns"><button data-layact="arrange">Arrange Layers…</button><button data-layact="inset">Add Inset Layer</button>${(node.k || 0) > 0 ? '<button data-layact="delete">Delete This Layer</button>' : ''}</div>`;
        }
        if (tab === 'Scale') return axSelect + '<fieldset><legend>Scale</legend>' + fld('From', gI(P.min, 'text', 'placeholder="auto"')) + fld('To', gI(P.max, 'text', 'placeholder="auto"')) +
          fld('Type', gI(P.type, axSel === 'y2' ? AXTYPES.slice(0, 2) : AXTYPES)) + (P.rev ? chk('Reverse', gI(P.rev, 'check')) : '') + '</fieldset>' +
          (P.step ? '<fieldset><legend>Major ticks</legend>' + fld('Increment', gI(P.step, 'text', 'placeholder="auto"')) + fld('Tick labels', gI(P.fmt, NUMFMT)) + '</fieldset>' : '') +
          '<div class="row-btns"><button data-rescale="1">Rescale to show all</button></div>';
        if (tab === 'Title') return axSelect + '<fieldset><legend>Axis title</legend>' + fld('Text', gI(P.label, 'text')) + '</fieldset><div class="muted">Tip: you can also click an axis title on the graph to edit it.</div>';
        if (tab === 'Ticks') return '<fieldset><legend>Ticks (all axes)</legend>' + fld('Style', gI('ticks', [['inside', 'In'], ['outside', 'Out'], ['none', 'None']])) + fld('Major length', gI('tickLen', 'number', 'min="0" max="20"')) +
          chk('Minor ticks', gI('minorTicks', 'check')) + chk('Ticks on top / right too', gI('mirrorTicks', 'check')) + fld('Axis line width', gI('axisWidth', 'number', 'min="0.5" max="5" step="0.5"')) + '</fieldset>' +
          '<fieldset><legend>Tick labels</legend><div class="row-btns" style="margin:0"><button data-tl="x">Bottom X…</button><button data-tl="y">Left Y…</button><button data-tl="y2">Right Y…</button></div><div class="muted">Format, decimals, prefix/suffix, rotation, custom text, font.</div></fieldset>';
        if (tab === 'Grids') return '<fieldset><legend>Grid lines</legend>' + chk('Major grids', gI('grid', 'check')) + chk('Minor grids', gI('minorGrid', 'check')) + fld('Color', gI('gridColor', 'color')) + chk('Lines at zero', gI('zeroLine', 'check')) + '</fieldset>';
        if (tab === 'Frame/Background') return '<fieldset><legend>Layer</legend>' + chk('Frame (show top and right axes)', gI('frame', 'check')) + fld('Layer background', gI('plotBg', 'color')) + '</fieldset>';
        return '<fieldset><legend>Grouping</legend>' + fld('Bars', gI('barMode', [['group', 'Side by side'], ['stack', 'Stacked'], ['overlay', 'Overlap'], ['relative', 'Relative (±)']])) +
          fld('Histogram bins', gI('histBins', 'number', 'min="1" placeholder="auto"')) + fld('Hover', gI('hoverMode', [['closest', 'Closest point'], ['x unified', 'All at same X'], ['x', 'X'], ['false', 'Off']])) + '</fieldset>';
      }
      const s = cur();
      if (!s) return '<div class="muted">This plot was removed.</div>';
      const t = s.type;
      if (s.type === 'fit') {
        if (tab === 'Fit') {
          const r = s.fitResult || {};
          return '<fieldset><legend>Fit result</legend><div class="muted" style="margin-bottom:6px">' + esc(r.equation || '') + '</div><table class="kv">' +
            Object.keys(r.params || {}).map((p) => `<tr><td>${esc(p)}</td><td>${App.fmt(r.params[p])}</td><td>± ${App.fmt((r.errors || {})[p])}</td></tr>`).join('') +
            `<tr><td>R²</td><td>${App.fmt(r.r2)}</td><td></td></tr></table>` + chk('Show results box on graph', sI('showLabel', 'check')) + '</fieldset>';
        }
        return '<fieldset><legend>Line</legend>' + fld('Color', sI('color', 'color')) + fld('Width', sI('lineWidth', 'number', 2, 'min="0" step="0.5"')) + fld('Style', sI('dash', DASHES, 'solid')) +
          fld('Y axis', sI('yaxis', [['y', 'Left Y'], ['y2', 'Right Y']], 'y')) + fld('Legend text', sI('name', 'text', '')) + '</fieldset>';
      }
      if (App.SPECIAL && App.SPECIAL[t] && App.SPECIAL[t].tabs.includes(tab)) return App.SPECIAL[t].pane(tab, { s, sI, fld, chk, opts, esc });
      switch (tab) {
        case 'Data': return '<fieldset><legend>Plot</legend>' + fld('Plot type', sI('type', TYPES)) + fld('Plot on', sI('yaxis', (s.layer || 0) === 0 ? [['y', 'Left Y axis'], ['y2', 'Right Y axis (Y2)'], ['y3', '3rd Y axis (right, offset)'], ['y4', '4th Y axis (left, offset)']] : [['y', 'Left Y axis'], ['y2', 'Right Y axis (Y2)']], 'y')) +
          (App.Layers.count(gr) > 1 ? fld('Layer', sI('layer', [...Array(App.Layers.count(gr)).keys()].map((k) => [k, 'Layer' + (k + 1)]), 0)) : '') + fld('Legend text', sI('name', 'text', '', `placeholder="${esc(App.seriesName(Object.assign({}, s, { name: '' })))}"`)) + '</fieldset>' +
          '<fieldset><legend>Data</legend>' + (['histogram', 'box', 'violin'].includes(t) ? '' : fld(t === 'pie' ? 'Labels' : 'X', sI('x', 'col', null, '(row number)'))) + fld(t === 'pie' ? 'Values' : 'Y', sI('y', 'col')) +
          (['line', 'scatter', 'linesymbol', 'spline', 'step', 'area', 'bar', 'hbar'].includes(t) ? fld('Y error', sI('yerr', 'col', null, '(none)')) : '') +
          (['line', 'scatter', 'linesymbol', 'spline', 'step', 'area'].includes(t) ? fld('X error', sI('xerr', 'col', null, '(none)')) : '') +
          fld('Rows from', `<input type="number" min="1" data-s="rowFrom" value="${s.rows ? s.rows[0] + 1 : ''}" placeholder="first">`) + fld('Rows to', `<input type="number" min="1" data-s="rowTo" value="${s.rows ? s.rows[1] + 1 : ''}" placeholder="last">`) + '</fieldset>';
        case 'Line': return '<fieldset><legend>Line</legend>' + fld('Color', sI('color', 'color')) + fld('Width', sI('lineWidth', 'number', 1.5, 'min="0" step="0.5"')) + fld('Style', sI('dash', DASHES, 'solid')) +
          (t === 'step' ? fld('Connect', sI('stepShape', [['hv', 'Step horizontal'], ['vh', 'Step vertical'], ['hvh', 'Step H center'], ['vhv', 'Step V center']], 'hv')) : '') +
          (t === 'spline' ? chk('Show symbols', sI('showSymbols', 'check')) : '') + '</fieldset>';
        case 'Symbol': return '<fieldset><legend>Symbol</legend>' + fld('Shape', sI('symbol', App.SYMBOLS, 'square')) + fld('Size', sI('markerSize', 'number', 8, 'min="1" max="40"')) +
          fld('Color', sI('color', 'color')) + chk('Filled', sI('symbolFill', 'check', true)) + fld('Edge color', sI('markerEdge', 'color', s.color)) + fld('Edge width', sI('markerEdgeWidth', 'number', 0, 'min="0" step="0.5"')) + '</fieldset>';
        case 'Pattern': return '<fieldset><legend>Fill</legend>' + fld('Fill color', sI('fillColor', 'color', s.color)) + fld('Opacity', sI('fillAlpha', 'number', t === 'area' ? 0.35 : t === 'histogram' ? 0.7 : t === 'box' ? 0.25 : t === 'violin' ? 0.3 : 0.85, 'min="0" max="1" step="0.05"')) +
          fld('Border color', sI('color', 'color')) + fld('Border width', sI('lineWidth', 'number', 1, 'min="0" step="0.5"')) +
          (t === 'bar' || t === 'hbar' ? fld('Pattern', sI('pattern', [['', 'None'], ['/', 'Forward diagonal'], ['\\', 'Back diagonal'], ['x', 'Cross'], ['-', 'Horizontal'], ['|', 'Vertical'], ['+', 'Grid'], ['.', 'Dots']], '')) + fld('Gap / width', sI('barWidth', 'number', '', 'min="0" step="0.1" placeholder="auto"')) : '') +
          (t === 'area' ? fld('Fill to', sI('fillTo', [['tozeroy', 'Zero'], ['tonexty', 'Previous plot']], 'tozeroy')) + chk('Stack on previous', sI('stack', 'check')) : '') + '</fieldset>';
        case 'Error Bar': return '<fieldset><legend>Error bars</legend>' + chk('Show error bars', sI('showErr', 'check', true)) + fld('Color', sI('errColor', 'color', s.color)) + fld('Line width', sI('errWidth', 'number', 1, 'min="0" step="0.5"')) + fld('Cap width', sI('capWidth', 'number', 4, 'min="0" max="20"')) + '</fieldset>';
        case 'Labels': return '<fieldset><legend>Data labels</legend>' + chk('Show values', sI('showValues', 'check')) + fld('Label column', sI('labels', 'col', null, '(Y values)')) +
          fld('Position', sI('labelPos', [['top center', 'Above'], ['bottom center', 'Below'], ['middle right', 'Right'], ['middle left', 'Left']], 'top center')) + '</fieldset>';
        case 'Binning': return '<fieldset><legend>Histogram</legend>' + fld('Number of bins', sI('bins', 'number', '', 'min="1" placeholder="auto"')) +
          fld('Normalize', sI('histnorm', [['', 'Count'], ['percent', 'Percent'], ['probability', 'Probability'], ['density', 'Density'], ['probability density', 'Probability density']], '')) + chk('Cumulative', sI('cumulative', 'check')) + '</fieldset>';
        case 'Box': return '<fieldset><legend>Box</legend>' + fld('Data points', sI('points', [['outliers', 'Outliers'], ['all', 'All'], ['suspectedoutliers', 'Suspected outliers'], ['false', 'None']], 'outliers')) +
          (t === 'box' ? fld('Mean', sI('boxMean', [['sd', 'Mean ± SD'], ['true', 'Mean'], ['false', 'None']], 'sd')) : '') + '</fieldset>';
        case 'Pie Geometry': return '<fieldset><legend>Pie</legend>' + fld('Donut hole', sI('hole', 'number', 0, 'min="0" max="0.9" step="0.05"')) + '</fieldset>';
        default: return '<fieldset><legend>Group / other</legend>' + fld('Transparency', sI('opacity', 'number', 1, 'min="0" max="1" step="0.05"')) + chk('Show in legend', sI('showLegend', 'check', true)) + chk('Visible', sI('visible', 'check', true)) + '</fieldset>';
      }
    }

    function renderPane() {
      const list = tabList();
      if (!list.includes(tab)) tab = list[0];
      tabs.innerHTML = list.map((t) => `<button data-tab="${esc(t)}" class="${t === tab ? 'on' : ''}">${esc(t)}</button>`).join('');
      pane.innerHTML = paneHtml();
    }
    function renderAll() { renderTree(); renderPane(); }

    tree.addEventListener('click', (e) => {
      const n = e.target.closest('.pd-node');
      if (!n) return;
      node = n.dataset.sid ? { kind: 'plot', sid: n.dataset.sid } : { kind: n.dataset.node, k: +(n.dataset.k || 0) };
      if (node.kind === 'layer') { gr.activeLayer = node.k; App.layerBadges(gr.id); }
      renderAll();
    });
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) { tab = b.dataset.tab; renderPane(); } });
    pane.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ax) { axSel = b.dataset.ax; renderPane(); }
      if (b.dataset.preset) { Object.assign(gr.g, PRESETS[b.dataset.preset]); App.changed('graph', gr.id); renderPane(); }
      if (b.dataset.size) { const [w, h] = b.dataset.size.split('x'); gr.g.pageW = +w; gr.g.pageH = +h; App.changed('graph', gr.id); renderPane(); }
      if (b.dataset.rescale) { const t = axT(); ['xMin', 'xMax', 'yMin', 'yMax', 'y2Min', 'y2Max'].forEach((k) => { t[k] = ''; }); App.changed('graph', gr.id); renderPane(); }
      if (b.dataset.layact === 'arrange') App.arrangeDialog(gr);
      if (b.dataset.tl) { const k = node.kind === 'layer' ? node.k || 0 : 0, w = b.dataset.tl; App.tickLabelDialog({ gid: gr.id, kind: w === 'x' ? 'xTicks' : w === 'y' ? 'yTicks' : 'y2Ticks', k, which: w, axId: App.axisIdOf(k, w) }); }
      if (b.dataset.layact === 'inset') { App.Layers.addInset(gr); renderAll(); }
      if (b.dataset.layact === 'delete') { App.Layers.remove(gr, node.k); node = { kind: 'layer', k: 0 }; renderAll(); }
    });
    const onEdit = (e) => {
      const t = e.target;
      if (t.dataset.g) {
        let v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.type === 'number' && v !== '') v = +v;
        if (t.dataset.g === 'hoverMode' && v === 'false') v = false;
        (isAxKey(t.dataset.g) ? axT() : gr.g)[t.dataset.g] = v;
        App.changed('graph', gr.id);
      } else if (t.dataset.dom) {
        const k = node.k || 0, dom = JSON.parse(JSON.stringify(App.layerDomain(gr, k)));
        const v = Math.max(0, Math.min(100, +t.value || 0)) / 100;
        if (t.dataset.dom === 'x0') dom.x[0] = v; if (t.dataset.dom === 'x1') dom.x[1] = v; if (t.dataset.dom === 'y0') dom.y[0] = v; if (t.dataset.dom === 'y1') dom.y[1] = v;
        if (dom.x[1] - dom.x[0] < 0.05 || dom.y[1] - dom.y[0] < 0.05) return App.toast('Layer too small', true);
        if (k === 0) gr.g.domain = dom; else gr.g.layers[k - 1].domain = dom;
        App.changed('graph', gr.id);
      } else if (t.dataset.s) {
        const s = cur(), k = t.dataset.s;
        let v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.type === 'number') v = v === '' ? undefined : +v;
        if (t.dataset.col) v = v || null;
        if (k === 'boxMean') v = v === 'true' ? true : v === 'false' ? false : v;
        if (k === 'points' && v === 'false') v = false;
        if (k === 'layer') { v = +v; if (v > 0 && /y3|y4/.test(s.yaxis || '')) s.yaxis = 'y'; }
        if (k === 'rowFrom' || k === 'rowTo') {
          const f = pane.querySelector('[data-s="rowFrom"]').value, to = pane.querySelector('[data-s="rowTo"]').value;
          s.rows = f || to ? [f ? +f - 1 : 0, to ? +to - 1 : 1e9] : null;
        } else s[k] = v;
        App.changed('graph', gr.id);
        App.emit('objects');
        if (k === 'type') renderPane();
        if (k === 'color' || k === 'name' || k === 'type' || k === 'y' || k === 'layer') renderTree();
      }
    };
    pane.addEventListener('change', onEdit);
    pane.addEventListener('input', (e) => { if (e.target.type === 'color') onEdit(e); });
    renderAll();
    return dlg;
  };

  /* ====================================================================== */
  /* Nonlinear curve fit                                                     */
  /* ====================================================================== */
  const FIT_GROUPS = [['Polynomial', ['linear', 'poly2', 'poly3']], ['Exponential', ['exponential', 'expdecay']], ['Power / Log', ['power', 'log']],
                      ['Peak Functions', ['gaussian', 'lorentzian']], ['Growth / Sigmoidal', ['boltzmann']]];

  App.fitDialog = function (pre) {
    if (!window.PlotFit) return App.alert('Curve fitting', 'The fitting module (<code>js/fit.js</code>) is not installed.');
    let gr = App.activeGraph();
    const sources = [];
    if (gr) gr.series.filter((s) => !['fit', 'histogram', 'box', 'violin', 'pie'].includes(s.type)).forEach((s) => sources.push([s.id, `${App.seriesName(s)}  —  ${App.colRef(s.y)}`]));
    if (!sources.length) {
      const b = App.activeBook();
      const sel = b && App.grids[b.id] ? App.grids[b.id].selection().cols : [];
      const ys = (b ? b.columns : []).filter((c) => c.role === 'Y');
      const pick = ys.filter((c) => sel.includes(c.id));
      (pick.length ? pick : ys).forEach((c) => sources.push(['col:' + c.id, App.colRef(c.id)]));
      gr = null;
    }
    if (!sources.length) return App.alert('Nonlinear Curve Fit', 'No data to fit. Select a Y column in a workbook, or activate a graph with X–Y data.');
    const models = PlotFit.models;
    const model0 = (pre && pre.model) || 'gaussian';
    const fopts = FIT_GROUPS.map(([g, ids]) => `<optgroup label="${g}">${ids.filter((k) => models[k]).map((k) => `<option value="${k}"${k === model0 ? ' selected' : ''}>${esc(models[k].label)}</option>`).join('')}</optgroup>`).join('') +
      Object.keys(models).filter((k) => !FIT_GROUPS.some(([, ids]) => ids.includes(k))).map((k) => `<option value="${k}">${esc(models[k].label)}</option>`).join('');

    App.dialog({
      title: 'NLFit — Nonlinear Curve Fit', width: 560,
      html: `<div class="nlfit">
        <fieldset><legend>Function Selection</legend>
          ${fld('Function', `<select id="nlModel">${fopts}</select>`)}
          <div class="eqn" id="nlEq"></div>
          <table class="kv" id="nlParams"></table>
        </fieldset>
        <fieldset><legend>Data Selection</legend>
          ${fld('Input data', `<select id="nlSrc">${opts(sources, pre && pre.sid)}</select>`)}
          ${fld('X range', '<span class="pair"><input id="nlX1" placeholder="from (all)"><input id="nlX2" placeholder="to (all)"></span>')}
          ${fld('Weighting', `<select id="nlW">${opts([['none', 'No Weighting'], ['inst', 'Instrumental (1/err²)']], 'none')}</select>`)}
        </fieldset>
        <fieldset><legend>Output</legend>
          <label class="chk"><input type="checkbox" id="nlLabel" checked> Results box on graph</label>
          <label class="chk"><input type="checkbox" id="nlResid"> Fitted values and residuals to workbook</label>
          <label class="chk"><input type="checkbox" id="nlLog" checked> Write report to Results Log</label>
        </fieldset></div>`,
      buttons: [{ label: 'Fit', value: 'fit', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const show = () => {
          const m = models[d.querySelector('#nlModel').value];
          d.querySelector('#nlEq').textContent = m.equation;
          d.querySelector('#nlParams').innerHTML = '<tr><th>Parameter</th><th>Initial value (blank = auto)</th></tr>' +
            m.params.map((p) => `<tr><td>${esc(p)}</td><td><input data-p="${esc(p)}" placeholder="auto"></td></tr>`).join('');
        };
        d.querySelector('#nlModel').addEventListener('change', show);
        show();
      },
      onButton(v, d) {
        if (v !== 'fit') return;
        const model = d.querySelector('#nlModel').value;
        let srcId = d.querySelector('#nlSrc').value;
        let s;
        if (srcId.startsWith('col:')) {             // fitting straight from a worksheet: make a graph first
          const colId = srcId.slice(4);
          const ng = App.makeGraph();
          App.state.graphs.push(ng);
          s = App.newSeries(ng, 'scatter', colId);
          ng.series.push(s);
          App.autoLabels(ng);
          gr = ng;
          App.changed('items');
          App.Win.open(ng.id);
        } else s = gr.series.find((x) => x.id === srcId);
        const initial = {};
        d.querySelectorAll('[data-p]').forEach((i) => { if (i.value.trim() !== '' && Number.isFinite(+i.value)) initial[i.dataset.p] = +i.value; });
        const res = App.runFit(gr, s, model, {
          x1: parseFloat(d.querySelector('#nlX1').value), x2: parseFloat(d.querySelector('#nlX2').value),
          weighted: d.querySelector('#nlW').value === 'inst', initial,
          label: d.querySelector('#nlLabel').checked, resid: d.querySelector('#nlResid').checked, log: d.querySelector('#nlLog').checked
        });
        if (!res) return false;
      }
    });
  };

  /** Run a fit on one series of a graph, add/replace its fit curve, report. Returns the result or null. */
  App.runFit = function (gr, s, model, o) {
    o = o || {};
    const d = App.seriesData(s, gr);
    if (!d || d.categorical) { App.toast('Cannot fit: X values are text', true); return null; }
    const xs = [], ys = [], ws = [], rows = [];
    d.x.forEach((x, i) => {
      if (Number.isFinite(o.x1) && x < o.x1) return;
      if (Number.isFinite(o.x2) && x > o.x2) return;
      xs.push(x); ys.push(d.y[i]); rows.push(d.rowIdx[i]);
      if (d.ye) ws.push(d.ye[i] > 0 ? 1 / (d.ye[i] * d.ye[i]) : 0);
    });
    const fo = {};
    if (o.weighted && d.ye) fo.weights = ws;
    if (o.initial && Object.keys(o.initial).length) fo.initial = o.initial;
    let r;
    try { r = PlotFit.fit(model, xs, ys, fo); } catch (err) { App.alert('Fit failed', esc(err.message)); return null; }

    const xmin = Math.min(...xs), xmax = Math.max(...xs), N = 300, fx = [], fy = [];
    const logX = gr.g.xType === 'log' && xmin > 0;
    for (let i = 0; i < N; i++) {
      const x = logX ? Math.pow(10, Math.log10(xmin) + (Math.log10(xmax) - Math.log10(xmin)) * i / (N - 1)) : xmin + (xmax - xmin) * i / (N - 1);
      fx.push(x); fy.push(r.predict(x));
    }
    const label = PlotFit.models[model].label;
    const result = { model, equation: r.equation, params: r.params, errors: r.errors, r2: r.r2, adjR2: r.adjR2, chiSq: r.chiSq, n: r.n, dof: r.dof, iterations: r.iterations };
    let fs = gr.series.find((x) => x.type === 'fit' && x.fitOf === s.id && x.fitResult && x.fitResult.model === model);
    if (!fs) {
      fs = { id: App.newId('s'), type: 'fit', fitOf: s.id, color: (s.color || '').toLowerCase() === '#e41a1c' ? '#1f4fd8' : '#e41a1c', lineWidth: 2, dash: 'solid',
             yaxis: s.yaxis, visible: true, name: `${label} Fit of ${App.seriesName(s)}` };
      gr.series.push(fs);
    }
    fs.fitData = { x: fx, y: fy };
    fs.fitResult = result;
    fs.showLabel = o.label !== false;
    App.changed('graph', gr.id);
    App.emit('objects');

    if (o.resid) {
      const ci = App.colInfo(s.y);
      const xsAll = s.x ? App.num(s.x) : App.num(s.y).map((_, i) => i + 1), ysAll = App.num(s.y);
      const fc = App.makeColumn('Y', 0, `Fitted ${ci.col.longName || App.colLetter(ci.index)}`);
      const rc = App.makeColumn('Y', 0, 'Residual');
      const inFit = new Set(rows);
      fc.cells = xsAll.map((x, i) => (inFit.has(i) ? String(+r.predict(x).toPrecision(10)) : ''));
      rc.cells = xsAll.map((x, i) => (inFit.has(i) && Number.isFinite(ysAll[i]) ? String(+(ysAll[i] - r.predict(x)).toPrecision(10)) : ''));
      fc.comment = rc.comment = `${label} fit`;
      ci.book.columns.push(fc, rc);
      App.normalizeRows(ci.book);
      App.changed('book', ci.book.id);
    }
    if (o.log !== false) {
      const pad = (t, n) => String(t).padEnd(n);
      let txt = `${label} fit of ${App.colRef(s.y)}  (X: ${s.x ? App.colRef(s.x) : 'row number'})\nEquation: ${r.equation}\n` +
                `Weighting: ${fo.weights ? 'Instrumental' : 'No weighting'}\n\n${pad('Parameter', 14)}${pad('Value', 18)}Standard Error\n`;
      Object.keys(r.params).forEach((p) => { txt += `${pad(p, 14)}${pad(App.fmt(r.params[p]), 18)}${App.fmt((r.errors || {})[p])}\n`; });
      txt += `\n${pad('Number of Points', 22)}${r.n}\n${pad('Degrees of Freedom', 22)}${r.dof}\n${pad('Reduced Chi-Sqr', 22)}${App.fmt(r.chiSq)}\n` +
             `${pad('R-Square (COD)', 22)}${App.fmt(r.r2)}\n${pad('Adj. R-Square', 22)}${App.fmt(r.adjR2)}\n` + (r.iterations !== undefined ? `${pad('Iterations', 22)}${r.iterations}\n` : '');
      App.log(`"/${gr.name}" — NLFit (${label})`, txt);
    }
    App.status(`${label} fit: R² = ${App.fmt(r.r2)}`);
    return result;
  };

  /* ====================================================================== */
  /* Set Column Values / Column properties                                   */
  /* ====================================================================== */
  App.applyFormula = function (colId, expr, from, to) {
    if (!window.PlotFormula) { App.toast('Formula module (js/formula.js) is not installed', true); return false; }
    const ci = App.colInfo(colId);
    const columns = {};
    ci.book.columns.forEach((c, j) => { columns[App.colLetter(j)] = App.num(c.id); });
    const rows = Math.max(App.lastFilled(ci.book) + 1, 1);
    let vals;
    try { vals = PlotFormula.evaluate(expr, { columns, rowCount: rows }); }
    catch (err) { App.toast(`Formula error: ${err.message}`, true); App.changed('book', ci.book.id); return false; }
    const r1 = Math.max(1, from || 1) - 1, r2 = Math.min(rows, to || rows);
    for (let r = r1; r < r2; r++) ci.col.cells[r] = Number.isFinite(vals[r]) ? String(+vals[r].toPrecision(12)) : '';
    ci.col.formula = expr;
    App.changed('book', ci.book.id);
    App.status(`Col(${App.colLetter(ci.index)}) = ${expr}`);
    return true;
  };

  App.setValuesDialog = function (colId) {
    if (!window.PlotFormula) return App.alert('Set Column Values', 'The formula module (<code>js/formula.js</code>) is not installed.');
    const ci = App.colInfo(colId);
    const L = App.colLetter(ci.index);
    const fns = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'exp', 'ln', 'log', 'floor', 'ceil', 'round', 'min(a,b)', 'max(a,b)', 'pow(a,b)'];
    App.dialog({
      title: `Set Values - [${ci.book.name}]${ci.book.sheet}!Col(${L})`, width: 560,
      html: `${fld('Row (i)', `<span class="pair"><input id="svFrom" type="number" min="1" placeholder="From: 1"><input id="svTo" type="number" min="1" placeholder="To: last"></span>`)}
        <div class="sv-bar"><select id="svCol"><option value="">Add column…</option>${ci.book.columns.map((c, j) => `<option value="col(${App.colLetter(j)})">col(${App.colLetter(j)})${c.longName ? ' — ' + esc(c.longName) : ''}</option>`).join('')}</select>
          <select id="svFn"><option value="">Add function…</option>${fns.map((f) => `<option>${f}</option>`).join('')}</select>
          <button id="svI" type="button">i</button><button id="svPi" type="button">pi</button></div>
        <div class="sv-eq">Col(${L}) =</div><textarea id="svExpr" rows="4" placeholder="e.g. col(A)^2 + sin(i)">${esc(ci.col.formula)}</textarea>
        <div class="muted">Operators + − * / ^ · columns col(A) or A · row index i · constants pi, e</div>`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }, { label: 'Apply', value: 'apply' }],
      onOpen(d) {
        const ta = d.querySelector('#svExpr');
        const ins = (t) => { const p = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p) + t + ta.value.slice(ta.selectionEnd ?? p); ta.focus(); ta.selectionStart = ta.selectionEnd = p + t.length; };
        d.querySelector('#svCol').addEventListener('change', (e) => { if (e.target.value) ins(e.target.value); e.target.value = ''; });
        d.querySelector('#svFn').addEventListener('change', (e) => { if (e.target.value) ins(e.target.value.replace(/\(.*\)$/, '') + '('); e.target.value = ''; });
        d.querySelector('#svI').addEventListener('click', () => ins('i'));
        d.querySelector('#svPi').addEventListener('click', () => ins('pi'));
        setTimeout(() => ta.focus());
      },
      onButton(v, d) {
        if (v === 'cancel') return;
        const expr = d.querySelector('#svExpr').value.trim();
        if (!expr) return false;
        const ok = App.applyFormula(colId, expr, +d.querySelector('#svFrom').value || 1, +d.querySelector('#svTo').value || undefined);
        if (!ok || v === 'apply') return false;
      }
    });
  };

  App.colPropsDialog = function (book, c) {
    const col = book.columns[c];
    App.dialog({
      title: `Column Properties - ${App.colLetter(c)}`, width: 420,
      html: fld('Short Name', `<input value="${App.colLetter(c)}" disabled>`) + fld('Long Name', `<input id="cpLong" value="${esc(col.longName)}">`) +
            fld('Units', `<input id="cpUnit" value="${esc(col.unit)}">`) + fld('Comments', `<input id="cpCom" value="${esc(col.comment)}">`) +
            fld('Plot Designation', `<select id="cpRole">${opts(App.ROLES.map((r) => [r, { X: 'X', Y: 'Y', Yerr: 'Y Error', Xerr: 'X Error', Label: 'Label', Disregard: 'Disregard' }[r]]), col.role)}</select>`) +
            fld('Column Width', `<input id="cpW" type="number" min="30" max="400" value="${col.width || 84}">`),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        col.longName = d.querySelector('#cpLong').value; col.unit = d.querySelector('#cpUnit').value; col.comment = d.querySelector('#cpCom').value;
        col.role = d.querySelector('#cpRole').value; col.width = +d.querySelector('#cpW').value || 84;
        App.changed('book', book.id);
      }
    });
  };

  /* ====================================================================== */
  /* Statistics                                                              */
  /* ====================================================================== */
  const STAT_KEYS = [['n', 'N total'], ['missing', 'Missing'], ['mean', 'Mean'], ['sd', 'Standard Deviation'], ['se', 'SE of Mean'], ['variance', 'Variance'],
                     ['sum', 'Sum'], ['min', 'Minimum'], ['q1', 'Lower quartile (Q1)'], ['median', 'Median'], ['q3', 'Upper quartile (Q3)'], ['max', 'Maximum'], ['range', 'Range']];

  App.statsOnColumns = function (book, colIds) {
    if (!window.PlotStats) return App.alert('Statistics', 'The statistics module (<code>js/stats.js</code>) is not installed.');
    if (!colIds || !colIds.length) colIds = book.columns.filter((c) => c.role === 'Y').map((c) => c.id);
    if (!colIds.length) return App.alert('Statistics on Columns', 'Select one or more columns first.');
    const res = colIds.map((id) => PlotStats.describe(App.num(id)));
    const w = Math.max(10, ...colIds.map((id) => App.colName(id).length + 2));
    let txt = 'Statistic'.padEnd(22) + colIds.map((id) => App.colName(id).padStart(w)).join('') + '\n';
    STAT_KEYS.forEach(([k, l]) => { txt += l.padEnd(22) + res.map((r) => App.fmt(r[k]).padStart(w)).join('') + '\n'; });
    App.log(`[${book.name}]${book.sheet} — Statistics on Columns`, txt);
    App.dialog({
      title: 'Descriptive Statistics', width: Math.min(900, 300 + colIds.length * 110),
      html: `<table class="kv stats"><tr><th>Statistic</th>${colIds.map((id) => `<th>${esc(App.colName(id))}</th>`).join('')}</tr>${STAT_KEYS.map(([k, l]) => `<tr><td>${l}</td>${res.map((r) => `<td>${App.fmt(r[k])}</td>`).join('')}</tr>`).join('')}</table><div class="muted">Also written to the Results Log.</div>`
    });
  };

  App.correlationDialog = function (book, colIds) {
    if (!needAnalysis('Correlation Coefficient')) return;
    const ys = colIds && colIds.length >= 2 ? colIds : book.columns.filter((c) => c.role !== 'Label' && c.role !== 'Disregard').map((c) => c.id);
    if (ys.length < 2) return App.alert('Correlation Coefficient', 'Select at least two numeric columns.');
    const names = ys.map((id) => App.colName(id));
    const w = Math.max(10, ...names.map((n) => n.length + 2));
    let txt = 'Pearson r'.padEnd(14) + names.map((n) => n.padStart(w)).join('') + '\n';
    const M = ys.map((a) => ys.map((b) => {
      const A = App.num(a), B = App.num(b), xa = [], xb = [];
      A.forEach((v, i) => { if (Number.isFinite(v) && Number.isFinite(B[i])) { xa.push(v); xb.push(B[i]); } });
      try { return PlotAnalysis.correlation(xa, xb).r; } catch (e) { return NaN; }
    }));
    M.forEach((row, i) => { txt += names[i].padEnd(14) + row.map((v) => App.fmt(+v.toFixed(5)).padStart(w)).join('') + '\n'; });
    App.log(`[${book.name}]${book.sheet} — Correlation Coefficient`, txt);
    App.alert('Correlation Coefficient', `<table class="kv stats"><tr><th></th>${names.map((n) => `<th>${esc(n)}</th>`).join('')}</tr>${M.map((row, i) => `<tr><td>${esc(names[i])}</td>${row.map((v) => `<td>${App.fmt(+v.toFixed(5))}</td>`).join('')}</tr>`).join('')}</table>`);
  };

  /* ====================================================================== */
  /* Analysis (uses window.PlotAnalysis — Antigravity, Task E)               */
  /* ====================================================================== */
  function needAnalysis(what) {
    if (window.PlotAnalysis) return true;
    App.alert(what, 'The analysis module (<code>js/analysis.js</code>, Task E in AGENTS_HANDOFF.md) is not installed yet.');
    return false;
  }

  function analysisSources() {
    const list = [];
    const b = App.activeBook();
    const gr = App.activeGraph();
    let def = null;
    if (gr) gr.series.filter((s) => s.y && s.type !== 'fit').forEach((s, i) => { if (i === 0) def = s.y; });
    if (b && App.grids[b.id] && App.activeItem() === b) { const sel = App.grids[b.id].selection().cols.filter((id) => (App.colById(id) || {}).role === 'Y'); if (sel.length) def = sel[0]; }
    App.state.books.forEach((bk) => bk.columns.forEach((c) => { if (c.role === 'Y') list.push([c.id, App.colRef(c.id)]); }));
    return { list, def: def || (list[0] && list[0][0]) };
  }

  /** x,y pairs of a Y column (finite only), sorted by x; idx = original row of each pair. */
  function xyOf(yId, sort) {
    const xId = App.findX(yId);
    const Y = App.num(yId), X = xId ? App.num(xId) : Y.map((_, i) => i + 1);
    let pts = [];
    Y.forEach((y, i) => { if (Number.isFinite(y) && Number.isFinite(X[i])) pts.push({ x: X[i], y, i }); });
    if (sort) { pts.sort((a, b) => a.x - b.x); pts = pts.filter((p, k) => k === 0 || p.x !== pts[k - 1].x); }
    return { xId, x: pts.map((p) => p.x), y: pts.map((p) => p.y), idx: pts.map((p) => p.i) };
  }

  function addResultColumns(yId, cols, plot) {
    const ci = App.colInfo(yId);
    if (cols[0] && cols[0].role === 'X') ci.book.columns.push(...cols);     // results with their own X go at the end
    else {                                                                  // same-X results go right after the source (and its error columns)
      let at = ci.index + 1;
      while (at < ci.book.columns.length && ['Yerr', 'Xerr'].includes(ci.book.columns[at].role)) at++;
      ci.book.columns.splice(at, 0, ...cols);
    }
    App.normalizeRows(ci.book);
    App.changed('book', ci.book.id);
    if (plot) {
      let gr = App.activeGraph();
      if (!gr || plot === 'new') { gr = App.makeGraph(); App.state.graphs.push(gr); App.changed('items'); }
      const ys = cols.filter((c) => c.role === 'Y');
      ys.forEach((c) => { const s = App.newSeries(gr, 'line', c.id); s.lineWidth = 1.5; gr.series.push(s); });
      App.autoLabels(gr);
      App.changed('graph', gr.id);
      App.Win.open(gr.id);
    }
    App.status(`Added ${cols.length} column(s) to ${ci.book.name}`);
  }

  const ANALYSES = {
    smooth: {
      title: 'Smoothing', form: () => fld('Method', `<select id="anMethod">${opts([['savgol', 'Savitzky-Golay'], ['adjacent', 'Adjacent-Averaging'], ['median', 'Median filter']], 'savgol')}</select>`) +
        fld('Points of window', '<input id="anPts" type="number" min="3" step="2" value="7">') + fld('Polynomial order', '<input id="anOrd" type="number" min="1" max="6" value="2">'),
      run(d, yId) {
        const p = xyOf(yId, false);
        const out = PlotAnalysis.smooth(p.y, { method: d.querySelector('#anMethod').value, points: +d.querySelector('#anPts').value, order: +d.querySelector('#anOrd').value });
        const c = App.makeColumn('Y', 0, `Smoothed ${App.colById(yId).longName || App.colShort(yId)}`);
        c.cells = App.num(yId).map(() => '');
        p.idx.forEach((r, k) => { c.cells[r] = Number.isFinite(out[k]) ? String(+out[k].toPrecision(10)) : ''; });
        c.unit = App.colById(yId).unit; c.comment = d.querySelector('#anMethod').selectedOptions[0].text;
        return [c];
      }
    },
    differentiate: {
      title: 'Differentiate', form: () => '<div class="muted">Computes dy/dx with central differences.</div>',
      run(d, yId) {
        const p = xyOf(yId, true);
        const out = PlotAnalysis.differentiate(p.x, p.y);
        const xc = App.makeColumn('X', 0, App.colById(p.xId || yId).longName || 'X');
        const c = App.makeColumn('Y', 0, `Derivative of ${App.colById(yId).longName || App.colShort(yId)}`);
        xc.cells = p.x.map(String); c.cells = out.map((v) => (Number.isFinite(v) ? String(+v.toPrecision(10)) : ''));
        return [xc, c];
      }
    },
    integrate: {
      title: 'Integrate', form: () => '<div class="muted">Cumulative trapezoidal integral; the total area goes to the Results Log.</div>',
      run(d, yId) {
        const p = xyOf(yId, true);
        const out = PlotAnalysis.integrate(p.x, p.y);
        const xc = App.makeColumn('X', 0, App.colById(p.xId || yId).longName || 'X');
        const c = App.makeColumn('Y', 0, `Integral of ${App.colById(yId).longName || App.colShort(yId)}`);
        xc.cells = p.x.map(String); c.cells = out.cumulative.map((v) => String(+v.toPrecision(10)));
        App.log(`Integrate ${App.colRef(yId)}`, `Area = ${App.fmt(out.area)}\nX from ${App.fmt(p.x[0])} to ${App.fmt(p.x[p.x.length - 1])} (${p.x.length} points)`);
        return [xc, c];
      }
    },
    interpolate: {
      title: 'Interpolate / Extrapolate', form: () => fld('Method', `<select id="anMethod">${opts([['linear', 'Linear'], ['spline', 'Cubic spline']], 'spline')}</select>`) +
        fld('Number of points', '<input id="anN" type="number" min="2" value="200">') + fld('X from', '<input id="anX1" placeholder="data min">') + fld('X to', '<input id="anX2" placeholder="data max">'),
      run(d, yId) {
        const p = xyOf(yId, true);
        const n = Math.max(2, +d.querySelector('#anN').value || 200);
        const x1 = parseFloat(d.querySelector('#anX1').value), x2 = parseFloat(d.querySelector('#anX2').value);
        const a = Number.isFinite(x1) ? x1 : p.x[0], b = Number.isFinite(x2) ? x2 : p.x[p.x.length - 1];
        const xn = [...Array(n).keys()].map((i) => a + (b - a) * i / (n - 1));
        const yn = PlotAnalysis.interpolate(p.x, p.y, xn, { method: d.querySelector('#anMethod').value });
        const xc = App.makeColumn('X', 0, 'Interpolated X'), c = App.makeColumn('Y', 0, `Interpolated ${App.colById(yId).longName || App.colShort(yId)}`);
        xc.cells = xn.map((v) => String(+v.toPrecision(10))); c.cells = yn.map((v) => (Number.isFinite(v) ? String(+v.toPrecision(10)) : ''));
        return [xc, c];
      }
    },
    fft: {
      title: 'FFT', form: () => fld('Window', `<select id="anWin">${opts([['rect', 'Rectangle'], ['hanning', 'Hanning'], ['hamming', 'Hamming'], ['blackman', 'Blackman']], 'hanning')}</select>`) +
        '<div class="muted">The sampling interval is taken from the X column (assumed evenly spaced).</div>',
      run(d, yId) {
        const p = xyOf(yId, true);
        const dt = p.x.length > 1 ? (p.x[p.x.length - 1] - p.x[0]) / (p.x.length - 1) : 1;
        const out = PlotAnalysis.fft(p.y, { dt, window: d.querySelector('#anWin').value });
        const fc = App.makeColumn('X', 0, 'Frequency'), ac = App.makeColumn('Y', 0, 'Amplitude'), ph = App.makeColumn('Y', 0, 'Phase');
        fc.cells = out.freq.map((v) => String(+v.toPrecision(10))); ac.cells = out.amplitude.map((v) => String(+v.toPrecision(10))); ph.cells = out.phase.map((v) => String(+v.toPrecision(10)));
        ph.role = 'Disregard';
        return [fc, ac, ph];
      }
    },
    peaks: {
      title: 'Find Peaks', form: () => fld('Direction', `<select id="anDir">${opts([['max', 'Positive peaks'], ['min', 'Negative peaks'], ['both', 'Both']], 'max')}</select>`) +
        fld('Min. height', '<input id="anH" placeholder="none">') + fld('Min. prominence', '<input id="anP" placeholder="auto">') + fld('Min. distance (points)', '<input id="anD" type="number" min="1" value="1">'),
      run(d, yId) {
        const p = xyOf(yId, true);
        const num = (s) => { const v = parseFloat(d.querySelector(s).value); return Number.isFinite(v) ? v : undefined; };
        const pk = PlotAnalysis.findPeaks(p.x, p.y, { direction: d.querySelector('#anDir').value, minHeight: num('#anH'), minProminence: num('#anP'), minDistance: num('#anD') });
        const xc = App.makeColumn('X', 0, 'Peak X'), yc = App.makeColumn('Y', 0, 'Peak Y'), pc = App.makeColumn('Disregard', 0, 'Prominence');
        xc.cells = pk.map((q) => String(q.x)); yc.cells = pk.map((q) => String(q.y)); pc.cells = pk.map((q) => (q.prominence !== undefined ? String(+q.prominence.toPrecision(8)) : ''));
        App.log(`Find Peaks on ${App.colRef(yId)}`, `${pk.length} peak(s)\n` + 'X'.padEnd(16) + 'Y'.padEnd(16) + 'Prominence\n' + pk.map((q) => App.fmt(q.x).padEnd(16) + App.fmt(q.y).padEnd(16) + App.fmt(q.prominence)).join('\n'));
        return [xc, yc, pc];
      },
      scatter: true
    }
  };

  App.analysisDialog = function (kind) {
    const A = ANALYSES[kind];
    if (!needAnalysis(A.title)) return;
    const src = analysisSources();
    if (!src.list.length) return App.alert(A.title, 'No Y columns found. Set a column\'s designation to Y first.');
    App.dialog({
      title: A.title, width: 470,
      html: '<fieldset><legend>Input</legend>' + fld('Input (Y)', `<select id="anSrc">${opts(src.list, src.def)}</select>`) + '<div class="muted" id="anX"></div></fieldset>' +
            '<fieldset><legend>Options</legend>' + A.form() + '</fieldset>' +
            `<fieldset><legend>Output</legend>${fld('Plot result', `<select id="anPlot">${opts([['', 'Do not plot'], ['active', 'Add to active graph'], ['new', 'New graph']], App.activeGraph() ? 'active' : 'new')}</select>`)}<div class="muted">Results are added as new columns in the source workbook.</div></fieldset>`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const showX = () => { const x = App.findX(d.querySelector('#anSrc').value); d.querySelector('#anX').textContent = 'X: ' + (x ? App.colRef(x) : 'row number'); };
        d.querySelector('#anSrc').addEventListener('change', showX); showX();
      },
      onButton(v, d) {
        if (v !== 'ok') return;
        const yId = d.querySelector('#anSrc').value;
        let cols;
        try { cols = A.run(d, yId); } catch (err) { App.alert(A.title + ' failed', esc(err.message)); return false; }
        const plot = d.querySelector('#anPlot').value;
        addResultColumns(yId, cols, plot ? (plot === 'new' || !App.activeGraph() ? 'new' : 'active') : null);
        if (A.scatter && plot) {
          const gr = App.activeGraph();
          if (gr) { const last = gr.series[gr.series.length - 1]; if (last) { last.type = 'scatter'; last.symbol = 'triangle-down'; last.markerSize = 10; last.color = '#e41a1c'; App.changed('graph', gr.id); } }
        }
      }
    });
  };
})();
