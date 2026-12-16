/* PlotLab — Origin-style worksheet grid (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const LABELS = [
    { r: -4, key: 'longName', name: 'Long Name' },
    { r: -3, key: 'unit', name: 'Units' },
    { r: -2, key: 'comment', name: 'Comments' },
    { r: -1, key: 'formula', name: 'F(x)=' }
  ];
  const NL = LABELS.length;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  App.grids = {};

  App.mountGrid = function (book, host) {
    const wrap = document.createElement('div');
    wrap.className = 'ws-wrap';
    wrap.tabIndex = 0;
    host.appendChild(wrap);

    let ranges = [{ r1: 0, c1: 0, r2: 0, c2: 0 }];
    let mode = 'cells';            // cells | cols | rows
    let cur = { r: 0, c: 0 }, anchor = { r: 0, c: 0 };
    let editor = null, drag = null, skipRender = false;
    let marked = [];

    const ncols = () => book.columns.length;
    const nrows = () => (book.matrix ? Math.max(1, +book.matrix.rows || 1) : Math.max(App.lastFilled(book) + 11, 32, App.rowCount(book)));

    function render() {
      App.normalizeRows(book, nrows());
      const rows = App.rowCount(book);
      const cols = book.columns;
      const totalW = 76 + cols.reduce((s, c) => s + (c.width || 84), 0);
      let h = `<table class="ws" style="width:${totalW}px"><colgroup><col style="width:76px">`;
      cols.forEach((c) => { h += `<col style="width:${c.width || 84}px">`; });
      h += '</colgroup><thead><tr><th class="corner" title="Select all"></th>';
      wrap.classList.toggle('is-matrix', !!book.matrix);
      cols.forEach((c, i) => { h += `<th class="ch role-${book.matrix ? 'Y' : c.role}" data-c="${i}">${book.matrix ? ((App.matrixHeader && App.matrixHeader(book, 'col', i)) || i + 1) : `${App.colLetter(i)}(${App.ROLE_TAG[c.role] || c.role})`}<i class="rs"></i></th>`; });
      h += '</tr></thead><tbody>';
      LABELS.forEach((L) => {
        h += `<tr class="lbl"><th class="rh lh" data-r="${L.r}">${L.name}</th>`;
        cols.forEach((c, i) => { h += `<td data-r="${L.r}" data-c="${i}">${esc(c[L.key])}</td>`; });
        h += '</tr>';
      });
      const parts = [];
      const maskSets = cols.map((c) => (c.mask && c.mask.length ? new Set(c.mask) : null));
      const hook = App.cellHook ? App.cellHook(book, cols) : null;
      for (let r = 0; r < rows; r++) {
        let tr = `<tr><th class="rh" data-r="${r}">${book.matrix ? ((App.matrixHeader && App.matrixHeader(book, 'row', r)) || r + 1) : r + 1}</th>`;
        for (let i = 0; i < cols.length; i++) {
          const v = cols[i].cells[r];
          const bad = v !== '' && cols[i].role !== 'Label' && Number.isNaN(App.toNum(v));
          const mk = maskSets[i] && maskSets[i].has(r);
          const hx = hook && v !== undefined ? hook(i, r, v) : null;
          const cls = (bad ? 'txt' : '') + (mk ? ' mask' : '') + (hx && hx.cls ? ' ' + hx.cls : '');
          tr += `<td data-r="${r}" data-c="${i}"${cls ? ` class="${cls.trim()}"` : ''}${hx && hx.style ? ` style="${hx.style}"` : ''}${hx && hx.title ? ` title="${esc(hx.title)}"` : ''}>${esc(hx && hx.text != null ? hx.text : v)}</td>`;
        }
        parts.push(tr + '</tr>');
      }
      const sc = [wrap.scrollTop, wrap.scrollLeft];
      wrap.innerHTML = h + parts.join('') + '</tbody></table>';
      wrap.scrollTop = sc[0]; wrap.scrollLeft = sc[1];
      // freeze the label rows under the column headings
      wrap.querySelectorAll('tr.lbl').forEach((tr) => {
        const t = tr.offsetTop;
        [...tr.children].forEach((cell) => { cell.style.position = 'sticky'; cell.style.top = t + 'px'; cell.style.zIndex = cell.tagName === 'TH' ? 4 : 2; });
      });
      editor = null; marked = [];
      clampSel();
      paint();
    }

    const tbody = () => wrap.querySelector('tbody');
    const tdAt = (r, c) => { const tr = tbody() && tbody().rows[r + NL]; return tr ? tr.cells[c + 1] : null; };

    function clampSel() {
      const R = App.rowCount(book) - 1, C = ncols() - 1;
      const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      ranges = ranges.map((g) => ({ r1: cl(g.r1, -NL, R), r2: cl(g.r2, -NL, R), c1: cl(g.c1, 0, C), c2: cl(g.c2, 0, C) }));
      cur = { r: cl(cur.r, -NL, R), c: cl(cur.c, 0, C) };
    }

    function norm(g) { return { r1: Math.min(g.r1, g.r2), r2: Math.max(g.r1, g.r2), c1: Math.min(g.c1, g.c2), c2: Math.max(g.c1, g.c2) }; }

    function paint() {
      marked.forEach((el) => el.classList.remove('sel', 'cur', 'hsel'));
      marked = [];
      if (!ncols()) return;
      const heads = wrap.querySelectorAll('th.ch');
      const rh = wrap.querySelectorAll('th.rh');
      ranges.map(norm).forEach((g) => {
        for (let r = g.r1; r <= g.r2; r++) {
          const tr = tbody().rows[r + NL];
          if (!tr) continue;
          for (let c = g.c1; c <= g.c2; c++) { const td = tr.cells[c + 1]; if (td) { td.classList.add('sel'); marked.push(td); } }
        }
        if (mode === 'cols') for (let c = g.c1; c <= g.c2; c++) if (heads[c]) { heads[c].classList.add('hsel'); marked.push(heads[c]); }
        if (mode === 'rows') for (let r = Math.max(0, g.r1); r <= g.r2; r++) if (rh[r + NL]) { rh[r + NL].classList.add('hsel'); marked.push(rh[r + NL]); }
      });
      const td = tdAt(cur.r, cur.c);
      if (td) { td.classList.add('cur'); marked.push(td); }
      emitSelection();
    }

    function emitSelection() {
      let n = 0, sum = 0, count = 0, mn = Infinity, mx = -Infinity;
      ranges.map(norm).forEach((g) => {
        for (let c = g.c1; c <= g.c2; c++) {
          const col = book.columns[c];
          if (!col) continue;
          for (let r = Math.max(0, g.r1); r <= g.r2; r++) {
            const v = col.cells[r];
            if (v === '' || v == null) continue;
            n++;
            const x = App.toNum(v);
            if (Number.isFinite(x)) { count++; sum += x; mn = Math.min(mn, x); mx = Math.max(mx, x); }
          }
        }
      });
      App.emit('selection', { book, n, count, sum, mean: count ? sum / count : NaN, min: mn, max: mx, multi: ranges.length > 1 || ranges.some((g) => g.r1 !== g.r2 || g.c1 !== g.c2) });
    }

    function getVal(r, c) { const col = book.columns[c]; if (!col) return ''; return r < 0 ? (col[LABELS[r + NL].key] || '') : (col.cells[r] ?? ''); }
    function setVal(r, c, v) {
      const col = book.columns[c];
      if (!col) return;
      if (r < 0) col[LABELS[r + NL].key] = v; else col.cells[r] = v;
    }

    function scrollIntoView(r, c) {
      const td = tdAt(r, c);
      if (!td) return;
      const top = td.offsetTop, left = td.offsetLeft;
      const first = tbody().rows[NL];
      const headH = r >= 0 && first ? first.offsetTop : 24;
      if (top - headH < wrap.scrollTop) wrap.scrollTop = Math.max(0, top - headH);
      else if (top + td.offsetHeight > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = top + td.offsetHeight - wrap.clientHeight;
      if (left - 76 < wrap.scrollLeft) wrap.scrollLeft = Math.max(0, left - 76);
      else if (left + td.offsetWidth > wrap.scrollLeft + wrap.clientWidth) wrap.scrollLeft = left + td.offsetWidth - wrap.clientWidth;
    }

    function moveTo(r, c, extend) {
      if (r >= App.rowCount(book) - 1) { App.normalizeRows(book, App.rowCount(book) + 20); render(); }
      cur = { r, c }; clampSel();
      if (extend) { ranges = [{ r1: anchor.r, c1: anchor.c, r2: cur.r, c2: cur.c }]; }
      else { anchor = { ...cur }; ranges = [{ r1: cur.r, c1: cur.c, r2: cur.r, c2: cur.c }]; mode = 'cells'; }
      paint(); scrollIntoView(cur.r, cur.c);
    }

    /* ---------- editing ---------- */
    function startEdit(r, c, initial) {
      if (editor) commit();
      const td = tdAt(r, c);
      if (!td) return;
      const inp = document.createElement('input');
      inp.className = 'ws-editor';
      inp.value = initial != null ? initial : getVal(r, c);
      Object.assign(inp.style, { left: td.offsetLeft + 'px', top: td.offsetTop + 'px', width: td.offsetWidth + 'px', height: td.offsetHeight + 'px' });
      wrap.appendChild(inp);
      editor = { inp, r, c, orig: getVal(r, c) };
      inp.focus();
      if (initial == null) inp.select(); else inp.setSelectionRange(inp.value.length, inp.value.length);
      inp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        const k = e.key;
        if (k === 'Enter' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'Tab') {
          e.preventDefault();
          const { r: er, c: ec } = editor;
          commit();
          if (k === 'Tab') moveTo(er, ec + (e.shiftKey ? -1 : 1));
          else moveTo(er + ((k === 'ArrowUp' || (k === 'Enter' && e.shiftKey)) ? -1 : 1), ec);
        } else if (k === 'Escape') { e.preventDefault(); cancel(); }
      });
      inp.addEventListener('blur', () => { if (editor && editor.inp === inp) commit(); });
    }

    function cancel() { if (!editor) return; editor.inp.remove(); editor = null; wrap.focus({ preventScroll: true }); }

    function commit() {
      if (!editor) return;
      const { inp, r, c, orig } = editor;
      editor = null;
      const v = inp.value;
      inp.remove();
      wrap.focus({ preventScroll: true });
      if (v === orig) return;
      const col = book.columns[c];
      if (r === -1) {                       // F(x)= row: set column values from formula
        col.formula = v;
        if (v.trim() && App.applyFormula) { App.applyFormula(col.id, v.trim()); return; }
        render(); App.changed('book', book.id); return;
      }
      setVal(r, c, v);
      if (r < 0) { render(); App.changed('book', book.id); return; }
      const td = tdAt(r, c);
      if (td) { td.textContent = v; td.classList.toggle('txt', v !== '' && col.role !== 'Label' && Number.isNaN(App.toNum(v))); }
      skipRender = true; App.changed('cells', book.id); skipRender = false;
      emitSelection();
    }

    function clearSelection() {
      ranges.map(norm).forEach((g) => { for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) setVal(r, c, ''); });
      render(); App.changed('book', book.id);
    }

    function selectionTSV() {
      const g = norm(ranges[0]);
      const r1 = mode === 'cols' ? 0 : g.r1;
      const r2 = mode === 'cols' ? App.lastFilled(book) : g.r2;
      const lines = [];
      for (let r = r1; r <= r2; r++) {
        const row = [];
        for (let c = g.c1; c <= g.c2; c++) row.push(getVal(r, c));
        lines.push(row.join('\t'));
      }
      return lines.join('\n');
    }

    function pasteText(text) {
      let rows;
      if (text.includes('\t')) rows = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
      else rows = window.PlotIO.parseDelimited(text).rows;
      if (!rows.length) return;
      const g = norm(ranges[0]);
      const r0 = mode === 'cols' ? 0 : g.r1, c0 = g.c1;
      const width = Math.max(...rows.map((x) => x.length));
      while (book.columns.length < c0 + width) book.columns.push(App.makeColumn('Y', App.rowCount(book)));
      rows.forEach((row, i) => row.forEach((v, j) => { const r = r0 + i; if (r !== -1) setVal(r, c0 + j, v.trim()); }));
      App.normalizeRows(book, r0 + rows.length + 10);
      ranges = [{ r1: r0, c1: c0, r2: r0 + rows.length - 1, c2: c0 + width - 1 }]; mode = 'cells';
      render(); App.changed('book', book.id);
      App.status(`Pasted ${rows.length} × ${width} cells`);
    }

    /* ---------- mouse ---------- */
    const cellOf = (el) => {
      if (!el || !wrap.contains(el)) return null;
      const td = el.closest('td'), ch = el.closest('th.ch'), rh = el.closest('th.rh'), corner = el.closest('th.corner');
      if (td) return { kind: 'cell', r: +td.dataset.r, c: +td.dataset.c };
      if (ch) return { kind: 'col', c: +ch.dataset.c, el: ch };
      if (rh) return { kind: 'row', r: +rh.dataset.r };
      if (corner) return { kind: 'all' };
      return null;
    };

    function selectAll() {
      mode = 'cols'; ranges = [{ r1: -NL, c1: 0, r2: App.rowCount(book) - 1, c2: ncols() - 1 }];
      cur = { r: 0, c: 0 }; paint();
    }

    wrap.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('ws-editor')) return;
      const hit = cellOf(e.target);
      if (!hit) return;
      if (e.button === 2 && insideSelection(hit)) { return; }
      if (editor) commit();
      e.preventDefault();
      wrap.focus({ preventScroll: true });
      const R = App.rowCount(book) - 1;
      if (hit.kind === 'col' && e.target.classList.contains('rs')) {
        const col = book.columns[hit.c];
        drag = { kind: 'resize', c: hit.c, x: e.clientX, w: col.width || 84 };
        return;
      }
      if (hit.kind === 'all') { selectAll(); return; }
      if (hit.kind === 'cell') {
        if (e.shiftKey) ranges[ranges.length - 1] = { r1: anchor.r, c1: anchor.c, r2: hit.r, c2: hit.c };
        else if (e.ctrlKey || e.metaKey) { ranges.push({ r1: hit.r, c1: hit.c, r2: hit.r, c2: hit.c }); anchor = { r: hit.r, c: hit.c }; }
        else { ranges = [{ r1: hit.r, c1: hit.c, r2: hit.r, c2: hit.c }]; anchor = { r: hit.r, c: hit.c }; }
        mode = 'cells'; cur = { r: hit.r, c: hit.c };
        drag = { kind: 'cells' };
      } else if (hit.kind === 'col') {
        const g = { r1: -NL, r2: R, c1: hit.c, c2: hit.c };
        if (e.shiftKey && mode === 'cols') g.c1 = anchor.c;
        if ((e.ctrlKey || e.metaKey) && mode === 'cols') ranges.push(g);
        else if (e.shiftKey && mode === 'cols') ranges[ranges.length - 1] = g;
        else { ranges = [g]; anchor = { r: 0, c: hit.c }; }
        mode = 'cols'; cur = { r: 0, c: hit.c };
        drag = { kind: 'cols' };
      } else if (hit.kind === 'row') {
        if (hit.r < 0) { moveTo(hit.r, cur.c); return; }
        const g = { r1: hit.r, r2: hit.r, c1: 0, c2: ncols() - 1 };
        if (e.shiftKey && mode === 'rows') g.r1 = anchor.r;
        if ((e.ctrlKey || e.metaKey) && mode === 'rows') ranges.push(g);
        else if (e.shiftKey && mode === 'rows') ranges[ranges.length - 1] = g;
        else { ranges = [g]; anchor = { r: hit.r, c: 0 }; }
        mode = 'rows'; cur = { r: hit.r, c: 0 };
        drag = { kind: 'rows' };
      }
      paint();
    });

    function insideSelection(hit) {
      return ranges.map(norm).some((g) => {
        if (hit.kind === 'cell') return hit.r >= g.r1 && hit.r <= g.r2 && hit.c >= g.c1 && hit.c <= g.c2;
        if (hit.kind === 'col') return mode === 'cols' && hit.c >= g.c1 && hit.c <= g.c2;
        return false;
      });
    }

    document.addEventListener('mousemove', (e) => {
      if (!drag) return;
      if (drag.kind === 'resize') {
        const col = book.columns[drag.c];
        col.width = Math.max(36, drag.w + e.clientX - drag.x);
        const colEl = wrap.querySelectorAll('col')[drag.c + 1];
        if (colEl) colEl.style.width = col.width + 'px';
        wrap.querySelector('table').style.width = (76 + book.columns.reduce((s, c) => s + (c.width || 84), 0)) + 'px';
        return;
      }
      const hit = cellOf(document.elementFromPoint(e.clientX, e.clientY));
      if (!hit) return;
      const g = ranges[ranges.length - 1];
      if (drag.kind === 'cells' && hit.kind === 'cell') { g.r2 = hit.r; g.c2 = hit.c; cur = { r: hit.r, c: hit.c }; }
      else if (drag.kind === 'cols' && (hit.kind === 'col' || hit.kind === 'cell')) { g.c2 = hit.c; }
      else if (drag.kind === 'rows' && (hit.kind === 'row' || hit.kind === 'cell') && hit.r >= 0) { g.r2 = hit.r; }
      else return;
      paint();
    });
    document.addEventListener('mouseup', () => {
      if (drag && drag.kind === 'resize') App.changed('book', book.id);
      drag = null;
    });

    wrap.addEventListener('dblclick', (e) => {
      const hit = cellOf(e.target);
      if (hit && hit.kind === 'cell') startEdit(hit.r, hit.c);
      else if (hit && hit.kind === 'col' && !e.target.classList.contains('rs')) App.emit('colProps', { book, c: hit.c });
    });

    wrap.addEventListener('contextmenu', (e) => {
      const hit = cellOf(e.target);
      if (!hit) return;
      e.preventDefault();
      if (!insideSelection(hit)) {
        if (hit.kind === 'col') { mode = 'cols'; ranges = [{ r1: -NL, r2: App.rowCount(book) - 1, c1: hit.c, c2: hit.c }]; cur = { r: 0, c: hit.c }; }
        else if (hit.kind === 'cell') { mode = 'cells'; ranges = [{ r1: hit.r, r2: hit.r, c1: hit.c, c2: hit.c }]; cur = { r: hit.r, c: hit.c }; anchor = { ...cur }; }
        paint();
      }
      App.emit('gridMenu', { book, kind: hit.kind === 'col' || mode === 'cols' ? 'col' : mode === 'rows' ? 'row' : 'cell', x: e.clientX, y: e.clientY });
    });

    /* ---------- keyboard & clipboard ---------- */
    wrap.addEventListener('keydown', (e) => {
      if (editor) return;
      const k = e.key, ctrl = e.ctrlKey || e.metaKey;
      const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (moves[k]) {
        e.preventDefault();
        const [dr, dc] = moves[k];
        if (e.shiftKey) {
          cur = { r: cur.r + dr, c: cur.c + dc }; clampSel();
          ranges = [{ r1: anchor.r, c1: anchor.c, r2: cur.r, c2: cur.c }]; mode = 'cells';
          paint(); scrollIntoView(cur.r, cur.c);
        } else moveTo(cur.r + dr, cur.c + dc);
      } else if (k === 'Enter') { e.preventDefault(); moveTo(cur.r + (e.shiftKey ? -1 : 1), cur.c); }
      else if (k === 'Tab') { e.preventDefault(); moveTo(cur.r, cur.c + (e.shiftKey ? -1 : 1)); }
      else if (k === 'Home') { e.preventDefault(); moveTo(ctrl ? 0 : cur.r, 0); }
      else if (k === 'End') { e.preventDefault(); moveTo(ctrl ? Math.max(0, App.lastFilled(book)) : cur.r, ncols() - 1); }
      else if (k === 'PageDown') { e.preventDefault(); moveTo(cur.r + 20, cur.c); }
      else if (k === 'PageUp') { e.preventDefault(); moveTo(Math.max(0, cur.r - 20), cur.c); }
      else if (k === 'F2') { e.preventDefault(); startEdit(cur.r, cur.c); }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); clearSelection(); }
      else if (ctrl && (k === 'a' || k === 'A')) { e.preventDefault(); selectAll(); }
      else if (!ctrl && !e.altKey && k.length === 1) { e.preventDefault(); startEdit(cur.r, cur.c, k); }
    });
    wrap.addEventListener('copy', (e) => { if (editor) return; e.preventDefault(); e.clipboardData.setData('text/plain', selectionTSV()); App.status('Copied'); });
    wrap.addEventListener('cut', (e) => { if (editor) return; e.preventDefault(); e.clipboardData.setData('text/plain', selectionTSV()); clearSelection(); });
    wrap.addEventListener('paste', (e) => { if (editor) return; e.preventDefault(); pasteText(e.clipboardData.getData('text')); });
    wrap.addEventListener('focus', () => emitSelection());

    const ctl = {
      el: wrap, book,
      render() { if (!skipRender) render(); },
      focus() { wrap.focus({ preventScroll: true }); },
      /** Selected columns (ids, in sheet order) and the data-row range (null = whole column). */
      selection() {
        const set = new Set();
        let r1 = Infinity, r2 = -Infinity;
        ranges.map(norm).forEach((g) => { for (let c = g.c1; c <= g.c2; c++) set.add(c); r1 = Math.min(r1, g.r1); r2 = Math.max(r2, g.r2); });
        const cols = [...set].sort((a, b) => a - b).map((c) => book.columns[c] && book.columns[c].id).filter(Boolean);
        const whole = mode === 'cols' || (r1 <= 0 && r2 >= App.lastFilled(book)) || r1 === r2;
        return { cols, rows: whole ? null : [Math.max(0, r1), r2], mode, single: ranges.length === 1 && r1 === r2 && set.size === 1, cur: { ...cur } };
      },
      selectRows(rows) {
        mode = 'cells';
        rows = rows.filter((r) => r >= 0);
        if (!rows.length) return;
        ranges = rows.map((r) => ({ r1: r, r2: r, c1: 0, c2: Math.max(0, ncols() - 1) }));
        cur = { r: rows[0], c: 0 };
        paint();
        const cell = wrap.querySelector('.cur, .sel'); if (cell && cell.scrollIntoView) cell.scrollIntoView({ block: 'nearest' });
      },
      selectColumns(indices) {
        mode = 'cols';
        indices = indices.filter((c) => c >= 0 && c < ncols());
        if (!indices.length && ncols()) indices = [0];
        ranges = indices.map((c) => ({ r1: -NL, r2: App.rowCount(book) - 1, c1: c, c2: c }));
        if (indices.length) cur = { r: 0, c: indices[0] };
        paint();
      },
      /** Selected cell blocks (data rows only): [{ r1, r2, c1, c2 }]. */
      cellRanges() { const last = App.lastFilled(book); return ranges.map(norm).map((g) => ({ r1: Math.max(0, g.r1), r2: mode === 'cols' || g.r2 > last ? last : g.r2, c1: g.c1, c2: g.c2 })).filter((g) => g.r2 >= g.r1); },
      paste: pasteText,
      copyText: selectionTSV,
      clear: clearSelection
    };
    App.grids[book.id] = ctl;
    render();
    return ctl;
  };

  App.on('book', (id) => { const g = App.grids[id]; if (g) g.render(); });
  App.on('cells', (id) => { const g = App.grids[id]; if (g) g.render(); });
})();
