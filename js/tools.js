/* PlotLab — Tools menu (owner: Claude): Options (preferences for new graphs), Notes windows, Command Window (script
   console), Batch Plotting (repeat a graph for other workbooks), Slide Show of graphs, Axis Break (X or Y). */
(function () {
  'use strict';
  const App = window.App;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');

  /* ====================================================================== */
  /* Options / preferences                                                   */
  /* ====================================================================== */
  const PREF_KEY = 'plotlab.prefs';
  try { App.prefs = JSON.parse(localStorage.getItem(PREF_KEY) || 'null') || {}; } catch (e) { App.prefs = {}; }
  const FONTS = ['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Calibri', 'Cambria', 'Verdana', 'Tahoma', 'Courier New'];
  App.optionsDialog = function () {
    const base = App.defaultGraph(), p = App.prefs.graph || {};
    const v = (k) => (p[k] !== undefined ? p[k] : base[k]);
    const chk = (id, l, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${l}</label>`;
    App.dialog({ title: 'Options', width: 460, html:
      '<fieldset><legend>New graphs</legend>' +
      fld('Font', `<select id="opFont">${opts(FONTS.includes(v('font')) ? FONTS : FONTS.concat([v('font')]), v('font'))}</select>`) +
      fld('Font size', `<input id="opSize" type="number" min="6" max="48" value="${esc(v('fontSize'))}">`) + fld('Title size', `<input id="opTitle" type="number" min="6" max="72" value="${esc(v('titleSize'))}">`) +
      fld('Text color', `<input id="opColor" type="color" value="${esc(v('fontColor') || '#000000')}">`) + fld('Page color', `<input id="opBg" type="color" value="${esc(v('bg') || '#ffffff')}">`) +
      fld('Layer color', `<input id="opPlotBg" type="color" value="${esc(v('plotBg') || '#ffffff')}">`) +
      fld('Ticks', `<select id="opTicks">${opts([['inside', 'Inside'], ['outside', 'Outside'], ['none', 'None']], v('ticks'))}</select>`) +
      fld('Axis line width', `<input id="opAxisW" type="number" min="0.5" max="5" step="0.5" value="${esc(v('axisWidth') ?? 1)}">`) +
      chk('opFrame', 'Frame (axes on all four sides)', v('frame')) + chk('opGrid', 'Major grid lines', v('grid')) + chk('opMinor', 'Minor ticks', v('minorTicks')) + chk('opLegBox', 'Legend border', v('legendBox')) +
      fld('Page width (px)', `<input id="opW" type="number" min="200" max="4000" value="${esc(v('pageW') ?? '')}" placeholder="auto">`) +
      fld('Page height (px)', `<input id="opH" type="number" min="150" max="4000" value="${esc(v('pageH') ?? '')}" placeholder="auto">`) +
      fld('Image export scale', `<input id="opScale" type="number" min="1" max="8" value="${esc(v('exportScale') ?? 3)}">`) + '</fieldset>' +
      '<fieldset><legend>Interface</legend>' + chk('opDark', 'Dark interface', document.body.classList.contains('dark-ui')) + chk('opApply', 'Also apply the graph settings to every open graph', false) + '</fieldset>',
    buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Reset to Defaults', value: 'reset' }, { label: 'Cancel', value: 'cancel' }],
    onButton(b, d) {
      if (b === 'cancel') return;
      if (b === 'reset') { App.prefs = {}; localStorage.removeItem(PREF_KEY); App.status('Options reset to the built-in defaults'); return; }
      const q = (id) => d.querySelector('#' + id);
      const gp = { font: q('opFont').value, fontSize: +q('opSize').value, titleSize: +q('opTitle').value, fontColor: q('opColor').value, bg: q('opBg').value, plotBg: q('opPlotBg').value,
        ticks: q('opTicks').value, axisWidth: +q('opAxisW').value, frame: q('opFrame').checked, grid: q('opGrid').checked, minorTicks: q('opMinor').checked, legendBox: q('opLegBox').checked,
        exportScale: +q('opScale').value };
      if (q('opW').value) gp.pageW = +q('opW').value;
      if (q('opH').value) gp.pageH = +q('opH').value;
      App.prefs.graph = gp;
      try { localStorage.setItem(PREF_KEY, JSON.stringify(App.prefs)); } catch (e) { /* ignore */ }
      if (App.setDarkUI) App.setDarkUI(q('opDark').checked);
      if (q('opApply').checked) App.state.graphs.forEach((gr) => { Object.assign(gr.g, gp); App.changed('graph', gr.id); });
      App.status('Options saved — new graphs use them');
    } });
  };

  /* ====================================================================== */
  /* Floating panels (Notes, Command Window)                                 */
  /* ====================================================================== */
  function panel(id, title, w, h) {
    let p = document.getElementById(id);
    if (p) { p.style.display = 'flex'; return p; }
    p = document.createElement('div'); p.id = id; p.className = 'pl-panel';
    p.style.cssText = `position:fixed;right:24px;bottom:40px;width:${w}px;height:${h}px;z-index:7000;background:#fff;border:1px solid #7a8ba3;box-shadow:3px 3px 10px rgba(0,0,0,.3);display:flex;flex-direction:column;font:12px Arial;resize:both;overflow:hidden`;
    p.innerHTML = `<div class="pl-ph" style="background:#dfe7f3;padding:4px 8px;font-weight:bold;display:flex;cursor:move;user-select:none">${esc(title)}<span style="flex:1"></span><span class="pl-x" style="cursor:pointer">✕</span></div><div class="pl-body" style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
    document.body.appendChild(p);
    p.querySelector('.pl-x').onclick = () => { p.style.display = 'none'; };
    const hd = p.querySelector('.pl-ph');
    hd.addEventListener('mousedown', (e) => {
      const r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const mv = (ev) => { p.style.left = (ev.clientX - dx) + 'px'; p.style.top = (ev.clientY - dy) + 'px'; p.style.right = 'auto'; p.style.bottom = 'auto'; };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    return p;
  }

  /* ---------- Notes ---------- */
  App.notesWindow = function () {
    App.state.notes = App.state.notes || [];
    if (!App.state.notes.length) App.state.notes.push({ id: App.newId('nt'), name: 'Notes1', text: '' });
    const p = panel('pl-notes', 'Notes', 420, 320), body = p.querySelector('.pl-body');
    let cur = App.state.notes[0].id;
    const save = () => { try { App.changed('items'); } catch (e) { /* ignore */ } };
    const draw = () => {
      const n = App.state.notes.find((x) => x.id === cur) || App.state.notes[0]; cur = n.id;
      body.innerHTML = `<div style="display:flex;gap:4px;padding:4px;border-bottom:1px solid #ddd"><select class="nt-sel" style="flex:1">${App.state.notes.map((x) => `<option value="${x.id}"${x.id === cur ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        <button type="button" class="nt-new">New</button><button type="button" class="nt-ren">Rename</button><button type="button" class="nt-del">Delete</button><button type="button" class="nt-stamp" title="Insert date and time">🕒</button></div>
        <textarea class="nt-text" style="flex:1;border:0;padding:6px;font:13px Consolas,monospace;resize:none;outline:none" placeholder="Write notes about this project…">${esc(n.text)}</textarea>`;
      const ta = body.querySelector('.nt-text');
      ta.addEventListener('input', () => { n.text = ta.value; clearTimeout(ta._t); ta._t = setTimeout(save, 400); });
      body.querySelector('.nt-sel').onchange = (e) => { cur = e.target.value; draw(); };
      body.querySelector('.nt-new').onclick = () => { const o = { id: App.newId('nt'), name: App.nextNoteName(), text: '' }; App.state.notes.push(o); cur = o.id; draw(); save(); };
      body.querySelector('.nt-ren').onclick = () => App.ask('Rename Notes', 'Name', n.name, (v) => { if (v.trim()) { n.name = v.trim(); draw(); save(); } });
      body.querySelector('.nt-del').onclick = () => { if (App.state.notes.length > 1) { App.state.notes = App.state.notes.filter((x) => x.id !== n.id); cur = App.state.notes[0].id; } else n.text = ''; draw(); save(); };
      body.querySelector('.nt-stamp').onclick = () => { const a = ta.selectionStart, s = new Date().toLocaleString(); ta.value = ta.value.slice(0, a) + s + ta.value.slice(ta.selectionEnd); n.text = ta.value; save(); };
    };
    draw();
    return p;
  };
  App.nextNoteName = () => { let i = 1; while ((App.state.notes || []).some((n) => n.name === 'Notes' + i)) i++; return 'Notes' + i; };
  App.on('project', () => { const p = document.getElementById('pl-notes'); if (p && p.style.display !== 'none') App.notesWindow(); });

  /* ---------- Command Window ---------- */
  const history = [];
  function scriptApi(print) {
    const book = (name) => (name ? App.state.books.find((b) => b.name === name) : App.activeBook());
    const colOf = (key, bname) => {
      const b = book(bname); if (!b) throw new Error('No workbook ' + (bname || '(active)'));
      const k = String(key);
      return b.columns.find((c) => c.longName === k) || b.columns.find((c) => c.name === k) || b.columns[/^[A-Z]{1,2}$/i.test(k) ? App.colIndex ? App.colIndex(k) : k.toUpperCase().charCodeAt(0) - 65 : +k];
    };
    const api = {
      print, App,
      col: (key, bname) => { const c = colOf(key, bname); if (!c) throw new Error('No column ' + key); return App.num(c.id); },
      setcol: (key, values, bname) => {
        const b = book(bname); if (!b) throw new Error('No active workbook');
        let c = colOf(key, bname);
        if (!c) { c = App.makeColumn('Y', 0, String(key)); b.columns.push(c); }
        c.cells = Array.from(values, (v) => (fin(+v) ? String(+(+v).toPrecision(12)) : (v == null ? '' : String(v))));
        App.normalizeRows(b, 32); App.changed('book', b.id); return c.cells.length + ' values';
      },
      newbook: (name, data) => {
        const keys = Object.keys(data || {}); const b = App.makeBook(App.nextName(name || 'Book'), Math.max(1, keys.length), 0);
        keys.forEach((k, i) => { b.columns[i].longName = k; b.columns[i].role = i ? 'Y' : 'X'; b.columns[i].cells = Array.from(data[k], (v) => (fin(+v) ? String(+(+v).toPrecision(12)) : String(v ?? ''))); });
        App.state.books.push(b); App.normalizeRows(b, 32); App.changed('items'); App.Win.open(b.id); return b.name;
      },
      plotxy: (x, y, type, name) => {
        const b = App.makeBook(App.nextName('Script'), 2, 0);
        b.columns[0].longName = 'x'; b.columns[1].longName = name || 'y';
        b.columns[0].cells = Array.from(x, String); b.columns[1].cells = Array.from(y, String);
        App.state.books.push(b); App.normalizeRows(b, 32); App.changed('items');
        const gr = App.makeGraph(); const s = App.newSeries(gr, type || 'line', b.columns[1].id); s.x = b.columns[0].id; gr.series.push(s);
        App.state.graphs.push(gr); App.changed('items'); App.autoLabels(gr); App.changed('graph', gr.id); App.Win.open(gr.id); return gr.name;
      },
      range: (a, b, n) => [...Array(Math.max(2, n || 100)).keys()].map((i) => a + (b - a) * i / ((n || 100) - 1)),
      stats: (v) => { const a = Array.from(v).filter(fin), n = a.length, m = a.reduce((s, x) => s + x, 0) / n; return { n, mean: m, sd: Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1)), min: Math.min(...a), max: Math.max(...a) }; },
      books: () => App.state.books.map((b) => b.name), graphs: () => App.state.graphs.map((g) => g.name),
      cols: (bname) => (book(bname) || { columns: [] }).columns.map((c, i) => (App.colLetter ? App.colLetter(i) : i) + ': ' + (c.longName || c.name || '')),
      run: (menuLabel) => { throw new Error('run() is not available; call App functions directly, e.g. App.matrixOp("transpose")'); },
      help: () => print(['Commands:', '  col("A") / col("Long Name", "Book1")  → numbers of a column', '  setcol("B", array)                    → write a column (creates it if needed)',
        '  newbook("Name", {x: [...], y: [...]}) → new workbook', '  plotxy(x, y, "line"|"scatter"|…)      → new workbook + graph', '  range(a, b, n)                        → n evenly spaced values',
        '  stats(array)                          → n, mean, sd, min, max', '  books(), graphs(), cols()             → list objects', '  Math functions work directly: sin(x), sqrt(2), PI …',
        '  Also available: App, PlotStats, PlotStatsX, PlotFit, PlotFitX, PlotSignalX, PlotAnalysis, PlotFormula.  ↑/↓ = history.'].join('\n'))
    };
    return api;
  }
  App.runScript = function (code, print) {
    print = print || ((...a) => console.log(...a));
    const api = scriptApi(print);
    const names = Object.keys(api).concat(['PlotStats', 'PlotStatsX', 'PlotFit', 'PlotFitX', 'PlotSignalX', 'PlotAnalysis', 'PlotFormula']);
    const vals = Object.values(api).concat([window.PlotStats, window.PlotStatsX, window.PlotFit, window.PlotFitX, window.PlotSignalX, window.PlotAnalysis, window.PlotFormula]);
    const src = String(code).trim();
    let fn;
    try { fn = new Function(...names, 'with (Math) { return (' + src + '\n); }'); }                 // eslint-disable-line no-new-func
    catch (e) { fn = new Function(...names, 'with (Math) { ' + src + '\n }'); }                      // eslint-disable-line no-new-func
    return fn(...vals);
  };
  const show = (v) => {
    if (v === undefined) return '';
    if (typeof v === 'number') return String(+v.toPrecision(12));
    if (Array.isArray(v) || ArrayBuffer.isView(v)) { const a = Array.from(v); return '[' + a.slice(0, 20).map((x) => (typeof x === 'number' ? +x.toPrecision(8) : JSON.stringify(x))).join(', ') + (a.length > 20 ? `, … (${a.length} values)` : '') + ']'; }
    if (typeof v === 'object' && v) { try { return JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toPrecision(8) : x), 1).slice(0, 2000); } catch (e) { return String(v); } }
    return String(v);
  };
  App.commandWindow = function () {
    const p = panel('pl-cmd', 'Command Window', 560, 300), body = p.querySelector('.pl-body');
    if (!body.querySelector('.cw-out')) {
      body.innerHTML = '<pre class="cw-out" style="flex:1;margin:0;padding:6px;overflow:auto;font:12px Consolas,monospace;background:#fbfbfb;white-space:pre-wrap"></pre>' +
        '<div style="display:flex;border-top:1px solid #ccc"><span style="padding:4px 6px;font:12px Consolas,monospace;color:#2f6fd6">&gt;&gt;</span><input class="cw-in" style="flex:1;border:0;font:12px Consolas,monospace;outline:none" placeholder="Type a command, e.g. x = range(0, 10, 50); plotxy(x, x.map(sin))  —  help() for help"></div>';
      const out = body.querySelector('.cw-out'), inp = body.querySelector('.cw-in');
      const write = (t, color) => { const s = document.createElement('span'); if (color) s.style.color = color; s.textContent = t + '\n'; out.appendChild(s); out.scrollTop = out.scrollHeight; };
      App.cmdWrite = write;
      let hi = 0;
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') { if (hi > 0) inp.value = history[--hi]; e.preventDefault(); return; }
        if (e.key === 'ArrowDown') { if (hi < history.length - 1) inp.value = history[++hi]; else { hi = history.length; inp.value = ''; } e.preventDefault(); return; }
        if (e.key !== 'Enter') return;
        const code = inp.value; if (!code.trim()) return;
        history.push(code); hi = history.length; inp.value = '';
        write('>> ' + code, '#2f6fd6');
        try { const r = App.runScript(code, (...a) => write(a.map((x) => (typeof x === 'string' ? x : show(x))).join(' '))); const s = show(r); if (s) write(s); }
        catch (err) { write('Error: ' + err.message, '#c00'); }
      });
      write('PlotLab Command Window — type help() for the list of commands.', '#666');
    }
    setTimeout(() => { const i = body.querySelector('.cw-in'); if (i) i.focus(); });
    return p;
  };
  App.cmdExec = function (code) { App.commandWindow(); const inp = document.querySelector('#pl-cmd .cw-in'); inp.value = code; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); return document.querySelector('#pl-cmd .cw-out').textContent; };

  /* ====================================================================== */
  /* Batch plotting                                                          */
  /* ====================================================================== */
  App.batchPlot = function (gr, books, o) {
    o = o || {};
    const src = App.state.books.find((b) => b.columns.some((c) => gr.series.some((s) => s.y === c.id)));
    if (!src) throw new Error('The template graph has no worksheet data');
    const made = [];
    books.forEach((b) => {
      if (b === src) return;
      const map = {}; src.columns.forEach((c, i) => { if (b.columns[i]) map[c.id] = b.columns[i].id; });
      let json = JSON.stringify({ series: gr.series, g: gr.g });
      Object.keys(map).forEach((id) => { json = json.split('"' + id + '"').join('"' + map[id] + '"'); });
      const o2 = JSON.parse(json);
      const ng = App.makeGraph(App.nextName(o.prefix || 'Batch'));
      ng.g = o2.g; ng.series = o2.series.map((s) => Object.assign(s, { id: App.newId('s') }));
      ng.series.forEach((s) => { if (s.fitOf) s.fitOf = null; });
      ng.series = ng.series.filter((s) => App.colById(s.y));
      if (!ng.series.length) return;
      if (o.titleFromBook) ng.g.title = b.name;
      App.state.graphs.push(ng); made.push(ng);
    });
    App.changed('items');
    made.forEach((ng) => { App.changed('graph', ng.id); App.Win.open(ng.id); });
    if (o.arrange && App.Win.tile) App.Win.tile('v');
    return made;
  };
  App.batchPlotDialog = function () {
    const gr = App.activeGraph() || App.state.graphs[0]; if (!gr) throw new Error('Make a graph to use as the template first');
    const books = App.state.books.filter((b) => !b.matrix);
    App.dialog({ title: 'Batch Plotting', html: fld('Template graph', `<select id="bpG">${App.state.graphs.map((g) => `<option value="${g.id}"${g === gr ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`) +
      '<fieldset><legend>Repeat for these workbooks (same column positions)</legend>' + books.map((b) => `<label class="chk"><input type="checkbox" class="bp-b" value="${b.id}"> ${esc(b.name)}</label>`).join('') + '</fieldset>' +
      `<label class="chk"><input type="checkbox" id="bpT" checked> Graph title = workbook name</label>`,
    buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
    onButton(v, d) {
      if (v !== 'ok') return;
      const g = App.graph(d.querySelector('#bpG').value), sel = [...d.querySelectorAll('.bp-b:checked')].map((x) => App.book(x.value));
      if (!sel.length) { App.toast('Tick at least one workbook', true); return false; }
      const made = App.batchPlot(g, sel, { titleFromBook: d.querySelector('#bpT').checked });
      App.status(`Batch plotting: ${made.length} graph(s) created`);
    } });
  };

  /* ====================================================================== */
  /* Slide show                                                              */
  /* ====================================================================== */
  App.slideShow = async function () {
    const list = App.state.graphs.slice(); if (!list.length) throw new Error('There are no graphs');
    const imgs = [];
    for (const gr of list) { if (!document.getElementById('plot-' + gr.id)) App.Win.open(gr.id); await new Promise((r) => setTimeout(r, 50)); try { imgs.push({ name: gr.name, src: await App.graphImage(gr.id) }); } catch (e) { /* skip */ } }
    const ov = document.createElement('div'); ov.id = 'pl-slides';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9500;background:#111;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ddd;font:13px Arial';
    ov.innerHTML = '<img style="max-width:94vw;max-height:86vh;background:#fff;box-shadow:0 0 20px #000"><div class="sl-cap" style="margin-top:10px"></div><div style="position:absolute;bottom:8px;color:#888">← → or click: next / previous · Esc: exit</div>';
    document.body.appendChild(ov);
    let i = 0;
    const go = (k) => { i = (k + imgs.length) % imgs.length; ov.querySelector('img').src = imgs[i].src; ov.querySelector('.sl-cap').textContent = `${imgs[i].name}  (${i + 1} / ${imgs.length})`; };
    const key = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') go(i + 1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(i - 1); };
    const close = () => { document.removeEventListener('keydown', key, true); ov.remove(); };
    document.addEventListener('keydown', key, true);
    ov.addEventListener('click', (e) => go(e.clientX < window.innerWidth / 3 ? i - 1 : i + 1));
    go(0);
    if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
    return imgs.length;
  };

  /* ====================================================================== */
  /* Axis break (one per graph, X or Y, first layer)                         */
  /* ====================================================================== */
  const CART = new Set(['scatter', 'scattergl', 'bar', 'box', 'violin', 'histogram', 'heatmap', 'contour', 'histogram2d', 'histogram2dcontour', 'candlestick', 'ohlc', 'waterfall']);
  App.layoutHooks.push((layout, gr, traces) => {
    const br = gr.g.axisBreak; if (!br || !br.axis || (gr.g.layers || []).length) return;
    const A = br.axis, lo = +br.from, hi = +br.to; if (!fin(lo) || !fin(hi) || hi <= lo) return;
    const key = A === 'x' ? 'xaxis' : 'yaxis', ax = layout[key]; if (!ax) return;
    const on = traces.filter((t) => CART.has(t.type || 'scatter') && (t[key.slice(0, 1) + 'axis'] || A) === A);
    const vals = on.flatMap((t) => Array.from(t[A] || []).filter((v) => typeof v === 'number' && fin(v)));
    if (!vals.length) return;
    const userMin = gr.g[A + 'Min'], userMax = gr.g[A + 'Max'];
    let mn = userMin !== '' && userMin != null && fin(+userMin) ? +userMin : Math.min(...vals), mx = userMax !== '' && userMax != null && fin(+userMax) ? +userMax : Math.max(...vals);
    const pad = (mx - mn) * 0.03; if (!(userMin !== '' && userMin != null)) mn -= pad; if (!(userMax !== '' && userMax != null)) mx += pad;
    const [d0, d1] = ax.domain || [0, 1], pos = Math.min(0.9, Math.max(0.1, +(br.pos ?? 0.5))), gap = +(br.gap ?? 0.025);
    const cut = d0 + (d1 - d0) * pos;
    const other = JSON.parse(JSON.stringify(ax));
    Object.assign(ax, { domain: [d0, cut - gap / 2], range: [mn, lo], autorange: false });
    Object.assign(other, { domain: [cut + gap / 2, d1], range: [hi, mx], autorange: false, title: { text: '' }, anchor: A === 'x' ? 'y' : 'x', overlaying: undefined, matches: undefined, scaleanchor: undefined });
    if (A === 'x') { layout.xaxis99 = other; } else { layout.yaxis99 = other; }
    if (ax.title && ax.title.text) {                         // centre the axis title over both segments
      layout.annotations = layout.annotations || [];
      const od0 = ((layout[A === 'x' ? 'yaxis' : 'xaxis'] || {}).domain || [0, 1])[0];
      layout.annotations.push(A === 'x'
        ? { xref: 'paper', yref: 'paper', x: (d0 + d1) / 2, y: od0, yanchor: 'top', yshift: -28, showarrow: false, text: ax.title.text, font: ax.title.font }
        : { xref: 'paper', yref: 'paper', x: od0, y: (d0 + d1) / 2, xanchor: 'right', xshift: -42, textangle: -90, showarrow: false, text: ax.title.text, font: ax.title.font });
      ax.title = { text: '' };
    }
    const otherKey = A === 'x' ? 'yaxis' : 'xaxis';
    if (layout[otherKey]) layout[otherKey].mirror = false;
    on.forEach((t) => traces.push(Object.assign({}, t, { [A + 'axis']: A + '99', showlegend: false })));
    // frame pieces and break marks in paper coordinates
    const od = (layout[otherKey] && layout[otherKey].domain) || [0, 1], col = ax.linecolor || '#000', w = ax.linewidth || 1;
    layout.shapes = layout.shapes || [];
    const line = (x0, y0, x1, y1) => layout.shapes.push({ type: 'line', xref: 'paper', yref: 'paper', x0, y0, x1, y1, line: { color: col, width: w } });
    const s = 0.012;
    if (A === 'x') {
      [cut - gap / 2, cut + gap / 2].forEach((x) => { line(x - s, od[0] - s * 1.5, x + s, od[0] + s * 1.5); if (gr.g.frame) line(x - s, od[1] - s * 1.5, x + s, od[1] + s * 1.5); });
      if (gr.g.frame) line(d1, od[0], d1, od[1]);
    } else {
      [cut - gap / 2, cut + gap / 2].forEach((y) => { line(od[0] - s * 1.5, y - s, od[0] + s * 1.5, y + s); if (gr.g.frame) line(od[1] - s * 1.5, y - s, od[1] + s * 1.5, y + s); });
      if (gr.g.frame) line(od[0], d1, od[1], d1);
    }
  });
  App.axisBreakDialog = function () {
    const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first');
    if ((gr.g.layers || []).length) throw new Error('Axis breaks work on single-layer graphs');
    const br = gr.g.axisBreak || {};
    App.dialog({ title: 'Axis Break — ' + gr.name, html: fld('Break on', `<select id="abA">${opts([['', 'No break'], ['x', 'X axis'], ['y', 'Y axis']], br.axis || 'x')}</select>`) +
      fld('Break from', `<input id="abF" type="number" step="any" value="${esc(br.from ?? '')}">`) + fld('Break to', `<input id="abT" type="number" step="any" value="${esc(br.to ?? '')}">`) +
      fld('Break position (% of axis length)', `<input id="abP" type="number" min="10" max="90" value="${Math.round((br.pos ?? 0.5) * 100)}">`) + fld('Gap (% of page)', `<input id="abG" type="number" min="0.5" max="10" step="0.5" value="${(br.gap ?? 0.025) * 100}">`) +
      '<p class="hint">The axis is drawn in two segments: from the start to "Break from", then from "Break to" to the end. Data between the two values is hidden.</p>',
    buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
    onButton(v, d) {
      if (v !== 'ok') return;
      const q = (id) => d.querySelector('#' + id);
      if (!q('abA').value) { delete gr.g.axisBreak; App.changed('graph', gr.id); return; }
      const f = +q('abF').value, t = +q('abT').value;
      if (!(fin(f) && fin(t) && t > f)) { App.toast('"Break to" must be larger than "Break from"', true); return false; }
      gr.g.axisBreak = { axis: q('abA').value, from: f, to: t, pos: +q('abP').value / 100, gap: +q('abG').value / 100 };
      App.changed('graph', gr.id);
    } });
  };

  /* ---------- menu ---------- */
  const prev = App.extraMenus;
  App.extraMenus = function (a) {
    const base = (prev ? prev(a) : []).filter((m) => m.label !== 'Theme');
    const graph = a && a.kind === 'graph';
    return base.concat([{ label: 'Tools', items: [
      { label: 'Options…', cmd: () => App.optionsDialog() }, { label: 'Dark Interface', checked: () => document.body.classList.contains('dark-ui'), cmd: () => App.setDarkUI && App.setDarkUI() }, '-',
      { label: 'Command Window', key: 'Alt+3', cmd: () => App.commandWindow() }, { label: 'Notes', cmd: () => App.notesWindow() }, '-',
      { label: 'Batch Plotting…', cmd: () => App.batchPlotDialog() }, { label: 'Slide Show of Graphs', cmd: () => App.slideShow().catch((e) => App.toast(e.message, true)) },
      { label: 'Export All Graphs as PDF…', cmd: () => App.exportPDF && App.exportPDF(true).catch((e) => App.toast(e.message, true)) }]
      .concat(graph ? ['-', { label: 'Axis Break…', cmd: () => App.axisBreakDialog() }] : []) }]);
  };
  document.addEventListener('keydown', (e) => { if (e.altKey && e.key === '3') { e.preventDefault(); App.commandWindow(); } });
})();
