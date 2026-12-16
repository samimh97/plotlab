/* PlotLab — multi-sheet workbooks, masking, auto-recalculation, worksheet operations, Excel import/export (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(s);
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;

  const curBook = () => { const b = App.activeBook(); if (!b) throw new Error('Activate a workbook first'); return b; };
  const grid = (b) => App.grids[b.id];
  const selColIds = (b) => { const s = grid(b) && grid(b).selection(); return s && !s.single && s.cols.length ? s.cols : []; };
  const colOptions = (b, cur, any) => (any ? [['', '(none)']] : []).concat(b.columns.map((c, i) => [c.id, `${App.colLetter(i)}${c.longName ? ' — ' + c.longName : ''}`]));
  const lastRow = (b) => App.lastFilled(b);

  /* ====================================================================== */
  /* Sheets                                                                  */
  /* ====================================================================== */
  function ensure(b) {
    if (!Array.isArray(b.sheets) || !b.sheets.length) { b.sheets = [{ id: App.newId('sh'), name: b.sheet || 'Sheet1', columns: null }]; b.activeSheet = 0; }
    return b.sheets;
  }
  function uniqueName(b, base) {
    const used = new Set(ensure(b).map((s) => s.name));
    if (!used.has(base)) return base;
    let n = 1; while (used.has(base + n)) n++;
    return base + n;
  }
  const Sheets = {
    list: ensure,
    count: (b) => ensure(b).length,
    switchTo(b, i) {
      ensure(b);
      const a = b.activeSheet || 0;
      if (i === a || i < 0 || i >= b.sheets.length) return;
      b.sheets[a].columns = b.columns; b.sheets[a].name = b.sheet;
      b.columns = b.sheets[i].columns || [App.makeColumn('X', 32), App.makeColumn('Y', 32)];
      b.sheets[i].columns = null;
      b.sheet = b.sheets[i].name; b.activeSheet = i;
      App.normalizeRows(b, 32);
      App.changed('book', b.id);
      if (grid(b)) grid(b).selectColumns([0]);
      App.Win.setTitle(b.id);
      App.emit('objects'); App.emit('items');
    },
    /** Add a sheet (optionally with ready-made columns) and make it active. */
    add(b, name, columns) {
      ensure(b);
      b.sheets.push({ id: App.newId('sh'), name: uniqueName(b, name || 'Sheet' + (b.sheets.length + 1)), columns: columns || [App.makeColumn('X', 32), App.makeColumn('Y', 32)] });
      Sheets.switchTo(b, b.sheets.length - 1);
      App.status(`Added worksheet ${b.sheet} to ${b.name}`);
    },
    rename(b, i, name) {
      name = String(name || '').trim(); if (!name) return;
      if (ensure(b).some((s, j) => j !== i && s.name === name)) return App.toast('A sheet with that name already exists', true);
      b.sheets[i].name = name; if (i === b.activeSheet) b.sheet = name;
      App.Win.setTitle(b.id); App.changed('book', b.id); App.emit('items');
    },
    duplicate(b, i) {
      const src = i === b.activeSheet ? b.columns : b.sheets[i].columns;
      const copy = JSON.parse(JSON.stringify(src)); copy.forEach((c) => { c.id = App.newId('c'); });
      Sheets.add(b, b.sheets[i].name + '_copy', copy);
    },
    remove(b, i) {
      if (ensure(b).length < 2) return App.toast('A workbook needs at least one worksheet', true);
      App.confirm('Delete Worksheet', `Delete worksheet "${esc(b.sheets[i].name)}"? Plots using its columns are removed.`, () => {
        if (i === b.activeSheet) Sheets.switchTo(b, i === 0 ? 1 : i - 1);
        const ids = new Set((b.sheets[i].columns || []).map((c) => c.id));
        App.state.graphs.forEach((gr) => { gr.series = gr.series.filter((s) => !ids.has(s.y)); gr.series = gr.series.filter((s) => s.type !== 'fit' || gr.series.some((p) => p.id === s.fitOf)); });
        b.sheets.splice(i, 1);
        if (b.activeSheet > i) b.activeSheet--;
        App.changed('book', b.id); App.renderAllGraphs(); App.emit('items');
      });
    },
    move(b, i, d) {
      const j = i + d; if (j < 0 || j >= ensure(b).length) return;
      const [s] = b.sheets.splice(i, 1); b.sheets.splice(j, 0, s);
      if (b.activeSheet === i) b.activeSheet = j; else if (b.activeSheet === j) b.activeSheet = i;
      App.changed('book', b.id);
    }
  };
  App.Sheets = Sheets;

  /* sheet tabs at the bottom of each workbook window */
  function tabs(id) {
    const b = App.book(id), win = App.Win.el(id);
    if (!b || !win) return;
    const body = win.querySelector('.win-body');
    let bar = body.querySelector('.sheet-tabs');
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'sheet-tabs'; body.appendChild(bar);
      bar.addEventListener('mousedown', (e) => e.stopPropagation());
      bar.addEventListener('click', (e) => {
        const bk = App.book(id);
        if (e.target.closest('.st-add')) return Sheets.add(bk);
        const t = e.target.closest('.st'); if (t) Sheets.switchTo(bk, +t.dataset.i);
      });
      bar.addEventListener('dblclick', (e) => { const t = e.target.closest('.st'); if (t) { const bk = App.book(id); App.ask('Rename Worksheet', 'Sheet name', bk.sheets[+t.dataset.i].name, (v) => Sheets.rename(bk, +t.dataset.i, v)); } });
      bar.addEventListener('contextmenu', (e) => {
        e.preventDefault(); e.stopPropagation();
        const t = e.target.closest('.st'), bk = App.book(id);
        const i = t ? +t.dataset.i : bk.activeSheet;
        App.contextMenu([
          { label: 'Insert New Sheet', cmd: () => Sheets.add(bk) },
          { label: 'Rename...', cmd: () => App.ask('Rename Worksheet', 'Sheet name', bk.sheets[i].name, (v) => Sheets.rename(bk, i, v)) },
          { label: 'Duplicate', cmd: () => Sheets.duplicate(bk, i) },
          { label: 'Delete', cmd: () => Sheets.remove(bk, i) }, '-',
          { label: 'Move Left', cmd: () => Sheets.move(bk, i, -1) }, { label: 'Move Right', cmd: () => Sheets.move(bk, i, 1) }
        ], e.clientX, e.clientY);
      });
    }
    bar.innerHTML = ensure(b).map((s, i) => `<span class="st${i === b.activeSheet ? ' on' : ''}" data-i="${i}" title="Click to show, double-click to rename, right-click for options">${esc(i === b.activeSheet ? b.sheet : s.name)}</span>`).join('') +
      '<span class="st-add" title="Add a new worksheet">+</span>';
  }
  App.sheetTabs = tabs;
  const allTabs = () => App.state.books.forEach((b) => tabs(b.id));
  App.on('book', (id) => tabs(id));
  App.on('windows', allTabs);
  App.on('items', allTabs);
  App.on('project', allTabs);
  App.on('ready', allTabs);

  /* ====================================================================== */
  /* Masking (masked cells are shown red and left out of plots and fits)    */
  /* ====================================================================== */
  const Mask = {
    apply(mode) {
      const b = curBook(), g = grid(b);
      if (!g) return;
      const blocks = g.cellRanges();
      if (!blocks.length) return App.toast('Select the cells to mask', true);
      blocks.forEach((r) => {
        for (let c = r.c1; c <= r.c2; c++) {
          const col = b.columns[c]; if (!col) continue;
          const set = new Set(col.mask || []);
          for (let i = r.r1; i <= r.r2; i++) { if (mode === 'mask') set.add(i); else if (mode === 'unmask') set.delete(i); else if (set.has(i)) set.delete(i); else set.add(i); }
          col.mask = [...set].sort((a, x) => a - x);
          if (!col.mask.length) delete col.mask;
        }
      });
      App.changed('book', b.id); App.renderAllGraphs();
      App.status(mode === 'mask' ? 'Masked selected cells (excluded from plots and analysis)' : mode === 'unmask' ? 'Unmasked selected cells' : 'Swapped mask');
    },
    clearAll() { const b = curBook(); b.columns.forEach((c) => { delete c.mask; }); App.changed('book', b.id); App.renderAllGraphs(); App.status('All masks removed from ' + b.sheet); },
    /** Mask points of a graph whose X lies in [x1,x2] (Origin: Mask Points in Range). */
    rangeDialog(gr) {
      const s = gr.series.find((x) => x.type !== 'fit' && x.y);
      if (!s) return App.toast('The graph has no data plot', true);
      App.dialog({
        title: 'Mask Points by X Range', width: 360,
        html: fld('Data', `<select id="mkS">${opts(gr.series.filter((x) => x.type !== 'fit').map((x) => [x.id, App.seriesName(x)]), s.id)}</select>`) +
              fld('From X', '<input id="mkA" type="number" step="any">') + fld('To X', '<input id="mkB" type="number" step="any">') +
              fld('Action', `<select id="mkM">${opts([['mask', 'Mask'], ['unmask', 'Unmask']])}</select>`),
        buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
        onButton(v, d) {
          if (v !== 'ok') return;
          const ser = gr.series.find((x) => x.id === d.querySelector('#mkS').value);
          const a = +d.querySelector('#mkA').value, z = +d.querySelector('#mkB').value, lo = Math.min(a, z), hi = Math.max(a, z);
          const xs = ser.x ? App.num(ser.x) : App.num(ser.y).map((_, i) => i + 1);
          const col = App.colById(ser.y), set = new Set(col.mask || []);
          xs.forEach((x, i) => { if (x >= lo && x <= hi) { if (d.querySelector('#mkM').value === 'mask') set.add(i); else set.delete(i); } });
          col.mask = [...set].sort((p, q) => p - q); if (!col.mask.length) delete col.mask;
          const ci = App.colInfo(ser.y); App.changed('book', ci.book.id); App.renderAllGraphs();
        }
      });
    }
  };
  App.Mask = Mask;

  /* ====================================================================== */
  /* Auto recalculation of formula columns (Origin "Auto" recalculate)     */
  /* ====================================================================== */
  let recalcBusy = false;
  function recalc(id) {
    const b = App.book(id);
    if (!b || recalcBusy || !window.PlotFormula) return;
    const cols = b.columns.filter((c) => c.formula && c.autoRecalc !== false);
    if (!cols.length) return;
    recalcBusy = true;
    try { cols.forEach((c) => App.applyFormula(c.id, c.formula)); } finally { recalcBusy = false; }
    App.renderAllGraphs();
  }
  App.on('cells', recalc);
  App.Recalc = {
    set(mode) { const b = curBook(); const ids = selColIds(b).length ? selColIds(b) : b.columns.filter((c) => c.formula).map((c) => c.id);
      ids.forEach((id) => { App.colById(id).autoRecalc = mode === 'auto'; }); App.changed('book', b.id); App.status(`Recalculate: ${mode === 'auto' ? 'Auto' : 'Manual'} for ${ids.length} column(s)`); },
    now() { const b = curBook(); recalcBusy = true; try { b.columns.filter((c) => c.formula).forEach((c) => App.applyFormula(c.id, c.formula)); } finally { recalcBusy = false; } App.renderAllGraphs(); }
  };

  /* ====================================================================== */
  /* Worksheet operations                                                    */
  /* ====================================================================== */
  const col = (role, longName, cells, unit) => { const c = App.makeColumn(role, 0, longName || ''); c.cells = cells.map((v) => (v == null ? '' : String(v))); if (unit) c.unit = unit; return c; };
  const nameOf = (c, i) => c.longName || App.colLetter(i);
  /** Put result columns in a new sheet of the same workbook. */
  function toNewSheet(b, name, cols) { App.normalizeRows({ columns: cols }); Sheets.add(b, name, cols); }

  const WS = {
    transpose() {
      const b = curBook(), ids = selColIds(b).length ? selColIds(b) : b.columns.map((c) => c.id);
      const src = ids.map((id) => App.colInfo(id));
      const n = Math.max(...src.map((ci) => lastRow(b) + 1), 0);
      const out = [col('Label', 'Name', src.map((ci) => nameOf(ci.col, ci.index)))];
      for (let r = 0; r < n; r++) out.push(col('Y', 'Row ' + (r + 1), src.map((ci) => ci.col.cells[r] ?? '')));
      toNewSheet(b, 'Transpose', out);
    },
    stack() {
      const b = curBook();
      const ids = selColIds(b).length ? selColIds(b) : b.columns.filter((c) => c.role === 'Y').map((c) => c.id);
      if (ids.length < 2) return App.toast('Select two or more columns to stack', true);
      const lab = [], val = [];
      ids.forEach((id) => { const ci = App.colInfo(id); for (let r = 0; r <= lastRow(b); r++) { const v = ci.col.cells[r]; if (v !== '' && v != null) { lab.push(nameOf(ci.col, ci.index)); val.push(v); } } });
      toNewSheet(b, 'Stacked', [col('Label', 'Group', lab), col('Y', 'Data', val)]);
    },
    unstackDialog() {
      const b = curBook();
      const lab = b.columns.find((c) => c.role === 'Label') || b.columns[0];
      const y = b.columns.find((c) => c.role === 'Y' && c !== lab) || b.columns[1];
      App.dialog({
        title: 'Unstack Columns', width: 380,
        html: fld('Group column', `<select id="usG">${opts(colOptions(b), lab && lab.id)}</select>`) + fld('Data column', `<select id="usD">${opts(colOptions(b), y && y.id)}</select>`),
        buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
        onButton(v, d) {
          if (v !== 'ok') return;
          const g = App.colById(d.querySelector('#usG').value), dc = App.colById(d.querySelector('#usD').value);
          const groups = new Map();
          for (let r = 0; r <= lastRow(b); r++) { const k = g.cells[r], x = dc.cells[r]; if (k === '' || x === '' || k == null) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
          if (!groups.size) return App.toast('No data to unstack', true);
          toNewSheet(b, 'Unstacked', [...groups].map(([k, vals]) => col('Y', String(k), vals)));
        }
      });
    },
    removeDuplicates() {
      const b = curBook(), ids = selColIds(b).length ? selColIds(b) : b.columns.map((c) => c.id);
      const keyCols = ids.map((id) => App.colById(id)), n = lastRow(b) + 1, seen = new Set(), keep = [];
      for (let r = 0; r < n; r++) { const k = JSON.stringify(keyCols.map((c) => c.cells[r])); if (!seen.has(k)) { seen.add(k); keep.push(r); } }
      const removed = n - keep.length;
      b.columns.forEach((c) => { c.cells = keep.map((r) => c.cells[r] ?? ''); delete c.mask; });
      App.normalizeRows(b, 32); App.changed('book', b.id); App.renderAllGraphs();
      App.status(`Removed ${removed} duplicate row(s)`); App.log(`[${b.name}]${b.sheet} — Remove Duplicate Rows`, `Key columns: ${keyCols.map((c, i) => c.longName || App.colShort(ids[i])).join(', ')}\nRows before: ${n}\nRows removed: ${removed}`);
    },
    reduceDialog() {
      const b = curBook();
      App.dialog({
        title: 'Reduce Rows', width: 380,
        html: fld('Method', `<select id="rrM">${opts([['pick', 'Keep every Nth row'], ['avg', 'Average every N rows'], ['del', 'Delete every Nth row']])}</select>`) +
              fld('N', '<input id="rrN" type="number" min="2" value="2">') + fld('Start at row', '<input id="rrS" type="number" min="1" value="1">') +
              '<div class="muted">The result goes to a new worksheet.</div>',
        buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
        onButton(v, d) {
          if (v !== 'ok') return;
          const N = Math.max(2, +d.querySelector('#rrN').value || 2), s0 = Math.max(1, +d.querySelector('#rrS').value || 1) - 1, m = d.querySelector('#rrM').value, n = lastRow(b) + 1;
          const out = b.columns.map((c) => {
            const cells = [];
            if (m === 'avg') for (let r = s0; r < n; r += N) { const xs = c.cells.slice(r, r + N).map(App.toNum).filter(Number.isFinite); cells.push(xs.length ? +(xs.reduce((a, x) => a + x, 0) / xs.length).toPrecision(12) : c.cells[r]); }
            else for (let r = s0; r < n; r++) { const hit = (r - s0) % N === 0; if (m === 'pick' ? hit : !hit) cells.push(c.cells[r]); }
            const o = col(c.role, c.longName, cells, c.unit); return o;
          });
          toNewSheet(b, 'Reduced', out);
        }
      });
    },
    queryDialog() {
      const b = curBook();
      const OPS = [['>', '>'], ['>=', '≥'], ['<', '<'], ['<=', '≤'], ['==', '='], ['!=', '≠'], ['contains', 'contains (text)']];
      const cond = (k) => `<div class="pair"><select id="q${k}C">${opts(colOptions(b, null, k > 1))}</select><select id="q${k}O">${opts(OPS)}</select><input id="q${k}V" placeholder="value" style="width:90px"></div>`;
      App.dialog({
        title: 'Worksheet Query — extract rows', width: 460,
        html: '<fieldset><legend>Condition 1</legend>' + cond(1) + '</fieldset>' + fld('Combine', `<select id="qJ">${opts([['and', 'AND'], ['or', 'OR']])}</select>`) +
              '<fieldset><legend>Condition 2 (optional)</legend>' + cond(2) + '</fieldset>' +
              fld('Output', `<select id="qOut">${opts([['sheet', 'New worksheet with matching rows'], ['mask', 'Mask rows that do NOT match'], ['select', 'Report row numbers only']])}</select>`),
        buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
        onButton(v, d) {
          if (v !== 'ok') return;
          const q = (s) => d.querySelector(s).value;
          const test = (k, r) => {
            const c = App.colById(q(`#q${k}C`)); if (!c) return null;
            const raw = c.cells[r] ?? '', op = q(`#q${k}O`), val = q(`#q${k}V`);
            if (op === 'contains') return String(raw).toLowerCase().includes(val.toLowerCase());
            const a = App.toNum(raw), z = App.toNum(val);
            const both = Number.isFinite(a) && Number.isFinite(z);
            const A = both ? a : String(raw), Z = both ? z : String(val);
            return { '>': A > Z, '>=': A >= Z, '<': A < Z, '<=': A <= Z, '==': A === Z, '!=': A !== Z }[op];
          };
          const n = lastRow(b) + 1, rows = [];
          for (let r = 0; r < n; r++) { const t1 = test(1, r), t2 = test(2, r); const ok = t2 == null ? t1 : q('#qJ') === 'and' ? t1 && t2 : t1 || t2; if (ok) rows.push(r); }
          App.log(`[${b.name}]${b.sheet} — Worksheet Query`, `Matching rows: ${rows.length} of ${n}\nRows: ${rows.slice(0, 200).map((r) => r + 1).join(', ')}${rows.length > 200 ? ' …' : ''}`);
          const out = q('#qOut');
          if (out === 'sheet') toNewSheet(b, 'Query', b.columns.map((c) => col(c.role, c.longName, rows.map((r) => c.cells[r]), c.unit)));
          else if (out === 'mask') { const keep = new Set(rows); b.columns.forEach((c) => { const m = []; for (let r = 0; r < n; r++) if (!keep.has(r)) m.push(r); if (m.length) c.mask = m; else delete c.mask; }); App.changed('book', b.id); App.renderAllGraphs(); }
          App.status(`Query: ${rows.length} matching row(s)`);
        }
      });
    },
    swap() {
      const b = curBook(), ids = selColIds(b);
      if (ids.length !== 2) return App.toast('Select exactly two columns to swap', true);
      const i = App.colInfo(ids[0]).index, j = App.colInfo(ids[1]).index;
      [b.columns[i], b.columns[j]] = [b.columns[j], b.columns[i]];
      App.changed('book', b.id); App.renderAllGraphs();
    },
    addColumnsDialog() {
      App.ask('Add New Columns', 'Number of columns to add', '1', (v) => { const b = curBook(); const n = Math.max(1, Math.min(500, +v || 1)); for (let i = 0; i < n; i++) b.columns.push(App.makeColumn('Y', App.rowCount(b))); App.changed('book', b.id); });
    },
    sortColumns(dir) {
      const b = curBook();
      b.columns.sort((a, z) => dir * String(a.longName || '').localeCompare(String(z.longName || ''), undefined, { numeric: true }));
      App.changed('book', b.id); App.renderAllGraphs();
    },
    rowStats() {
      const b = curBook(), ids = selColIds(b).length ? selColIds(b) : b.columns.filter((c) => c.role === 'Y').map((c) => c.id);
      if (!ids.length) return App.toast('Select the columns to use', true);
      const cs = ids.map((id) => App.colById(id)), n = lastRow(b) + 1;
      const mean = [], sd = [], cnt = [], mn = [], mx = [];
      for (let r = 0; r < n; r++) {
        const xs = cs.map((c) => App.toNum(c.cells[r])).filter(Number.isFinite);
        const m = xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : NaN;
        const s = xs.length > 1 ? Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1)) : NaN;
        mean.push(Number.isFinite(m) ? +m.toPrecision(10) : ''); sd.push(Number.isFinite(s) ? +s.toPrecision(10) : ''); cnt.push(xs.length);
        mn.push(xs.length ? Math.min(...xs) : ''); mx.push(xs.length ? Math.max(...xs) : '');
      }
      b.columns.push(col('Y', 'Mean', mean), col('Yerr', 'SD', sd), col('Y', 'N', cnt), col('Y', 'Min', mn), col('Y', 'Max', mx));
      App.normalizeRows(b); App.changed('book', b.id);
      App.status('Statistics on Rows: added Mean, SD, N, Min, Max');
    },
    splitDialog() {
      const b = curBook();
      App.ask('Split Worksheet', 'Rows per new sheet', '100', (v) => {
        const N = Math.max(1, +v || 100), n = lastRow(b) + 1, base = b.sheet, src = b.columns;
        const parts = [];
        for (let r = 0; r < n; r += N) parts.push(src.map((c) => col(c.role, c.longName, c.cells.slice(r, r + N), c.unit)));
        parts.forEach((cols, k) => Sheets.add(b, `${base}_${k + 1}`, cols));
      });
    }
  };
  App.WS = WS;

  /* ====================================================================== */
  /* Excel import/export (SheetJS from its CDN, loaded on first use)        */
  /* ====================================================================== */
  const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  let xlsxLoading = null;
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxLoading) {
      xlsxLoading = new Promise((res, rej) => {
        const s = document.createElement('script'); s.src = XLSX_URL;
        s.onload = () => res(window.XLSX); s.onerror = () => { xlsxLoading = null; rej(new Error('Could not load the Excel library (needs internet)')); };
        document.head.appendChild(s);
      });
    }
    return xlsxLoading;
  }
  const fileInput = (accept, multiple, fn) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.multiple = !!multiple; inp.hidden = true;
    inp.addEventListener('change', () => { const fs = [...inp.files]; inp.remove(); if (fs.length) fn(fs); });
    document.body.appendChild(inp); inp.click();
  };
  const readBuf = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); });
  const baseName = (f) => f.name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '_').slice(0, 40) || 'Book';

  function newBook(name) {
    const b = App.makeBook(App.items().some((i) => i.name === name) ? App.nextName(name) : name, 2, 32);
    App.state.books.push(b); return b;
  }
  /** Fill the active sheet of b from delimited text (same rules as CSV import). */
  function fillSheet(b, text) { window.PlotIO.importText(text, b); App.normalizeRows(b, 32); }

  const Excel = {
    async importFiles(files) {
      const XLSX = await loadXLSX();
      for (const f of files) {
        const wb = XLSX.read(await readBuf(f), { type: 'array', cellDates: true });
        const b = newBook(baseName(f));
        wb.SheetNames.forEach((sn, k) => {
          const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sn], { blankrows: false, dateNF: 'yyyy-mm-dd hh:mm:ss' });
          if (!csv.trim()) return;
          if (k > 0 || b.sheets.length > 1) Sheets.add(b, sn);
          else { b.sheet = sn; b.sheets[0].name = sn; }
          try { fillSheet(b, csv); } catch (e) { App.toast(`${sn}: ${e.message}`, true); }
        });
        if (b.activeSheet !== 0) Sheets.switchTo(b, 0);
        App.changed('items'); App.changed('book', b.id); App.Win.open(b.id);
        App.status(`Imported ${f.name}: ${wb.SheetNames.length} sheet(s)`);
        App.log('Import Excel', `${f.name}\nSheets: ${wb.SheetNames.join(', ')}`);
      }
    },
    importDialog() { fileInput('.xlsx,.xls,.xlsm,.ods', true, (fs) => Excel.importFiles(fs).catch((e) => App.toast('Excel import failed: ' + e.message, true))); },
    async exportBook(b) {
      b = b || curBook();
      const XLSX = await loadXLSX();
      const wb = XLSX.utils.book_new();
      ensure(b).forEach((sh, i) => {
        const cols = i === b.activeSheet ? b.columns : (sh.columns || []);
        const n = Math.max(...cols.map((c) => { let l = -1; c.cells.forEach((v, r) => { if (v !== '' && v != null) l = r; }); return l; }), -1) + 1;
        const aoa = [cols.map((c, j) => c.longName || App.colLetter(j))];
        if (cols.some((c) => c.unit)) aoa.push(cols.map((c) => c.unit || ''));
        for (let r = 0; r < n; r++) aoa.push(cols.map((c) => { const v = c.cells[r]; const x = App.toNum(v); return v === '' || v == null ? null : Number.isFinite(x) && c.role !== 'Label' ? x : v; }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), (i === b.activeSheet ? b.sheet : sh.name).slice(0, 31));
      });
      XLSX.writeFile(wb, b.name + '.xlsx');
      App.status(`Exported ${b.name}.xlsx`);
    },
    /** Import several CSV/TXT files, one sheet each, into a new workbook (Origin: Import Multiple ASCII). */
    multiAsciiDialog() {
      fileInput('.csv,.txt,.dat,.tsv,.prn', true, async (fs) => {
        try {
          const b = newBook(baseName(fs[0]));
          for (let k = 0; k < fs.length; k++) {
            const text = await window.PlotIO.readFile(fs[k]);
            if (k > 0) Sheets.add(b, baseName(fs[k])); else { b.sheet = baseName(fs[k]); b.sheets[0].name = b.sheet; }
            fillSheet(b, text);
          }
          Sheets.switchTo(b, 0);
          App.changed('items'); App.changed('book', b.id); App.Win.open(b.id);
          App.status(`Imported ${fs.length} file(s) into ${b.name}`);
        } catch (e) { App.toast('Import failed: ' + e.message, true); }
      });
    }
  };
  App.Excel = Excel;
})();
