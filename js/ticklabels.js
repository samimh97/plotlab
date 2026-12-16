/* PlotLab — Origin-style tick label editing: format, decimals, prefix/suffix, rotation, show/hide,
   custom text labels (typed or from a column), and fonts, for every axis of every layer (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(s);
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const FONTS = ['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Calibri', 'Verdana', 'Tahoma', 'Courier New', 'system-ui'];
  const DISPLAY = [['auto', 'Auto'], ['decimal', 'Decimal: 1000'], ['comma', 'Decimal with separator: 1,000'], ['sci', 'Scientific: 1E3'], ['sci10', 'Scientific: 1×10³'],
                   ['eng', 'Engineering: 1k'], ['percent', 'Percent: 50%'], ['custom', 'Custom format (d3)']];
  const NAMES = { x: 'Bottom X', y: 'Left Y', y2: 'Right Y', y3: '3rd Y (right)', y4: '4th Y (left)' };

  /** Plotly axis id (x, x10, y, y2, y11 …) → { k: layer, which: x | y | y2 | y3 | y4 }. */
  function parseAxisId(id) {
    const m = /^([xy])(\d*)$/.exec(id || '');
    if (!m) return null;
    const n = m[2] ? +m[2] : 0;
    if (m[1] === 'x') return { k: n ? Math.floor(n / 10) : 0, which: 'x' };
    if (n < 10) return { k: 0, which: n === 2 ? 'y2' : n === 3 ? 'y3' : n === 4 ? 'y4' : 'y' };
    return { k: Math.floor(n / 10), which: n % 10 ? 'y2' : 'y' };
  }
  App.parseAxisId = parseAxisId;
  const axisIdOf = (k, which) => (which === 'x' ? App.xAxisId(k) : App.yAxisId(k, which));

  /* Plotly lays its axis drag boxes over the tick labels, so a click usually lands on a drag box:
     remember where the pointer was and hit-test the tick label boxes by position. */
  let last = null;
  ['mousedown', 'mouseup', 'dblclick', 'contextmenu'].forEach((ev) => document.addEventListener(ev, (e) => { last = { x: e.clientX, y: e.clientY }; App.lastPointer = last; }, true));
  function tickAtPoint(gid, target) {
    const el = document.getElementById('plot-' + gid);
    if (!el || !last || !target || !el.contains(target)) return null;
    let best = null;
    el.querySelectorAll('g').forEach((g) => {
      const m = /(?:^|\s)([xy]\d*)tick(?:\s|$)/.exec(g.getAttribute('class') || '');
      if (!m) return;
      const t = g.querySelector('text');
      if (!t) return;
      const r = t.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const pad = 4;
      if (last.x >= r.left - pad && last.x <= r.right + pad && last.y >= r.top - pad && last.y <= r.bottom + pad) best = m[1];
    });
    return best;
  }
  App.tickAtPoint = (gid, target, pt) => { if (pt) last = pt; return tickAtPoint(gid, target); };

  /** Find a tick-label group under a clicked element. */
  App.hitTicks = function (gid, target) {
    for (let n = target; n && n.getAttribute; n = n.parentNode) {
      const c = n.getAttribute('class') || '';
      const m = /(?:^|\s)([xy]\d*)tick(?:\s|$)/.exec(c);
      if (m) {
        const p = parseAxisId(m[1]);
        if (!p) return null;
        return { gid, kind: p.which === 'x' ? 'xTicks' : p.which === 'y' ? 'yTicks' : 'y2Ticks', k: p.k, which: p.which, axId: m[1] };
      }
      if (/(?:^|\s)(main-svg|plot-container)(?:\s|$)/.test(c)) break;
    }
    const id = tickAtPoint(gid, target), p = id && parseAxisId(id);
    if (p) return { gid, kind: p.which === 'x' ? 'xTicks' : p.which === 'y' ? 'yTicks' : 'y2Ticks', k: p.k, which: p.which, axId: id };
    return null;
  };

  /** Where the tick-label settings of one axis live. */
  function tlTarget(gr, k, which) {
    const host = which === 'y3' || which === 'y4' ? gr.g : App.layerAxTarget(gr, k || 0);
    const key = 'tl_' + which;
    host[key] = host[key] || {};
    return host[key];
  }
  App.tickLabelSettings = (gr, k, which) => tlTarget(gr, k, which);

  function parseCustom(text) {
    const vals = [], txt = [];
    String(text || '').split(/\n/).forEach((line) => {
      const m = /^\s*([^=,;\t]+?)\s*[=,;\t]\s*(.*)$/.exec(line);
      if (!m) return;
      const v = App.toNum(m[1]);
      vals.push(Number.isFinite(v) ? v : m[1].trim()); txt.push(m[2]);
    });
    return { vals, txt };
  }

  /** Apply tick-label settings to a Plotly axis object (called from plot.js axis()). */
  App.applyTickLabels = function (a, tl, type) {
    if (!tl) return a;
    if (tl.show === false) a.showticklabels = false;
    const dec = tl.decimals === '' || tl.decimals == null ? null : Math.max(0, Math.min(12, +tl.decimals));
    const d = dec == null ? '' : '.' + dec;
    switch (tl.display) {
      case 'decimal': a.tickformat = dec == null ? '' : d + 'f'; a.exponentformat = 'none'; a.separatethousands = false; break;
      case 'comma': a.tickformat = ',' + (dec == null ? '' : d + 'f'); a.exponentformat = 'none'; break;
      case 'sci': a.tickformat = (dec == null ? '' : d) + 'e'; a.exponentformat = 'E'; break;
      case 'sci10': a.tickformat = ''; a.exponentformat = 'power'; a.showexponent = 'all'; break;
      case 'eng': a.tickformat = (dec == null ? '' : '.' + (dec + 1)) + 's'; a.exponentformat = 'SI'; break;
      case 'percent': a.tickformat = (dec == null ? '.0' : d) + '%'; break;
      case 'custom': if (tl.format) a.tickformat = tl.format; break;
      default: if (dec != null && type !== 'log' && type !== 'date' && type !== 'category') a.tickformat = d + 'f';
    }
    if (tl.prefix) a.tickprefix = tl.prefix;
    if (tl.suffix) a.ticksuffix = tl.suffix;
    if (tl.angle !== undefined && tl.angle !== '' && tl.angle !== 'auto') a.tickangle = -(+tl.angle);    // Origin: positive = counter-clockwise
    if (tl.nticks) a.nticks = +tl.nticks;
    if (tl.step && type !== 'log' && type !== 'category') { a.dtick = +tl.step; if (tl.first !== undefined && tl.first !== '') a.tick0 = +tl.first; a.tickmode = 'linear'; }
    if (tl.mode === 'custom') {
      const c = parseCustom(tl.custom);
      if (c.vals.length) Object.assign(a, { tickmode: 'array', tickvals: c.vals, ticktext: c.txt });
    } else if (tl.mode === 'column' && tl.labelCol) {
      const labels = App.raw(tl.labelCol);
      const pos = tl.posCol ? App.num(tl.posCol) : labels.map((_, i) => i + 1);
      const vals = [], txt = [];
      labels.forEach((t, i) => { if (t !== '' && t != null && Number.isFinite(pos[i])) { vals.push(pos[i]); txt.push(String(t)); } });
      if (vals.length) Object.assign(a, { tickmode: 'array', tickvals: vals, ticktext: txt });
    }
    return a;
  };

  /* ====================================================================== */
  /* Dialog                                                                  */
  /* ====================================================================== */
  App.tickLabelDialog = function (sel) {
    const gr = App.graph(sel.gid);
    if (!gr) return;
    const k = sel.k || 0;
    const which = sel.which || (sel.kind === 'xTicks' ? 'x' : sel.kind === 'y2Ticks' ? 'y2' : 'y');
    const nL = App.Layers ? App.Layers.count(gr) : 1;
    const g = gr.g;
    const styleKey = which === 'x' ? 'xTicks' : which === 'y' ? 'yTicks' : 'y2Ticks';
    const before = JSON.stringify([tlTarget(gr, k, which), (g.styles || {})[styleKey] || {}]);
    const tl = tlTarget(gr, k, which);
    const st = (g.styles && g.styles[styleKey]) || {};
    const v = (x, dflt) => esc(x ?? dflt ?? '');
    const cols = [['', '(none)']];
    App.state.books.forEach((b) => b.columns.forEach((c) => cols.push([c.id, `[${b.name}] ${App.colName(c.id)}`])));
    const L = App.layerAx(gr, k);
    const stepKey = which === 'x' ? 'xTickStep' : which === 'y' ? 'yTickStep' : null;

    const html = `<div class="muted" style="margin-bottom:6px">${NAMES[which]} axis${nL > 1 ? ' — Layer' + (k + 1) : ''}. Double-click any tick label to open this dialog.</div>
      <fieldset><legend>Display</legend>
        <label class="chk"><input type="checkbox" id="tlShow"${tl.show !== false ? ' checked' : ''}> Show major tick labels</label>
        ${fld('Type', `<select id="tlDisp">${opts(DISPLAY, tl.display || 'auto')}</select>`)}
        ${fld('Custom format', `<input id="tlFmt" value="${v(tl.format)}" placeholder="e.g. .3f  ,.0f  .2e  .1%">`)}
        ${fld('Decimal places', `<input id="tlDec" type="number" min="0" max="12" value="${v(tl.decimals)}" placeholder="auto">`)}
        ${fld('Prefix', `<input id="tlPre" value="${v(tl.prefix)}" placeholder="e.g. $">`)}
        ${fld('Suffix', `<input id="tlSuf" value="${v(tl.suffix)}" placeholder="e.g.  K or %">`)}
        ${fld('Rotation (°)', `<input id="tlAng" type="number" step="15" min="-90" max="90" value="${v(tl.angle)}" placeholder="auto">`)}</fieldset>
      <fieldset><legend>Major ticks</legend>
        ${fld('Increment', `<input id="tlStep" type="number" step="any" value="${v(tl.step ?? (stepKey ? L[stepKey] : ''))}" placeholder="auto">`)}
        ${fld('First tick at', `<input id="tlFirst" type="number" step="any" value="${v(tl.first)}" placeholder="auto">`)}
        ${fld('Number of ticks', `<input id="tlN" type="number" min="2" max="50" value="${v(tl.nticks)}" placeholder="auto">`)}</fieldset>
      <fieldset><legend>Tick label text</legend>
        ${fld('Labels', `<select id="tlMode">${opts([['numeric', 'Numeric (from axis scale)'], ['custom', 'Custom text at positions'], ['column', 'Text from a column']], tl.mode || 'numeric')}</select>`)}
        <div id="tlCustomBox"><textarea id="tlCustom" rows="4" placeholder="One per line:  position = label&#10;0 = Low&#10;5 = Medium&#10;10 = High">${esc(tl.custom || '')}</textarea></div>
        <div id="tlColBox">${fld('Label column', `<select id="tlCol">${opts(cols, tl.labelCol || '')}</select>`)}${fld('Positions', `<select id="tlPos">${opts([['', 'Row index (1, 2, 3 …)']].concat(cols.slice(1)), tl.posCol || '')}</select>`)}</div></fieldset>
      <fieldset><legend>Font</legend>
        ${fld('Font', `<select id="tlFont">${opts([['', '(graph font)']].concat(FONTS), st.font || '')}</select>`)}
        ${fld('Size', `<input id="tlSize" type="number" min="4" max="120" value="${v(st.size)}" placeholder="${g.fontSize}">`)}
        ${fld('Color', `<input id="tlColor" type="color" value="${/^#[0-9a-f]{6}$/i.test(st.color || '') ? st.color : (g.fontColor || '#000000')}">`)}
        <label class="chk"><input type="checkbox" id="tlBold"${st.bold ? ' checked' : ''}> Bold</label>
        <label class="chk"><input type="checkbox" id="tlItalic"${st.italic ? ' checked' : ''}> Italic</label></fieldset>`;

    App.dialog({
      title: 'Tick Labels — ' + NAMES[which] + ' axis', width: 500, html,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Apply', value: 'apply' }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const q = (s) => d.querySelector(s);
        const sync = () => {
          q('#tlFmt').closest('.fld').style.display = q('#tlDisp').value === 'custom' ? '' : 'none';
          q('#tlCustomBox').style.display = q('#tlMode').value === 'custom' ? '' : 'none';
          q('#tlColBox').style.display = q('#tlMode').value === 'column' ? '' : 'none';
        };
        q('#tlDisp').addEventListener('change', sync); q('#tlMode').addEventListener('change', sync); sync();
      },
      onButton(b, d) {
        if (b === 'cancel') {
          const [t0, s0] = JSON.parse(before);
          const t = tlTarget(gr, k, which); Object.keys(t).forEach((x) => delete t[x]); Object.assign(t, t0);
          g.styles = g.styles || {}; g.styles[styleKey] = s0;
          App.changed('graph', gr.id);
          return;
        }
        const q = (s) => d.querySelector(s);
        const t = tlTarget(gr, k, which);
        Object.assign(t, {
          show: q('#tlShow').checked, display: q('#tlDisp').value, format: q('#tlFmt').value.trim(), decimals: q('#tlDec').value,
          prefix: q('#tlPre').value, suffix: q('#tlSuf').value, angle: q('#tlAng').value, step: q('#tlStep').value, first: q('#tlFirst').value,
          nticks: q('#tlN').value, mode: q('#tlMode').value, custom: q('#tlCustom').value, labelCol: q('#tlCol').value || null, posCol: q('#tlPos').value || null
        });
        if (stepKey && t.step !== '') App.layerAxTarget(gr, k)[stepKey] = t.step;
        if (stepKey && t.step === '') App.layerAxTarget(gr, k)[stepKey] = '';
        g.styles = g.styles || {};
        const s = g.styles[styleKey] = g.styles[styleKey] || {};
        s.font = q('#tlFont').value || undefined;
        s.size = q('#tlSize').value ? +q('#tlSize').value : undefined;
        s.color = q('#tlColor').value; s.bold = q('#tlBold').checked; s.italic = q('#tlItalic').checked;
        App.changed('graph', gr.id);
        if (App.selection && App.selection.gid === gr.id) App.paintTextSelection(gr.id);
        if (b === 'apply') return false;
      }
    });
  };

  /** Hide/show tick labels (Delete key on a selected tick label). */
  App.setTickLabelsShown = function (sel, on) {
    const gr = App.graph(sel.gid); if (!gr) return;
    tlTarget(gr, sel.k || 0, sel.which || (sel.kind === 'xTicks' ? 'x' : sel.kind === 'y2Ticks' ? 'y2' : 'y')).show = on;
    App.changed('graph', gr.id);
    App.status(on ? 'Tick labels shown' : 'Tick labels hidden — Format ▸ Tick Labels or Ctrl+Z to bring them back');
  };
  App.axisIdOf = axisIdOf;
})();
