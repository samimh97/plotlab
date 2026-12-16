/* PlotLab — commands, menus, toolbars and start-up (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const IO = window.PlotIO;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => App.esc(s);

  /* ---------------- project lifecycle ---------------- */
  App.loadProject = function (p, keepHistory) {
    App.state = p;
    App.state.books.forEach((b) => App.normalizeRows(b, 32));
    App.Win.renderAll();
    App.emit('project');
    App.emit('items');
    buildMenus();
    if (!keepHistory) IO.resetHistory();
  };

  function newProject(withBook) {
    const p = App.emptyProject();
    App.state = p;
    if (withBook !== false) { const b = App.makeBook('Book1'); p.books.push(b); }
    App.loadProject(p);
    if (p.books[0]) App.Win.open(p.books[0].id);
  }

  /* ---------------- series helpers ---------------- */
  App.newSeries = function (gr, type, yId) {
    const st = App.nextStyle(gr);
    return { id: App.newId('s'), type, x: App.findX(yId), y: yId, yerr: App.findErr(yId, 'Yerr'), xerr: App.findErr(yId, 'Xerr'),
             labels: null, name: '', color: st.color, symbol: st.symbol, markerSize: 8, lineWidth: 1.5,
             dash: 'solid', yaxis: 'y', visible: true, showErr: true, symbolFill: true };
  };

  App.autoLabels = function (gr) {
    const g = gr.g;
    const main = gr.series.filter((s) => s.type !== 'fit');
    if (!main.length) return;
    const first = main[0];
    const stat = ['histogram'].includes(first.type);
    if (!g.xLabel) g.xLabel = stat ? App.colLabel(first.y) : (first.x ? App.colLabel(first.x) : (['box', 'violin'].includes(first.type) ? '' : 'Row Number'));
    const left = main.filter((s) => s.yaxis !== 'y2'), right = main.filter((s) => s.yaxis === 'y2');
    if (!g.yLabel) g.yLabel = stat ? 'Counts' : (left[0] ? App.colLabel(left[0].y) : '');
    if (!g.y2Label && right[0]) g.y2Label = App.colLabel(right[0].y);
  };

  function bookSelection() {
    const b = App.activeBook();
    if (!b) throw new Error('Create or activate a workbook first');
    const ctl = App.grids[b.id];
    const sel = ctl ? ctl.selection() : { cols: [], rows: null, single: true };
    let cols = sel.cols.map((id) => App.colById(id)).filter(Boolean);
    let rows = sel.rows;
    if (sel.single || !cols.length) { cols = b.columns.filter((c) => c.role === 'Y'); rows = null; }
    const ys = cols.filter((c) => c.role === 'Y').map((c) => c.id);
    const xSel = cols.find((c) => c.role === 'X');
    if (!ys.length) throw new Error('Select one or more Y columns to plot (click a column heading; Ctrl+click for several).');
    return { book: b, ys, xSel: xSel ? xSel.id : null, rows };
  }

  const PLOT_ALIASES = {
    stackbar: { type: 'bar', g: { barMode: 'stack' } }, stackarea: { type: 'area', s: { stack: true } },
    donut: { type: 'pie', s: { hole: 0.45 } }, doubley: { type: 'linesymbol', doubleY: true }, scatterline: { type: 'linesymbol' }
  };

  /** Plot the current worksheet selection. target: 'new' (new graph) or a graph object to add to. */
  App.plot = function (kind, target) {
    const sel = bookSelection();
    const alias = PLOT_ALIASES[kind] || { type: kind };
    const type = alias.type;
    let ys = sel.ys;
    if (type === 'pie') ys = ys.slice(0, 1);
    const gr = target && target !== 'new' ? target : App.makeGraph();
    const layer = App.Layers ? App.Layers.active(gr) : 0;
    const added = ys.map((y, i) => {
      const s = App.newSeries(gr, type, y);
      if (layer) s.layer = layer;
      gr.series.push(s);
      if (!s.x && sel.xSel) s.x = sel.xSel;
      if (sel.rows) s.rows = sel.rows.slice();
      if (alias.s) Object.assign(s, alias.s);
      if (alias.doubleY && i > 0) s.yaxis = 'y2';
      return s;
    });
    if (alias.g) Object.assign(gr.g, alias.g);
    if (!App.graph(gr.id)) { App.state.graphs.push(gr); App.changed('items'); }
    App.autoLabels(gr);
    App.changed('graph', gr.id);
    App.Win.open(gr.id);
    App.status(`Plotted ${added.length} dataset(s) into ${gr.name}`);
    return gr;
  };

  /* ---------------- worksheet operations ---------------- */
  function curBook() { const b = App.activeBook(); if (!b) throw new Error('No workbook'); return b; }
  function selCols(b) { const ctl = App.grids[b.id]; const s = ctl ? ctl.selection() : null; return s && s.cols.length ? s.cols : (b.columns[0] ? [b.columns[0].id] : []); }
  const idx = (id) => App.colInfo(id).index;

  const Col = {
    setAs(role) { const b = curBook(); selCols(b).forEach((id) => { App.colById(id).role = role; }); App.changed('book', b.id); },
    add(n) { const b = curBook(); for (let i = 0; i < (n || 1); i++) b.columns.push(App.makeColumn('Y', App.rowCount(b))); App.changed('book', b.id); },
    insert() { const b = curBook(); const i = idx(selCols(b)[0] || b.columns[0].id); b.columns.splice(i, 0, App.makeColumn('Y', App.rowCount(b))); App.changed('book', b.id); },
    remove() {
      const b = curBook(); const ids = selCols(b);
      App.confirm('Delete Columns', `Delete ${ids.length} column(s): ${ids.map((id) => esc(App.colName(id))).join(', ')}? Plots using them are removed.`, () => {
        const set = new Set(ids);
        b.columns = b.columns.filter((c) => !set.has(c.id));
        App.state.graphs.forEach((gr) => {
          gr.series = gr.series.filter((s) => !set.has(s.y));
          gr.series = gr.series.filter((s) => s.type !== 'fit' || gr.series.some((p) => p.id === s.fitOf));
          gr.series.forEach((s) => ['x', 'yerr', 'xerr', 'labels'].forEach((f) => { if (set.has(s[f])) s[f] = null; }));
          App.changed('graph', gr.id);
        });
        App.changed('book', b.id);
      });
    },
    move(where) {
      const b = curBook(); const id = selCols(b)[0]; const i = idx(id); const c = b.columns.splice(i, 1)[0];
      const j = where === 'left' ? Math.max(0, i - 1) : where === 'right' ? Math.min(b.columns.length, i + 1) : where === 'first' ? 0 : b.columns.length;
      b.columns.splice(j, 0, c); App.changed('book', b.id); App.grids[b.id] && App.grids[b.id].selectColumns([j]);
    },
    sortBy(dir) {
      const b = curBook(); const id = selCols(b)[0]; const key = App.num(id); const n = App.rowCount(b);
      const order = [...Array(n).keys()].sort((a, c) => {
        const A = key[a], B = key[c];
        if (Number.isNaN(A) && Number.isNaN(B)) return a - c;
        if (Number.isNaN(A)) return 1; if (Number.isNaN(B)) return -1;
        return (A - B) * dir || a - c;
      });
      b.columns.forEach((c) => { const old = c.cells.slice(); c.cells = order.map((j) => old[j] ?? ''); });
      App.changed('book', b.id);
    },
    normalize() {
      const b = curBook();
      selCols(b).forEach((id) => {
        const c = App.colById(id), v = App.num(id), mx = Math.max(...v.filter(Number.isFinite).map(Math.abs));
        if (mx > 0) c.cells = v.map((x) => (Number.isFinite(x) ? String(+(x / mx).toPrecision(10)) : ''));
      });
      App.changed('book', b.id);
    },
    fill(kind) {
      const b = curBook(); const n = Math.max(App.lastFilled(b) + 1, 32);
      const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      selCols(b).forEach((id) => {
        const c = App.colById(id);
        c.cells = [...Array(n).keys()].map((i) => String(kind === 'row' ? i + 1 : kind === 'uniform' ? +Math.random().toPrecision(8) : +gauss().toPrecision(8)));
      });
      App.normalizeRows(b); App.changed('book', b.id);
    },
    clear() { const b = curBook(); selCols(b).forEach((id) => { const c = App.colById(id); c.cells = c.cells.map(() => ''); c.formula = ''; }); App.changed('book', b.id); },
    setValues() { const b = curBook(); App.setValuesDialog(selCols(b)[0]); },
    props() { const b = curBook(); App.colPropsDialog(b, idx(selCols(b)[0])); },
    stats() { const b = curBook(); const ctl = App.grids[b.id]; const s = ctl && ctl.selection(); App.statsOnColumns(b, s && !s.single ? s.cols : null); }
  };

  const Rows = {
    range(b) { const ctl = App.grids[b.id]; const s = ctl && ctl.selection(); if (!s) return [0, 0]; return s.rows || [s.cur.r, s.cur.r]; },
    insert() { const b = curBook(); const [r1, r2] = Rows.range(b); const n = r2 - r1 + 1; b.columns.forEach((c) => c.cells.splice(Math.max(0, r1), 0, ...Array(n).fill(''))); App.changed('book', b.id); },
    remove() { const b = curBook(); const [r1, r2] = Rows.range(b); b.columns.forEach((c) => c.cells.splice(Math.max(0, r1), r2 - r1 + 1)); App.normalizeRows(b, 32); App.changed('book', b.id); },
    add(n) { const b = curBook(); App.normalizeRows(b, App.rowCount(b) + n); App.changed('book', b.id); }
  };

  /* ---------------- items (books / graphs) ---------------- */
  const Items = {
    newBook() { const b = App.makeBook(); App.state.books.push(b); App.changed('items'); App.Win.open(b.id); return b; },
    newGraph() { const g = App.makeGraph(); App.state.graphs.push(g); App.changed('items'); App.Win.open(g.id); return g; },
    rename(id) {
      const it = App.item(id || App.state.active);
      if (!it) return;
      App.ask('Rename', 'Short name', it.name, (v) => {
        v = v.trim(); if (!v) return;
        if (App.items().some((o) => o !== it && o.name === v)) return App.toast(`"${v}" is already used`, true);
        it.name = v; App.changed('items'); App.emit('active', App.state.active);
      });
    },
    remove(id) {
      const it = App.item(id || App.state.active);
      if (!it) return;
      App.confirm('Delete Window', `Delete <b>${esc(it.name)}</b> from the project? (Use the window's ✕ to hide it instead.)`, () => {
        if (it.kind === 'book') {
          const ids = new Set(it.columns.map((c) => c.id));
          App.state.books = App.state.books.filter((b) => b !== it);
          App.state.graphs.forEach((gr) => { const n = gr.series.length; gr.series = gr.series.filter((s) => !ids.has(s.y)); gr.series = gr.series.filter((s) => s.type !== 'fit' || gr.series.some((p) => p.id === s.fitOf)); if (n !== gr.series.length) App.changed('graph', gr.id); });
        } else App.state.graphs = App.state.graphs.filter((g) => g !== it);
        App.Win.destroy(it.id);
        App.changed('items');
      });
    },
    duplicate(id) {
      const it = App.item(id || App.state.active);
      if (!it) return;
      const copy = JSON.parse(JSON.stringify(it));
      copy.id = App.newId(it.kind === 'book' ? 'b' : 'g');
      copy.name = App.nextName(it.kind === 'book' ? 'Book' : 'Graph');
      if (it.kind === 'book') { copy.columns.forEach((c) => { c.id = App.newId('c'); }); App.state.books.push(copy); }
      else { copy.series.forEach((s) => { const old = s.id; s.id = App.newId('s'); copy.series.forEach((f) => { if (f.fitOf === old) f.fitOf = s.id; }); }); App.state.graphs.push(copy); }
      App.changed('items'); App.Win.open(copy.id);
    }
  };

  /* ---------------- files ---------------- */
  const Files = {
    open() { $('#fileOpen').click(); },
    save() { IO.download(`${App.state.name}.plotlab.json`, IO.serialize(), 'application/json'); App.status(`Saved ${App.state.name}.plotlab.json`); },
    saveAs() { App.ask('Save Project As', 'Project name', App.state.name, (v) => { if (v.trim()) { App.state.name = v.trim().replace(/[\\/:*?"<>|]/g, '_'); App.emit('project'); Files.save(); } }); },
    import() { $('#fileImport').click(); },
    async importFile(f) {
      const text = await IO.readFile(f);
      let b = App.activeItem();
      const empty = b && b.kind === 'book' && App.lastFilled(b) < 0;
      if (!empty) { b = App.makeBook(); App.state.books.push(b); }
      const r = IO.importText(text, b);
      b.name = App.items().some((o) => o !== b && o.name === f.name.replace(/\.[^.]+$/, '')) ? b.name : f.name.replace(/\.[^.]+$/, '').slice(0, 40) || b.name;
      b.columns.forEach((c) => { if (!c.comment) c.comment = ''; });
      App.changed('items'); App.changed('book', b.id);
      App.Win.open(b.id);
      App.status(`Imported ${f.name}: ${r.rows} rows × ${r.cols} columns`);
    },
    exportCSV() { const b = curBook(); IO.download(`${b.name}.csv`, IO.exportCSV(b), 'text/csv'); },
    exportGraph(fmt) {
      const gr = App.activeGraph() || App.state.graphs[0];
      if (!gr) throw new Error('No graph to export');
      if (!App.Win.isOpen(gr.id)) App.Win.open(gr.id);
      App.exportImage(gr.id, fmt).catch((e) => App.toast(e.message, true));
    },
    async copyPage() {
      const gr = App.activeGraph();
      if (!gr) throw new Error('Activate a graph window first');
      try {
        const url = await App.graphImage(gr.id);
        const blob = await (await fetch(url)).blob();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        App.toast(`${gr.name} copied to the clipboard`);
      } catch (e) { App.toast('Copy failed: ' + e.message, true); }
    }
  };

  /* ---------------- graph & tools ---------------- */
  const Graph = {
    cur() { const g = App.activeGraph(); if (!g) throw new Error('Activate a graph window first'); return g; },
    rescale() { const gr = Graph.cur(); for (let k = 0; k < App.Layers.count(gr); k++) { const t = App.layerAxTarget(gr, k); ['xMin', 'xMax', 'yMin', 'yMax', 'y2Min', 'y2Max'].forEach((f) => { t[f] = ''; }); } App.changed('graph', gr.id); },
    legend() { const gr = Graph.cur(); gr.g.legend = !gr.g.legend; App.changed('graph', gr.id); },
    details(node, tab, axis) { App.plotDetails(Graph.cur().id, { node, tab, axis }); },
    addPlot(kind) {
      const gr = Graph.cur();
      if (!App.activeBook()) throw new Error('No workbook');
      App.plot(kind, gr);
    },
    quickFit(model) {
      const gr = App.activeGraph();
      if (!gr) return App.fitDialog({ model });
      if (!window.PlotFit) return App.fitDialog({ model });
      const s = gr.series.find((x) => !['fit', 'histogram', 'box', 'violin', 'pie'].includes(x.type) && x.visible !== false);
      if (!s) throw new Error('The active graph has no X–Y data to fit');
      App.runFit(gr, s, model, { label: true, log: true });
    },
    clearNotes() { const gr = Graph.cur(); gr.g.notes = []; App.changed('graph', gr.id); }
  };

  App.setTool = function (t) {
    App.tool = t;
    document.querySelectorAll('#toolsbar .tb').forEach((b) => b.classList.toggle('on', b.dataset.id === t));
    $('#workspace').dataset.tool = t;
    App.renderAllGraphs();
  };

  /* ---------------- menus ---------------- */
  const plotTypes = (fn) => [
    { label: 'Basic 2D', sub: [
      { label: 'Line', icon: 'line', cmd: () => fn('line') }, { label: 'Scatter', icon: 'scatter', cmd: () => fn('scatter') },
      { label: 'Line + Symbol', icon: 'linesymbol', cmd: () => fn('linesymbol') }, { label: 'Spline', icon: 'spline', cmd: () => fn('spline') },
      { label: 'Step', icon: 'step', cmd: () => fn('step') }] },
    { label: 'Bar, Pie, Area', sub: [
      { label: 'Column', icon: 'bar', cmd: () => fn('bar') }, { label: 'Stacked Column', icon: 'bar', cmd: () => fn('stackbar') }, { label: 'Bar', icon: 'hbar', cmd: () => fn('hbar') },
      { label: 'Area', icon: 'area', cmd: () => fn('area') }, { label: 'Stacked Area', icon: 'area', cmd: () => fn('stackarea') },
      { label: 'Pie', icon: 'pie', cmd: () => fn('pie') }, { label: 'Donut', icon: 'pie', cmd: () => fn('donut') }] },
    { label: 'Multi-Axis', sub: [{ label: 'Double-Y (2nd dataset on right axis)', icon: 'linesymbol', cmd: () => fn('doubley') }] },
    { label: 'Statistical', sub: [
      { label: 'Histogram', icon: 'histogram', cmd: () => fn('histogram') }, { label: 'Box Chart', icon: 'box', cmd: () => fn('box') },
      { label: 'Violin Plot', icon: 'violin', cmd: () => fn('violin') }] }
  ];
  const sp = (t) => () => App.plotSpecial(t);
  const specialMenus = () => [
    { label: 'Line & Symbol (more)', sub: [{ label: 'Line + Error Band', cmd: sp('errband') }, { label: 'Stacked Lines', cmd: sp('stackline') }, { label: 'Stem', cmd: sp('stem') },
      { label: 'Bubble', cmd: sp('bubble') }, { label: 'Color-mapped Scatter', cmd: sp('colormap') }, { label: 'Bubble + Color Mapped', cmd: sp('bubble') }] },
    { label: 'Column / Bar (more)', sub: [{ label: '100% Stacked Column', cmd: () => { const gr = App.plot('bar', 'new'); gr.g.barMode = 'stack'; gr.g.barNorm = 'percent'; App.changed('graph', gr.id); } },
      { label: 'Grouped Column', cmd: () => { const gr = App.plot('bar', 'new'); gr.g.barMode = 'group'; App.changed('graph', gr.id); } },
      { label: 'Pareto Chart', cmd: sp('pareto') }, { label: 'Funnel', cmd: sp('funnel') }] },
    { label: 'Contour / Heatmap', sub: [{ label: 'Contour – Color Fill', cmd: sp('contour') }, { label: 'Contour – Black Lines', cmd: sp('contourLines') }, { label: 'Heatmap', cmd: sp('heatmap') }] },
    { label: '3D', sub: [{ label: '3D Scatter', cmd: sp('scatter3d') }, { label: '3D Line', cmd: sp('line3d') }, { label: '3D Colormap Surface', cmd: sp('surface3d') }, { label: '3D Wire Frame', cmd: sp('wire3d') }] },
    { label: 'Specialized', sub: [{ label: 'Polar', cmd: sp('polar') }, { label: 'Radar / Spider', cmd: sp('radar') }, { label: 'Wind Rose', cmd: sp('windrose') }, { label: 'Ternary', cmd: sp('ternary') }, '-',
      { label: 'Waterfall (offset curves)', cmd: sp('waterfall') }, { label: '2D Histogram', cmd: sp('hist2d') }, { label: '2D Kernel Density', cmd: sp('density2d') }] },
    { label: 'Stock', sub: [{ label: 'Candlestick', cmd: sp('candlestick') }, { label: 'OHLC Bar', cmd: sp('ohlc') }] }
  ].concat(App.EXTRA_PLOT_MENUS || []);

  const roleMenu = () => [['X', 'X'], ['Y', 'Y'], ['Z', 'Z'], ['Yerr', 'Y Error'], ['Xerr', 'X Error'], ['Label', 'Label'], ['Disregard', 'Disregard']].map(([r, l]) => ({ label: l, cmd: () => Col.setAs(r) }));
  const isBook = () => { const a = App.activeItem(); return !!a && a.kind === 'book'; };
  const noGraph = () => !App.activeGraph();

  function menuDefs() {
    const act = App.activeItem();
    const file = { label: 'File', items: [
      { label: 'New Project', icon: 'newproj', cmd: () => App.confirm('New Project', 'Start a new project? Unsaved changes will be lost.', () => newProject()) },
      { label: 'New', sub: [{ label: 'Workbook', icon: 'book', cmd: Items.newBook }, { label: 'Matrix…', icon: 'book', cmd: () => App.newMatrixDialog() }, { label: 'Graph', icon: 'graph', cmd: Items.newGraph }] },
      { label: 'Open...', icon: 'open', key: 'Ctrl+O', cmd: Files.open },
      { label: 'Save Project', icon: 'save', key: 'Ctrl+S', cmd: Files.save }, { label: 'Save Project As...', cmd: Files.saveAs }, '-',
      { label: 'Import', sub: [{ label: 'Single ASCII / CSV...', icon: 'import', key: 'Ctrl+K', cmd: Files.import }, { label: 'Multiple ASCII (one sheet per file)...', cmd: () => App.Excel.multiAsciiDialog() },
        { label: 'Excel (XLSX, XLS, ODS)...', cmd: () => App.Excel.importDialog() }, '-', { label: 'Load Example Data', cmd: loadExample }] },
      { label: 'Export', sub: [{ label: 'Worksheet as CSV...', icon: 'export', cmd: Files.exportCSV, disabled: () => !App.activeBook() },
        { label: 'Workbook as Excel (XLSX)...', cmd: () => App.Excel.exportBook().catch((e) => App.toast(e.message, true)), disabled: () => !App.activeBook() },
        { label: 'Graph as PNG...', icon: 'image', cmd: () => Files.exportGraph('png'), disabled: () => !App.state.graphs.length },
        { label: 'Graph as SVG...', icon: 'image', cmd: () => Files.exportGraph('svg'), disabled: () => !App.state.graphs.length },
        { label: 'Graph as JPEG...', icon: 'image', cmd: () => Files.exportGraph('jpeg'), disabled: () => !App.state.graphs.length }] }
    ] };
    const edit = { label: 'Edit', items: [
      { label: 'Undo', icon: 'undo', key: 'Ctrl+Z', cmd: doUndo, disabled: () => !IO.canUndo() },
      { label: 'Redo', icon: 'redo', key: 'Ctrl+Y', cmd: doRedo, disabled: () => !IO.canRedo() }, '-',
      { label: 'Copy', icon: 'copy', key: 'Ctrl+C', cmd: copySel, disabled: () => !isBook() },
      { label: 'Paste', icon: 'paste', key: 'Ctrl+V', cmd: pasteSel, disabled: () => !isBook() },
      { label: 'Clear', key: 'Del', cmd: () => App.grids[curBook().id].clear(), disabled: () => !isBook() }, '-',
      { label: 'Copy Graph as Image', icon: 'image', cmd: Files.copyPage, disabled: noGraph }, '-',
      { label: 'Rename Window...', cmd: () => Items.rename(), disabled: () => !act },
      { label: 'Duplicate Window', cmd: () => Items.duplicate(), disabled: () => !act },
      { label: 'Delete Window', cmd: () => Items.remove(), disabled: () => !act }
    ] };
    const view = { label: 'View', items: [
      { label: 'Project Explorer', key: 'Alt+1', checked: () => App.UI.isShown('explorer'), cmd: () => App.UI.toggle('explorer') },
      { label: 'Results Log', key: 'Alt+2', checked: () => App.UI.isShown('log'), cmd: () => App.UI.toggle('log') },
      { label: 'Object Manager', key: 'Alt+3', checked: () => App.UI.isShown('objects'), cmd: () => App.UI.toggle('objects') },
      { label: 'Status Bar', checked: () => App.UI.isShown('status'), cmd: () => App.UI.toggle('status') },
      { label: 'Toolbars', sub: [{ label: 'Tools', checked: () => App.UI.isShown('tools'), cmd: () => App.UI.toggle('tools') },
                                 { label: '2D Graphs', checked: () => App.UI.isShown('plot2d'), cmd: () => App.UI.toggle('plot2d') }] }
    ] };
    const multi = (kind) => () => App.plotMulti(kind, 'linesymbol');
    const tplSub = (fn) => () => { const n = App.Templates.names(); return n.length ? n.map((t) => ({ label: t, cmd: () => fn(t) })) : [{ label: '(no templates saved)', disabled: true }]; };
    const plot = { label: 'Plot', items: plotTypes((k) => App.plot(k, 'new')).concat(specialMenus(), ['-',
      { label: 'Multi-Panel / Multi-Axis', icon: 'layers', sub: [
        { label: 'Double-Y (2 axes)', cmd: () => App.plot('doubley', 'new') }, { label: 'Multiple Y Axes (up to 4)', cmd: multi('multiy') }, '-',
        { label: 'Stack (shared X)', cmd: multi('stack') }, { label: '2 Panel Vertical', cmd: multi('v2') }, { label: '2 Panel Horizontal', cmd: multi('h2') },
        { label: '4 Panel (2 × 2)', cmd: multi('grid4') }, { label: '6 Panel (2 × 3)', cmd: multi('grid6') }, { label: '9 Panel (3 × 3)', cmd: multi('grid9') }] },
      { label: 'Plot with Template', sub: tplSub((t) => App.plotWithTemplate(t)) }]) };
    const column = { label: 'Column', items: [
      { label: 'Set As', sub: roleMenu() }, '-',
      { label: 'Set Column Values...', icon: 'formula', key: 'Ctrl+Q', cmd: Col.setValues },
      { label: 'Recalculate', sub: [{ label: 'Auto (update when data change)', cmd: () => App.Recalc.set('auto') }, { label: 'Manual', cmd: () => App.Recalc.set('manual') }, { label: 'Recalculate Now', key: '', cmd: () => App.Recalc.now() }] },
      { label: 'Add New Columns...', cmd: () => App.WS.addColumnsDialog() }, { label: 'Swap Columns', cmd: () => App.WS.swap() },
      { label: 'Sort Columns by Long Name', sub: [{ label: 'Ascending', cmd: () => App.WS.sortColumns(1) }, { label: 'Descending', cmd: () => App.WS.sortColumns(-1) }] },
      { label: 'Fill Column With', sub: [{ label: 'Row Numbers', cmd: () => Col.fill('row') }, { label: 'Uniform Random Numbers', cmd: () => Col.fill('uniform') }, { label: 'Normal Random Numbers', cmd: () => Col.fill('normal') }] },
      { label: 'Normalize (max = 1)', cmd: Col.normalize }, '-',
      { label: 'Add New Columns...', icon: 'addcol', cmd: () => App.ask('Add New Columns', 'Number of columns', '1', (v) => Col.add(Math.max(1, Math.min(100, +v || 1)))) },
      { label: 'Insert Column', cmd: Col.insert }, { label: 'Delete Column(s)', cmd: Col.remove },
      { label: 'Move Column', sub: [{ label: 'Move Left', cmd: () => Col.move('left') }, { label: 'Move Right', cmd: () => Col.move('right') }, { label: 'Move to First', cmd: () => Col.move('first') }, { label: 'Move to Last', cmd: () => Col.move('last') }] },
      { label: 'Clear Column(s)', cmd: Col.clear }, '-',
      { label: 'Properties...', icon: 'details', cmd: Col.props }
    ] };
    const worksheet = { label: 'Worksheet', items: [
      { label: 'Sort Worksheet', sub: [{ label: 'Ascending (by selected column)', cmd: () => Col.sortBy(1) }, { label: 'Descending (by selected column)', cmd: () => Col.sortBy(-1) }] },
      { label: 'Add Rows...', cmd: () => App.ask('Add Rows', 'Number of rows', '10', (v) => Rows.add(Math.max(1, Math.min(100000, +v || 10)))) },
      { label: 'Insert Rows', cmd: Rows.insert }, { label: 'Delete Rows', cmd: Rows.remove }, '-',
      { label: 'Add New Sheet', cmd: () => App.Sheets.add(curBook()) }, { label: 'Duplicate Sheet', cmd: () => { const b = curBook(); App.Sheets.duplicate(b, b.activeSheet); } },
      { label: 'Rename Sheet...', cmd: () => { const b = curBook(); App.ask('Rename Worksheet', 'Sheet name', b.sheet, (v) => App.Sheets.rename(b, b.activeSheet, v)); } },
      { label: 'Delete Sheet', cmd: () => { const b = curBook(); App.Sheets.remove(b, b.activeSheet); } }, '-',
      { label: 'Transpose', cmd: () => App.WS.transpose() }, { label: 'Stack Columns', cmd: () => App.WS.stack() }, { label: 'Unstack Columns...', cmd: () => App.WS.unstackDialog() },
      { label: 'Split Worksheet...', cmd: () => App.WS.splitDialog() }, { label: 'Reduce Rows...', cmd: () => App.WS.reduceDialog() },
      { label: 'Remove Duplicate Rows', cmd: () => App.WS.removeDuplicates() }, { label: 'Worksheet Query (extract rows)...', cmd: () => App.WS.queryDialog() }, '-',
      { label: 'Clear Worksheet', cmd: () => App.confirm('Clear Worksheet', 'Clear all data in this worksheet?', () => { const b = curBook(); b.columns.forEach((c) => { c.cells = c.cells.map(() => ''); }); App.changed('book', b.id); }) },
      { label: 'Import CSV into new workbook...', icon: 'import', cmd: Files.import }, { label: 'Export as CSV...', icon: 'export', cmd: Files.exportCSV }
    ] };
    const graph = { label: 'Graph', items: [
      { label: 'Add Plot to Layer', sub: plotTypes(Graph.addPlot)[0].sub.concat(['-'], plotTypes(Graph.addPlot)[1].sub.slice(0, 4), ['-'], plotTypes(Graph.addPlot)[3].sub) },
      { label: 'Rescale to Show All', icon: 'rescale', key: 'Ctrl+R', cmd: Graph.rescale },
      { label: 'New Legend', icon: 'legend', checked: () => !!(App.activeGraph() && App.activeGraph().g.legend), cmd: Graph.legend },
      { label: 'Legend Properties...', cmd: () => App.legendDialog() },
      { label: 'Add Text', icon: 'text', cmd: () => App.setTool('text') }, { label: 'Remove All Text Labels', cmd: Graph.clearNotes }, '-',
      { label: 'Increase Font Size', icon: 'fontUp', key: 'Ctrl+]', cmd: () => App.formatText({ grow: 2 }) },
      { label: 'Decrease Font Size', icon: 'fontDown', key: 'Ctrl+[', cmd: () => App.formatText({ grow: -2 }) }, '-',
      { label: 'Add Inset Layer', icon: 'layers', cmd: () => App.Layers.addInset(Graph.cur()) },
      { label: 'Arrange Layers...', cmd: () => App.arrangeDialog(Graph.cur()) },
      { label: 'Layer Properties...', cmd: () => { const gr = Graph.cur(); App.plotDetails(gr.id, { node: 'layer', k: App.Layers.active(gr), tab: 'Size' }); } },
      { label: 'Delete Active Layer', cmd: () => { const gr = Graph.cur(); App.Layers.remove(gr, App.Layers.active(gr)); } }, '-',
      { label: 'Add Reference Line', icon: 'refline', sub: [{ label: 'Vertical (at X = …)', cmd: () => App.refLineDialog(Graph.cur().id, 'x') }, { label: 'Horizontal (at Y = …)', cmd: () => App.refLineDialog(Graph.cur().id, 'y') }] },
      { label: 'Drawing', sub: [
        { label: 'Line', icon: 'drawLine', cmd: () => App.setTool('line') }, { label: 'Arrow', icon: 'drawArrow', cmd: () => App.setTool('arrow') },
        { label: 'Rectangle', icon: 'drawRect', cmd: () => App.setTool('rect') }, { label: 'Ellipse', icon: 'drawEllipse', cmd: () => App.setTool('ellipse') },
        { label: 'Freehand', icon: 'drawFree', cmd: () => App.setTool('freehand') }, '-',
        { label: 'Remove All Drawings', cmd: () => { const gr = Graph.cur(); gr.g.shapes = []; gr.g.arrows = []; gr.g.refLines = []; App.changed('graph', gr.id); } }] }, '-',
      { label: 'Save as Template...', cmd: () => App.saveTemplateDialog(Graph.cur()) },
      { label: 'Apply Template', sub: tplSub((t) => { const gr = Graph.cur(); App.Templates.apply(gr, t, false); }) }, '-',
      { label: 'Duplicate Graph', cmd: () => Items.duplicate() }
    ] };
    const format = { label: 'Format', items: [
      { label: 'Page Properties...', cmd: () => Graph.details('page') },
      { label: 'Layer Properties...', cmd: () => Graph.details('layer', 'Frame/Background') },
      { label: 'Plot Properties...', icon: 'details', cmd: () => { const gr = Graph.cur(); App.plotDetails(gr.id, gr.series[0] ? { sid: gr.series[0].id } : {}); } },
      { label: 'Axes', sub: [{ label: 'X Axis...', cmd: () => Graph.details('layer', 'Scale', 'x') }, { label: 'Y Axis...', cmd: () => Graph.details('layer', 'Scale', 'y') }, { label: 'Right Y Axis...', cmd: () => Graph.details('layer', 'Scale', 'y2') }] },
      { label: 'Axis Titles...', cmd: () => Graph.details('layer', 'Title') },
      { label: 'Tick Labels', sub: () => { const gr = Graph.cur(), k = App.Layers.active(gr); const t = (which, kind) => () => App.tickLabelDialog({ gid: gr.id, kind, k, which, axId: App.axisIdOf(k, which) });
        return [{ label: 'Bottom X...', cmd: t('x', 'xTicks') }, { label: 'Left Y...', cmd: t('y', 'yTicks') }, { label: 'Right Y...', cmd: t('y2', 'y2Ticks') }].concat(k === 0 ? [{ label: '3rd Y (right)...', cmd: t('y3', 'y2Ticks') }, { label: '4th Y (left)...', cmd: t('y4', 'y2Ticks') }] : []); } },
      { label: 'Theme / Fonts...', cmd: () => Graph.details('page', 'Display') }, '-',
      { label: 'Text Properties...', icon: 'textEdit', cmd: () => { if (App.selection && App.activeGraph() && App.selection.gid === App.activeGraph().id) App.textDialog(App.selection); else App.toast('Click a text object on the graph first'); } },
      { label: 'Bold', key: 'Ctrl+B', cmd: () => App.formatText({ bold: 'toggle' }) }, { label: 'Italic', key: 'Ctrl+I', cmd: () => App.formatText({ italic: 'toggle' }) },
      { label: 'Delete Selected Text', icon: 'trash', key: 'Del', cmd: () => { if (!App.deleteSelectedText()) App.toast('Click a text object on the graph first'); } }
    ] };
    const analysis = { label: 'Analysis', items: [
      { label: 'Mathematics', sub: [{ label: 'Differentiate', cmd: () => App.analysisDialog('differentiate') }, { label: 'Integrate', cmd: () => App.analysisDialog('integrate') },
                                    { label: 'Interpolate/Extrapolate...', cmd: () => App.analysisDialog('interpolate') }, { label: 'Normalize Columns', cmd: Col.normalize, disabled: () => !isBook() }].concat(App.mathMenuItems ? App.mathMenuItems() : []) },
      { label: 'Signal Processing', sub: [{ label: 'Smoothing...', cmd: () => App.analysisDialog('smooth') }, { label: 'FFT...', cmd: () => App.analysisDialog('fft') }].concat(App.signalMenuItems ? App.signalMenuItems() : []) },
      { label: 'Peaks and Baseline', sub: [{ label: 'Find Peaks...', cmd: () => App.analysisDialog('peaks') }].concat(App.peakMenuItems ? App.peakMenuItems() : []) }, '-',
      { label: 'Fitting', sub: [
        { label: 'Linear Fit', icon: 'fit', cmd: () => Graph.quickFit('linear') },
        { label: 'Polynomial Fit', sub: [{ label: '2nd order', cmd: () => Graph.quickFit('poly2') }, { label: '3rd order', cmd: () => Graph.quickFit('poly3') }] },
        { label: 'Exponential Fit', cmd: () => Graph.quickFit('expdecay') }, { label: 'Gaussian Fit', cmd: () => Graph.quickFit('gaussian') }, '-',
        { label: 'Nonlinear Curve Fit...', icon: 'fit', cmd: () => App.fitDialog({}) }].concat(App.fitMenuItems ? App.fitMenuItems() : []) }
    ] };
    const statistics = { label: 'Statistics', items: [
      { label: 'Descriptive Statistics', sub: [
        { label: 'Statistics on Columns', icon: 'stats', cmd: Col.stats, disabled: () => !App.activeBook() },
        { label: 'Statistics on Rows', cmd: () => App.WS.rowStats(), disabled: () => !App.activeBook() },
        { label: 'Correlation Coefficient', cmd: () => { const b = curBook(); const s = App.grids[b.id] && App.grids[b.id].selection(); App.correlationDialog(b, s && !s.single ? s.cols : null); } },
        { label: 'Histogram (plot)', icon: 'histogram', cmd: () => App.plot('histogram', 'new') }] }
    ].concat(App.statsMenuItems ? App.statsMenuItems() : []) };
    const win = { label: 'Window', items: () => [
      { label: 'Cascade', cmd: App.Win.cascade }, { label: 'Tile Horizontally', cmd: () => App.Win.tile('h') }, { label: 'Tile Vertically', cmd: () => App.Win.tile('v') }, '-',
      ...App.items().map((it, i) => ({ label: `${i + 1} ${it.name}${App.Win.isOpen(it.id) ? '' : ' (hidden)'}`, checked: () => App.state.active === it.id, cmd: () => App.Win.open(it.id) }))
    ] };
    const help = { label: 'Help', items: [{ label: 'Keyboard Shortcuts', key: 'F1', cmd: showHelp }, { label: 'About PlotLab', cmd: about }] };
    const maskSub = [{ label: 'Mask Selected Cells', cmd: () => App.Mask.apply('mask') }, { label: 'Unmask Selected Cells', cmd: () => App.Mask.apply('unmask') },
      { label: 'Swap Mask', cmd: () => App.Mask.apply('swap') }, { label: 'Unmask All (this sheet)', cmd: () => App.Mask.clearAll() }];
    const data = act && act.kind === 'graph'
      ? { label: 'Data', items: [{ label: 'Mask Points by X Range...', cmd: () => App.Mask.rangeDialog(Graph.cur()) },
          { label: 'Show Masked Points', checked: () => !!(App.activeGraph() && App.activeGraph().g.showMasked !== false), cmd: () => { const gr = Graph.cur(); gr.g.showMasked = gr.g.showMasked === false; App.changed('graph', gr.id); } }] }
      : { label: 'Data', items: [{ label: 'Import from File', sub: [{ label: 'Single ASCII / CSV...', icon: 'import', cmd: Files.import }, { label: 'Multiple ASCII...', cmd: () => App.Excel.multiAsciiDialog() }, { label: 'Excel...', cmd: () => App.Excel.importDialog() }] }, '-',
          { label: 'Mask', sub: maskSub }, '-', { label: 'Reduce Rows...', cmd: () => App.WS.reduceDialog() }, { label: 'Remove Duplicate Rows', cmd: () => App.WS.removeDuplicates() },
          { label: 'Worksheet Query...', cmd: () => App.WS.queryDialog() }] };
    format.items.splice(6, 0, { label: 'Waterfall / 3D / Polar Options...', cmd: () => App.specialGraphDialog(Graph.cur()) });
    const extra = App.extraMenus ? App.extraMenus(act) : [];
    if (act && act.kind === 'graph') return [file, edit, view, graph, data, format, analysis, statistics].concat(extra, [win, help]);
    return [file, edit, view, plot, column, worksheet, data, analysis, statistics].concat(extra, [win, help]);
  }
  function buildMenus() { App.renderMenubar(menuDefs()); }

  /* ---------------- toolbars ---------------- */
  function buildToolbars() {
    App.renderToolbar($('#stdbar'), [
      { icon: 'newproj', title: 'New Project', cmd: () => App.confirm('New Project', 'Start a new project? Unsaved changes will be lost.', () => newProject()) },
      { icon: 'book', title: 'New Workbook', cmd: Items.newBook }, { icon: 'graph', title: 'New Graph', cmd: Items.newGraph },
      { icon: 'open', title: 'Open Project (Ctrl+O)', cmd: Files.open }, { icon: 'save', title: 'Save Project (Ctrl+S)', cmd: Files.save }, '|',
      { icon: 'import', title: 'Import ASCII / CSV (Ctrl+K)', cmd: Files.import }, { icon: 'export', title: 'Export Worksheet as CSV', cmd: Files.exportCSV },
      { icon: 'image', title: 'Export Graph as PNG', cmd: () => Files.exportGraph('png') }, '|',
      { icon: 'undo', title: 'Undo (Ctrl+Z)', id: 'undo', cmd: doUndo }, { icon: 'redo', title: 'Redo (Ctrl+Y)', id: 'redo', cmd: doRedo }, '|',
      { icon: 'copy', title: 'Copy', cmd: copySel }, { icon: 'paste', title: 'Paste', cmd: pasteSel }, '|',
      { icon: 'addcol', title: 'Add New Column', cmd: () => Col.add(1) }, { icon: 'formula', title: 'Set Column Values (Ctrl+Q)', cmd: Col.setValues },
      { icon: 'stats', title: 'Statistics on Columns', cmd: Col.stats }, { icon: 'fit', title: 'Nonlinear Curve Fit', cmd: () => App.fitDialog({}) }, '|',
      { icon: 'details', title: 'Plot Details (double-click a graph)', cmd: () => { const gr = Graph.cur(); App.plotDetails(gr.id, gr.series[0] ? { sid: gr.series[0].id } : {}); } },
      { icon: 'legend', title: 'New Legend (toggle)', cmd: Graph.legend }, { icon: 'rescale', title: 'Rescale (Ctrl+R)', cmd: Graph.rescale },
      { icon: 'log', title: 'Results Log (Alt+2)', cmd: () => App.UI.toggle('log') }
    ]);
    App.renderToolbar($('#toolsbar'), [
      { icon: 'pointer', id: 'pointer', title: 'Pointer — select / drag legend and labels', cmd: () => App.setTool('pointer') },
      { icon: 'zoom', id: 'zoom', title: 'Zoom In — drag a rectangle', cmd: () => App.setTool('zoom') },
      { icon: 'pan', id: 'pan', title: 'Scroll / Pan', cmd: () => App.setTool('pan') },
      { icon: 'reader', id: 'reader', title: 'Data Reader — hover to read values', cmd: () => App.setTool('reader') },
      { icon: 'text', id: 'text', title: 'Text Tool — click on a graph to add text', cmd: () => App.setTool('text') }, '|',
      { icon: 'drawLine', id: 'line', title: 'Line Tool — drag on a graph', cmd: () => App.setTool('line') },
      { icon: 'drawArrow', id: 'arrow', title: 'Arrow Tool — drag on a graph', cmd: () => App.setTool('arrow') },
      { icon: 'drawRect', id: 'rect', title: 'Rectangle Tool', cmd: () => App.setTool('rect') },
      { icon: 'drawEllipse', id: 'ellipse', title: 'Ellipse Tool', cmd: () => App.setTool('ellipse') },
      { icon: 'drawFree', id: 'freehand', title: 'Freehand Draw Tool', cmd: () => App.setTool('freehand') },
      { icon: 'refline', title: 'Add Reference Line', cmd: () => App.refLineDialog(Graph.cur().id, 'y') }, '|',
      { icon: 'rescale', id: 'rescale', title: 'Rescale to Show All', cmd: Graph.rescale }
    ]);
    const types = [['line', 'Line'], ['scatter', 'Scatter'], ['linesymbol', 'Line + Symbol'], ['spline', 'Spline'], ['step', 'Step'], '|', ['bar', 'Column'], ['stackbar', 'Stacked Column'],
                   ['hbar', 'Bar'], ['area', 'Area'], ['pie', 'Pie'], '|', ['histogram', 'Histogram'], ['box', 'Box Chart'], ['violin', 'Violin'], '|', ['doubley', 'Double-Y']];
    App.renderToolbar($('#plotbar'), [{ icon: '2D Graphs', title: '', cmd: () => {} }].concat(types.map((t) => (t === '|' ? t : {
      icon: t[0] === 'stackbar' ? 'bar' : t[0] === 'doubley' ? 'linesymbol' : t[0], title: `${t[1]} — plot the selected worksheet columns (adds to the active graph if a graph is active)`,
      cmd: () => (App.activeGraph() ? Graph.addPlot(t[0]) : App.plot(t[0], 'new'))
    }))));
    $('#plotbar .tb').classList.add('label');
  }

  /* ---------------- edit helpers ---------------- */
  function doUndo() { if (IO.undo()) App.status('Undo'); }
  function doRedo() { if (IO.redo()) App.status('Redo'); }
  function copySel() { const b = curBook(); const t = App.grids[b.id].copyText(); navigator.clipboard.writeText(t).then(() => App.status('Copied'), () => App.toast('Clipboard not available — use Ctrl+C in the worksheet', true)); }
  function pasteSel() { const b = curBook(); navigator.clipboard.readText().then((t) => App.grids[b.id].paste(t), () => App.toast('Clipboard not available — use Ctrl+V in the worksheet', true)); }

  function showHelp() {
    App.alert('Keyboard Shortcuts', `<table class="kv">
      <tr><td>Ctrl+S / Ctrl+O</td><td>Save / open project</td></tr><tr><td>Ctrl+K</td><td>Import ASCII / CSV</td></tr>
      <tr><td>Ctrl+Z / Ctrl+Y</td><td>Undo / redo</td></tr><tr><td>Ctrl+Q</td><td>Set column values</td></tr>
      <tr><td>Ctrl+R</td><td>Rescale active graph</td></tr><tr><td>Alt+1 / Alt+2 / Alt+3</td><td>Project Explorer / Results Log / Object Manager</td></tr>
      <tr><td colspan="2"><b>Worksheet</b></td></tr>
      <tr><td>Click heading</td><td>Select column (Ctrl+click: add, Shift+click: range)</td></tr>
      <tr><td>Type / F2 / double-click</td><td>Edit cell — Enter moves down, Tab moves right, Esc cancels</td></tr>
      <tr><td>Ctrl+C / Ctrl+V</td><td>Copy / paste (works with Excel)</td></tr><tr><td>Delete</td><td>Clear selection</td></tr>
      <tr><td>F(x)= row</td><td>Type a formula, e.g. <code>col(A)^2</code>, to fill the column</td></tr>
      <tr><td colspan="2"><b>Graph</b></td></tr>
      <tr><td>Double-click</td><td>Plot Details (axis → axis settings, plot → plot settings)</td></tr>
      <tr><td>Right-click</td><td>Graph context menu</td></tr>
      <tr><td>Click text</td><td>Select title / axis title / label / legend — then use the Format toolbar</td></tr>
      <tr><td>Double-click text</td><td>Text dialog: text, font, size, color, rotation, symbols</td></tr>
      <tr><td>Delete</td><td>Delete the selected text object</td></tr>
      <tr><td>Ctrl+B / Ctrl+I</td><td>Bold / italic</td></tr><tr><td>Ctrl+] / Ctrl+[</td><td>Bigger / smaller text</td></tr></table>`);
  }
  function about() { App.alert('About PlotLab', '<b>PlotLab</b> — a browser-based scientific graphing and data analysis workspace.<br>Workbooks, graphs, curve fitting, statistics and signal analysis. Runs locally in your browser; projects are saved as .plotlab.json files.'); }

  /* ---------------- context menus ---------------- */
  App.on('gridMenu', ({ kind, x, y }) => {
    const plotSub = plotTypes((k) => App.plot(k, 'new'));
    if (kind === 'col') {
      App.contextMenu([
        { label: 'Cut', cmd: () => { copySel(); App.grids[curBook().id].clear(); } }, { label: 'Copy', icon: 'copy', cmd: copySel }, { label: 'Paste', icon: 'paste', cmd: pasteSel }, '-',
        { label: 'Plot', sub: plotSub.concat(['-'], specialMenus()) }, { label: 'Set As', sub: roleMenu() }, { label: 'Mask', sub: [{ label: 'Mask', cmd: () => App.Mask.apply('mask') }, { label: 'Unmask', cmd: () => App.Mask.apply('unmask') }] }, '-',
        { label: 'Set Column Values...', icon: 'formula', cmd: Col.setValues }, { label: 'Fill Column With', sub: [{ label: 'Row Numbers', cmd: () => Col.fill('row') }, { label: 'Uniform Random', cmd: () => Col.fill('uniform') }, { label: 'Normal Random', cmd: () => Col.fill('normal') }] },
        { label: 'Normalize', cmd: Col.normalize }, { label: 'Sort Worksheet', sub: [{ label: 'Ascending', cmd: () => Col.sortBy(1) }, { label: 'Descending', cmd: () => Col.sortBy(-1) }] }, '-',
        { label: 'Insert', cmd: Col.insert }, { label: 'Delete', cmd: Col.remove }, { label: 'Clear', cmd: Col.clear }, '-',
        { label: 'Statistics on Columns', icon: 'stats', cmd: Col.stats }, { label: 'Properties...', icon: 'details', cmd: Col.props }
      ], x, y);
    } else {
      App.contextMenu([
        { label: 'Cut', cmd: () => { copySel(); App.grids[curBook().id].clear(); } }, { label: 'Copy', icon: 'copy', cmd: copySel }, { label: 'Paste', icon: 'paste', cmd: pasteSel }, '-',
        { label: 'Plot', sub: plotSub }, '-',
        { label: 'Mask', cmd: () => App.Mask.apply('mask') }, { label: 'Unmask', cmd: () => App.Mask.apply('unmask') }, '-',
        { label: 'Insert Rows', cmd: Rows.insert }, { label: 'Delete Rows', cmd: Rows.remove }, { label: 'Clear', cmd: () => App.grids[curBook().id].clear() }
      ], x, y);
    }
  });

  App.on('graphMenu', ({ id, x, y, target }) => {
    App.Win.activate(id);
    const hit = App.hitText(id, target);
    if (hit) { App.selectText(hit); return App.textMenu(hit, x, y); }
    const sid = traceSeriesAt(id, target);
    App.contextMenu([
      { label: 'Plot Details...', icon: 'details', cmd: () => App.plotDetails(id, sid ? { sid } : {}) },
      sid ? { label: 'Change Plot to', sub: App.PLOT_TYPES.map(([t, l]) => ({ label: l, icon: t, cmd: () => { const gr = App.graph(id); gr.series.find((s) => s.id === sid).type = t; App.changed('graph', id); } })) } : null,
      sid ? { label: 'Remove Plot', cmd: () => { const gr = App.graph(id); gr.series = gr.series.filter((s) => s.id !== sid && s.fitOf !== sid); App.changed('graph', id); App.emit('objects'); } } : null,
      { label: 'Add Plot to Layer', sub: plotTypes(Graph.addPlot)[0].sub },
      { label: 'Fit', sub: [{ label: 'Linear Fit', cmd: () => Graph.quickFit('linear') }, { label: 'Gaussian Fit', cmd: () => Graph.quickFit('gaussian') }, { label: 'Nonlinear Curve Fit...', icon: 'fit', cmd: () => App.fitDialog({ sid }) }] }, '-',
      { label: 'Rescale to Show All', icon: 'rescale', cmd: Graph.rescale }, { label: 'Legend', checked: () => App.graph(id).g.legend, cmd: Graph.legend }, { label: 'Legend Properties...', cmd: () => App.legendDialog({ gid: id, kind: 'legend' }) },
      { label: 'Add Text', icon: 'text', cmd: () => App.setTool('text') }, '-',
      { label: 'Copy Graph as Image', icon: 'image', cmd: Files.copyPage },
      { label: 'Export', sub: [{ label: 'PNG...', cmd: () => Files.exportGraph('png') }, { label: 'SVG...', cmd: () => Files.exportGraph('svg') }, { label: 'JPEG...', cmd: () => Files.exportGraph('jpeg') }] }
    ].filter(Boolean), x, y);
  });

  App.on('plotMenu', ({ id, sid, x, y }) => {
    const gr = App.graph(id);
    const s = gr && gr.series.find((q) => q.id === sid);
    if (!s) return;
    App.contextMenu([
      { label: 'Plot Details...', icon: 'details', cmd: () => App.plotDetails(id, { sid }) },
      { label: s.visible === false ? 'Show' : 'Hide', cmd: () => { s.visible = s.visible === false; App.changed('graph', id); } },
      { label: 'Move Up', cmd: () => { const i = gr.series.indexOf(s); if (i > 0) { gr.series.splice(i, 1); gr.series.splice(i - 1, 0, s); App.changed('graph', id); } } },
      { label: 'Move Down', cmd: () => { const i = gr.series.indexOf(s); if (i < gr.series.length - 1) { gr.series.splice(i, 1); gr.series.splice(i + 1, 0, s); App.changed('graph', id); } } },
      { label: 'Remove', cmd: () => { gr.series = gr.series.filter((q) => q.id !== sid && q.fitOf !== sid); App.changed('graph', id); App.emit('objects'); } }
    ], x, y);
  });

  App.on('itemMenu', ({ id, x, y }) => {
    const shown = App.Win.isOpen(id);
    App.contextMenu([
      { label: shown ? 'Hide' : 'Show', cmd: () => (shown ? App.Win.hide(id) : App.Win.open(id)) },
      { label: 'Rename...', cmd: () => Items.rename(id) }, { label: 'Duplicate', cmd: () => Items.duplicate(id) }, '-',
      { label: 'Delete', cmd: () => Items.remove(id) }
    ], x, y);
  });

  /* ---------------- graph interactions ---------------- */
  function traceSeriesAt(id, target) {
    const tr = target && target.closest && target.closest('.trace');
    const gr = App.graph(id);
    if (!tr || !gr) return null;
    try {
      const d = tr.__data__;
      const cd = d && (Array.isArray(d) ? d[0] : d);
      const t = cd && cd.trace;
      if (t && Number.isInteger(t.index)) return App.traceSeriesId(id, t.index) || null;
    } catch (e) { /* ignore */ }
    return null;
  }

  App.on('graphDblClick', ({ id, target }) => {
    const t = target;
    const hit = App.hitText(id, t);
    if (hit) { App.selectText(hit); return App.textDialog(hit); }
    const near = (sel) => t.closest && t.closest(sel);
    if (near('.legend')) return App.legendDialog({ gid: id, kind: 'legend' });
    if (near('.g-xtitle')) return App.plotDetails(id, { node: 'layer', tab: 'Title', axis: 'x' });
    if (near('.g-ytitle')) return App.plotDetails(id, { node: 'layer', tab: 'Title', axis: 'y' });
    if (near('.g-y2title')) return App.plotDetails(id, { node: 'layer', tab: 'Title', axis: 'y2' });
    if (near('.xaxislayer-above') || near('.xtick')) return App.plotDetails(id, { node: 'layer', tab: 'Scale', axis: 'x' });
    if (near('.y2tick') || near('.overaxes-above')) return App.plotDetails(id, { node: 'layer', tab: 'Scale', axis: 'y2' });
    if (near('.yaxislayer-above') || near('.ytick')) return App.plotDetails(id, { node: 'layer', tab: 'Scale', axis: 'y' });
    if (near('.gtitle')) return App.plotDetails(id, { node: 'page', tab: 'Legend/Title' });
    const sid = traceSeriesAt(id, t);
    const gr = App.graph(id);
    if (sid) return App.plotDetails(id, { sid });
    return App.plotDetails(id, gr && gr.series[0] ? { sid: gr.series[0].id } : { node: 'layer' });
  });
  App.on('plotDetails', ({ id, sid }) => App.plotDetails(id, { sid }));
  App.on('colProps', ({ book, c }) => App.colPropsDialog(book, c));

  App.on('textTool', ({ id, x, y }) => {
    const p = App.paperCoords(id, x, y);
    if (!p) return;
    App.textDialog({ gid: id, kind: 'note' }, { isNew: true, x: Math.min(1.2, Math.max(-0.2, p.x)), y: Math.min(1.2, Math.max(-0.2, p.y)) });
    App.setTool('pointer');
  });

  /* ---------------- example ---------------- */
  function loadExample() {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    const b = App.makeBook(App.items().some((i) => i.name === 'Book1') ? undefined : 'Book1', 0);
    const X = App.makeColumn('X', 0, 'Time'); X.unit = 's';
    const Y1 = App.makeColumn('Y', 0, 'Signal'); Y1.unit = 'mV'; Y1.comment = 'Detector A';
    const E1 = App.makeColumn('Yerr', 0, 'Error'); E1.unit = 'mV';
    const Y2 = App.makeColumn('Y', 0, 'Decay'); Y2.unit = 'a.u.'; Y2.comment = 'Detector B';
    for (let i = 0; i <= 50; i++) {
      const x = i * 0.2;
      X.cells.push(x.toFixed(1));
      Y1.cells.push((2 + 5 * Math.exp(-((x - 4) ** 2) / (2 * 0.9 ** 2)) + rnd() * 0.5).toFixed(4));
      E1.cells.push((0.15 + 0.1 * Math.abs(rnd())).toFixed(3));
      Y2.cells.push((1 + 6 * Math.exp(-x / 2.5) + rnd() * 0.25).toFixed(4));
    }
    b.columns = [X, Y1, E1, Y2];
    App.normalizeRows(b, 60);
    App.state.books.push(b);
    const gr = App.makeGraph();
    const s = App.newSeries(gr, 'scatter', Y1.id);
    gr.series.push(s);
    App.autoLabels(gr);
    App.state.graphs.push(gr);
    App.changed('items');
    App.Win.open(b.id);
    App.Win.open(gr.id);
    App.Win.tile('v');
    App.status('Example data loaded: Book1 and ' + gr.name);
  }

  /* ---------------- start-up ---------------- */
  function bindFiles() {
    $('#fileImport').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (f) { try { await Files.importFile(f); } catch (err) { App.toast('Import failed: ' + err.message, true); } }
    });
    $('#fileOpen').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try { const p = IO.deserialize(await IO.readFile(f)); if (!p.name || p.name === 'UNTITLED') p.name = f.name.replace(/\.plotlab\.json$|\.json$/i, ''); App.loadProject(p); App.status('Opened ' + f.name); }
      catch (err) { App.toast('Open failed: ' + err.message, true); }
    });
    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', async (e) => {
      e.preventDefault();
      const f = e.dataTransfer.files[0];
      if (!f) return;
      try {
        if (/\.json$/i.test(f.name)) { App.loadProject(IO.deserialize(await IO.readFile(f))); App.status('Opened ' + f.name); }
        else if (/\.(xlsx|xls|xlsm|ods)$/i.test(f.name)) await App.Excel.importFiles([...e.dataTransfer.files]);
        else await Files.importFile(f);
      } catch (err) { App.toast('Load failed: ' + err.message, true); }
    });
  }

  function bindKeys() {
    document.addEventListener('keydown', (e) => {
      const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const run = (fn) => { e.preventDefault(); try { fn(); } catch (err) { App.toast(err.message, true); } };
      if (ctrl && k === 's') return run(Files.save);
      if (ctrl && k === 'o') return run(Files.open);
      if (ctrl && k === 'k') return run(Files.import);
      if (e.altKey && k === '1') return run(() => App.UI.toggle('explorer'));
      if (e.altKey && k === '2') return run(() => App.UI.toggle('log'));
      if (e.altKey && k === '3') return run(() => App.UI.toggle('objects'));
      if (e.key === 'F1') return run(showHelp);
      if (inField || document.querySelector('.dlg-overlay:not(.modeless)')) return;
      if (ctrl && k === 'z' && !e.shiftKey) return run(doUndo);
      if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) return run(doRedo);
      if (ctrl && k === 'q') return run(Col.setValues);
      if (ctrl && k === 'r' && App.activeGraph()) return run(Graph.rescale);
      const textSel = App.activeGraph() && App.selection && App.selection.gid === App.activeGraph().id;
      if (textSel && (e.key === 'Delete' || e.key === 'Backspace')) return run(App.deleteSelectedText);
      if (textSel && e.key === 'Escape') return run(() => App.selectText(null));
      if (App.activeGraph() && ctrl && k === 'b') return run(() => App.formatText({ bold: 'toggle' }));
      if (App.activeGraph() && ctrl && k === 'i') return run(() => App.formatText({ italic: 'toggle' }));
      if (App.activeGraph() && ctrl && (e.key === ']' || e.key === '>')) return run(() => App.formatText({ grow: 2 }));
      if (App.activeGraph() && ctrl && (e.key === '[' || e.key === '<')) return run(() => App.formatText({ grow: -2 }));
    });
  }

  function init() {
    App.UI.init();
    buildToolbars();
    bindFiles();
    bindKeys();
    App.on('active', buildMenus);
    App.on('history', () => {
      const u = document.querySelector('#stdbar [data-id="undo"]'), r = document.querySelector('#stdbar [data-id="redo"]');
      if (u) u.disabled = !IO.canUndo(); if (r) r.disabled = !IO.canRedo();
    });
    App.on('project', () => { document.title = `PlotLab - ${App.state.name}`; $('#projName').textContent = App.state.name; });
    App.setTool('pointer');

    const saved = IO.restore();
    if (saved && saved.books.length + saved.graphs.length > 0) App.loadProject(saved);
    else { App.loadProject(App.emptyProject()); loadExample(); IO.resetHistory(); }
    buildMenus();
    App.emit('ready');
    if (!window.PlotAnalysis) console.info('PlotLab: analysis module (js/analysis.js) not installed yet');
  }
  App.cmd = { Col, Rows, Items, Files, Graph, loadExample, newProject, buildMenus };
  init();
})();
