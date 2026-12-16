/* PlotLab — layers & multi-panel graphs, drawing objects, reference lines, graph templates (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(s);
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const DASHES = [['solid', 'Solid'], ['dash', 'Dash'], ['dot', 'Dot'], ['dashdot', 'Dash Dot'], ['longdash', 'Long Dash']];

  /* ====================================================================== */
  /* Layers                                                                  */
  /* ====================================================================== */
  const Layers = {
    count: (gr) => 1 + (gr.g.layers || []).length,
    active: (gr) => Math.min(gr.activeLayer || 0, Layers.count(gr) - 1),
    setActive(gr, k) { gr.activeLayer = k; badges(gr.id); App.emit('objects'); App.status(`Active layer: Layer${k + 1}`); },
    add(gr, domain, opt) {
      gr.g.layers = gr.g.layers || [];
      const ax = App.newLayerAx();
      if (opt && opt.ax) Object.assign(ax, opt.ax);
      gr.g.layers.push({ id: App.newId('L'), domain, ax, linkX: !!(opt && opt.linkX) });
      return gr.g.layers.length;            // index of the new layer
    },
    addInset(gr) {
      const k = Layers.add(gr, { x: [0.58, 0.95], y: [0.55, 0.93] });
      gr.activeLayer = k;
      App.changed('graph', gr.id); App.emit('objects');
      App.status(`Inset Layer${k + 1} added — use Graph ▸ Add Plot to Layer to fill it`);
    },
    /** Arrange layers in a rows × cols grid (creates layers if needed). */
    arrange(gr, rows, cols, o) {
      o = Object.assign({ gapX: 0.1, gapY: 0.12, linkX: false }, o || {});
      const n = rows * cols;
      while (Layers.count(gr) < n) Layers.add(gr, { x: [0, 1], y: [0, 1] });
      const w = (1 - o.gapX * (cols - 1)) / cols, h = (1 - o.gapY * (rows - 1)) / rows;
      for (let k = 0; k < n; k++) {
        const r = Math.floor(k / cols), c = k % cols;
        const dom = { x: [c * (w + o.gapX), c * (w + o.gapX) + w], y: [1 - r * (h + o.gapY) - h, 1 - r * (h + o.gapY)] };
        dom.x = dom.x.map((v) => +Math.min(1, Math.max(0, v)).toFixed(4)); dom.y = dom.y.map((v) => +Math.min(1, Math.max(0, v)).toFixed(4));
        if (k === 0) gr.g.domain = dom; else { gr.g.layers[k - 1].domain = dom; gr.g.layers[k - 1].linkX = o.linkX && cols === 1; }
        const tgt = App.layerAxTarget(gr, k);
        tgt.hideXTickLabels = !!(o.linkX && cols === 1 && r < rows - 1);
      }
      App.changed('graph', gr.id); App.emit('objects');
    },
    remove(gr, k) {
      if (k === 0) return App.toast('Layer1 cannot be deleted', true);
      gr.g.layers.splice(k - 1, 1);
      gr.series = gr.series.filter((s) => (s.layer || 0) !== k);
      gr.series.forEach((s) => { if ((s.layer || 0) > k) s.layer -= 1; });
      gr.activeLayer = 0;
      App.changed('graph', gr.id); App.emit('objects');
    }
  };
  App.Layers = Layers;

  App.arrangeDialog = function (gr) {
    const n = Layers.count(gr);
    App.dialog({
      title: 'Arrange Layers — ' + gr.name, width: 400,
      html: fld('Rows', `<input id="alR" type="number" min="1" max="6" value="${n > 2 ? Math.ceil(Math.sqrt(n)) : n}">`) + fld('Columns', `<input id="alC" type="number" min="1" max="6" value="${n > 2 ? Math.ceil(n / Math.ceil(Math.sqrt(n))) : 1}">`) +
            fld('Horizontal gap (%)', '<input id="alGX" type="number" min="0" max="40" value="10">') + fld('Vertical gap (%)', '<input id="alGY" type="number" min="0" max="40" value="12">') +
            '<label class="chk"><input type="checkbox" id="alLink"> Stack: share the X axis (one column)</label><div class="muted">Missing layers are created.</div>',
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (s) => d.querySelector(s);
        const link = q('#alLink').checked;
        Layers.arrange(gr, Math.max(1, +q('#alR').value || 1), link ? 1 : Math.max(1, +q('#alC').value || 1), { gapX: (+q('#alGX').value || 0) / 100, gapY: link ? 0.02 : (+q('#alGY').value || 0) / 100, linkX: link });
      }
    });
  };

  /** Layer number badges in the top-left of each graph page (click = make active, double-click = layer properties). */
  function badges(id) {
    const gr = App.graph(id);
    const el = document.getElementById('plot-' + id);
    const page = el && el.parentElement;
    if (!gr || !page) return;
    let box = page.querySelector('.layer-badges');
    if (!box) {
      box = document.createElement('div');
      box.className = 'layer-badges';
      page.appendChild(box);
      box.addEventListener('mousedown', (e) => e.stopPropagation(), true);
      box.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) Layers.setActive(App.graph(id), +b.dataset.k); });
      box.addEventListener('dblclick', (e) => { const b = e.target.closest('[data-k]'); if (b) { e.stopPropagation(); App.plotDetails(id, { node: 'layer', k: +b.dataset.k, tab: 'Scale' }); } });
    }
    const act = Layers.active(gr);
    box.innerHTML = [...Array(Layers.count(gr)).keys()].map((k) => `<span data-k="${k}" class="${k === act ? 'on' : ''}" title="Layer${k + 1} — click to make active, double-click for properties">${k + 1}</span>`).join('');
  }
  App.layerBadges = badges;
  App.on('graph', (id) => badges(id));
  App.on('windows', () => App.state.graphs.forEach((g) => badges(g.id)));

  /* ====================================================================== */
  /* Multi-panel / multi-axis plots from the worksheet selection             */
  /* ====================================================================== */
  App.plotMulti = function (kind, type) {
    type = type || 'linesymbol';
    const gr = App.plot(type, 'new');                // one layer with all selected Y — then redistribute
    const main = gr.series.slice();
    if (kind === 'multiy') {
      ['y', 'y2', 'y3', 'y4'].forEach((ax, i) => { if (main[i]) main[i].yaxis = ax; });
      if (main.length > 4) App.toast('Only the first 4 datasets get their own Y axis', true);
      gr.g.yLabel = main[0] ? App.colLabel(main[0].y) : '';
      gr.g.y2Label = main[1] ? App.colLabel(main[1].y) : '';
      gr.g.legendPos = 'topleft';
    } else {
      const shape = { stack: [main.length, 1], v2: [2, 1], h2: [1, 2], grid4: [2, 2], grid6: [3, 2], grid9: [3, 3] }[kind] || [main.length, 1];
      const [rows, cols] = shape;
      const n = Math.min(main.length, rows * cols);
      Layers.arrange(gr, rows, cols, kind === 'stack' ? { linkX: true, gapY: 0.02 } : {});
      main.forEach((s, i) => {
        s.layer = i < n ? i : n - 1;
        s.color = '#000000';
        const t = App.layerAxTarget(gr, s.layer);
        t.yLabel = App.colLabel(s.y);
        t.xLabel = s.x ? App.colLabel(s.x) : 'Row Number';
        if (kind === 'stack' && s.layer < n - 1) t.xLabel = '';
      });
      gr.g.legend = false;
    }
    App.changed('graph', gr.id);
    App.emit('objects');
    return gr;
  };

  /* ====================================================================== */
  /* Reference lines and drawn objects                                       */
  /* ====================================================================== */
  App.refLineDialog = function (gid, axis) {
    const gr = App.graph(gid);
    if (!gr) return App.toast('Activate a graph first', true);
    App.dialog({
      title: 'Add Reference Line', width: 400,
      html: fld('Direction', `<select id="rlAx">${opts([['x', 'Vertical (at X =)'], ['y', 'Horizontal (at Y =)']], axis || 'y')}</select>`) + fld('Value', '<input id="rlV" value="0">') +
            fld('Label', '<input id="rlL" placeholder="(none)">') + fld('Color', '<input id="rlC" type="color" value="#e41a1c">') +
            fld('Style', `<select id="rlD">${opts(DASHES, 'dash')}</select>`) + fld('Width', '<input id="rlW" type="number" min="0.5" step="0.5" value="1.5">') +
            (Layers.count(gr) > 1 ? fld('Layer', `<select id="rlLy">${opts([...Array(Layers.count(gr)).keys()].map((k) => [k, 'Layer' + (k + 1)]), Layers.active(gr))}</select>`) : ''),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (s) => d.querySelector(s);
        const val = parseFloat(q('#rlV').value);
        if (!Number.isFinite(val)) { App.toast('Enter a number for the value', true); return false; }
        gr.g.refLines = gr.g.refLines || [];
        gr.g.refLines.push({ id: App.newId('rl'), axis: q('#rlAx').value, value: val, label: q('#rlL').value, color: q('#rlC').value, dash: q('#rlD').value,
                             width: +q('#rlW').value || 1.5, layer: q('#rlLy') ? +q('#rlLy').value : 0 });
        App.changed('graph', gr.id);
      }
    });
  };

  const HEADS = [[0, 'None'], [1, 'Filled triangle'], [2, 'Filled narrow'], [3, 'Open triangle'], [4, 'Barbed'], [5, 'Small'], [6, 'Dot'], [7, 'Square'], [8, 'Bar']];
  App.objectDialog = function (sel) {
    const gr = App.graph(sel.gid);
    const o = gr && App.drawnObject(gr, sel);
    if (!o) return;
    const isShape = sel.kind === 'shape', isArrow = sel.kind === 'arrow', isRef = sel.kind === 'refline';
    const color = isShape ? o.line.color : o.color, width = (isShape ? o.line.width : o.width) ?? 1.5, dash = (isShape ? o.line.dash : o.dash) || (isRef ? 'dash' : 'solid');
    const fillable = isShape && (o.type === 'rect' || o.type === 'circle' || (o.type === 'path' && /Z\s*$/i.test(o.path || '')));
    const fillHex = (o.fillcolor || '').startsWith('#') ? o.fillcolor : '#ffff99';
    const html = (isRef ? fld('Direction', `<select id="obAx">${opts([['x', 'Vertical'], ['y', 'Horizontal']], o.axis)}</select>`) + fld('Value', `<input id="obV" value="${o.value}">`) + fld('Label', `<input id="obL" value="${esc(o.label || '')}">`) : '') +
      '<fieldset><legend>Line</legend>' + fld('Color', `<input id="obC" type="color" value="${/^#[0-9a-f]{6}$/i.test(color) ? color : '#000000'}">`) +
      fld('Width', `<input id="obW" type="number" min="0.5" max="20" step="0.5" value="${width}">`) + (isArrow ? '' : fld('Style', `<select id="obD">${opts(DASHES, dash)}</select>`)) + '</fieldset>' +
      (fillable ? `<fieldset><legend>Fill</legend>${fld('Fill', `<span class="pair"><select id="obFOn">${opts(['None', 'Color'], o.fillcolor && o.fillcolor !== 'rgba(0,0,0,0)' ? 'Color' : 'None')}</select><input id="obF" type="color" value="${fillHex}"></span>`)}${fld('Opacity', `<input id="obO" type="number" min="0.05" max="1" step="0.05" value="${o.opacity ?? 1}">`)}</fieldset>` : '') +
      (isArrow ? `<fieldset><legend>Arrow head</legend>${fld('Style', `<select id="obH">${opts(HEADS, o.head ?? 2)}</select>`)}${fld('Size', `<input id="obS" type="number" min="0.3" max="5" step="0.1" value="${o.size ?? 1.2}">`)}<label class="chk"><input type="checkbox" id="obB"${o.both ? ' checked' : ''}> Heads at both ends</label></fieldset>` : '');
    App.dialog({
      title: { shape: 'Object Properties', arrow: 'Arrow Properties', refline: 'Reference Line' }[sel.kind], width: 420, html,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }, { label: 'Delete', value: 'delete' }],
      onButton(v, d) {
        if (v === 'cancel') return;
        if (v === 'delete') { App.selection = sel; App.deleteSelectedText(); return; }
        const q = (s) => d.querySelector(s);
        const c = q('#obC').value, w = +q('#obW').value || 1.5, ds = q('#obD') ? q('#obD').value : 'solid';
        if (isShape) {
          o.line = Object.assign(o.line || {}, { color: c, width: w, dash: ds });
          if (fillable) { o.fillcolor = q('#obFOn').value === 'Color' ? q('#obF').value : 'rgba(0,0,0,0)'; o.opacity = +q('#obO').value || 1; }
        } else { o.color = c; o.width = w; if (!isArrow) o.dash = ds; }
        if (isArrow) { o.head = +q('#obH').value; o.size = +q('#obS').value || 1.2; o.both = q('#obB').checked; }
        if (isRef) { o.axis = q('#obAx').value; const val = parseFloat(q('#obV').value); if (Number.isFinite(val)) o.value = val; o.label = q('#obL').value; }
        App.changed('graph', gr.id);
        App.selectText(sel);
      }
    });
  };

  /* ====================================================================== */
  /* Graph templates (style of a graph, reusable; stored in the browser)     */
  /* ====================================================================== */
  const TKEY = 'plotlab.templates';
  const CONTENT_KEYS = ['title', 'xLabel', 'yLabel', 'y2Label', 'notes', 'shapes', 'arrows', 'refLines', 'layers', 'domain',
                        'xMin', 'xMax', 'yMin', 'yMax', 'y2Min', 'y2Max', 'xTickStep', 'yTickStep'];
  const STYLE_KEYS = ['type', 'color', 'symbol', 'markerSize', 'lineWidth', 'dash', 'symbolFill', 'fillAlpha', 'fillColor', 'markerEdge', 'markerEdgeWidth', 'showErr', 'capWidth', 'errWidth', 'pattern'];
  const Templates = {
    all() { try { return JSON.parse(localStorage.getItem(TKEY) || '{}'); } catch (e) { return {}; } },
    names() { return Object.keys(Templates.all()).sort(); },
    save(gr, name) {
      const all = Templates.all();
      const g = JSON.parse(JSON.stringify(gr.g));
      CONTENT_KEYS.forEach((k) => delete g[k]);
      all[name] = { g, series: gr.series.filter((s) => s.type !== 'fit').map((s) => { const o = {}; STYLE_KEYS.forEach((k) => { if (s[k] !== undefined) o[k] = s[k]; }); return o; }) };
      localStorage.setItem(TKEY, JSON.stringify(all));
      App.status(`Template "${name}" saved`);
    },
    apply(gr, name, withTypes) {
      const t = Templates.all()[name];
      if (!t) return;
      Object.assign(gr.g, JSON.parse(JSON.stringify(t.g)));
      const main = gr.series.filter((s) => s.type !== 'fit');
      main.forEach((s, i) => {
        const st = t.series.length ? t.series[i % t.series.length] : {};
        Object.keys(st).forEach((k) => { if (k !== 'type' || withTypes) s[k] = st[k]; });
      });
      App.changed('graph', gr.id);
      App.status(`Template "${name}" applied to ${gr.name}`);
    },
    remove(name) { const all = Templates.all(); delete all[name]; localStorage.setItem(TKEY, JSON.stringify(all)); }
  };
  App.Templates = Templates;
  App.saveTemplateDialog = function (gr) {
    App.ask('Save Graph as Template', 'Template name', gr.name + ' style', (v) => { v = v.trim(); if (v) Templates.save(gr, v); });
  };
  App.plotWithTemplate = function (name) {
    const t = Templates.all()[name];
    const gr = App.plot((t && t.series[0] && t.series[0].type) || 'linesymbol', 'new');
    Templates.apply(gr, name, true);
  };
})();
