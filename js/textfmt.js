/* PlotLab — text objects on graphs: selection, Format toolbar, Text dialog, delete (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const esc = (s) => App.esc(s);
  const $ = (s, r) => (r || document).querySelector(s);

  const NAMES = { note: 'Text label', fitLabel: 'Fit results box', title: 'Graph title', xTitle: 'X axis title', yTitle: 'Y axis title',
                  y2Title: 'Right Y axis title', xTicks: 'X tick labels', yTicks: 'Y tick labels', y2Ticks: 'Right Y tick labels', legend: 'Legend',
                  shape: 'Drawn object', arrow: 'Arrow', refline: 'Reference line' };
  const DRAWN = ['shape', 'arrow', 'refline'];
  App.isDrawnKind = (k) => DRAWN.includes(k);
  const TEXT_KEY = { title: 'title', xTitle: 'xLabel', yTitle: 'yLabel', y2Title: 'y2Label' };
  const FONTS = ['Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Calibri', 'Cambria', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Consolas', 'system-ui'];
  const SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 60, 72];
  /* Origin-style Symbol Map: every Greek letter and the common maths, logic, set, arrow, unit and script characters. */
  const SYMBOL_MAP = {
    'Greek α–ω': 'α β γ δ ε ζ η θ ι κ λ μ ν ξ ο π ρ σ ς τ υ φ χ ψ ω ϑ ϕ ϵ ϖ ϱ ϰ ϒ',
    'Greek Α–Ω': 'Α Β Γ Δ Ε Ζ Η Θ Ι Κ Λ Μ Ν Ξ Ο Π Ρ Σ Τ Υ Φ Χ Ψ Ω',
    'Operators': '+ − ± ∓ × ÷ · ∙ ∗ ∘ ⁄ √ ∛ ∜ ∑ ∏ ∐ ⊕ ⊖ ⊗ ⊘ ⊙ ∧ ∨ ¬ ⊻ ⌊ ⌋ ⌈ ⌉ ‖ ∣ ∤ ! ′ ″ ‴',
    'Relations': '= ≠ ≈ ≉ ≃ ≅ ≡ ≢ ∼ ≁ ∝ < > ≤ ≥ ≦ ≧ ≪ ≫ ≺ ≻ ≲ ≳ ≐ ≜ ≝ ⊥ ∥ ∦ ⊢ ⊨ ∴ ∵ ∶ ∷',
    'Calculus': '∂ ∇ ∆ ∫ ∬ ∭ ∮ ∯ ∰ ∱ ∲ ∳ ′ ″ ∞ ∅ ℵ ℶ ð ∡ ∠ ∢ ⟨ ⟩ ⟦ ⟧',
    'Sets & logic': '∈ ∉ ∋ ∌ ⊂ ⊃ ⊄ ⊅ ⊆ ⊇ ⊊ ⊋ ∪ ∩ ∖ ∁ ∀ ∃ ∄ ⊤ ⊥ ⊼ ⊽ ⇒ ⇔ ⇐ ℕ ℤ ℚ ℝ ℂ ℙ ℍ 𝔼',
    'Arrows': '→ ← ↑ ↓ ↔ ↕ ↗ ↘ ↙ ↖ ⇒ ⇐ ⇑ ⇓ ⇔ ⇕ ⟶ ⟵ ⟷ ⟹ ⟸ ⟺ ↦ ↩ ↪ ⇄ ⇆ ⇌ ⇋ ↺ ↻ ⤳',
    'Units & science': '° ℃ ℉ K Å µ Ω ℧ ℏ ħ ℓ ℮ ‰ ‱ % ¢ £ € ¥ ₹ © ® ™ § ¶ † ‡ • … ※ ⌀ ☉ ♂ ♀ ⚛',
    'Super/Subscript': '⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁼ ⁽ ⁾ ⁿ ⁱ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₊ ₋ ₌ ₍ ₎ ₐ ₑ ₒ ₓ ₕ ₖ ₗ ₘ ₙ ₚ ₛ ₜ',
    'Fractions & misc': '½ ⅓ ⅔ ¼ ¾ ⅕ ⅖ ⅗ ⅘ ⅙ ⅚ ⅛ ⅜ ⅝ ⅞ ⅟ ℎ ℯ ℊ ℐ ℑ ℒ ℛ ℜ ℱ ℳ ℘ ★ ☆ ● ○ ■ □ ▲ △ ▼ ▽ ◆ ◇ ✓ ✗'
  };
  const SYMBOLS = [...new Set(Object.values(SYMBOL_MAP).join(' ').split(' ').filter(Boolean))];
  App.SYMBOL_MAP = SYMBOL_MAP;
  /** Tabbed symbol palette; its buttons carry data-ins, so the dialogs' text-tool handlers insert them. */
  App.symbolPalette = function () {
    const names = Object.keys(SYMBOL_MAP);
    return `<div class="sym-map"><div class="sym-tabs">${names.map((n, i) => `<button type="button" class="sym-tab${i ? '' : ' on'}" data-symtab="${i}">${n}</button>`).join('')}</div>` +
      names.map((n, i) => `<span class="txt-sym sym-pane" data-sympane="${i}"${i ? ' style="display:none"' : ''}>${SYMBOL_MAP[n].split(' ').filter(Boolean).map((c) => `<button type="button" data-ins="${c}" title="${c} U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}">${c}</button>`).join('')}</span>`).join('') + '</div>';
  };
  document.addEventListener('click', (ev) => {
    const t = ev.target.closest && ev.target.closest('[data-symtab]'); if (!t) return;
    const map = t.closest('.sym-map'); const i = t.dataset.symtab;
    map.querySelectorAll('.sym-tab').forEach((b) => b.classList.toggle('on', b === t));
    map.querySelectorAll('.sym-pane').forEach((p) => { p.style.display = p.dataset.sympane === i ? '' : 'none'; });
  });


  App.TEXT_SYMBOLS = SYMBOLS;
  App.selection = null;   // { gid, kind, id }
  const plotEl = (gid) => document.getElementById('plot-' + gid);

  /** Which text object of a graph is at a DOM target (or null). */
  App.hitText = function (gid, target) {
    if (!target || !target.closest) return null;
    const el = plotEl(gid);
    if (!el || !el.layout) return null;
    const shp = target.closest('.shapelayer [data-index]') || (target.matches && target.matches('path[data-index]') && !target.closest('.annotation') ? target : null);
    if (shp) {
      const sh = (el.layout.shapes || [])[+shp.getAttribute('data-index')];
      if (sh && sh._shapeId) return { gid, kind: 'shape', id: sh._shapeId };
      if (sh && sh._refId) return { gid, kind: 'refline', id: sh._refId };
    }
    const ann = target.closest('.annotation');
    if (ann) {
      const a = (el.layout.annotations || [])[+ann.getAttribute('data-index')];
      if (a && a._arrowId) return { gid, kind: 'arrow', id: a._arrowId };
      if (a && a._refId) return { gid, kind: 'refline', id: a._refId };
      if (a && a._noteId) return { gid, kind: 'note', id: a._noteId };
      if (a && a._fitId) return { gid, kind: 'fitLabel', id: a._fitId };
    }
    if (target.closest('.gtitle')) return { gid, kind: 'title' };
    if (target.closest('.g-xtitle')) return { gid, kind: 'xTitle' };
    if (target.closest('.g-y2title')) return { gid, kind: 'y2Title' };
    if (target.closest('.g-ytitle')) return { gid, kind: 'yTitle' };
    if (target.closest('.legend')) return { gid, kind: 'legend' };
    // Plotly lays transparent drag layers over the titles: fall back to the pointer position.
    const at = textAtPoint(gid, el, target);
    if (at && at !== 'legend') return { gid, kind: at };
    const tk = App.hitTicks ? App.hitTicks(gid, target) : null;
    if (tk) return tk;
    if (at === 'legend') return { gid, kind: 'legend' };
    return null;
  };
  function textAtPoint(gid, el, target) {
    const p = App.lastPointer;
    if (!p || !el.contains(target)) return null;
    const inside = (n, pad) => { if (!n) return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && p.x >= r.left - pad && p.x <= r.right + pad && p.y >= r.top - pad && p.y <= r.bottom + pad; };
    const checks = [['title', '.g-gtitle text, text.gtitle'], ['xTitle', '.g-xtitle text'], ['y2Title', '.g-y2title text'], ['yTitle', '.g-ytitle text']];
    for (const [kind, sel] of checks) if ([...el.querySelectorAll(sel)].some((n) => inside(n, 5))) return kind;
    if (inside(el.querySelector('.legend .bg') || el.querySelector('.legend'), 0)) return 'legend';
    return null;
  }

  function elemsFor(sel) {
    const el = plotEl(sel.gid);
    if (!el || !el.layout) return [];
    const q = (s) => [...el.querySelectorAll(s)];
    switch (sel.kind) {
      case 'note': case 'fitLabel': {
        const i = (el.layout.annotations || []).findIndex((a) => (sel.kind === 'note' ? a._noteId : a._fitId) === sel.id);
        return i < 0 ? [] : q(`.annotation[data-index="${i}"]`);
      }
      case 'shape': case 'refline': {
        const i = (el.layout.shapes || []).findIndex((x) => (sel.kind === 'shape' ? x._shapeId : x._refId) === sel.id);
        return i < 0 ? [] : q(`.shapelayer [data-index="${i}"]`);
      }
      case 'arrow': {
        const i = (el.layout.annotations || []).findIndex((a) => a._arrowId === sel.id);
        return i < 0 ? [] : q(`.annotation[data-index="${i}"]`);
      }
      case 'title': return q('.gtitle');
      case 'xTitle': return q('.xtitle');
      case 'yTitle': return q('.ytitle');
      case 'y2Title': return q('.y2title');
      case 'xTicks': return q(`.${sel.axId || 'x'}tick text`);
      case 'yTicks': return q(`.${sel.axId || 'y'}tick text`);
      case 'y2Ticks': return q(`.${sel.axId || 'y2'}tick text`);
      case 'legend': return q('.legend .bg').length ? q('.legend .bg') : q('.legend');
      default: return [];
    }
  }

  App.paintTextSelection = function (gid) {
    const el = plotEl(gid);
    const page = el && el.parentElement;
    if (!page) return;
    page.querySelectorAll('.sel-box').forEach((b) => b.remove());
    const sel = App.selection;
    if (!sel || sel.gid !== gid) return;
    const pr = page.getBoundingClientRect();
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    elemsFor(sel).forEach((e) => {
      const rc = e.getBoundingClientRect();
      if (!rc.width && !rc.height) return;
      l = Math.min(l, rc.left); t = Math.min(t, rc.top); r = Math.max(r, rc.right); b = Math.max(b, rc.bottom);
    });
    if (!Number.isFinite(l)) return;
    const box = document.createElement('div');
    box.className = 'sel-box';
    Object.assign(box.style, { left: (l - pr.left - 3) + 'px', top: (t - pr.top - 3) + 'px', width: (r - l + 6) + 'px', height: (b - t + 6) + 'px' });
    page.appendChild(box);
  };

  function exists(sel) {
    const gr = sel && App.graph(sel.gid);
    if (!gr) return false;
    if (sel.kind === 'note') return (gr.g.notes || []).some((n) => n.id === sel.id);
    if (sel.kind === 'fitLabel') return gr.series.some((s) => s.id === sel.id && s.showLabel);
    if (DRAWN.includes(sel.kind)) return !!App.drawnObject(gr, sel);
    return true;
  }

  App.selectText = function (sel) {
    const prev = App.selection;
    App.selection = sel && exists(sel) ? sel : null;
    if (prev && (!App.selection || prev.gid !== App.selection.gid)) App.paintTextSelection(prev.gid);
    if (App.selection) { App.paintTextSelection(App.selection.gid); App.status(`Selected: ${NAMES[App.selection.kind]} — double-click to edit, Delete to remove`); }
    syncBar();
  };

  /* ---------- style access ---------- */
  function styleTarget(sel) {
    const gr = App.graph(sel.gid);
    if (!gr) return null;
    if (sel.kind === 'note') return (gr.g.notes || []).find((n) => n.id === sel.id) || null;
    if (sel.kind === 'fitLabel') { const s = gr.series.find((x) => x.id === sel.id); if (!s) return null; s.labelStyle = s.labelStyle || {}; return s.labelStyle; }
    gr.g.styles = gr.g.styles || {};
    gr.g.styles[sel.kind] = gr.g.styles[sel.kind] || {};
    return gr.g.styles[sel.kind];
  }
  const baseSize = (gr, kind) => (kind === 'title' ? gr.g.titleSize : kind === 'fitLabel' ? Math.round(gr.g.fontSize * 0.75) : gr.g.fontSize);
  App.drawnObject = (gr, sel) => {
    const list = { shape: gr.g.shapes, arrow: gr.g.arrows, refline: gr.g.refLines }[sel.kind] || [];
    return list.find((o) => o.id === sel.id) || null;
  };
  const drawnColor = (o, kind) => (kind === 'shape' ? o.line.color : o.color);
  const drawnWidth = (o, kind) => (kind === 'shape' ? o.line.width : o.width) ?? 1.5;
  function effective(gr, sel) {
    if (sel && DRAWN.includes(sel.kind)) { const o = App.drawnObject(gr, sel) || { line: {} }; return { font: gr.g.font, size: drawnWidth(o, sel.kind), color: drawnColor(o, sel.kind) || '#000000', bold: false, italic: false }; }
    if (!sel) return { font: gr.g.font, size: gr.g.fontSize, color: gr.g.fontColor, bold: false, italic: false };
    const st = styleTarget(sel) || {};
    return { font: st.font || gr.g.font, size: st.size || baseSize(gr, sel.kind), color: st.color || gr.g.fontColor, bold: !!st.bold, italic: !!st.italic };
  }
  const currentSel = () => { const gr = App.activeGraph(); return gr && App.selection && App.selection.gid === gr.id && exists(App.selection) ? App.selection : null; };

  /** Apply a style change to the selected text object, or to the whole graph when nothing is selected. */
  function apply(change) {
    const gr = App.activeGraph();
    if (!gr) return App.toast('Activate a graph window first', true);
    const sel = currentSel();
    const cur = effective(gr, sel);
    if (sel && DRAWN.includes(sel.kind)) {                 // lines, arrows, shapes: color + line width
      const o = App.drawnObject(gr, sel);
      if (!o) return;
      const setW = (w) => { w = Math.max(0.5, Math.min(20, Math.round(w * 2) / 2)); if (sel.kind === 'shape') o.line.width = w; else o.width = w; };
      if ('color' in change) { if (sel.kind === 'shape') o.line.color = change.color; else o.color = change.color; }
      if ('grow' in change) setW(cur.size + change.grow / 4);
      if ('size' in change) setW(change.size);
    } else if (sel) {
      const st = styleTarget(sel);
      if (!st) return;
      if ('font' in change) st.font = change.font;
      if ('size' in change) st.size = Math.max(4, Math.min(120, Math.round(change.size)));
      if ('grow' in change) st.size = Math.max(4, Math.min(120, cur.size + change.grow));
      if ('color' in change) st.color = change.color;
      if ('bold' in change) st.bold = change.bold === 'toggle' ? !cur.bold : change.bold;
      if ('italic' in change) st.italic = change.italic === 'toggle' ? !cur.italic : change.italic;
    } else {
      const g = gr.g;
      if ('font' in change) g.font = change.font;
      if ('size' in change) { const d = Math.round(change.size) - g.fontSize; g.fontSize += d; g.titleSize = Math.max(4, g.titleSize + d); }
      if ('grow' in change) { g.fontSize = Math.max(4, g.fontSize + change.grow); g.titleSize = Math.max(4, g.titleSize + change.grow); }
      if ('color' in change) g.fontColor = change.color;
      if ('bold' in change || 'italic' in change) {          // whole graph: every text element at once
        g.styles = g.styles || {};
        const all = g.styles.all = g.styles.all || {};
        ['bold', 'italic'].forEach((k) => {
          if (!(k in change)) return;
          all[k] = change[k] === 'toggle' ? !all[k] : !!change[k];
          ['title', 'xTitle', 'yTitle', 'y2Title', 'legend', 'xTicks', 'yTicks', 'y2Ticks'].forEach((key) => { g.styles[key] = g.styles[key] || {}; g.styles[key][k] = all[k]; });
          (g.notes || []).forEach((n) => { n[k] = all[k]; });
        });
      }
    }
    App.changed('graph', gr.id);
    syncBar();
  }
  App.formatText = apply;

  App.deleteSelectedText = function () {
    const sel = currentSel();
    if (!sel) return false;
    const gr = App.graph(sel.gid), g = gr.g;
    if (sel.kind === 'note') g.notes = g.notes.filter((n) => n.id !== sel.id);
    else if (sel.kind === 'shape') g.shapes = g.shapes.filter((n) => n.id !== sel.id);
    else if (sel.kind === 'arrow') g.arrows = g.arrows.filter((n) => n.id !== sel.id);
    else if (sel.kind === 'refline') g.refLines = g.refLines.filter((n) => n.id !== sel.id);
    else if (sel.kind === 'fitLabel') { const s = gr.series.find((x) => x.id === sel.id); if (s) s.showLabel = false; }
    else if (TEXT_KEY[sel.kind]) g[TEXT_KEY[sel.kind]] = '';
    else if (sel.kind === 'legend') g.legend = false;
    else if (/Ticks$/.test(sel.kind)) { App.selectText(null); App.setTickLabelsShown(sel, false); return true; }
    else return false;
    App.selectText(null);
    App.changed('graph', gr.id);
    App.status(`${NAMES[sel.kind]} deleted (Ctrl+Z to undo)`);
    return true;
  };

  /* ---------- Format toolbar ---------- */
  const opts = (list, cur) => list.map((v) => `<option${String(v) === String(cur) ? ' selected' : ''}>${esc(v)}</option>`).join('');
  function buildBar() {
    const bar = $('#fmtbar');
    if (!bar) return;
    bar.innerHTML = `<span class="fmt-target" id="fmtTarget" title="What the Format toolbar changes">Whole graph</span>
      <select id="fmtFont" title="Font">${opts(FONTS, 'Arial')}</select>
      <input id="fmtSize" type="number" min="4" max="120" list="fmtSizes" title="Font size"><datalist id="fmtSizes">${SIZES.map((s) => `<option value="${s}">`).join('')}</datalist>
      <button class="tb" id="fmtInc" title="Increase font size">${App.ICONS.fontUp}</button>
      <button class="tb" id="fmtDec" title="Decrease font size">${App.ICONS.fontDown}</button>
      <span class="tsep"></span>
      <button class="tb" id="fmtB" title="Bold (Ctrl+B)"><b style="font-family:Georgia,serif;font-size:14px">B</b></button>
      <button class="tb" id="fmtI" title="Italic (Ctrl+I)"><i style="font-family:Georgia,serif;font-size:14px">I</i></button>
      <label class="fmt-color" title="Font color"><span style="font-family:Georgia,serif;font-weight:700">A</span><input id="fmtColor" type="color" value="#000000"></label>
      <span class="tsep"></span>
      <button class="tb" id="fmtEdit" title="Edit text and properties (double-click)">${App.ICONS.textEdit}</button>
      <button class="tb" id="fmtDel" title="Delete selected text object (Delete)">${App.ICONS.trash}</button>`;
    $('#fmtFont').addEventListener('change', (e) => apply({ font: e.target.value }));
    $('#fmtSize').addEventListener('change', (e) => { if (+e.target.value > 0) apply({ size: +e.target.value }); });
    $('#fmtSize').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    $('#fmtInc').addEventListener('click', () => apply({ grow: 2 }));
    $('#fmtDec').addEventListener('click', () => apply({ grow: -2 }));
    $('#fmtB').addEventListener('click', () => apply({ bold: 'toggle' }));
    $('#fmtI').addEventListener('click', () => apply({ italic: 'toggle' }));
    $('#fmtColor').addEventListener('input', (e) => apply({ color: e.target.value }));
    $('#fmtEdit').addEventListener('click', () => {
      const sel = currentSel();
      if (sel) App.textDialog(sel);
      else if (App.activeGraph()) App.toast('Click a text object on the graph first (title, axis title, label, legend…)');
    });
    $('#fmtDel').addEventListener('click', () => { if (!App.deleteSelectedText()) App.toast('Click a text object on the graph first, then Delete'); });
  }

  function syncBar() {
    const bar = $('#fmtbar');
    if (!bar || !$('#fmtFont')) return;
    const gr = App.activeGraph();
    bar.classList.toggle('off', !gr);
    bar.querySelectorAll('select, input, button').forEach((c) => { c.disabled = !gr; });
    if (!gr) { $('#fmtTarget').textContent = 'Select a graph'; return; }
    const sel = currentSel();
    const e = effective(gr, sel);
    $('#fmtTarget').textContent = sel ? NAMES[sel.kind] + (DRAWN.includes(sel.kind) ? ' (size = line width)' : '') : 'Whole graph';
    ['#fmtFont', '#fmtB', '#fmtI'].forEach((q) => { $(q).disabled = !!(sel && DRAWN.includes(sel.kind)); });
    $('#fmtTarget').classList.toggle('has-sel', !!sel);
    const f = $('#fmtFont');
    if (![...f.options].some((o) => o.value === e.font)) f.insertAdjacentHTML('beforeend', `<option>${esc(e.font)}</option>`);
    f.value = e.font;
    if (document.activeElement !== $('#fmtSize')) $('#fmtSize').value = e.size;
    $('#fmtColor').value = /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#000000';
    const styles = gr.g.styles || {};
    $('#fmtB').classList.toggle('on', sel ? e.bold : !!(styles.all && styles.all.bold));
    $('#fmtI').classList.toggle('on', sel ? e.italic : !!(styles.all && styles.all.italic));
    $('#fmtDel').disabled = !sel; $('#fmtEdit').disabled = !sel;
  }
  App.syncFormatBar = syncBar;

  /* ---------- Text dialog ---------- */
  const toEditable = (t) => String(t || '').replace(/<br\s*\/?>/gi, '\n');
  const fromEditable = (t) => String(t || '').replace(/\r?\n/g, '<br>');

  /**
   * Edit a text object. sel = { gid, kind, id }. For a new label: sel.kind = 'note', opts = { isNew: true, x, y }.
   */
  App.textDialog = function (sel, o) {
    o = o || {};
    if (DRAWN.includes(sel.kind)) return App.objectDialog(sel);
    if (/Ticks$/.test(sel.kind) && App.tickLabelDialog) return App.tickLabelDialog(sel);
    if (sel.kind === 'legend' && App.legendDialog) return App.legendDialog(sel);
    const gr = App.graph(sel.gid);
    if (!gr) return;
    const g = gr.g;
    const isNote = sel.kind === 'note';
    const note = isNote && !o.isNew ? (g.notes || []).find((n) => n.id === sel.id) : null;
    if (isNote && !o.isNew && !note) return;
    const st = isNote ? (note || {}) : styleTarget(sel);
    const hasText = isNote || !!TEXT_KEY[sel.kind];
    const text = isNote ? (note ? note.text : '') : TEXT_KEY[sel.kind] ? g[TEXT_KEY[sel.kind]] : '';
    const e = o.isNew ? { font: g.font, size: g.fontSize, color: g.fontColor, bold: false, italic: false } : effective(gr, sel);
    const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
    const title = o.isNew ? 'Add Text' : `Text Object — ${NAMES[sel.kind]}`;
    const html = (hasText ? `<div class="txt-tools">
          <button type="button" data-wrap="b" title="Bold"><b>B</b></button><button type="button" data-wrap="i" title="Italic"><i>I</i></button>
          <button type="button" data-wrap="sup" title="Superscript">x<sup>2</sup></button><button type="button" data-wrap="sub" title="Subscript">x<sub>2</sub></button>
          ${App.symbolPalette()}</div>
        <textarea id="txText" rows="3" placeholder="Type text — Enter for a new line">${esc(toEditable(text))}</textarea>` :
        `<div class="muted" style="margin-bottom:8px">${sel.kind === 'legend' ? 'Legend entries come from the plot names (change them in Plot Details → Data → Legend text).' : sel.kind === 'fitLabel' ? 'The fit results text is generated from the fit.' : 'Tick label text comes from the axis scale (change the format in Plot Details → Scale).'}</div>`) +
      `<fieldset><legend>Font</legend>
        ${fld('Font', `<select id="txFont">${opts(FONTS.includes(e.font) ? FONTS : FONTS.concat([e.font]), e.font)}</select>`)}
        ${fld('Size', `<span class="pair"><input id="txSize" type="number" min="4" max="120" list="fmtSizes" value="${e.size}"><span class="row-btns" style="margin:0"><button type="button" id="txDec">A−</button><button type="button" id="txInc">A+</button></span></span>`)}
        ${fld('Color', `<input id="txColor" type="color" value="${/^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#000000'}">`)}
        <label class="chk"><input type="checkbox" id="txBold"${e.bold ? ' checked' : ''}> Bold</label>
        <label class="chk"><input type="checkbox" id="txItalic"${e.italic ? ' checked' : ''}> Italic</label></fieldset>` +
      (isNote ? `<fieldset><legend>Frame</legend>
        ${fld('Rotation (°)', `<input id="txAngle" type="number" step="15" value="${(note && note.angle) || 0}">`)}
        ${fld('Background', `<span class="pair"><select id="txBgOn">${opts(['None', 'Color'], note && note.bg ? 'Color' : 'None')}</select><input id="txBg" type="color" value="${(note && note.bg) || '#ffffff'}"></span>`)}
        <label class="chk"><input type="checkbox" id="txBorder"${note && note.border ? ' checked' : ''}> Border</label></fieldset>` : '');
    const buttons = [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }];
    if (!o.isNew && sel.kind !== 'xTicks' && sel.kind !== 'yTicks' && sel.kind !== 'y2Ticks') buttons.push({ label: 'Delete', value: 'delete' });

    App.dialog({
      title, width: 520, html, buttons,
      onOpen(d) {
        const ta = d.querySelector('#txText');
        const size = d.querySelector('#txSize');
        d.querySelector('#txInc').addEventListener('click', () => { size.value = Math.min(120, (+size.value || e.size) + 2); });
        d.querySelector('#txDec').addEventListener('click', () => { size.value = Math.max(4, (+size.value || e.size) - 2); });
        if (!ta) return;
        const wrapSel = (tag) => {
          const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
          ta.value = v.slice(0, a) + `<${tag}>` + v.slice(a, b) + `</${tag}>` + v.slice(b);
          ta.focus(); ta.selectionStart = a + tag.length + 2; ta.selectionEnd = b + tag.length + 2;
        };
        const ins = (c) => { const a = ta.selectionStart, b = ta.selectionEnd; ta.value = ta.value.slice(0, a) + c + ta.value.slice(b); ta.focus(); ta.selectionStart = ta.selectionEnd = a + c.length; };
        d.querySelector('.txt-tools').addEventListener('click', (ev) => {
          const b = ev.target.closest('button');
          if (!b) return;
          if (b.dataset.wrap) wrapSel(b.dataset.wrap); else if (b.dataset.ins) ins(b.dataset.ins);
        });
        setTimeout(() => { ta.focus(); ta.select(); });
      },
      onButton(v, d) {
        if (v === 'cancel') return;
        if (v === 'delete') { App.selection = sel; App.deleteSelectedText(); return; }
        const val = (id) => d.querySelector(id);
        const style = { font: val('#txFont').value, size: Math.max(4, Math.min(120, +val('#txSize').value || e.size)), color: val('#txColor').value,
                        bold: val('#txBold').checked, italic: val('#txItalic').checked };
        let target = st;
        if (isNote) {
          const t = fromEditable(val('#txText').value).trim();
          if (!t) { if (note) { App.selection = sel; App.deleteSelectedText(); } return; }
          if (o.isNew) {
            target = { id: App.newId('n'), text: t, x: o.x, y: o.y };
            g.notes = g.notes || [];
            g.notes.push(target);
            sel = { gid: gr.id, kind: 'note', id: target.id };
          } else target.text = t;
          target.angle = +val('#txAngle').value || 0;
          target.bg = val('#txBgOn').value === 'Color' ? val('#txBg').value : '';
          target.border = val('#txBorder').checked ? (style.color || '#000000') : '';
        } else if (TEXT_KEY[sel.kind]) g[TEXT_KEY[sel.kind]] = fromEditable(val('#txText').value).trim();
        Object.assign(target, style);
        App.changed('graph', gr.id);
        App.selectText(sel);
      }
    });
  };

  App.textMenu = function (sel, x, y) {
    const ticks = /Ticks$/.test(sel.kind);
    App.contextMenu([
      { label: ticks ? 'Tick Labels...' : 'Properties...', icon: 'textEdit', cmd: () => App.textDialog(sel) },
      ticks ? { label: 'Axis Scale...', cmd: () => App.plotDetails(sel.gid, { node: 'layer', k: sel.k || 0, tab: 'Scale', axis: sel.which === 'x' ? 'x' : sel.which === 'y' ? 'y' : 'y2' }) } : null,
      { label: 'Increase Font Size', icon: 'fontUp', cmd: () => apply({ grow: 2 }) },
      { label: 'Decrease Font Size', icon: 'fontDown', cmd: () => apply({ grow: -2 }) },
      { label: 'Bold', checked: () => effective(App.graph(sel.gid), sel).bold, cmd: () => apply({ bold: 'toggle' }) },
      { label: 'Italic', checked: () => effective(App.graph(sel.gid), sel).italic, cmd: () => apply({ italic: 'toggle' }) }, '-',
      { label: ticks ? 'Hide Tick Labels' : 'Delete', icon: 'trash', key: 'Del', cmd: () => App.deleteSelectedText() }
    ].filter(Boolean), x, y);
  };

  /* ---------- wiring ---------- */
  App.on('graphClick', ({ id, target }) => App.selectText(App.hitText(id, target)));
  App.on('active', (id) => { if (App.selection && App.selection.gid !== id) App.selectText(null); else syncBar(); });
  App.on('project', () => { App.selection = null; syncBar(); });
  App.on('graph', () => { if (App.selection && !exists(App.selection)) App.selectText(null); else syncBar(); });
  App.on('ready', () => { buildBar(); syncBar(); });
})();
