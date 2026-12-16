/* PlotLab — Origin-style Legend dialog (owner: Claude): entry text and visibility, font, frame, background,
   position (preset or custom X/Y), orientation, order, title, spacing. Opened by double-clicking the legend,
   right-click ▸ Properties, or Graph ▸ Legend Properties. */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(String(s ?? ''));
  const FONTS = ['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Calibri', 'Cambria', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Consolas', 'system-ui'];
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const chk = (id, l, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${l}</label>`;
  const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
  const POS = [['topleft', 'Inside top-left'], ['topright', 'Inside top-right'], ['bottomleft', 'Inside bottom-left'], ['bottomright', 'Inside bottom-right'],
    ['outside', 'Outside right'], ['below', 'Below the graph'], ['custom', 'Custom (X, Y below)']];
  const legendSeries = (gr) => gr.series.filter((s) => !s.fitOf || s.type === 'fit');

  App.legendDialog = function (sel) {
    const gr = App.graph(sel ? sel.gid : (App.activeGraph() || {}).id);
    if (!gr) throw new Error('Activate a graph first');
    const g = gr.g;
    g.styles = g.styles || {}; g.styles.legend = g.styles.legend || {};
    const st = g.styles.legend;
    const snapshot = JSON.stringify({ g, series: gr.series });
    const el = document.getElementById('plot-' + gr.id), L = (el && el.layout && el.layout.legend) || {};
    const rows = legendSeries(gr).map((s, i) => `<tr data-sid="${s.id}"><td><input type="checkbox" class="lg-show"${s.showLegend !== false ? ' checked' : ''} title="Show in legend"></td>
      <td><span style="display:inline-block;width:18px;height:3px;background:${esc(s.color || '#000')};vertical-align:middle"></span></td>
      <td><input class="lg-name" style="width:100%" value="${esc(s.name || '')}" placeholder="${esc(App.seriesName({ ...s, name: '' }))}"></td>
      <td class="muted">L${(s.layer || 0) + 1}</td></tr>`).join('');
    const html = `<div class="lg-dlg">
      <fieldset><legend>Entries</legend>
        <div class="txt-tools lg-tools" title="Click in an entry or the title first, then use these buttons">
          <button type="button" data-wrap="b" title="Bold"><b>B</b></button><button type="button" data-wrap="i" title="Italic"><i>I</i></button>
          <button type="button" data-wrap="sup" title="Superscript">x<sup>2</sup></button><button type="button" data-wrap="sub" title="Subscript">x<sub>2</sub></button>
          ${App.symbolPalette()}</div>
        <div class="lg-preview muted" style="margin:4px 0 6px;min-height:18px">Preview: <span class="lg-pv" style="color:#000"></span></div>
        <table style="width:100%;border-collapse:collapse"><tr class="muted"><td>Show</td><td></td><td>Legend text (empty = column name)</td><td></td></tr>${rows}</table>
        ${fld('Legend title', `<input id="lgTitle" value="${esc(g.legendTitle || '')}" style="width:100%">`)}
        ${chk('lgShow', 'Show legend', g.legend !== false)} ${chk('lgReverse', 'Reverse order', !!g.legendReverse)}
      </fieldset>
      <fieldset><legend>Font</legend>
        ${fld('Font', `<select id="lgFont">${opts(FONTS.includes(st.font || g.font) ? FONTS : FONTS.concat([st.font || g.font]), st.font || g.font)}</select>`)}
        ${fld('Size', `<input id="lgSize" type="number" min="4" max="96" value="${st.size || g.fontSize}">`)}
        ${fld('Color', `<input id="lgColor" type="color" value="${hex(st.color || g.fontColor, '#000000')}">`)}
        ${chk('lgBold', 'Bold', !!st.bold)} ${chk('lgItalic', 'Italic', !!st.italic)}
      </fieldset>
      <fieldset><legend>Frame and background</legend>
        ${chk('lgBox', 'Border', !!g.legendBox)}
        ${fld('Border color', `<input id="lgBorderColor" type="color" value="${hex(g.legendBorderColor || g.fontColor, '#000000')}">`)}
        ${fld('Border width', `<input id="lgBorderWidth" type="number" min="0.5" max="10" step="0.5" value="${g.legendBorderWidth || 1}">`)}
        ${chk('lgBgNone', 'No background (transparent)', !!g.legendBgNone)}
        ${fld('Background', `<input id="lgBg" type="color" value="${hex(g.legendBg, '#ffffff')}">`)}
        ${fld('Background opacity', `<input id="lgBgOp" type="number" min="0" max="1" step="0.05" value="${g.legendBgOpacity ?? 0.85}">`)}
      </fieldset>
      <fieldset><legend>Position and layout</legend>
        ${fld('Position', `<select id="lgPos">${opts(POS, g.legendPos || 'topleft')}</select>`)}
        ${fld('X (0–1 of the plot)', `<input id="lgX" type="number" step="0.01" value="${g.legendX ?? (L.x ?? 0.02)}">`)}
        ${fld('Y (0–1 of the plot)', `<input id="lgY" type="number" step="0.01" value="${g.legendY ?? (L.y ?? 0.98)}">`)}
        ${fld('Anchor', `<select id="lgAnchor">${opts([['left|top', 'Top-left corner'], ['right|top', 'Top-right corner'], ['left|bottom', 'Bottom-left corner'], ['right|bottom', 'Bottom-right corner'], ['center|middle', 'Center']], (g.legendXAnchor || L.xanchor || 'left') + '|' + (g.legendYAnchor || L.yanchor || 'top'))}</select>`)}
        ${fld('Orientation', `<select id="lgOrient">${opts([['', 'Automatic'], ['v', 'Vertical (one per line)'], ['h', 'Horizontal (side by side)']], g.legendOrient || '')}</select>`)}
        ${fld('Symbol width (px)', `<input id="lgItemW" type="number" min="30" max="200" value="${g.legendItemWidth || ''}" placeholder="30">`)}
        ${chk('lgConst', 'Same symbol size for all entries', g.legendSymbolSize === 'constant')}
      </fieldset>
      <p class="hint">Tip: drag the legend on the graph to move it — the position is kept. Press Delete with the legend selected to hide it.</p></div>`;
    const apply = (d) => {
      const q = (id) => d.querySelector('#' + id);
      d.querySelectorAll('tr[data-sid]').forEach((tr) => {
        const s = gr.series.find((x) => x.id === tr.dataset.sid); if (!s) return;
        const nm = tr.querySelector('.lg-name').value.trim();
        if (nm) s.name = nm; else delete s.name;
        s.showLegend = tr.querySelector('.lg-show').checked;
      });
      g.legendTitle = q('lgTitle').value.trim();
      g.legend = q('lgShow').checked; g.legendReverse = q('lgReverse').checked;
      Object.assign(st, { font: q('lgFont').value, size: +q('lgSize').value || g.fontSize, color: q('lgColor').value, bold: q('lgBold').checked, italic: q('lgItalic').checked });
      g.legendBox = q('lgBox').checked; g.legendBorderColor = q('lgBorderColor').value; g.legendBorderWidth = +q('lgBorderWidth').value || 1;
      g.legendBgNone = q('lgBgNone').checked; g.legendBg = q('lgBg').value; g.legendBgOpacity = Math.max(0, Math.min(1, +q('lgBgOp').value));
      g.legendPos = q('lgPos').value;
      if (g.legendPos === 'custom') { g.legendX = +q('lgX').value; g.legendY = +q('lgY').value; const [xa, ya] = q('lgAnchor').value.split('|'); g.legendXAnchor = xa; g.legendYAnchor = ya; }
      g.legendOrient = q('lgOrient').value; g.legendItemWidth = q('lgItemW').value;
      g.legendSymbolSize = q('lgConst').checked ? 'constant' : '';
      App.changed('graph', gr.id); App.emit('objects');
    };
    App.dialog({ title: 'Legend — ' + gr.name, html, width: 520,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Apply', value: 'apply' }, { label: 'Cancel', value: 'cancel' }],
      onOpen(d) {
        const q = (id) => d.querySelector('#' + id);
        // text tools act on the last focused entry / title field
        let field = d.querySelector('.lg-name') || q('lgTitle');
        const SAFE = /<(?!\/?(b|i|sup|sub|br)\s*\/?>)[^>]*>/gi;
        const pv = d.querySelector('.lg-pv');
        const preview = () => { if (!field) return; pv.innerHTML = (field.value || field.placeholder || '').replace(SAFE, ''); };
        d.querySelectorAll('.lg-name, #lgTitle').forEach((inp) => { ['focus', 'click', 'keyup', 'select'].forEach((ev) => inp.addEventListener(ev, () => { if (field !== inp) { field = inp; preview(); } })); inp.addEventListener('input', () => { field = inp; preview(); }); });
        const tools = d.querySelector('.lg-tools');
        tools.addEventListener('mousedown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });   // keep the text selection
        tools.addEventListener('click', (ev) => {
          const b = ev.target.closest('button'); if (!b || !field) return;
          const a = field.selectionStart ?? field.value.length, z = field.selectionEnd ?? a, v = field.value;
          if (b.dataset.wrap) {
            const t = b.dataset.wrap;
            field.value = v.slice(0, a) + `<${t}>` + v.slice(a, z) + `</${t}>` + v.slice(z);
            field.focus(); field.selectionStart = a + t.length + 2; field.selectionEnd = z + t.length + 2;
          } else if (b.dataset.ins) {
            const c = b.dataset.ins; field.value = v.slice(0, a) + c + v.slice(z); field.focus(); field.selectionStart = field.selectionEnd = a + c.length;
          }
          preview();
        });
        preview();
        const sync = () => { const c = q('lgPos').value === 'custom'; ['lgX', 'lgY', 'lgAnchor'].forEach((id) => { q(id).disabled = !c; }); };
        q('lgPos').addEventListener('change', sync); sync();
        ['lgX', 'lgY'].forEach((id) => q(id).addEventListener('input', () => { q('lgPos').value = 'custom'; sync(); }));
      },
      onButton(v, d) {
        if (v === 'cancel') { const o = JSON.parse(snapshot); gr.g = o.g; gr.series = o.series; App.changed('graph', gr.id); return; }
        apply(d);
        if (v === 'apply') return false;
      } });
  };
})();
