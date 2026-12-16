/* PlotLab — project model: workbooks, graphs, windows, events (owner: Claude) */
(function () {
  'use strict';

  const PALETTE = ['#000000', '#e41a1c', '#1f4fd8', '#008000', '#d400d4', '#808000',
                   '#000080', '#800080', '#b35900', '#008080', '#ff7f00', '#666666'];
  const SYMBOLS = ['square', 'circle', 'triangle-up', 'triangle-down', 'diamond', 'cross',
                   'x', 'star', 'pentagon', 'hexagon', 'square-open', 'circle-open',
                   'triangle-up-open', 'diamond-open'];
  const ROLES = ['X', 'Y', 'Z', 'Yerr', 'Xerr', 'Label', 'Disregard'];
  const ROLE_TAG = { X: 'X', Y: 'Y', Z: 'Z', Yerr: 'yEr±', Xerr: 'xEr±', Label: 'L', Disregard: 'N' };

  let counter = 0;
  const newId = (p) => p + Date.now().toString(36) + (counter++).toString(36);

  function colLetter(i) {
    let s = '';
    i += 1;
    while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }

  function toNum(v) {
    if (v === '' || v == null) return NaN;
    if (typeof v === 'number') return v;
    const s = String(v).trim().replace(/,(?=\d{3}\b)/g, '');
    if (s === '') return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function makeColumn(role, rows, longName) {
    return { id: newId('c'), role: role || 'Y', longName: longName || '', unit: '', comment: '', formula: '',
             width: 84, cells: new Array(rows || 0).fill('') };
  }

  function defaultGraph() {
    return withPrefs({
      title: '', titleSize: 18,
      xLabel: '', yLabel: '', y2Label: '',
      xType: 'linear', yType: 'linear', y2Type: 'linear',
      xMin: '', xMax: '', yMin: '', yMax: '', y2Min: '', y2Max: '',
      xReverse: false, yReverse: false,
      xTickStep: '', yTickStep: '',
      tickFormatX: '', tickFormatY: '',
      ticks: 'inside', tickLen: 6, minorTicks: true,
      frame: true, mirrorTicks: false, grid: false, minorGrid: false, zeroLine: false,
      axisWidth: 1.2,
      legend: true, legendPos: 'topleft', legendBox: true,
      font: 'Arial', fontSize: 14, fontColor: '#000000',
      bg: '#ffffff', plotBg: '#ffffff', gridColor: '#e0e0e0',
      barMode: 'group', histBins: '', hoverMode: 'closest',
      pageW: 640, pageH: 480, exportScale: 3,
      notes: [],                      // free text labels: {id, text, x, y, font, size, color, bold, italic, angle, bg, border}
      styles: {}                      // title / xTitle / yTitle / y2Title / xTicks / yTicks / y2Ticks / legend: {font, size, color, bold, italic}
    });
  }
  /** User preferences (Tools ▸ Options) override the built-in defaults of new graphs. */
  function withPrefs(g) { const p = App.prefs && App.prefs.graph; return p ? Object.assign(g, JSON.parse(JSON.stringify(p))) : g; }

  function emptyProject() {
    return { name: 'UNTITLED', books: [], graphs: [], wins: {}, active: null, lastBook: null, zTop: 10 };
  }

  const listeners = {};
  const App = {
    PALETTE, SYMBOLS, ROLES, ROLE_TAG, colLetter, newId, toNum, makeColumn, defaultGraph, emptyProject,
    state: emptyProject(),

    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    emit(evt, payload) { (listeners[evt] || []).forEach((fn) => fn(payload)); },

    /**
     * Report a change. kind: 'cells' (book data), 'book' (book structure), 'graph' (graph settings/series),
     * 'items' (books/graphs added, removed or renamed), 'project'. Drives rendering, autosave and undo.
     */
    changed(kind, id) { App.emit(kind, id); App.emit('changed', { kind, id }); },

    nextName(prefix) {
      const used = new Set(App.items().map((i) => i.name));
      let n = 1;
      while (used.has(prefix + n)) n++;
      return prefix + n;
    },
    makeBook(name, ncols, rows) {
      const cols = [];
      for (let i = 0; i < (ncols ?? 2); i++) cols.push(makeColumn(i === 0 ? 'X' : 'Y', rows ?? 32));
      return { id: newId('b'), kind: 'book', name: name || App.nextName('Book'), sheet: 'Sheet1', columns: cols, sheets: [{ id: newId('sh'), name: 'Sheet1', columns: null }], activeSheet: 0 };
    },
    makeGraph(name) {
      return { id: newId('g'), kind: 'graph', name: name || App.nextName('Graph'), series: [], g: defaultGraph() };
    },

    items() { return [...App.state.books, ...App.state.graphs]; },
    item(id) { return App.items().find((i) => i.id === id); },
    book(id) { return App.state.books.find((b) => b.id === id); },
    graph(id) { return App.state.graphs.find((g) => g.id === id); },
    activeItem() { return App.item(App.state.active); },
    activeBook() { const a = App.activeItem(); return a && a.kind === 'book' ? a : App.book(App.state.lastBook) || App.state.books[0]; },
    activeGraph() { const a = App.activeItem(); return a && a.kind === 'graph' ? a : null; },

    /** Column lookup across all books and all their sheets. book.columns is always the active sheet; inactive sheets keep their own columns. */
    colInfo(id) {
      for (const b of App.state.books) {
        const i = b.columns.findIndex((c) => c.id === id);
        if (i >= 0) return { book: b, col: b.columns[i], index: i, cols: b.columns, sheetName: b.sheet, active: true };
        for (const sh of b.sheets || []) {
          if (!sh.columns) continue;
          const j = sh.columns.findIndex((c) => c.id === id);
          if (j >= 0) return { book: b, col: sh.columns[j], index: j, cols: sh.columns, sheetName: sh.name, active: false };
        }
      }
      return null;
    },
    colById(id) { const ci = App.colInfo(id); return ci ? ci.col : null; },
    colName(id) {
      const ci = App.colInfo(id);
      if (!ci) return '?';
      const L = colLetter(ci.index);
      return ci.col.longName ? `${L}(${ci.col.longName})` : L;
    },
    colRef(id) {
      const ci = App.colInfo(id);
      if (!ci) return '(deleted)';
      return `[${ci.book.name}]${ci.sheetName}!${colLetter(ci.index)}${ci.col.longName ? ` "${ci.col.longName}"` : ''}`;
    },
    colLabel(id) {
      const ci = App.colInfo(id);
      if (!ci) return '';
      const name = ci.col.longName || colLetter(ci.index);
      return ci.col.unit ? `${name} (${ci.col.unit})` : name;
    },

    rowCount(book) { return book.columns.reduce((m, c) => Math.max(m, c.cells.length), 0); },
    lastFilled(book) {
      let last = -1;
      book.columns.forEach((c) => { for (let i = c.cells.length - 1; i > last; i--) if (c.cells[i] !== '' && c.cells[i] != null) { last = i; break; } });
      return last;
    },
    normalizeRows(book, min) {
      const n = Math.max(App.rowCount(book), min || 0);
      book.columns.forEach((c) => { for (let i = 0; i < n; i++) if (c.cells[i] == null) c.cells[i] = ''; });
    },

    num(id) { const c = App.colById(id); return c ? c.cells.map(toNum) : []; },
    raw(id) { const c = App.colById(id); return c ? c.cells.slice() : []; },

    /** Origin rule: the X for a Y column is the nearest X column to its left. */
    findX(colId) {
      const ci = App.colInfo(colId);
      if (!ci) return null;
      for (let i = ci.index - 1; i >= 0; i--) if (ci.cols[i].role === 'X') return ci.cols[i].id;
      return null;
    },
    /** Error column immediately to the right of a Y column. */
    findErr(colId, role) {
      const ci = App.colInfo(colId);
      if (!ci) return null;
      const cols = ci.cols;
      for (let j = ci.index + 1; j < cols.length && j <= ci.index + 2; j++) {
        if (cols[j].role === role) return cols[j].id;
        if (cols[j].role === 'Y' || cols[j].role === 'X') break;
      }
      return null;
    },

    nextStyle(graph) {
      const n = graph.series.filter((s) => s.type !== 'fit').length;
      return { color: PALETTE[n % PALETTE.length], symbol: SYMBOLS[n % 10] };
    }
  };

  window.App = App;
})();
