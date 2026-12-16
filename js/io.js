/* PlotLab — import / export / project files / undo history (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;

  function splitLine(line, d) {
    if (d === 'ws') return line.trim().split(/\s+/);
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === d) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  }

  function detectDelimiter(lines) {
    const sample = lines.slice(0, 20);
    let best = null, bestScore = 0;
    ['\t', ',', ';', '|'].forEach((d) => {
      const counts = sample.map((l) => splitLine(l, d).length);
      if (counts[0] < 2) return;
      const s = counts.filter((c) => c === counts[0]).length * counts[0];
      if (s > bestScore) { best = d; bestScore = s; }
    });
    return best || 'ws';
  }

  /** Parse delimited text → { delimiter, rows: string[][] }. Lines starting with # or % are skipped. */
  function parseDelimited(text) {
    const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '' && !/^\s*[#%]/.test(l));
    if (!lines.length) return { delimiter: ',', rows: [] };
    const d = detectDelimiter(lines);
    return { delimiter: d, rows: lines.map((l) => splitLine(l, d)) };
  }

  const isNumRow = (row) => row.length > 0 && row.filter((v) => v !== '').every((v) => !Number.isNaN(App.toNum(v)));

  /** Fill a workbook from delimited text (replaces its columns). */
  function importText(text, book) {
    const { rows } = parseDelimited(text);
    if (!rows.length) throw new Error('No data found in file');
    let header = null, units = null;
    if (!isNumRow(rows[0]) && rows.length > 1) {
      header = rows.shift();
      if (rows.length > 1 && !isNumRow(rows[0]) && isNumRow(rows[1])) units = rows.shift();
    }
    const width = Math.max(...rows.map((r) => r.length), header ? header.length : 0);
    const cols = [];
    for (let j = 0; j < width; j++) {
      const c = App.makeColumn(j === 0 ? 'X' : 'Y', 0, header ? (header[j] || '') : '');
      if (units) c.unit = (units[j] || '').replace(/^[([]|[)\]]$/g, '');
      const m = !units && c.longName.match(/^(.*?)\s*[([]([^)\]]+)[)\]]\s*$/);
      if (m) { c.longName = m[1]; c.unit = m[2]; }
      c.cells = rows.map((r) => r[j] ?? '');
      if (j > 0 && c.cells.some((v) => v !== '') && c.cells.every((v) => v === '' || Number.isNaN(App.toNum(v)))) c.role = 'Label';
      cols.push(c);
    }
    // Series in graphs that pointed at the old columns are dropped
    const old = new Set(book.columns.map((c) => c.id));
    App.state.graphs.forEach((g) => { g.series = g.series.filter((s) => !old.has(s.y) && !(s.type === 'fit' && !g.series.some((p) => p.id === s.fitOf && !old.has(p.y)))); });
    book.columns = cols;
    App.normalizeRows(book, Math.max(32, rows.length + 10));
    return { rows: rows.length, cols: width };
  }

  function csvCell(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }

  function exportCSV(book) {
    const cols = book.columns;
    const last = App.lastFilled(book);
    const lines = [cols.map((c, i) => csvCell(c.longName || App.colLetter(i))).join(',')];
    if (cols.some((c) => c.unit)) lines.push(cols.map((c) => csvCell(c.unit)).join(','));
    for (let r = 0; r <= last; r++) lines.push(cols.map((c) => csvCell(c.cells[r])).join(','));
    return lines.join('\n') + '\n';
  }

  function download(name, data, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function serialize() {
    const s = App.state;
    return JSON.stringify({ app: 'PlotLab', version: 2, name: s.name, books: s.books, graphs: s.graphs, wins: s.wins,
                            active: s.active, lastBook: s.lastBook, zTop: s.zTop, log: s.log || [], notes: s.notes || [], scripts: s.scripts || [] });
  }

  /** Accepts v2 projects and v1 (single worksheet + graph) projects. */
  function deserialize(text) {
    const o = JSON.parse(text);
    if (!o || (o.version !== 2 && !Array.isArray(o.columns))) throw new Error('Not a PlotLab project file');
    const p = App.emptyProject();
    if (o.version === 2) {
      Object.assign(p, { name: o.name || 'UNTITLED', books: o.books || [], graphs: o.graphs || [], wins: o.wins || {},
                         active: o.active, lastBook: o.lastBook, zTop: o.zTop || 10, log: o.log || [], notes: o.notes || [], scripts: o.scripts || [] });
    } else {
      const b = { id: App.newId('b'), kind: 'book', name: 'Book1', sheet: 'Sheet1', columns: o.columns };
      const g = { id: App.newId('g'), kind: 'graph', name: 'Graph1', series: o.series || [], g: Object.assign(App.defaultGraph(), o.graph || {}) };
      p.books = [b]; p.graphs = [g];
    }
    p.graphs.forEach((g) => { g.g = Object.assign(App.defaultGraph(), g.g || {}); });
    p.books.forEach((b) => {
      if (!Array.isArray(b.sheets) || !b.sheets.length) { b.sheets = [{ id: App.newId('sh'), name: b.sheet || 'Sheet1', columns: null }]; b.activeSheet = 0; }
      b.activeSheet = Math.min(b.activeSheet || 0, b.sheets.length - 1);
      b.sheets.forEach((sh, i) => { if (i === b.activeSheet) sh.columns = null; });
      b.sheets.forEach((sh) => (sh.columns || []).forEach((c) => { c.width = c.width || 84; c.formula = c.formula || ''; }));
      b.columns.forEach((c) => { c.width = c.width || 84; c.formula = c.formula || ''; });
    });
    return p;
  }

  const readFile = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result); r.onerror = () => rej(r.error);
    r.readAsText(file);
  });

  /* ---- autosave + undo/redo (whole-project snapshots) ---- */
  const KEY = 'plotlab.autosave.v2';
  const MAX = 40;
  let undo = [], redo = [], current = null, curKey = null, timer = null, suspended = false;

  /** Only the data counts for undo — window positions, focus and padding rows do not. */
  function dataKey() {
    const st = App.state;
    const trim = (b) => {
      const last = App.lastFilled(b);
      return { n: b.name, c: b.columns.map((c) => [c.role, c.longName, c.unit, c.comment, c.formula, c.width, c.mask, c.cells.slice(0, last + 1)]), s: [b.sheet, b.activeSheet, b.sheets] };
    };
    return JSON.stringify([st.name, st.books.map(trim), st.graphs, (st.log || []).length]);
  }
  function save() { try { localStorage.setItem(KEY, current); } catch (e) { /* quota */ } }

  function snapshotNow() {
    const k = dataKey();
    if (k === curKey) { current = serialize(); save(); return; }   // UI-only change: refresh autosave, no undo step
    if (current !== null) { undo.push(current); if (undo.length > MAX) undo.shift(); redo.length = 0; }
    current = serialize(); curKey = k;
    save();
    App.emit('history');
  }
  function schedule() { if (suspended) return; clearTimeout(timer); timer = setTimeout(snapshotNow, 350); }
  function resetHistory() { clearTimeout(timer); undo.length = 0; redo.length = 0; current = serialize(); curKey = dataKey(); App.emit('history'); }

  function step(from, to) {
    clearTimeout(timer);
    if (dataKey() !== curKey) snapshotNow();          // commit an edit made in the last 350 ms first
    if (!from.length) return false;
    to.push(current);
    const target = from.pop();
    suspended = true;
    try { App.loadProject(deserialize(target), true); } finally { suspended = false; }
    current = serialize(); curKey = dataKey();          // the state as actually loaded
    save();
    App.emit('history');
    return true;
  }

  window.PlotIO = {
    parseDelimited, importText, exportCSV, download, serialize, deserialize, readFile,
    restore() { try { const t = localStorage.getItem(KEY); return t ? deserialize(t) : null; } catch (e) { return null; } },
    schedule, resetHistory,
    undo: () => step(undo, redo), redo: () => step(redo, undo),
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0
  };
  App.on('changed', schedule);
})();
