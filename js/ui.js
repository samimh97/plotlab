/* PlotLab — UI framework: icons, menus, dialogs, panels, status bar (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  App.esc = esc;

  /* ---------------- icons (16×16) ---------------- */
  const S = (body) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const AX = '<path d="M2.5 1.5v12h12" stroke="#444" stroke-width="1"/>';
  App.ICONS = {
    newproj: S('<path d="M3.5 1.5h6l3 3v10h-9z" stroke="#555" fill="#fff"/><path d="M9.5 1.5v3h3" stroke="#555"/><path d="M10 9.5h4M12 7.5v4" stroke="#1a7f37" stroke-width="1.6"/>'),
    book: S('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#3a6ea5"/><path d="M1.5 5.5h13M5.5 2.5v11M10 2.5v11M1.5 8.5h13M1.5 11h13" stroke="#3a6ea5" stroke-width=".8"/><rect x="1.5" y="2.5" width="13" height="3" fill="#3a6ea5"/>'),
    graph: S('<rect x="1.5" y="1.5" width="13" height="13" fill="#fff" stroke="#888"/><path d="M3.5 3v9.5h9.5" stroke="#333"/><path d="M4 11l3-4 2.5 2L13 4" stroke="#e41a1c" stroke-width="1.3"/>'),
    open: S('<path d="M1.5 4.5v8.5h11l2-6.5h-11L1.5 13" stroke="#8a6d1f" fill="#f6d77a"/><path d="M1.5 4.5V3h4l1 1.5h5V6.5" stroke="#8a6d1f"/>'),
    save: S('<path d="M2 2h10l2 2v10H2z" fill="#4a78c2" stroke="#2c4f8a"/><rect x="4.5" y="2.5" width="6" height="4" fill="#fff"/><rect x="4" y="9.5" width="8" height="4" fill="#dfe8f6"/>'),
    import: S('<path d="M8 1.5v8M5 6.5l3 3 3-3" stroke="#1a7f37" stroke-width="1.5"/><path d="M2 10.5v3.5h12v-3.5" stroke="#555"/>'),
    export: S('<path d="M8 10V2M5 5l3-3 3 3" stroke="#b35900" stroke-width="1.5"/><path d="M2 10.5v3.5h12v-3.5" stroke="#555"/>'),
    image: S('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#666"/><path d="M2 12l4-4 3 3 2-2 3.5 3.5" stroke="#1f4fd8"/><circle cx="11" cy="5.5" r="1.3" fill="#ffb000"/>'),
    undo: S('<path d="M5 3L2 6l3 3" stroke="#333" stroke-width="1.3"/><path d="M2.5 6H10a4 4 0 010 8H7" stroke="#333" stroke-width="1.3"/>'),
    redo: S('<path d="M11 3l3 3-3 3" stroke="#333" stroke-width="1.3"/><path d="M13.5 6H6a4 4 0 000 8h3" stroke="#333" stroke-width="1.3"/>'),
    refresh: S('<path d="M13 8a5 5 0 11-1.5-3.6" stroke="#1a7f37" stroke-width="1.4"/><path d="M12 1.5v3.2H8.8" stroke="#1a7f37" stroke-width="1.4"/>'),
    copy: S('<rect x="5.5" y="5.5" width="8" height="9" fill="#fff" stroke="#555"/><path d="M10.5 5.5V2.5h-8v9h3" stroke="#555"/>'),
    paste: S('<rect x="2.5" y="2.5" width="9" height="11.5" fill="#e9d2a6" stroke="#8a6d1f"/><rect x="5.5" y="6.5" width="8" height="8" fill="#fff" stroke="#555"/><rect x="5" y="1.5" width="4" height="2.5" fill="#888"/>'),
    addcol: S('<rect x="1.5" y="2.5" width="9" height="11" fill="#fff" stroke="#3a6ea5"/><path d="M6 2.5v11" stroke="#3a6ea5"/><path d="M12.5 5v6M9.5 8h6" stroke="#1a7f37" stroke-width="1.6"/>'),
    stats: S('<path d="M12 2.5H4l4.5 5.5L4 13.5h8" stroke="#333" stroke-width="1.4"/>'),
    fit: S(AX + '<circle cx="5" cy="10" r="1" fill="#000"/><circle cx="7.5" cy="6.5" r="1" fill="#000"/><circle cx="10" cy="5" r="1" fill="#000"/><circle cx="12.5" cy="5.5" r="1" fill="#000"/><path d="M3.5 12c2-5 5-8 10-7.5" stroke="#e41a1c" stroke-width="1.2"/>'),
    formula: S('<text x="2" y="12.5" font-size="11" font-style="italic" font-family="Georgia,serif" fill="#333">f(x)</text>'),
    pointer: S('<path d="M4 1.5v11l2.8-2.6 2 4.4 1.8-.8-2-4.3h3.9z" fill="#fff" stroke="#000"/>'),
    zoom: S('<circle cx="6.5" cy="6.5" r="4.5" fill="#e8f1ff" stroke="#333" stroke-width="1.3"/><path d="M10 10l4.5 4.5" stroke="#333" stroke-width="2"/><path d="M4.5 6.5h4M6.5 4.5v4" stroke="#1f4fd8" stroke-width="1.2"/>'),
    pan: S('<path d="M8 1.5v13M1.5 8h13M8 1.5L6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2" stroke="#333" stroke-width="1.2"/>'),
    reader: S('<circle cx="8" cy="8" r="5" stroke="#e41a1c"/><path d="M8 1v4M8 11v4M1 8h4M11 8h4" stroke="#333" stroke-width="1.2"/><circle cx="8" cy="8" r=".9" fill="#e41a1c"/>'),
    text: S('<path d="M3 3.5V2h10v1.5M8 2v12M6 14h4" stroke="#1f4fd8" stroke-width="1.6"/>'),
    drawLine: S('<path d="M2.5 13.5l11-11" stroke="#222" stroke-width="1.6"/>'),
    drawArrow: S('<path d="M2.5 13.5L12 4" stroke="#222" stroke-width="1.6"/><path d="M7.5 3h6v6z" fill="#222"/>'),
    drawRect: S('<rect x="2.5" y="4" width="11" height="8" stroke="#222" stroke-width="1.4"/>'),
    drawEllipse: S('<ellipse cx="8" cy="8" rx="5.8" ry="4.3" stroke="#222" stroke-width="1.4"/>'),
    drawFree: S('<path d="M2 11c2-6 4 2 6-2s3-5 6-3" stroke="#222" stroke-width="1.5" fill="none"/>'),
    refline: S('<path d="M1.5 8h13" stroke="#d62728" stroke-width="1.4" stroke-dasharray="2.5 1.5"/><path d="M2 13l3-4 3 2 3-6 3 2" stroke="#1f4fd8" stroke-width="1.2" fill="none"/>'),
    layers: S('<rect x="1.5" y="1.5" width="9" height="7" fill="#fff" stroke="#333"/><rect x="5.5" y="7.5" width="9" height="7" fill="#dfe8fb" stroke="#1f4fd8"/>'),
    rescale: S('<rect x="4.5" y="4.5" width="7" height="7" stroke="#888" stroke-dasharray="1.5 1.5"/><path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11" stroke="#333" stroke-width="1.4"/>'),
    legend: S('<rect x="1.5" y="3.5" width="13" height="9" fill="#fff" stroke="#555"/><path d="M3.5 6.5h3" stroke="#e41a1c" stroke-width="1.5"/><path d="M3.5 9.5h3" stroke="#1f4fd8" stroke-width="1.5"/><path d="M8 6.5h5M8 9.5h5" stroke="#999"/>'),
    details: S('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#555"/><path d="M1.5 5.5h13" stroke="#555"/><path d="M4 8h5M4 10.5h7" stroke="#1f4fd8"/>'),
    line: S(AX + '<path d="M3.5 11l3-5 3 3 4-6" stroke="#e41a1c" stroke-width="1.4"/>'),
    scatter: S(AX + '<rect x="3.6" y="9" width="2" height="2" fill="#000"/><rect x="6.5" y="5" width="2" height="2" fill="#000"/><rect x="9.5" y="7.5" width="2" height="2" fill="#000"/><rect x="12" y="3" width="2" height="2" fill="#000"/>'),
    linesymbol: S(AX + '<path d="M4.5 10l3-4 3 2.5 3-5" stroke="#1f4fd8" stroke-width="1.1"/><rect x="3.5" y="9" width="2" height="2" fill="#000"/><rect x="6.5" y="5" width="2" height="2" fill="#000"/><rect x="9.5" y="7.5" width="2" height="2" fill="#000"/><rect x="12.5" y="2.5" width="2" height="2" fill="#000"/>'),
    spline: S(AX + '<path d="M3.5 11C6 2 9 13 14 4" stroke="#008000" stroke-width="1.4"/>'),
    step: S(AX + '<path d="M3.5 11h3V7h3v2h3V3.5h1.5" stroke="#d400d4" stroke-width="1.3"/>'),
    area: S(AX + '<path d="M3.5 13.5V9l3-3 3 2.5 4.5-5v10z" fill="#9db7e8" stroke="#1f4fd8"/>'),
    bar: S(AX + '<rect x="4" y="7" width="2.3" height="6.5" fill="#e41a1c"/><rect x="7.5" y="3.5" width="2.3" height="10" fill="#1f4fd8"/><rect x="11" y="9" width="2.3" height="4.5" fill="#008000"/>'),
    hbar: S(AX + '<rect x="3" y="3" width="7" height="2.3" fill="#e41a1c"/><rect x="3" y="6.5" width="10.5" height="2.3" fill="#1f4fd8"/><rect x="3" y="10" width="5" height="2.3" fill="#008000"/>'),
    histogram: S(AX + '<path d="M3.5 13.5V10h2.2V6h2.2V3.5h2.2V7h2.2v3.5h2.2v3" fill="#b8c9ea" stroke="#1f4fd8"/>'),
    box: S('<path d="M5 2v3M5 11v3M11 4v2.5M11 11v2" stroke="#333"/><rect x="3" y="5" width="4" height="6" fill="#fde2e2" stroke="#e41a1c"/><path d="M3 8h4" stroke="#e41a1c"/><rect x="9" y="6.5" width="4" height="4.5" fill="#dde6fb" stroke="#1f4fd8"/><path d="M9 9h4" stroke="#1f4fd8"/>'),
    violin: S('<path d="M8 1.5c-1 3-3.5 3.5-3.5 6.5S7 11 8 14.5c1-3.5 3.5-3.5 3.5-6.5S9 4.5 8 1.5z" fill="#e3d7f5" stroke="#800080"/><path d="M6.5 8h3" stroke="#800080"/>'),
    pie: S('<circle cx="8" cy="8" r="6.3" fill="#1f4fd8" stroke="#000" stroke-width=".7"/><path d="M8 8V1.7A6.3 6.3 0 0114.2 9z" fill="#e41a1c" stroke="#000" stroke-width=".7"/><path d="M8 8l6.2 1A6.3 6.3 0 019 14.2z" fill="#ffb000" stroke="#000" stroke-width=".7"/>'),
    folder: S('<path d="M1.5 4V13h13V5.5H7L5.5 4z" fill="#f6d77a" stroke="#8a6d1f"/>'),
    fontUp: S('<text x="0.5" y="13" font-size="12" font-family="Georgia,serif" font-weight="700" fill="#222">A</text><path d="M11 7.5l2.5-3 2.5 3" stroke="#1a7f37" stroke-width="1.5"/>'),
    fontDown: S('<text x="0.5" y="13" font-size="10" font-family="Georgia,serif" font-weight="700" fill="#222">A</text><path d="M10.5 4.5l2.5 3 2.5-3" stroke="#c62828" stroke-width="1.5"/>'),
    textEdit: S('<path d="M2 3V2h8v1M6 2v9M4.5 11h3" stroke="#1f4fd8" stroke-width="1.4"/><path d="M9 14l1-3 4-4 2 2-4 4z" fill="#ffd36b" stroke="#8a6d1f"/>'),
    trash: S('<path d="M3 4.5h10M6.5 4.5V3h3v1.5" stroke="#555" stroke-width="1.2"/><path d="M4.5 4.5l.7 9.5h5.6l.7-9.5" fill="#fde2e2" stroke="#c62828" stroke-width="1.1"/><path d="M7 7v5M9 7v5" stroke="#c62828"/>'),
    log: S('<rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#555"/><path d="M4.5 5h7M4.5 7.5h7M4.5 10h5" stroke="#777"/>')
  };

  /* ---------------- status & toast ---------------- */
  let statusTimer;
  App.status = function (msg, isErr) {
    const el = $('#sbMsg');
    if (!el) return;
    el.textContent = msg; el.classList.toggle('err', !!isErr);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { el.textContent = 'For Help, press F1'; el.classList.remove('err'); }, isErr ? 8000 : 4000);
  };
  App.toast = function (msg, isErr) {
    App.status(msg, isErr);
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(t._tm); t._tm = setTimeout(() => { t.hidden = true; }, isErr ? 5000 : 2200);
  };

  /* ---------------- menus ---------------- */
  const val = (v) => (typeof v === 'function' ? v() : v);

  function buildMenu(items) {
    const m = document.createElement('div');
    m.className = 'dropdown';
    items.forEach((it) => {
      if (it === '-') { m.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); return; }
      if (it.hidden && val(it.hidden)) return;
      const b = document.createElement('div');
      const dis = it.disabled && val(it.disabled);
      b.className = 'mi' + (dis ? ' dis' : '') + (it.sub ? ' has-sub' : '');
      b.innerHTML = `<span class="mchk">${it.checked && val(it.checked) ? '✓' : (it.icon ? App.ICONS[it.icon] || '' : '')}</span><span class="mlbl">${esc(val(it.label))}</span><span class="mkey">${it.key || ''}</span><span class="marrow">${it.sub ? '▸' : ''}</span>`;
      if (it.sub) {
        b.addEventListener('mouseenter', () => {
          [...m.querySelectorAll(':scope > .dropdown')].forEach((x) => x.remove());
          const sub = buildMenu(val(it.sub));
          m.appendChild(sub);
          const r = b.getBoundingClientRect();
          sub.style.left = (r.right - 2) + 'px'; sub.style.top = (r.top - 3) + 'px';
          requestAnimationFrame(() => {
            const sr = sub.getBoundingClientRect();
            if (sr.right > innerWidth) sub.style.left = Math.max(0, r.left - sr.width + 2) + 'px';
            if (sr.bottom > innerHeight) sub.style.top = Math.max(0, innerHeight - sr.height - 4) + 'px';
          });
        });
      } else {
        b.addEventListener('mouseenter', () => [...m.querySelectorAll(':scope > .dropdown')].forEach((x) => x.remove()));
        if (!dis) b.addEventListener('click', (e) => { e.stopPropagation(); closeMenus(); try { it.cmd && it.cmd(); } catch (err) { App.toast(err.message, true); console.error(err); } });
      }
      m.appendChild(b);
    });
    return m;
  }

  let openTop = null;
  function closeMenus() {
    document.querySelectorAll('body > .dropdown').forEach((d) => d.remove());
    document.querySelectorAll('.menubar .top.open').forEach((t) => t.classList.remove('open'));
    openTop = null;
  }
  App.closeMenus = closeMenus;

  function showDropdown(items, x, y) {
    const m = buildMenu(items);
    document.body.appendChild(m);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    requestAnimationFrame(() => {
      const r = m.getBoundingClientRect();
      if (r.right > innerWidth) m.style.left = Math.max(0, innerWidth - r.width - 4) + 'px';
      if (r.bottom > innerHeight) m.style.top = Math.max(0, innerHeight - r.height - 4) + 'px';
    });
    return m;
  }

  App.contextMenu = function (items, x, y) { closeMenus(); showDropdown(items, x, y); };

  App.renderMenubar = function (defs) {
    const bar = $('#menubar');
    bar.innerHTML = '';
    defs.forEach((d) => {
      const t = document.createElement('div');
      t.className = 'top';
      t.innerHTML = esc(d.label).replace(/^(.)/, '<u>$1</u>');
      const open = () => {
        closeMenus();
        t.classList.add('open'); openTop = t;
        const r = t.getBoundingClientRect();
        showDropdown(val(d.items), r.left, r.bottom);
      };
      t.addEventListener('mousedown', (e) => { e.stopPropagation(); if (openTop === t) closeMenus(); else open(); });
      t.addEventListener('mouseenter', () => { if (openTop && openTop !== t) open(); });
      bar.appendChild(t);
    });
  };
  document.addEventListener('mousedown', (e) => { if (!e.target.closest('.dropdown') && !e.target.closest('.menubar')) closeMenus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

  /* ---------------- toolbars ---------------- */
  App.renderToolbar = function (host, buttons) {
    host.innerHTML = '';
    buttons.forEach((b) => {
      if (b === '|') { host.insertAdjacentHTML('beforeend', '<span class="tsep"></span>'); return; }
      const el = document.createElement('button');
      el.className = 'tb';
      el.title = b.title;
      el.dataset.id = b.id || '';
      el.innerHTML = App.ICONS[b.icon] || esc(b.icon);
      el.addEventListener('click', () => { try { b.cmd(); } catch (err) { App.toast(err.message, true); console.error(err); } });
      host.appendChild(el);
    });
  };

  /* ---------------- dialogs ---------------- */
  /**
   * App.dialog({ title, html, width, modal, buttons: [{label, value, primary}], onButton(value, el) → false keeps it open,
   *              onOpen(el), onClose() }) → { el, close }
   */
  App.dialog = function (o) {
    const overlay = document.createElement('div');
    overlay.className = 'dlg-overlay' + (o.modal === false ? ' modeless' : '');
    const d = document.createElement('div');
    d.className = 'dlg';
    if (o.width) d.style.width = o.width + 'px';
    d.innerHTML = `<div class="dlg-title"><span>${esc(o.title)}</span><button class="dlg-x" title="Close">✕</button></div>
      <div class="dlg-body">${o.html || ''}</div>
      <div class="dlg-foot">${(o.buttons || [{ label: 'OK', value: 'ok', primary: true }]).map((b) => `<button data-v="${b.value}"${b.primary ? ' class="primary"' : ''}>${esc(b.label)}</button>`).join('')}</div>`;
    overlay.appendChild(d);
    document.body.appendChild(overlay);
    const r = d.getBoundingClientRect();
    d.style.left = Math.max(10, (innerWidth - r.width) / 2) + 'px';
    d.style.top = Math.max(10, (innerHeight - r.height) / 3) + 'px';
    let closed = false;
    const close = () => { if (closed) return; closed = true; overlay.remove(); document.removeEventListener('keydown', onKey, true); o.onClose && o.onClose(); };
    const onKey = (e) => {
      if (e.key === 'Escape' && overlay.isConnected && overlay === [...document.querySelectorAll('.dlg-overlay')].pop()) { e.stopPropagation(); fire('cancel'); }
    };
    document.addEventListener('keydown', onKey, true);
    const fire = (v) => {
      let keep = false;
      try { keep = o.onButton ? o.onButton(v, d) === false : false; } catch (err) { App.toast(err.message, true); keep = true; }
      if (!keep) close();
    };
    d.querySelector('.dlg-x').addEventListener('click', () => fire('cancel'));
    d.querySelector('.dlg-foot').addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b) fire(b.dataset.v); });
    d.querySelector('.dlg-title').addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const sx = e.clientX - d.offsetLeft, sy = e.clientY - d.offsetTop;
      const mv = (ev) => { d.style.left = (ev.clientX - sx) + 'px'; d.style.top = Math.max(0, ev.clientY - sy) + 'px'; };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    if (o.onOpen) o.onOpen(d);
    const first = d.querySelector('.dlg-body input, .dlg-body select, .dlg-body textarea');
    if (first && o.focus !== false) first.focus();
    return { el: d, close };
  };
  App.alert = (title, msg) => App.dialog({ title, html: `<div style="max-width:420px;line-height:1.5">${msg}</div>` });
  App.ask = (title, label, value, cb) => App.dialog({
    title, width: 360, html: `<label class="fld"><span>${esc(label)}</span><input id="askv" value="${esc(value)}"></label>`,
    buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
    onOpen: (d) => { const i = d.querySelector('#askv'); i.select(); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') d.querySelector('[data-v="ok"]').click(); }); },
    onButton: (v, d) => { if (v === 'ok') cb(d.querySelector('#askv').value); }
  });
  App.confirm = (title, msg, cb) => App.dialog({
    title, width: 380, html: `<div style="line-height:1.5">${msg}</div>`,
    buttons: [{ label: 'Yes', value: 'yes', primary: true }, { label: 'No', value: 'no' }],
    onButton: (v) => { if (v === 'yes') cb(); }
  });

  /* ---------------- Project Explorer ---------------- */
  let peSel = null;
  function renderExplorer() {
    const pe = $('#explorer');
    if (!pe || pe.hidden) return;
    const items = App.items();
    const view = (id) => { const w = App.state.wins[id]; return !w || w.hidden ? 'Hidden' : w.mode === 'min' ? 'Minimized' : w.mode === 'max' ? 'Maximized' : 'Normal'; };
    $('#peTree').innerHTML = `<div class="tree-node root">${App.ICONS.folder}<b>${esc(App.state.name)}</b></div><div class="tree-node child sel">${App.ICONS.folder}Folder1</div>`;
    $('#peList').innerHTML = `<table class="pe-table"><thead><tr><th>Name</th><th>Type</th><th>View</th><th>Size</th></tr></thead><tbody>${items.map((it) => {
      const size = it.kind === 'book' ? `${it.columns.length}×${App.lastFilled(it) + 1}` : `${it.series.length} plot${it.series.length === 1 ? '' : 's'}`;
      return `<tr data-id="${it.id}" class="${it.id === App.state.active ? 'act ' : ''}${it.id === peSel ? 'sel' : ''}${view(it.id) === 'Hidden' ? ' hid' : ''}">
        <td>${App.ICONS[it.kind]}<span>${esc(it.name)}</span></td><td>${it.kind === 'book' ? (it.matrix ? 'Matrix' : 'Workbook') : 'Graph'}</td><td>${view(it.id)}</td><td>${size}</td></tr>`;
    }).join('')}</tbody></table>`;
  }
  function bindExplorer() {
    const list = $('#peList');
    list.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) { peSel = tr.dataset.id; renderExplorer(); } });
    list.addEventListener('dblclick', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) App.Win.open(tr.dataset.id); });
    list.addEventListener('contextmenu', (e) => {
      const tr = e.target.closest('tr[data-id]');
      if (!tr) return;
      e.preventDefault();
      peSel = tr.dataset.id; renderExplorer();
      App.emit('itemMenu', { id: tr.dataset.id, x: e.clientX, y: e.clientY });
    });
  }

  /* ---------------- Object Manager ---------------- */
  function renderObjects() {
    const om = $('#objects');
    if (!om || om.hidden) return;
    const body = $('#omBody');
    const it = App.activeItem();
    if (!it) { body.innerHTML = '<div class="muted pad">No active window</div>'; return; }
    if (it.kind === 'graph') {
      const nL = App.Layers ? App.Layers.count(it) : 1, act = App.Layers ? App.Layers.active(it) : 0;
      body.innerHTML = `<div class="tree-node root">${App.ICONS.graph}<b>${esc(it.name)}</b></div>` + [...Array(nL).keys()].map((k) => {
        const ss = it.series.map((s, i) => [s, i]).filter(([s]) => (s.layer || 0) === k);
        return `<div class="tree-node child om-layer${k === act ? ' on' : ''}" data-k="${k}">${App.ICONS.details}Layer${k + 1}${k === act ? ' <span class="muted">(active)</span>' : ''}</div>` +
          (ss.length ? ss.map(([s, i]) => `<div class="tree-node leaf om-plot" data-sid="${s.id}"><input type="checkbox" data-vis="${s.id}"${s.visible !== false ? ' checked' : ''}>
          <span class="sw" style="background:${s.color}"></span><span>${i + 1}. ${esc(String(App.seriesName(s)).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ''))}</span></div>`).join('') : '<div class="muted pad">Empty layer. Select data in a workbook, then use the Plot menu.</div>');
      }).join('');
    } else {
      body.innerHTML = `<div class="tree-node root">${App.ICONS.book}<b>${esc(it.name)}</b></div><div class="tree-node child">${App.ICONS.book}${esc(it.sheet)}</div>` +
        it.columns.map((c, i) => `<div class="tree-node leaf om-col" data-c="${i}"><span class="role role-${c.role}">${App.ROLE_TAG[c.role]}</span><span>${App.colLetter(i)}${c.longName ? ' — ' + esc(c.longName) : ''}</span></div>`).join('');
    }
  }
  function bindObjects() {
    const body = $('#omBody');
    body.addEventListener('change', (e) => {
      const sid = e.target.dataset.vis;
      const gr = App.activeGraph();
      if (!sid || !gr) return;
      const s = gr.series.find((x) => x.id === sid);
      s.visible = e.target.checked;
      App.changed('graph', gr.id);
    });
    body.addEventListener('dblclick', (e) => {
      const p = e.target.closest('.om-plot');
      if (p) App.emit('plotDetails', { id: App.state.active, sid: p.dataset.sid });
      const c = e.target.closest('.om-col');
      if (c) { const b = App.activeItem(); if (App.grids[b.id]) App.grids[b.id].selectColumns([+c.dataset.c]); }
    });
    body.addEventListener('click', (e) => {
      const l = e.target.closest('.om-layer');
      if (l && App.activeGraph() && App.Layers) { App.Layers.setActive(App.activeGraph(), +l.dataset.k); }
      const c = e.target.closest('.om-col');
      if (c) { const b = App.activeItem(); if (App.grids[b.id]) App.grids[b.id].selectColumns([+c.dataset.c]); }
    });
    body.addEventListener('contextmenu', (e) => {
      const p = e.target.closest('.om-plot');
      if (!p) return;
      e.preventDefault();
      App.emit('plotMenu', { id: App.state.active, sid: p.dataset.sid, x: e.clientX, y: e.clientY });
    });
  }

  /* ---------------- Results Log ---------------- */
  App.log = function (title, text) {
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    App.state.log = App.state.log || [];
    App.state.log.push({ stamp, title, text });
    App.emit('changed', { kind: 'log' });
    renderLog(true);
    App.UI.show('log', true);
  };
  function renderLog(scroll) {
    const box = $('#logBody');
    if (!box) return;
    const log = App.state.log || [];
    box.innerHTML = log.length ? log.map((e) => `<div class="log-entry"><div class="log-head">[${esc(e.stamp)}  ${esc(e.title)}]</div><pre>${esc(e.text)}</pre></div>`).join('')
      : '<div class="muted pad">Fit and statistics results appear here.</div>';
    if (scroll) box.scrollTop = box.scrollHeight;
  }

  /* ---------------- status bar ---------------- */
  function renderStatus(sel) {
    const s = $('#sbSel');
    if (!s) return;
    if (sel && sel.count > 0 && sel.multi) s.textContent = `Average=${App.fmt(sel.mean)}   Sum=${App.fmt(sel.sum)}   Count=${sel.count}   Min=${App.fmt(sel.min)}   Max=${App.fmt(sel.max)}`;
    else s.textContent = '';
    const it = App.activeItem();
    $('#sbWin').textContent = it ? (it.kind === 'book' ? `[${it.name}]${it.sheet}` : `${it.name} : Layer${(App.Layers ? App.Layers.active(it) : 0) + 1}`) : '';
  }

  /* ---------------- panel visibility ---------------- */
  const PANELS = { explorer: '#explorer', objects: '#objects', log: '#resultsLog', status: '#statusbar', tools: '#toolsbar', plot2d: '#plotbar' };
  const prefs = JSON.parse(localStorage.getItem('plotlab.panels') || '{}');
  App.UI = {
    isShown: (k) => !$(PANELS[k]).hidden,
    show(k, on) {
      const el = $(PANELS[k]);
      el.hidden = !on;
      prefs[k] = on; localStorage.setItem('plotlab.panels', JSON.stringify(prefs));
      if (on) { if (k === 'explorer') renderExplorer(); if (k === 'objects') renderObjects(); if (k === 'log') renderLog(true); }
      window.dispatchEvent(new Event('resize'));
    },
    toggle(k) { App.UI.show(k, !App.UI.isShown(k)); },
    init() {
      Object.keys(PANELS).forEach((k) => { if (prefs[k] === false) $(PANELS[k]).hidden = true; });
      if (prefs.log !== true) $('#resultsLog').hidden = true;
      bindExplorer(); bindObjects();
      document.querySelectorAll('[data-close-panel]').forEach((b) => b.addEventListener('click', () => App.UI.show(b.dataset.closePanel, false)));
      $('#logClear').addEventListener('click', () => { App.state.log = []; renderLog(); App.emit('changed', { kind: 'log' }); });
      ['items', 'windows', 'active', 'book', 'graph'].forEach((e) => App.on(e, renderExplorer));
      ['active', 'graph', 'book', 'objects'].forEach((e) => App.on(e, renderObjects));
      App.on('selection', renderStatus);
      App.on('active', () => renderStatus(null));
      App.on('project', () => { renderLog(true); renderExplorer(); renderObjects(); });
      bindPanelSplitters();
    },
    renderExplorer, renderObjects, renderLog
  };

  function bindPanelSplitters() {
    document.querySelectorAll('.psplit').forEach((sp) => {
      sp.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const target = $(sp.dataset.target), dir = sp.dataset.dir;
        const start = dir === 'y' ? e.clientY : e.clientX;
        const size0 = dir === 'y' ? target.offsetHeight : target.offsetWidth;
        const sign = +sp.dataset.sign || 1;
        const mv = (ev) => {
          const d = ((dir === 'y' ? ev.clientY : ev.clientX) - start) * sign;
          if (dir === 'y') target.style.height = Math.max(60, size0 + d) + 'px'; else target.style.width = Math.max(140, size0 + d) + 'px';
        };
        const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); window.dispatchEvent(new Event('resize')); };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      });
    });
  }
})();
