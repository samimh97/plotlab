/* PlotLab — worksheet formatting and tools (owner: Claude): column display formats (decimal / scientific / engineering /
   thousands / percent / fractions of π / degrees-minutes-seconds / hex / binary / date / time), conditional formatting
   (highlight rules, duplicates, top/bottom N, above/below average, heatmap), cell notes, Find & Replace, Go To Row,
   fill with number sequence / repeated pattern / dates. */
(function () {
  'use strict';
  const App = window.App;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('');

  /* ---------- number display ---------- */
  const SI = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function formatNum(v, f) {
    if (!fin(v)) return null;
    const dg = f.digits === '' || f.digits == null ? null : +f.digits;
    const dec = (x) => (dg == null ? String(+x.toPrecision(10)) : f.sig ? String(+x.toPrecision(Math.max(1, dg))) : x.toFixed(dg));
    switch (f.type) {
      case 'decimal': return dec(v);
      case 'thousands': return dg == null ? v.toLocaleString('en-US', { maximumFractionDigits: 10 }) : v.toLocaleString('en-US', { minimumFractionDigits: dg, maximumFractionDigits: dg });
      case 'sci': return v.toExponential(dg == null ? 3 : dg).replace('e+', 'E+').replace('e-', 'E-');
      case 'eng': { if (v === 0) return '0'; const a = Math.abs(v); const [m, p] = SI.find(([q]) => a >= q) || SI[SI.length - 1]; return dec(v / m) + p; }
      case 'percent': return dec(v * 100) + '%';
      case 'pi': {
        const q = v / Math.PI, den = [1, 2, 3, 4, 6, 8, 12].find((d) => Math.abs(q * d - Math.round(q * d)) < 1e-6);
        if (den == null) return dec(q) + 'π';
        let n = Math.round(q * den); const g = gcd(Math.abs(n), den) || 1; const d = den / g; n /= g;
        if (n === 0) return '0';
        const numer = (n === 1 ? '' : n === -1 ? '−' : String(n).replace('-', '−')) + 'π';
        return d === 1 ? numer : numer + '/' + d;
      }
      case 'dms': { const s = v < 0 ? '−' : '', a = Math.abs(v), D = Math.floor(a), M = Math.floor((a - D) * 60), S = (a - D - M / 60) * 3600; return `${s}${D}°${M}′${S.toFixed(dg ?? 1)}″`; }
      case 'hex': return (v < 0 ? '-' : '') + '0x' + Math.round(Math.abs(v)).toString(16).toUpperCase();
      case 'bin': return (v < 0 ? '-' : '') + Math.round(Math.abs(v)).toString(2);
      case 'date': case 'time': case 'datetime': {
        const ms = f.epoch === 'excel' ? (v - 25569) * 86400000 : f.epoch === 'unix' ? v * 1000 : v;
        const dt = new Date(ms); if (isNaN(dt)) return null;
        const p2 = (x) => String(x).padStart(2, '0');
        const ds = `${dt.getUTCFullYear()}-${p2(dt.getUTCMonth() + 1)}-${p2(dt.getUTCDate())}`, ts = `${p2(dt.getUTCHours())}:${p2(dt.getUTCMinutes())}:${p2(dt.getUTCSeconds())}`;
        return f.type === 'date' ? ds : f.type === 'time' ? ts : ds + ' ' + ts;
      }
      default: return null;
    }
  }
  App.formatNum = formatNum;

  /* ---------- conditional formatting ---------- */
  const PAL = { 'Blue-Red': ['#3b4cc0', '#f7f7f7', '#b40426'], Viridis: ['#440154', '#21918c', '#fde725'], 'Green-Yellow-Red': ['#1a9850', '#ffffbf', '#d73027'], 'White-Blue': ['#ffffff', '#6baed6', '#08306b'], 'White-Red': ['#ffffff', '#fb6a4a', '#67000d'] };
  const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function mix(cols, t) {
    t = Math.max(0, Math.min(1, t)); const seg = t * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(seg)), u = seg - i;
    const a = hex2(cols[i]), b = hex2(cols[i + 1]), c = a.map((x, k) => Math.round(x + (b[k] - x) * u));
    return { bg: `rgb(${c.join(',')})`, fg: (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) < 140 ? '#fff' : '#000' };
  }
  function prepare(col) {
    const rules = col.cond || []; if (!rules.length) return null;
    const nums = col.cells.map(App.toNum), vals = nums.filter(fin);
    const ctx = { nums, min: Math.min(...vals), max: Math.max(...vals), mean: vals.reduce((a, b) => a + b, 0) / (vals.length || 1) };
    const sorted = vals.slice().sort((a, b) => a - b);
    const counts = new Map(); col.cells.forEach((v) => { if (v !== '' && v != null) counts.set(v, (counts.get(v) || 0) + 1); });
    return (r, raw) => {
      const v = nums[r];
      for (const R of rules) {
        let hit = false;
        switch (R.rule) {
          case 'gt': hit = v > +R.a; break; case 'lt': hit = v < +R.a; break; case 'ge': hit = v >= +R.a; break; case 'le': hit = v <= +R.a; break;
          case 'eq': hit = fin(+R.a) ? v === +R.a : String(raw) === R.a; break; case 'ne': hit = fin(+R.a) ? fin(v) && v !== +R.a : String(raw) !== R.a; break;
          case 'between': hit = v >= Math.min(+R.a, +R.b) && v <= Math.max(+R.a, +R.b); break;
          case 'contains': hit = String(raw).toLowerCase().includes(String(R.a).toLowerCase()); break;
          case 'dup': hit = raw !== '' && counts.get(raw) > 1; break; case 'unique': hit = raw !== '' && counts.get(raw) === 1; break;
          case 'top': hit = fin(v) && v >= sorted[Math.max(0, sorted.length - Math.max(1, +R.a || 10))]; break;
          case 'bottom': hit = fin(v) && v <= sorted[Math.min(sorted.length - 1, Math.max(1, +R.a || 10) - 1)]; break;
          case 'above': hit = v > ctx.mean; break; case 'below': hit = v < ctx.mean; break;
          case 'blank': hit = raw === '' || raw == null; break;
          case 'heatmap': if (fin(v)) { const lo = R.a !== '' && R.a != null && fin(+R.a) ? +R.a : ctx.min, hi = R.b !== '' && R.b != null && fin(+R.b) ? +R.b : ctx.max; const c = mix(PAL[R.palette] || PAL['Blue-Red'], (v - lo) / ((hi - lo) || 1)); return `background:${c.bg};color:${c.fg}`; } break;
        }
        if (hit) return `background:${R.bg || '#ffeb9c'};color:${R.fg || '#9c5700'}${R.bold ? ';font-weight:bold' : ''}`;
      }
      return '';
    };
  }

  /* ---------- the grid hook ---------- */
  App.cellHook = function (book, cols) {
    const notes = book.notes || {};
    const per = cols.map((c) => ({ f: c.dispFmt && c.dispFmt.type && c.dispFmt.type !== 'default' ? c.dispFmt : null, cond: prepare(c), id: c.id }));
    if (!per.some((p) => p.f || p.cond) && !Object.keys(notes).length) return null;
    return (i, r, v) => {
      const p = per[i]; if (!p) return null;
      const note = notes[p.id + ':' + r];
      let text = null, style = '';
      if (p.f && v !== '' && v != null) text = formatNum(App.toNum(v), p.f);
      if (p.cond) style = p.cond(r, v);
      if (!text && !style && !note) return null;
      return { text, style, cls: note ? 'has-note' : '', title: note || (text != null ? String(v) : '') };
    };
  };

  /* ---------- helpers on the active selection ---------- */
  function ctx() {
    const b = App.activeBook(); if (!b) throw new Error('Activate a workbook first');
    const g = App.grids[b.id]; const sel = g ? g.selection() : { cols: [] };
    const cols = (sel.cols.length ? sel.cols.map((id) => App.colById(id)) : [b.columns[g ? Math.max(0, sel.cur.c) : 0]]).filter(Boolean);
    return { b, g, sel, cols, cur: sel.cur || { r: 0, c: 0 } };
  }
  const done = (b, msg) => { App.changed('book', b.id); if (msg) App.status(msg); };

  App.displayFormatDialog = function () {
    const { b, cols } = ctx(); const f = cols[0].dispFmt || {};
    const TYPES = [['default', 'Default (as typed)'], ['decimal', 'Decimal: 1000'], ['thousands', 'Decimal: 1,000'], ['sci', 'Scientific: 1E3'], ['eng', 'Engineering: 1k'],
      ['percent', 'Percent: 12.5%'], ['pi', 'Fractions of π'], ['dms', 'Degrees ° ′ ″'], ['hex', 'Hexadecimal'], ['bin', 'Binary'], ['date', 'Date'], ['time', 'Time'], ['datetime', 'Date + Time']];
    App.dialog({ title: 'Column Display Format — ' + cols.map((c) => c.longName || c.name).join(', '),
      html: fld('Display', `<select id="df-type">${opts(TYPES, f.type || 'default')}</select>`) + fld('Digits', `<input id="df-digits" type="number" min="0" max="15" value="${esc(f.digits ?? '')}" placeholder="default">`) +
        fld('Digits are significant figures', `<input id="df-sig" type="checkbox"${f.sig ? ' checked' : ''}>`) +
        fld('Date values are', `<select id="df-epoch">${opts([['ms', 'JavaScript ms since 1970'], ['unix', 'Unix seconds'], ['excel', 'Excel / Origin day numbers']], f.epoch || 'excel')}</select>`) +
        '<p class="hint">Only the display changes. The values stay as they are, and you see the raw value when you edit a cell.</p>',
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) { if (v !== 'ok') return; const q = (id) => d.querySelector('#df-' + id);
        const o = { type: q('type').value, digits: q('digits').value, sig: q('sig').checked, epoch: q('epoch').value };
        cols.forEach((c) => { if (o.type === 'default') delete c.dispFmt; else c.dispFmt = Object.assign({}, o); });
        done(b, 'Display format: ' + o.type); } });
  };

  App.condFormatDialog = function (preset) {
    const { b, cols } = ctx();
    const RULES = [['gt', 'Greater than'], ['lt', 'Less than'], ['ge', 'Greater or equal'], ['le', 'Less or equal'], ['between', 'Between'], ['eq', 'Equal to'], ['ne', 'Not equal to'],
      ['contains', 'Text contains'], ['dup', 'Duplicate values'], ['unique', 'Unique values'], ['top', 'Top N'], ['bottom', 'Bottom N'], ['above', 'Above average'], ['below', 'Below average'], ['blank', 'Blank cells'], ['heatmap', 'Heatmap (color scale)']];
    App.dialog({ title: 'Conditional Formatting — ' + cols.map((c) => c.longName || c.name).join(', '),
      html: fld('Rule', `<select id="cf-rule">${opts(RULES, preset || 'gt')}</select>`) + fld('Value (or N / heatmap min)', '<input id="cf-a" placeholder="">') + fld('Second value (between / heatmap max)', '<input id="cf-b">') +
        fld('Fill color', '<input id="cf-bg" type="color" value="#ffeb9c">') + fld('Text color', '<input id="cf-fg" type="color" value="#9c5700">') + fld('Bold', '<input id="cf-bold" type="checkbox">') +
        fld('Heatmap palette', `<select id="cf-pal">${opts(Object.keys(PAL).map((k) => [k, k]), 'Blue-Red')}</select>`) + fld('Replace existing rules', '<input id="cf-replace" type="checkbox">'),
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) { if (v !== 'ok') return; const q = (id) => d.querySelector('#cf-' + id);
        const R = { rule: q('rule').value, a: q('a').value, b: q('b').value, bg: q('bg').value, fg: q('fg').value, bold: q('bold').checked, palette: q('pal').value };
        cols.forEach((c) => { c.cond = (q('replace').checked ? [] : (c.cond || [])).concat([R]); });
        done(b, 'Conditional formatting added: ' + R.rule); } });
  };
  App.clearFormatting = function () { const { b, cols } = ctx(); cols.forEach((c) => { delete c.cond; delete c.dispFmt; }); done(b, 'Formatting cleared'); };

  /* ---------- cell notes ---------- */
  App.cellNoteDialog = function () {
    const { b, cols, cur } = ctx(); const c = b.columns[cur.c] || cols[0]; const key = c.id + ':' + cur.r;
    b.notes = b.notes || {};
    App.dialog({ title: `Cell Note — ${c.longName || c.name}, row ${cur.r + 1}`, html: `<textarea id="cn-t" rows="5" style="width:100%">${esc(b.notes[key] || '')}</textarea><p class="hint">Cells with notes show a red corner; hover to read the note. Leave it empty to delete the note.</p>`,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) { if (v !== 'ok') return; const t = d.querySelector('#cn-t').value.trim(); if (t) b.notes[key] = t; else delete b.notes[key]; done(b, t ? 'Note saved' : 'Note deleted'); } });
  };

  /* ---------- find / replace / go to ---------- */
  function findAll(b, what, o) {
    const out = []; if (!what) return out;
    const rx = new RegExp(o.regex ? what : what.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), o.matchCase ? 'g' : 'gi');
    const whole = o.whole ? new RegExp('^(?:' + rx.source + ')$', rx.flags.replace('g', '')) : null;
    b.columns.forEach((c, ci) => { if (o.cols && !o.cols.includes(c.id)) return; c.cells.forEach((v, r) => { const s = String(v ?? ''); rx.lastIndex = 0; if (whole ? whole.test(s) : rx.test(s)) out.push({ ci, r }); }); });
    return { list: out, rx, whole };
  }
  App.findReplaceDialog = function (replaceMode) {
    const { b, g, sel } = ctx(); let pos = -1;
    App.dialog({ title: replaceMode ? 'Replace' : 'Find', modal: false,
      html: fld('Find what', '<input id="fr-f" style="width:100%">') + (replaceMode ? fld('Replace with', '<input id="fr-r" style="width:100%">') : '') +
        fld('Match case', '<input id="fr-case" type="checkbox">') + fld('Match entire cell', '<input id="fr-whole" type="checkbox">') + fld('Regular expression', '<input id="fr-rx" type="checkbox">') +
        fld('Selected columns only', `<input id="fr-sel" type="checkbox"${sel.cols.length && sel.cols.length < b.columns.length ? ' checked' : ''}>`) + '<div id="fr-msg" class="hint"></div>',
      buttons: [{ label: 'Find Next', value: 'next', primary: true }].concat(replaceMode ? [{ label: 'Replace All', value: 'all' }] : []).concat([{ label: 'Close', value: 'cancel' }]),
      onButton(v, d) {
        if (v === 'cancel') return;
        const q = (id) => d.querySelector('#fr-' + id);
        const o = { matchCase: q('case').checked, whole: q('whole').checked, regex: q('rx').checked, cols: q('sel').checked ? sel.cols : null };
        let res; try { res = findAll(b, q('f').value, o); } catch (e) { q('msg').textContent = 'Invalid pattern: ' + e.message; return false; }
        if (v === 'next') {
          if (!res.list.length) { q('msg').textContent = 'Not found.'; return false; }
          pos = (pos + 1) % res.list.length; const hit = res.list[pos];
          if (g) { g.selectRows([hit.r]); }
          App.lastFind = hit; q('msg').textContent = `${pos + 1} of ${res.list.length}: column ${App.colLetter(hit.ci)}, row ${hit.r + 1}`;
          return false;
        }
        const rep = q('r').value; let n = 0;
        res.list.forEach(({ ci, r }) => { const c = b.columns[ci]; const s = String(c.cells[r] ?? ''); c.cells[r] = res.whole ? rep : s.replace(res.rx, rep); n++; });
        done(b, `Replaced ${n} cell(s)`); q('msg').textContent = `Replaced ${n} cell(s).`; return false;
      } });
  };
  App.findReplace = function (b, what, rep, o) { const res = findAll(b, what, o || {}); res.list.forEach(({ ci, r }) => { const c = b.columns[ci]; c.cells[r] = res.whole ? rep : String(c.cells[r] ?? '').replace(res.rx, rep); }); App.changed('book', b.id); return res.list.length; };
  App.goToRowDialog = function () {
    const { b, g } = ctx();
    App.ask('Go To Row', 'Row number (1 – ' + (App.lastFilled(b) + 1) + ')', '1', (v) => { const r = Math.round(+v) - 1; if (fin(r) && r >= 0 && g) { g.selectRows([r]); App.status('Row ' + (r + 1)); } });
  };

  /* ---------- fill ---------- */
  function fillRows(b, n) { const last = App.lastFilled(b); return Math.max(n || 0, last + 1, 1); }
  App.fillSequenceDialog = function (kind) {
    const { b, cols, sel } = ctx(); kind = kind || 'numbers';
    const html = kind === 'numbers' ? fld('From', '<input id="fs-a" type="number" step="any" value="1">') + fld('Increment', '<input id="fs-i" type="number" step="any" value="1">') + fld('Rows', `<input id="fs-n" type="number" min="1" value="${fillRows(b)}">`)
      : kind === 'pattern' ? fld('Values (comma separated)', '<input id="fs-p" value="A, B, C">') + fld('Repeat each value', '<input id="fs-e" type="number" min="1" value="1">') + fld('Rows', `<input id="fs-n" type="number" min="1" value="${fillRows(b)}">`)
      : fld('Start date', '<input id="fs-d" type="date" value="' + new Date().toISOString().slice(0, 10) + '">') + fld('Step', '<input id="fs-i" type="number" value="1" min="1">') +
        fld('Unit', `<select id="fs-u">${opts([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['hour', 'Hour']], 'day')}</select>`) + fld('Rows', `<input id="fs-n" type="number" min="1" value="${fillRows(b)}">`);
    App.dialog({ title: { numbers: 'Fill with Number Sequence', pattern: 'Fill with Repeated Pattern', dates: 'Fill with Dates' }[kind], html,
      buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return; const q = (id) => d.querySelector('#fs-' + id); const n = Math.max(1, Math.min(1e6, Math.round(+q('n').value)));
        let vals;
        if (kind === 'numbers') { const a = +q('a').value, inc = +q('i').value; vals = [...Array(n).keys()].map((i) => String(+(a + inc * i).toPrecision(12))); }
        else if (kind === 'pattern') { const p = q('p').value.split(',').map((x) => x.trim()), e = Math.max(1, +q('e').value || 1); vals = [...Array(n).keys()].map((i) => p[Math.floor(i / e) % p.length]); }
        else {
          const st = new Date(q('d').value + 'T00:00:00Z'), inc = +q('i').value || 1, u = q('u').value;
          vals = [...Array(n).keys()].map((i) => { const t = new Date(st); if (u === 'day') t.setUTCDate(t.getUTCDate() + i * inc); else if (u === 'week') t.setUTCDate(t.getUTCDate() + 7 * i * inc); else if (u === 'month') { const day = st.getUTCDate(); t.setUTCDate(1); t.setUTCMonth(t.getUTCMonth() + i * inc); const dim = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(day, dim)); } else if (u === 'year') t.setUTCFullYear(t.getUTCFullYear() + i * inc); else t.setUTCHours(t.getUTCHours() + i * inc); return u === 'hour' ? t.toISOString().slice(0, 16).replace('T', ' ') : t.toISOString().slice(0, 10); });
        }
        const r0 = sel.rows ? sel.rows[0] : 0;
        cols.forEach((c) => { for (let i = 0; i < n; i++) c.cells[r0 + i] = vals[i]; if (kind === 'pattern') c.role = c.role === 'X' ? c.role : 'Label'; });
        if (App.normalizeRows) App.normalizeRows(b, 32);
        done(b, `Filled ${n} rows`);
      } });
  };

  /* ---------- menus ---------- */
  const prev = App.extraMenus;
  App.extraMenus = function (act) {
    const base = prev ? prev(act) : [];
    if (!act || act.kind !== 'book') return base;
    return base.concat([{ label: 'Format', items: [
      { label: 'Display Format…', cmd: () => App.displayFormatDialog() },
      { label: 'Conditional Formatting', sub: [{ label: 'Highlight Cells…', cmd: () => App.condFormatDialog('gt') }, { label: 'Between…', cmd: () => App.condFormatDialog('between') },
        { label: 'Duplicate Values…', cmd: () => App.condFormatDialog('dup') }, { label: 'Top N…', cmd: () => App.condFormatDialog('top') }, { label: 'Above Average…', cmd: () => App.condFormatDialog('above') },
        { label: 'Heatmap…', cmd: () => App.condFormatDialog('heatmap') }] },
      { label: 'Clear Formatting', cmd: () => App.clearFormatting() }, '-',
      { label: 'Insert / Edit Cell Note…', cmd: () => App.cellNoteDialog() }, '-',
      { label: 'Find…', key: 'Ctrl+F', cmd: () => App.findReplaceDialog(false) }, { label: 'Replace…', key: 'Ctrl+H', cmd: () => App.findReplaceDialog(true) },
      { label: 'Go To Row…', key: 'Ctrl+G', cmd: () => App.goToRowDialog() }, '-',
      { label: 'Fill with Number Sequence…', cmd: () => App.fillSequenceDialog('numbers') }, { label: 'Fill with Repeated Pattern…', cmd: () => App.fillSequenceDialog('pattern') },
      { label: 'Fill with Dates…', cmd: () => App.fillSequenceDialog('dates') }] }]);
  };
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || e.altKey || !App.activeBook || !App.activeBook()) return;
    const act = App.activeItem && App.activeItem(); if (!act || act.kind !== 'book') return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '')) return;
    const k = e.key.toLowerCase();
    if (k === 'f') { e.preventDefault(); App.findReplaceDialog(false); } else if (k === 'h') { e.preventDefault(); App.findReplaceDialog(true); } else if (k === 'g') { e.preventDefault(); App.goToRowDialog(); }
  });
})();
