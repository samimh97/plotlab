/* PlotLab — Origin-style matrix books (owner: Claude)
   A matrix book is a workbook with `matrix: { rows, x1, x2, y1, y2, xName, yName, zName, ... }`; column j holds X index j,
   row i holds Y index i.  Set dimensions / XY mapping, set values from a formula, transpose, flip, rotate, shrink, expand,
   resample, crop, smooth, statistics, image view with palettes, row/column profiles, conversions between worksheets
   and matrices (direct, XYZ, XYZ gridding), and contour / heatmap / 3D surface / wire-frame plots straight from a matrix. */
(function () {
  'use strict';
  const App = window.App;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const num = (id, v, extra) => `<input id="${id}" type="number" step="any" value="${esc(v)}" ${extra || ''}>`;
  const lin = (a, b, n) => (n <= 1 ? [a] : [...Array(n).keys()].map((i) => a + (b - a) * i / (n - 1)));
  const str = (v) => (fin(v) ? String(+v.toPrecision(10)) : '');
  const isMatrix = (b) => !!(b && b.matrix);

  /* ---------- data access ---------- */
  function grid(b) {
    const R = Math.max(1, +b.matrix.rows || 1), C = b.columns.length;
    const Z = [...Array(R).keys()].map((r) => b.columns.map((c) => { const v = App.toNum(c.cells[r]); return fin(v) ? v : null; }));
    return { R, C, Z };
  }
  App.matrixData = function (b) {
    if (!isMatrix(b)) return null;
    const { R, C, Z } = grid(b), m = b.matrix;
    return { x: lin(+m.x1, +m.x2, C), y: lin(+m.y1, +m.y2, R), z: Z };
  };
  /** Replace the values (and maybe the size) of a matrix, keeping column ids where it can so plots stay linked. */
  function setGrid(b, Z, dims) {
    const R = Z.length, C = R ? Z[0].length : 0;
    while (b.columns.length < C) b.columns.push(App.makeColumn('Y', R));
    if (b.columns.length > C) b.columns.length = Math.max(1, C);
    b.columns.forEach((c, j) => { c.role = 'Y'; c.longName = ''; c.cells = Z.map((row) => str(row[j])); });
    b.matrix.rows = R;
    if (dims) Object.assign(b.matrix, dims);
    App.changed('book', b.id);
    App.renderGraphsOf && App.renderGraphsOf(b);
  }
  App.setMatrix = setGrid;

  App.newMatrix = function (name, rows, cols, Z, dims) {
    rows = Math.max(1, rows || 32); cols = Math.max(1, cols || 32);
    const b = App.makeBook(App.nextName(name || 'MBook'), cols, rows);
    b.matrix = Object.assign({ rows, x1: 1, x2: cols, y1: 1, y2: rows, xName: 'X', yName: 'Y', zName: 'Z', xUnit: '', yUnit: '', zUnit: '', palette: 'Viridis' }, dims || {});
    b.columns.forEach((c) => { c.role = 'Y'; c.cells = Array(rows).fill(''); });
    App.state.books.push(b);
    if (Z) setGrid(b, Z);
    App.changed('items'); App.Win.open(b.id);
    return b;
  };

  function active() {
    const b = App.activeBook();
    if (!isMatrix(b)) throw new Error('Activate a matrix window first (File ▸ New ▸ Matrix)');
    return b;
  }
  const dlg = (title, html, onOk) => App.dialog({ title, html, buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
    onButton(v, d) { if (v !== 'ok') return; try { return onOk((id) => d.querySelector('#' + id), d); } catch (e) { App.toast(e.message, true); return false; } } });

  /* ---------- dialogs ---------- */
  App.newMatrixDialog = function () {
    dlg('New Matrix', fld('Rows (Y)', num('mxR', 32, 'min="1" max="5000"')) + fld('Columns (X)', num('mxC', 32, 'min="1" max="5000"')) +
      fld('X from', num('mxX1', 1)) + fld('X to', num('mxX2', 32)) + fld('Y from', num('mxY1', 1)) + fld('Y to', num('mxY2', 32)), (q) => {
      const R = Math.round(+q('mxR').value), C = Math.round(+q('mxC').value);
      if (!(R >= 1 && C >= 1 && R * C <= 4e6)) throw new Error('Enter 1 or more rows and columns (at most 4 million cells).');
      App.newMatrix('MBook', R, C, null, { x1: +q('mxX1').value, x2: +q('mxX2').value, y1: +q('mxY1').value, y2: +q('mxY2').value });
    });
  };

  App.matrixDimsDialog = function () {
    const b = active(), m = b.matrix;
    dlg('Matrix Dimensions and Labels — ' + b.name,
      '<fieldset><legend>Dimensions</legend>' + fld('Rows (Y)', num('mdR', m.rows, 'min="1"')) + fld('Columns (X)', num('mdC', b.columns.length, 'min="1"')) +
      fld('When the size changes', '<select id="mdMode"><option value="keep">Keep values (pad / cut)</option><option value="interp">Interpolate (resample)</option></select>') + '</fieldset>' +
      '<fieldset><legend>XY mapping</legend>' + fld('X from (first column)', num('mdX1', m.x1)) + fld('X to (last column)', num('mdX2', m.x2)) +
      fld('Y from (first row)', num('mdY1', m.y1)) + fld('Y to (last row)', num('mdY2', m.y2)) +
      fld('Show X / Y values in headers', `<input id="mdXY" type="checkbox"${m.showXY ? ' checked' : ''}>`) + '</fieldset>' +
      '<fieldset><legend>Labels</legend>' + ['x', 'y', 'z'].map((k) => fld(k.toUpperCase() + ' long name', `<input id="md${k}N" value="${esc(m[k + 'Name'])}">`) + fld(k.toUpperCase() + ' units', `<input id="md${k}U" value="${esc(m[k + 'Unit'])}">`)).join('') + '</fieldset>',
      (q) => {
        const R = Math.round(+q('mdR').value), C = Math.round(+q('mdC').value);
        if (!(R >= 1 && C >= 1 && R * C <= 4e6)) throw new Error('Invalid size');
        ['x', 'y', 'z'].forEach((k) => { m[k + 'Name'] = q('md' + k + 'N').value; m[k + 'Unit'] = q('md' + k + 'U').value; });
        m.showXY = q('mdXY').checked;
        const dims = { x1: +q('mdX1').value, x2: +q('mdX2').value, y1: +q('mdY1').value, y2: +q('mdY2').value };
        const g = grid(b);
        let Z = g.Z;
        if (R !== g.R || C !== g.C) Z = q('mdMode').value === 'interp' ? resample(g.Z, R, C) : [...Array(R).keys()].map((r) => [...Array(C).keys()].map((c) => (Z[r] && Z[r][c] != null ? Z[r][c] : null)));
        setGrid(b, Z, dims);
      });
  };

  App.matrixSetValuesDialog = function () {
    const b = active();
    dlg('Set Matrix Values — ' + b.name, fld('Cell(i, j) =', '<input id="msF" style="width:100%" value="sin(x) * cos(y)">') +
      '<p class="hint">Variables: <b>i</b> = row (1…rows), <b>j</b> = column (1…columns), <b>x</b>, <b>y</b> = mapped coordinates, <b>z</b> = current value, ' +
      '<b>nrows</b>, <b>ncols</b>. Math functions: sin, cos, exp, log, sqrt, abs, pow, PI, random() … and ^ for powers. Example: <code>exp(-(x^2+y^2)/10)</code></p>' +
      fld('Only empty cells', '<input id="msEmpty" type="checkbox">'), (q) => {
      const f = new Function('i', 'j', 'x', 'y', 'z', 'nrows', 'ncols', 'with (Math) { return (' + q('msF').value.replace(/\^/g, '**') + '); }');   // eslint-disable-line no-new-func
      const g = grid(b), m = b.matrix, xs = lin(+m.x1, +m.x2, g.C), ys = lin(+m.y1, +m.y2, g.R), only = q('msEmpty').checked;
      const Z = g.Z.map((row, r) => row.map((z, c) => (only && z != null ? z : f(r + 1, c + 1, xs[c], ys[r], z, g.R, g.C))));
      setGrid(b, Z); App.status('Set values: ' + q('msF').value);
    });
  };

  /* ---------- operations ---------- */
  function resample(Z, R, C) {
    const r0 = Z.length, c0 = Z[0].length;
    const at = (r, c) => { const v = Z[Math.max(0, Math.min(r0 - 1, r))][Math.max(0, Math.min(c0 - 1, c))]; return v; };
    return [...Array(R).keys()].map((i) => [...Array(C).keys()].map((j) => {
      const y = R > 1 ? i * (r0 - 1) / (R - 1) : 0, x = C > 1 ? j * (c0 - 1) / (C - 1) : 0, a = Math.floor(y), bb = Math.floor(x), u = y - a, v = x - bb;
      const q = [at(a, bb), at(a, bb + 1), at(a + 1, bb), at(a + 1, bb + 1)];
      if (q.some((t) => t == null)) return q[0];
      return q[0] * (1 - u) * (1 - v) + q[1] * (1 - u) * v + q[2] * u * (1 - v) + q[3] * u * v;
    }));
  }
  App.matrixResample = resample;
  const T = (Z) => Z[0].map((_, c) => Z.map((row) => row[c]));
  const OPS = {
    transpose: (Z, m) => [T(Z), { x1: m.y1, x2: m.y2, y1: m.x1, y2: m.x2, xName: m.yName, yName: m.xName, xUnit: m.yUnit, yUnit: m.xUnit }],
    flipH: (Z) => [Z.map((row) => row.slice().reverse())],
    flipV: (Z) => [Z.slice().reverse()],
    rot90: (Z, m) => [T(Z).map((row) => row.slice().reverse()), { x1: m.y1, x2: m.y2, y1: m.x1, y2: m.x2 }],
    rot270: (Z, m) => [T(Z).reverse(), { x1: m.y1, x2: m.y2, y1: m.x1, y2: m.x2 }],
    rot180: (Z) => [Z.slice().reverse().map((row) => row.slice().reverse())]
  };
  App.matrixOp = function (op) {
    const b = active(), g = grid(b), [Z, dims] = OPS[op](g.Z, b.matrix);
    setGrid(b, Z, dims); App.status('Matrix: ' + op);
  };
  App.matrixShrinkDialog = function () {
    const b = active();
    dlg('Shrink Matrix', fld('Column factor', num('shC', 2, 'min="1"')) + fld('Row factor', num('shR', 2, 'min="1"')) + '<p class="hint">Each block of factor × factor cells is replaced by its average.</p>', (q) => {
      const fc = Math.max(1, Math.round(+q('shC').value)), fr = Math.max(1, Math.round(+q('shR').value)), g = grid(b);
      const R = Math.ceil(g.R / fr), C = Math.ceil(g.C / fc);
      const Z = [...Array(R).keys()].map((i) => [...Array(C).keys()].map((j) => { let s = 0, n = 0; for (let r = i * fr; r < Math.min(g.R, (i + 1) * fr); r++) for (let c = j * fc; c < Math.min(g.C, (j + 1) * fc); c++) if (g.Z[r][c] != null) { s += g.Z[r][c]; n++; } return n ? s / n : null; }));
      setGrid(b, Z);
    });
  };
  App.matrixExpandDialog = function () {
    const b = active();
    dlg('Expand Matrix', fld('Column factor', num('exC', 2, 'min="1"')) + fld('Row factor', num('exR', 2, 'min="1"')) + '<p class="hint">New cells are filled by bilinear interpolation; the XY range is kept.</p>', (q) => {
      const g = grid(b), fc = Math.max(1, Math.round(+q('exC').value)), fr = Math.max(1, Math.round(+q('exR').value));
      const R = (g.R - 1) * fr + 1, C = (g.C - 1) * fc + 1;
      if (R * C > 4e6) throw new Error('The result would be too large');
      setGrid(b, resample(g.Z, R, C));
    });
  };
  App.matrixCropDialog = function () {
    const b = active(), g = grid(b);
    dlg('Crop / Extract Matrix', fld('First row', num('crR1', 1, 'min="1"')) + fld('Last row', num('crR2', g.R, 'min="1"')) + fld('First column', num('crC1', 1, 'min="1"')) + fld('Last column', num('crC2', g.C, 'min="1"')) +
      fld('Into a new matrix', '<input id="crNew" type="checkbox" checked>'), (q) => {
      const r1 = Math.max(1, +q('crR1').value) - 1, r2 = Math.min(g.R, +q('crR2').value) - 1, c1 = Math.max(1, +q('crC1').value) - 1, c2 = Math.min(g.C, +q('crC2').value) - 1;
      if (r2 < r1 || c2 < c1) throw new Error('Empty range');
      const m = b.matrix, xs = lin(+m.x1, +m.x2, g.C), ys = lin(+m.y1, +m.y2, g.R);
      const Z = g.Z.slice(r1, r2 + 1).map((row) => row.slice(c1, c2 + 1)), dims = { x1: xs[c1], x2: xs[c2], y1: ys[r1], y2: ys[r2] };
      if (q('crNew').checked) App.newMatrix(b.name + 'Crop', Z.length, Z[0].length, Z, Object.assign({}, m, dims, { rows: Z.length }));
      else setGrid(b, Z, dims);
    });
  };
  App.matrixSmoothDialog = function () {
    const b = active();
    dlg('Smooth Matrix', fld('Window (odd, cells)', num('smW', 3, 'min="3" step="2"')) + fld('Method', '<select id="smM"><option value="mean">Moving average</option><option value="median">Median</option><option value="gauss">Gaussian</option></select>'), (q) => {
      const w = Math.max(3, Math.round(+q('smW').value) | 1), h = (w - 1) / 2, meth = q('smM').value, g = grid(b), sig = h / 2 || 1;
      const Z = g.Z.map((row, r) => row.map((_, c) => {
        const vals = [], wts = [];
        for (let i = -h; i <= h; i++) for (let j = -h; j <= h; j++) { const v = (g.Z[r + i] || [])[c + j]; if (v != null) { vals.push(v); wts.push(meth === 'gauss' ? Math.exp(-(i * i + j * j) / (2 * sig * sig)) : 1); } }
        if (!vals.length) return null;
        if (meth === 'median') { vals.sort((a, bb) => a - bb); const n = vals.length; return n % 2 ? vals[(n - 1) / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2; }
        return vals.reduce((s, v, k) => s + v * wts[k], 0) / wts.reduce((s, v) => s + v, 0);
      }));
      setGrid(b, Z);
    });
  };
  App.matrixFill = function (kind) {
    const b = active(), g = grid(b), rn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    setGrid(b, g.Z.map((row, r) => row.map((_, c) => (kind === 'normal' ? rn() : kind === 'index' ? r * g.C + c + 1 : kind === 'clear' ? null : Math.random()))));
  };
  App.matrixStats = function () {
    const b = active(), g = grid(b), v = g.Z.flat().filter((x) => x != null);
    const n = v.length, mean = v.reduce((a, x) => a + x, 0) / (n || 1), sd = Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, n - 1));
    let mi = Infinity, ma = -Infinity, imin = null, imax = null;
    g.Z.forEach((row, r) => row.forEach((x, c) => { if (x == null) return; if (x < mi) { mi = x; imin = [r + 1, c + 1]; } if (x > ma) { ma = x; imax = [r + 1, c + 1]; } }));
    const txt = [`Size: ${g.R} rows × ${g.C} columns`, `N: ${n}  (missing: ${g.R * g.C - n})`, `Mean: ${str(mean)}`, `SD: ${str(sd)}`, `Sum: ${str(mean * n)}`,
      `Min: ${str(mi)} at row ${imin && imin[0]}, column ${imin && imin[1]}`, `Max: ${str(ma)} at row ${imax && imax[0]}, column ${imax && imax[1]}`].join('\n');
    App.log('Matrix statistics — ' + b.name, txt);
    return { n, mean, sd, min: mi, max: ma };
  };

  /* ---------- conversions ---------- */
  App.matrixToWorksheet = function (mode) {
    const b = active(), g = grid(b), m = b.matrix, xs = lin(+m.x1, +m.x2, g.C), ys = lin(+m.y1, +m.y2, g.R);
    let nb;
    if (mode === 'xyz') {
      nb = App.makeBook(App.nextName(b.name + 'XYZ'), 3, 0);
      const X = [], Y = [], Zc = [];
      g.Z.forEach((row, r) => row.forEach((z, c) => { X.push(str(xs[c])); Y.push(str(ys[r])); Zc.push(str(z)); }));
      [[X, 'X', m.xName || 'X', m.xUnit], [Y, 'Y', m.yName || 'Y', m.yUnit], [Zc, 'Z', m.zName || 'Z', m.zUnit]].forEach(([cells, role, ln, u], i) => Object.assign(nb.columns[i], { cells, role, longName: ln, unit: u || '' }));
    } else {
      nb = App.makeBook(App.nextName(b.name + 'Sheet'), g.C + 1, 0);
      nb.columns[0].role = 'X'; nb.columns[0].longName = m.yName || 'Y'; nb.columns[0].cells = ys.map(str);
      g.Z[0].forEach((_, c) => { const col = nb.columns[c + 1]; col.role = 'Y'; col.longName = str(xs[c]); col.cells = g.Z.map((row) => str(row[c])); });
    }
    App.state.books.push(nb); App.normalizeRows(nb, 32); App.changed('items'); App.Win.open(nb.id);
    return nb;
  };
  App.worksheetToMatrix = function (mode, n) {
    const b = App.activeBook(); if (!b || isMatrix(b)) throw new Error('Activate a worksheet first');
    const ctl = App.grids[b.id], sel = ctl ? ctl.selection() : { cols: [] };
    const cols = (sel.cols.length > 1 ? sel.cols.map((id) => App.colById(id)) : b.columns).filter(Boolean);
    if (mode === 'xyz') {
      const pickRole = (r) => cols.find((c) => c.role === r);
      const cx = pickRole('X'), cz = pickRole('Z') || cols.filter((c) => c.role === 'Y')[1], cy = cols.find((c) => c.role === 'Y' && c !== cz);
      if (!cx || !cy || !cz) throw new Error('Select X, Y and Z columns (Column ▸ Set As ▸ Z), or X and two Y columns.');
      const X = [], Y = [], Z = [];
      cx.cells.forEach((v, i) => { const x = App.toNum(v), y = App.toNum(cy.cells[i]), z = App.toNum(cz.cells[i]); if (fin(x) && fin(y) && fin(z)) { X.push(x); Y.push(y); Z.push(z); } });
      if (X.length < 3) throw new Error('Need at least 3 complete X, Y, Z rows');
      const gd = App.gridify(X, Y, Z, n || 40);
      return App.newMatrix(b.name + 'Mat', gd.y.length, gd.x.length, gd.z, { x1: gd.x[0], x2: gd.x[gd.x.length - 1], y1: gd.y[0], y2: gd.y[gd.y.length - 1],
        xName: cx.longName || 'X', yName: cy.longName || 'Y', zName: cz.longName || 'Z', xUnit: cx.unit || '', yUnit: cy.unit || '', zUnit: cz.unit || '' });
    }
    const data = cols.filter((c) => c.role !== 'X' && c.role !== 'Label' && c.role !== 'Disregard');
    if (!data.length) throw new Error('Select the columns to convert');
    const R = Math.max(...data.map((c) => App.lastFilledCol ? App.lastFilledCol(c) + 1 : c.cells.reduce((m, v, i) => (v !== '' && v != null ? i + 1 : m), 0)));
    const Z = [...Array(R).keys()].map((r) => data.map((c) => { const v = App.toNum(c.cells[r]); return fin(v) ? v : null; }));
    return App.newMatrix(b.name + 'Mat', R, data.length, Z);
  };
  App.worksheetToMatrixDialog = function () {
    dlg('Convert Worksheet to Matrix', fld('Method', '<select id="wmM"><option value="direct">Direct (selected columns become matrix columns)</option><option value="xyz">XYZ gridding (scattered or regular X, Y, Z)</option></select>') +
      fld('Grid size (XYZ gridding)', num('wmN', 40, 'min="5" max="500"')) + '<p class="hint">Regular XYZ data (every X with every Y) is placed directly; scattered data is interpolated.</p>',
    (q) => { App.worksheetToMatrix(q('wmM').value, Math.round(+q('wmN').value)); });
  };

  /* ---------- plots ---------- */
  App.plotMatrix = function (type) {
    const b = active(), m = b.matrix;
    const gr = App.makeGraph();
    const s = App.newSeries(gr, type, b.columns[0].id); s.matBook = b.id; s.x = null; s.colormap = PLOTLY_MAP[m.palette] || 'Viridis';
    gr.series.push(s);
    const lab = (k) => (m[k + 'Name'] || k.toUpperCase()) + (m[k + 'Unit'] ? ` (${m[k + 'Unit']})` : '');
    Object.assign(gr.g, { xLabel: lab('x'), yLabel: lab('y'), zLabel: lab('z'), legend: false });
    App.state.graphs.push(gr); App.changed('items'); App.changed('graph', gr.id); App.Win.open(gr.id);
    App.status(`${(App.SPECIAL_LABELS || {})[type] || type} of ${b.name}`);
    return gr;
  };
  App.matrixProfile = function (dir, index) {
    const b = active(), g = grid(b), m = b.matrix, xs = lin(+m.x1, +m.x2, g.C), ys = lin(+m.y1, +m.y2, g.R);
    const k = Math.max(0, Math.min((dir === 'row' ? g.R : g.C) - 1, (index || 1) - 1));
    const along = dir === 'row' ? xs : ys, vals = dir === 'row' ? g.Z[k] : g.Z.map((row) => row[k]);
    const nb = App.makeBook(App.nextName(b.name + (dir === 'row' ? 'Row' : 'Col') + 'Profile'), 2, 0);
    nb.columns[0].longName = dir === 'row' ? m.xName || 'X' : m.yName || 'Y'; nb.columns[0].cells = along.map(str);
    nb.columns[1].longName = `${m.zName || 'Z'} at ${dir} ${k + 1} (${dir === 'row' ? (m.yName || 'Y') + ' = ' + str(ys[k]) : (m.xName || 'X') + ' = ' + str(xs[k])})`; nb.columns[1].cells = vals.map(str);
    App.state.books.push(nb); App.normalizeRows(nb, 32); App.changed('items');
    const gr = App.makeGraph(); const s = App.newSeries(gr, 'linesymbol', nb.columns[1].id); s.x = nb.columns[0].id; gr.series.push(s);
    App.state.graphs.push(gr); App.changed('items'); App.autoLabels(gr); App.changed('graph', gr.id); App.Win.open(gr.id);
    return gr;
  };
  App.matrixProfileDialog = function (dir) {
    const b = active(), g = grid(b);
    dlg((dir === 'row' ? 'Row' : 'Column') + ' Profile', fld(dir === 'row' ? 'Row (1–' + g.R + ')' : 'Column (1–' + g.C + ')', num('mpI', Math.ceil((dir === 'row' ? g.R : g.C) / 2), 'min="1"')), (q) => { App.matrixProfile(dir, Math.round(+q('mpI').value)); });
  };
  App.renderGraphsOf = function (b) {
    const ids = new Set(b.columns.map((c) => c.id));
    App.state.graphs.forEach((gr) => { if (gr.series.some((s) => s.matBook === b.id || ids.has(s.y))) App.changed('graph', gr.id); });
  };

  /* ---------- image view ---------- */
  const PALETTES = { Viridis: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'], Gray: ['#000000', '#ffffff'], Jet: ['#000080', '#0000ff', '#00ffff', '#ffff00', '#ff0000', '#800000'],
    Hot: ['#000000', '#e60000', '#ffd200', '#ffffff'], 'Blue-Red': ['#3b4cc0', '#f7f7f7', '#b40426'], Rainbow: ['#6e40aa', '#1ac7c2', '#aff05b', '#fe4b83'], Cividis: ['#00204c', '#7c7b78', '#ffe945'] };
  App.MATRIX_PALETTES = Object.keys(PALETTES);
  const PLOTLY_MAP = { Viridis: 'Viridis', Gray: 'Greys', Jet: 'Jet', Hot: 'Hot', 'Blue-Red': 'RdBu', Rainbow: 'Rainbow', Cividis: 'Cividis' };
  function color(pal, t) {
    const cs = PALETTES[pal] || PALETTES.Viridis; t = Math.max(0, Math.min(1, t));
    const s = t * (cs.length - 1), i = Math.min(cs.length - 2, Math.floor(s)), u = s - i;
    const a = [1, 3, 5].map((k) => parseInt(cs[i].slice(k, k + 2), 16)), c = [1, 3, 5].map((k) => parseInt(cs[i + 1].slice(k, k + 2), 16));
    return a.map((x, k) => Math.round(x + (c[k] - x) * u));
  }
  function drawImage(b) {
    const win = document.querySelector(`.win[data-id="${b.id}"] .win-body`); if (!win) return;
    let box = win.querySelector('.mx-img');
    if (!b.matrix.image) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('div'); box.className = 'mx-img';
      box.style.cssText = 'position:absolute;inset:0;background:#fff;z-index:30;display:flex;flex-direction:column';
      box.innerHTML = '<div class="mx-img-bar" style="font:11px Arial;padding:3px 6px;white-space:nowrap;overflow:hidden;background:#eef2f8;border-bottom:1px solid #c9d2df;display:flex;gap:8px;align-items:center"></div><div class="mx-img-c" style="flex:1;position:relative;overflow:hidden"><canvas style="image-rendering:pixelated;position:absolute;inset:0;width:100%;height:100%"></canvas></div>';
      win.style.position = 'relative'; win.appendChild(box);
      const cv = box.querySelector('canvas');
      cv.addEventListener('mousemove', (e) => {
        const g = grid(b), r = cv.getBoundingClientRect(), c = Math.floor((e.clientX - r.left) / r.width * g.C), rr = g.R - 1 - Math.floor((e.clientY - r.top) / r.height * g.R);
        if (c < 0 || rr < 0 || c >= g.C || rr >= g.R) return;
        const m = b.matrix, xs = lin(+m.x1, +m.x2, g.C), ys = lin(+m.y1, +m.y2, g.R);
        App.status(`Row ${rr + 1}, column ${c + 1}:  X = ${str(xs[c])}, Y = ${str(ys[rr])}, Z = ${str(g.Z[rr][c])}`);
      });
    }
    const g = grid(b), vals = g.Z.flat().filter((v) => v != null), lo = Math.min(...vals), hi = Math.max(...vals), pal = b.matrix.palette || 'Viridis';
    const cv = box.querySelector('canvas'); cv.width = g.C; cv.height = g.R;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(g.C, g.R);
    g.Z.forEach((row, r) => row.forEach((v, c) => {
      const k = ((g.R - 1 - r) * g.C + c) * 4;                 // row 1 (lowest Y) at the bottom, as in Origin
      if (v == null) { img.data[k + 3] = 0; return; }
      const [R, G, B] = color(pal, (v - lo) / ((hi - lo) || 1)); img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = B; img.data[k + 3] = 255;
    }));
    ctx.putImageData(img, 0, 0);
    box.querySelector('.mx-img-bar').innerHTML = `<b>Image view</b> ${g.R} × ${g.C} — Z ${str(lo)} … ${str(hi)} <span style="flex:1"></span>Palette <select class="mx-pal">${App.MATRIX_PALETTES.map((p) => `<option${p === pal ? ' selected' : ''}>${p}</option>`).join('')}</select> <button type="button" class="mx-data">Data view</button>`;
    box.querySelector('.mx-pal').onchange = (e) => { b.matrix.palette = e.target.value; App.changed('book', b.id); };
    box.querySelector('.mx-data').onclick = () => App.matrixImageMode(false, b);
  }
  App.matrixImageMode = function (on, b) { b = b || active(); b.matrix.image = on ?? !b.matrix.image; App.changed('book', b.id); setTimeout(() => drawImage(b)); };
  App.on('book', (id) => { const b = App.book(id); if (isMatrix(b)) setTimeout(() => drawImage(b)); });
  App.on('windows', () => App.state.books.filter((b) => isMatrix(b) && b.matrix.image).forEach((b) => setTimeout(() => drawImage(b))));
  App.on('project', () => App.state.books.filter((b) => isMatrix(b) && b.matrix.image).forEach((b) => setTimeout(() => drawImage(b), 50)));
  App.matrixPlotlyMap = (p) => PLOTLY_MAP[p] || 'Viridis';

  /* ---------- header labels: X / Y values ---------- */
  App.matrixHeader = function (b, kind, i) {
    const m = b.matrix; if (!m || !m.showXY) return null;
    return kind === 'col' ? str(lin(+m.x1, +m.x2, b.columns.length)[i]) : str(lin(+m.y1, +m.y2, Math.max(1, +m.rows))[i]);
  };

  /* ---------- menus ---------- */
  const prev = App.extraMenus;
  App.extraMenus = function (act) {
    const base = prev ? prev(act) : [];
    if (!act || act.kind !== 'book') return base;
    if (!isMatrix(act)) return base.concat([{ label: 'Matrix', items: [{ label: 'New Matrix…', cmd: () => App.newMatrixDialog() }, '-',
      { label: 'Convert Worksheet to Matrix…', cmd: () => App.worksheetToMatrixDialog() }, { label: 'Direct (selected columns)', cmd: () => App.worksheetToMatrix('direct') },
      { label: 'XYZ Gridding', cmd: () => App.worksheetToMatrix('xyz', 40) }] }]);
    return base.concat([
      { label: 'Matrix', items: [
        { label: 'Set Dimensions / Labels…', cmd: () => App.matrixDimsDialog() }, { label: 'Set Matrix Values…', cmd: () => App.matrixSetValuesDialog() },
        { label: 'Fill', sub: [{ label: 'Uniform Random', cmd: () => App.matrixFill('uniform') }, { label: 'Normal Random', cmd: () => App.matrixFill('normal') }, { label: 'Cell Index', cmd: () => App.matrixFill('index') }, { label: 'Clear', cmd: () => App.matrixFill('clear') }] }, '-',
        { label: 'Transpose', cmd: () => App.matrixOp('transpose') }, { label: 'Flip', sub: [{ label: 'Horizontal', cmd: () => App.matrixOp('flipH') }, { label: 'Vertical', cmd: () => App.matrixOp('flipV') }] },
        { label: 'Rotate', sub: [{ label: '90° Clockwise', cmd: () => App.matrixOp('rot90') }, { label: '90° Counter-clockwise', cmd: () => App.matrixOp('rot270') }, { label: '180°', cmd: () => App.matrixOp('rot180') }] },
        { label: 'Shrink…', cmd: () => App.matrixShrinkDialog() }, { label: 'Expand…', cmd: () => App.matrixExpandDialog() }, { label: 'Crop / Extract…', cmd: () => App.matrixCropDialog() },
        { label: 'Smooth…', cmd: () => App.matrixSmoothDialog() }, '-',
        { label: 'Image View', checked: () => !!(App.activeBook() && App.activeBook().matrix && App.activeBook().matrix.image), cmd: () => App.matrixImageMode() },
        { label: 'Show X / Y in Headers', checked: () => !!(App.activeBook() && App.activeBook().matrix && App.activeBook().matrix.showXY), cmd: () => { const b = active(); b.matrix.showXY = !b.matrix.showXY; App.changed('book', b.id); } }, '-',
        { label: 'Statistics', cmd: () => App.matrixStats() }, { label: 'Row Profile…', cmd: () => App.matrixProfileDialog('row') }, { label: 'Column Profile…', cmd: () => App.matrixProfileDialog('col') }, '-',
        { label: 'Convert to Worksheet', sub: [{ label: 'Direct (columns)', cmd: () => App.matrixToWorksheet('direct') }, { label: 'XYZ Columns', cmd: () => App.matrixToWorksheet('xyz') }] }] },
      { label: 'Plot Matrix', items: [{ label: 'Contour – Color Fill', cmd: () => App.plotMatrix('contour') }, { label: 'Contour – Lines', cmd: () => App.plotMatrix('contourLines') },
        { label: 'Heatmap / Image Plot', cmd: () => App.plotMatrix('heatmap') }, '-', { label: '3D Colormap Surface', cmd: () => App.plotMatrix('surface3d') }, { label: '3D Wire Frame', cmd: () => App.plotMatrix('wire3d') }] }]);
  };
})();
