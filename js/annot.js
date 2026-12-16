/* PlotLab — Origin-style Insert menu and publishing tools (owner: Claude)
   Significance brackets (*, **, ***, n.s., p-value), date/time and project stamps, images (also as layer background),
   table objects from a worksheet selection, rug plots, copy/paste format between graphs, PDF export (one graph or a
   multi-page PDF of all graphs via the browser's print-to-PDF), dark interface theme. */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const axN = (k) => (k ? String(k * 10) : '');
  const act = () => { const gr = App.activeGraph(); if (!gr) throw new Error('Activate a graph first'); return gr; };
  const dlg = (title, html, onOk, onOpen) => App.dialog({ title, html, onOpen, buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
    onButton(v, d) { if (v !== 'ok') return; try { return onOk((id) => d.querySelector('#' + id), d); } catch (e) { App.toast(e.message, true); return false; } } });
  const num = (v) => { const n = App.toNum(v); return Number.isFinite(n) ? n : v; };
  const stars = (p) => (p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'n.s.');
  App.pStars = stars;

  /* ---------- rendering ---------- */
  App.layoutHooks.push((layout, gr, traces) => {
    const g = gr.g;
    layout.shapes = layout.shapes || []; layout.annotations = layout.annotations || []; layout.images = layout.images || [];
    (g.brackets || []).forEach((b) => {
      const k = b.layer || 0, xr = 'x' + axN(k), yr = 'y' + axN(k), h = +b.tip || 0;
      const x1 = num(b.x1), x2 = num(b.x2), y = +b.y;
      const yDown = y - h, line = { color: b.color || '#000', width: +b.width || 1.2 };
      layout.shapes.push({ type: 'line', xref: xr, yref: yr, x0: x1, x1: x2, y0: y, y1: y, line, _bracketId: b.id });
      if (h) {
        layout.shapes.push({ type: 'line', xref: xr, yref: yr, x0: x1, x1, y0: yDown, y1: y, line, _bracketId: b.id });
        layout.shapes.push({ type: 'line', xref: xr, yref: yr, x0: x2, x1: x2, y0: yDown, y1: y, line, _bracketId: b.id });
      }
      const mid = typeof x1 === 'number' && typeof x2 === 'number' ? (x1 + x2) / 2 : x1;   // category positions are 0, 1, 2 …
      layout.annotations.push({ xref: xr, yref: yr, x: mid, y, yanchor: 'bottom', showarrow: false, text: esc(b.label),
        font: { size: +b.size || g.fontSize, color: b.color || '#000', family: g.font }, _bracketId: b.id });
    });
    (g.stamps || []).forEach((s) => layout.annotations.push({ xref: 'paper', yref: 'paper', x: +s.x, y: +s.y, xanchor: s.anchor || 'right', yanchor: 'bottom', showarrow: false,
      text: esc(stampText(s)), font: { size: +s.size || 10, color: s.color || '#555', family: g.font }, _stampId: s.id }));
    (g.tables || []).forEach((t) => layout.annotations.push({ xref: 'paper', yref: 'paper', x: +t.x, y: +t.y, xanchor: 'left', yanchor: 'top', showarrow: false, align: 'left',
      text: t.html, font: { size: +t.size || 11, family: 'Courier New, monospace', color: '#000' }, bgcolor: 'rgba(255,255,255,0.95)', bordercolor: '#333', borderwidth: 1, borderpad: 4, _tableId: t.id }));
    (g.images || []).forEach((im) => {
      const k = im.layer || 0, dom = App.layerDomain(gr, k);
      layout.images.push(im.background
        ? { source: im.src, xref: 'paper', yref: 'paper', x: dom.x[0], y: dom.y[1], sizex: dom.x[1] - dom.x[0], sizey: dom.y[1] - dom.y[0], xanchor: 'left', yanchor: 'top', sizing: im.sizing || 'stretch', layer: 'below', opacity: +im.opacity || 1 }
        : { source: im.src, xref: 'paper', yref: 'paper', x: +im.x, y: +im.y, sizex: +im.w, sizey: +im.h, xanchor: 'left', yanchor: 'top', sizing: 'contain', layer: 'above', opacity: +im.opacity || 1 });
    });
    if (g.rug && (g.rug.x || g.rug.y)) {
      let n = 0;
      gr.series.forEach((s) => {
        if (s.fitOf || s.showRug === false) return;
        const d = App.seriesData(s, gr); if (!d || d.categorical) return;
        const k = s.layer || 0, col = s.color || '#000', len = +(g.rug.len ?? 0.03);
        if (g.rug.x) d.x.forEach((x) => { if (n++ < 4000 && Number.isFinite(x)) layout.shapes.push({ type: 'line', xref: 'x' + axN(k), yref: 'y' + axN(k) + ' domain', x0: x, x1: x, y0: 0, y1: len, line: { color: col, width: 1 }, layer: 'above' }); });
        if (g.rug.y) d.y.forEach((y) => { if (n++ < 4000 && Number.isFinite(y)) layout.shapes.push({ type: 'line', xref: 'x' + axN(k) + ' domain', yref: (!k && s.yaxis && s.yaxis !== 'y' ? s.yaxis : 'y' + axN(k)), x0: 0, x1: len, y0: y, y1: y, line: { color: col, width: 1 }, layer: 'above' }); });
      });
    }
  });
  function stampText(s) {
    if (s.kind === 'path') return (App.state.name || 'UNTITLED') + ' / ' + (s.graphName || '');
    const now = s.fixed ? new Date(s.fixed) : new Date();
    const p2 = (x) => String(x).padStart(2, '0');
    return `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}` + (s.time !== false ? ` ${p2(now.getHours())}:${p2(now.getMinutes())}` : '');
  }

  /* ---------- Insert commands ---------- */
  App.bracketDialog = function () {
    const gr = act(), k = gr.activeLayer || 0, el = document.getElementById('plot-' + gr.id);
    const fl = el && el._fullLayout, xa = fl && fl['xaxis' + axN(k)], ya = fl && fl['yaxis' + axN(k)];
    const cats = xa && xa.type === 'category' ? (xa._categories || []) : null;
    const xin = (id, v) => (cats && cats.length ? `<select id="${id}">${cats.map((c, i) => `<option${i === v ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>` : `<input id="${id}" type="number" step="any" value="${v}">`);
    const r = xa ? xa.range : [0, 1], yr = ya ? ya.range : [0, 1];
    const xdef = (f) => +(r[0] + (r[1] - r[0]) * f).toPrecision(4);
    dlg('Insert Significance Bracket', fld('From X', xin('brX1', cats ? 0 : xdef(0.3))) + fld('To X', xin('brX2', cats ? Math.min(1, (cats.length || 1) - 1) : xdef(0.6))) +
      fld('Height (Y)', `<input id="brY" type="number" step="any" value="${+(yr[0] + (yr[1] - yr[0]) * 0.9).toPrecision(4)}">`) +
      fld('Tip length (Y units)', `<input id="brTip" type="number" step="any" value="${+((yr[1] - yr[0]) * 0.03).toPrecision(3)}">`) +
      fld('Label', '<select id="brKind"><option value="*">*</option><option value="**">**</option><option value="***">***</option><option value="n.s.">n.s.</option><option value="p">from a p-value…</option><option value="text">custom text…</option></select>') +
      fld('p-value / text', '<input id="brTxt" placeholder="e.g. 0.003 or any text">') + fld('Show p as', '<select id="brPfmt"><option value="stars">Stars</option><option value="value">p = value</option><option value="both">Stars and value</option></select>') +
      fld('Color', '<input id="brColor" type="color" value="#000000">') + fld('Line width', '<input id="brW" type="number" min="0.5" step="0.5" value="1.2">') + fld('Label size', `<input id="brSize" type="number" min="6" value="${gr.g.fontSize}">`),
    (q) => {
      let label = q('brKind').value;
      if (label === 'p') { const p = +q('brTxt').value; if (!(p >= 0 && p <= 1)) throw new Error('Enter a p-value between 0 and 1'); const f = q('brPfmt').value; const pv = 'p = ' + (p < 0.001 ? '< 0.001' : +p.toPrecision(3)); label = f === 'stars' ? stars(p) : f === 'value' ? pv : stars(p) + ' (' + pv + ')'; }
      else if (label === 'text') label = q('brTxt').value;
      const b = { id: App.newId('br'), layer: k, x1: q('brX1').value, x2: q('brX2').value, y: +q('brY').value, tip: +q('brTip').value, label, color: q('brColor').value, width: +q('brW').value, size: +q('brSize').value };
      if (cats) { const i1 = cats.indexOf(b.x1), i2 = cats.indexOf(b.x2); b.x1 = i1; b.x2 = i2; }               // category positions are 0, 1, 2 …
      gr.g.brackets = (gr.g.brackets || []).concat([b]); App.changed('graph', gr.id);
    });
  };
  App.addBracket = function (gr, o) { const b = Object.assign({ id: App.newId('br'), layer: 0, tip: 0, label: '*' }, o); gr.g.brackets = (gr.g.brackets || []).concat([b]); App.changed('graph', gr.id); return b; };
  App.insertStamp = function (kind) {
    const gr = act();
    const s = { id: App.newId('st'), kind, x: kind === 'path' ? 0 : 1, y: 0, anchor: kind === 'path' ? 'left' : 'right', graphName: gr.name, fixed: kind === 'date' ? Date.now() : null };
    gr.g.stamps = (gr.g.stamps || []).concat([s]); App.changed('graph', gr.id);
    App.status(kind === 'path' ? 'Project path stamp added' : 'Date/time stamp added');
  };
  App.insertImageDialog = function (background) {
    const gr = act();
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => App.insertImage(gr, rd.result, background); rd.readAsDataURL(f); };
    inp.click();
  };
  App.insertImage = function (gr, src, background) {
    const im = { id: App.newId('im'), src, layer: gr.activeLayer || 0, background: !!background, x: 0.65, y: 0.95, w: 0.3, h: 0.3, opacity: 1 };
    gr.g.images = (gr.g.images || []).filter((o) => !(background && o.background && (o.layer || 0) === im.layer)).concat([im]);
    App.changed('graph', gr.id); return im;
  };
  App.removeImages = function () { const gr = act(); gr.g.images = []; App.changed('graph', gr.id); };
  App.insertTableDialog = function () {
    const gr = act();
    const src = gr.series[0] && App.state.books.find((b) => b.columns.some((c) => c.id === gr.series[0].y));
    const books = App.state.books.filter((b) => !b.matrix).sort((a, b) => (b === src) - (a === src));
    dlg('Insert Table', fld('From workbook', `<select id="tbB">${books.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}<option value="">(type the table below)</option></select>`) +
      fld('Rows (max)', '<input id="tbN" type="number" min="1" value="8">') + fld('Or text (columns separated by tabs or commas)', '<textarea id="tbT" rows="4" style="width:100%" placeholder="Name, Value&#10;a, 1.2"></textarea>') +
      fld('Font size', '<input id="tbS" type="number" min="6" value="11">'),
    (q) => {
      let rows;
      if (q('tbT').value.trim()) rows = q('tbT').value.trim().split(/\n/).map((l) => l.split(/\t|,/).map((x) => x.trim()));
      else {
        const b = App.book(q('tbB').value); if (!b) throw new Error('Choose a workbook or type the table');
        const ctl = App.grids[b.id], sel = ctl ? ctl.selection() : { cols: [] };
        const cols = sel.cols.length ? sel.cols.map((id) => App.colById(id)).filter(Boolean) : b.columns;
        const n = Math.min(+q('tbN').value || 8, App.lastFilled(b) + 1), r0 = sel.rows ? sel.rows[0] : 0;
        rows = [cols.map((c) => c.longName || c.name || '')].concat([...Array(n).keys()].map((i) => cols.map((c) => String(c.cells[r0 + i] ?? ''))));
      }
      gr.g.tables = (gr.g.tables || []).concat([{ id: App.newId('tb'), x: 0.02, y: 0.98, size: +q('tbS').value || 11, html: tableHtml(rows) }]);
      App.changed('graph', gr.id);
    });
  };
  function tableHtml(rows) {
    const w = rows[0].map((_, j) => Math.max(...rows.map((r) => String(r[j] ?? '').length)));
    const line = (r) => r.map((c, j) => esc(String(c ?? '')).padEnd(w[j] + (esc(String(c ?? '')).length - String(c ?? '').length))).join(' │ ');
    return ['<b>' + line(rows[0]) + '</b>', w.map((n) => '─'.repeat(n)).join('─┼─')].concat(rows.slice(1).map(line)).join('<br>').replace(/ /g, '&nbsp;');
  }
  App.tableHtml = tableHtml;
  App.toggleRug = function (axis) {
    const gr = act(); gr.g.rug = Object.assign({ x: false, y: false }, gr.g.rug || {}); gr.g.rug[axis] = !gr.g.rug[axis]; App.changed('graph', gr.id);
  };
  App.removeInserted = function () { const gr = act(); ['brackets', 'stamps', 'tables', 'images'].forEach((k) => { gr.g[k] = []; }); gr.g.rug = null; App.changed('graph', gr.id); };

  /* drag stamps / tables / brackets' labels: keep their new positions */
  App.layoutHooks.push((layout, gr) => setTimeout(() => {
    const el = document.getElementById('plot-' + gr.id); if (!el || el._annSync || !el.on) return;
    el._annSync = true;
    el.on('plotly_relayout', (ev) => {
      const g2 = App.graph(gr.id); if (!g2) return; let ch = false;
      Object.keys(ev).forEach((key) => {
        const m = key.match(/^annotations\[(\d+)\]\.(x|y)$/); if (!m) return;
        const a = el.layout.annotations[+m[1]]; if (!a) return;
        const o = a._stampId ? (g2.g.stamps || []).find((s) => s.id === a._stampId) : a._tableId ? (g2.g.tables || []).find((t) => t.id === a._tableId) : null;
        if (o) { o[m[2]] = ev[key]; ch = true; }
      });
      if (ch) setTimeout(() => App.changed('graph', gr.id));
    });
  }));

  /* ---------- copy / paste format ---------- */
  const NOT_FORMAT = new Set(['title', 'xLabel', 'yLabel', 'y2Label', 'zLabel', 'notes', 'gadgets', 'brackets', 'stamps', 'tables', 'images', 'shapes', 'arrows', 'refLines', 'layers', 'activeLayer',
    'xMin', 'xMax', 'yMin', 'yMax', 'y2Min', 'y2Max', 'zMin', 'zMax', 'camera', 'legendTitle']);
  const SERIES_DATA = new Set(['id', 'x', 'y', 'z', 'yerr', 'xerr', 'name', 'matBook', 'matrix', 'rows', 'layer', 'yaxis', 'fitOf', 'levels', 'dims', 'valueCol', 'y2', 'x2', 'labelCol', 'sizeCol', 'colorCol', 'angleCol', 'magCol', 'ohlc', 'type']);
  App.copyFormat = function () {
    const gr = act();
    App.formatClipboard = { g: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(gr.g).filter(([k]) => !NOT_FORMAT.has(k))))),
      series: gr.series.map((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !SERIES_DATA.has(k)))) };
    App.status('Format copied from ' + gr.name + ' — use Paste Format on another graph');
  };
  App.pasteFormat = function (what) {
    const gr = act(), c = App.formatClipboard; if (!c) throw new Error('Copy a format first (Copy Format)');
    if (what !== 'plots') Object.assign(gr.g, JSON.parse(JSON.stringify(c.g)));
    if (what !== 'page') gr.series.forEach((s, i) => { const src = c.series[i % c.series.length]; if (src) Object.assign(s, JSON.parse(JSON.stringify(src))); });
    App.changed('graph', gr.id); App.status('Format pasted into ' + gr.name);
  };

  /* ---------- PDF export through the print dialog ---------- */
  App.exportPDF = async function (all) {
    const list = all ? App.state.graphs : [act()];
    if (!list.length) throw new Error('There are no graphs');
    const imgs = [];
    for (const gr of list) {
      if (!document.getElementById('plot-' + gr.id)) App.Win.open(gr.id);
      await new Promise((r) => setTimeout(r, 60));
      const el = document.getElementById('plot-' + gr.id);
      const url = await Plotly.toImage(el, { format: 'svg', width: +gr.g.pageW || el.clientWidth, height: +gr.g.pageH || el.clientHeight });
      imgs.push({ name: gr.name, url, w: +gr.g.pageW || el.clientWidth, h: +gr.g.pageH || el.clientHeight });
    }
    const landscape = imgs.every((i) => i.w >= i.h);
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(App.state.name || 'PlotLab')} — graphs</title><style>
      @page { size: ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; } body { margin: 0; font: 10px Arial; }
      .pg { page-break-after: always; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 95vh; } .pg:last-child { page-break-after: auto; }
      img { max-width: 100%; max-height: 90vh; } .cap { color: #666; margin-top: 4px; } @media screen { .pg { border-bottom: 1px dashed #aaa; } }
      </style></head><body>${imgs.map((i) => `<div class="pg"><img src="${i.url}"><div class="cap">${esc(i.name)}</div></div>`).join('')}
      <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`;
    const w = window.open('', '_blank');
    if (!w) throw new Error('Allow pop-ups for this page to export PDF');
    w.document.open(); w.document.write(html); w.document.close();
    App.status(`PDF: choose "Save as PDF" in the print dialog (${imgs.length} page${imgs.length > 1 ? 's' : ''})`);
    return imgs.length;
  };

  /* ---------- dark interface theme ---------- */
  App.setDarkUI = function (on) {
    document.body.classList.toggle('dark-ui', on ?? !document.body.classList.contains('dark-ui'));
    try { localStorage.setItem('plotlab.darkUI', document.body.classList.contains('dark-ui') ? '1' : ''); } catch (e) { /* private mode */ }
  };
  try { if (localStorage.getItem('plotlab.darkUI')) document.body.classList.add('dark-ui'); } catch (e) { /* ignore */ }

  /* ---------- menus ---------- */
  const prev = App.extraMenus;
  App.extraMenus = function (a) {
    const base = prev ? prev(a) : [];
    const view = { label: 'Theme', items: [{ label: 'Dark Interface', checked: () => document.body.classList.contains('dark-ui'), cmd: () => App.setDarkUI() },
      { label: 'Export All Graphs as PDF…', cmd: () => App.exportPDF(true).catch((e) => App.toast(e.message, true)) }] };
    if (!a || a.kind !== 'graph') return base.concat([view]);
    return base.concat([{ label: 'Insert', items: [
      { label: 'Significance Bracket (*, **, p)…', cmd: () => App.bracketDialog() }, '-',
      { label: 'Date & Time Stamp', cmd: () => App.insertStamp('date') }, { label: 'Project Path Stamp', cmd: () => App.insertStamp('path') }, '-',
      { label: 'Image from File…', cmd: () => App.insertImageDialog(false) }, { label: 'Image as Layer Background…', cmd: () => App.insertImageDialog(true) }, { label: 'Remove Images', cmd: () => App.removeImages() }, '-',
      { label: 'Table…', cmd: () => App.insertTableDialog() }, '-',
      { label: 'Rug Plot on X', checked: () => !!(App.activeGraph() && (App.activeGraph().g.rug || {}).x), cmd: () => App.toggleRug('x') },
      { label: 'Rug Plot on Y', checked: () => !!(App.activeGraph() && (App.activeGraph().g.rug || {}).y), cmd: () => App.toggleRug('y') }, '-',
      { label: 'Copy Format', cmd: () => App.copyFormat() }, { label: 'Paste Format (all)', cmd: () => App.pasteFormat('all') },
      { label: 'Paste Format (page & axes only)', cmd: () => App.pasteFormat('page') }, { label: 'Paste Format (plots only)', cmd: () => App.pasteFormat('plots') }, '-',
      { label: 'Export Graph as PDF…', cmd: () => App.exportPDF(false).catch((e) => App.toast(e.message, true)) },
      { label: 'Remove All Inserted Objects', cmd: () => App.removeInserted() }] }, view]);
  };
})();
