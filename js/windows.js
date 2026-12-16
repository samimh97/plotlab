/* PlotLab — MDI child windows for workbooks and graphs (owner: Claude) */
(function () {
  'use strict';
  const App = window.App;
  const els = {};
  const ws = () => document.getElementById('workspace');
  const ICON_MIN = '<svg viewBox="0 0 10 10"><path d="M1 8h8" stroke="currentColor" stroke-width="1.4"/></svg>';
  const ICON_MAX = '<svg viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  const ICON_RESTORE = '<svg viewBox="0 0 10 10"><rect x="1" y="3" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M3 3V1h6v6H7" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
  const ICON_X = '<svg viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.3"/></svg>';

  function winState(id) {
    let st = App.state.wins[id];
    if (!st) {
      const n = Object.values(App.state.wins).filter((w) => !w.hidden).length;
      const isG = (App.item(id) || {}).kind === 'graph';
      st = App.state.wins[id] = { x: 16 + (n % 8) * 26, y: 12 + (n % 8) * 24, w: isG ? 600 : 520, h: isG ? 470 : 400, z: ++App.state.zTop, mode: 'normal', hidden: false };
    }
    return st;
  }

  function create(id) {
    const item = App.item(id);
    if (!item || els[id]) return;
    const el = document.createElement('div');
    el.className = 'win ' + item.kind;
    el.dataset.id = id;
    el.innerHTML = `<div class="win-title"><span class="ico ico-${item.kind}"></span><span class="win-name"></span>
      <span class="win-btns"><button data-w="min" title="Minimize">${ICON_MIN}</button><button data-w="max" title="Maximize">${ICON_MAX}</button><button data-w="close" title="Hide window">${ICON_X}</button></span></div>
      <div class="win-body"></div><div class="win-rs"></div>`;
    ws().appendChild(el);
    els[id] = el;
    const body = el.querySelector('.win-body');
    if (item.kind === 'book') { App.mountGrid(item, body); if (App.sheetTabs) App.sheetTabs(id); }
    else body.innerHTML = `<div class="page-area"><div class="page"><div class="plot" id="plot-${id}"></div></div></div>`;
    setTitle(id);
    place(id);
    bind(el, id);
    if (item.kind === 'graph') { fitPage(id); App.renderGraph(id); }
  }

  function setTitle(id) {
    const el = els[id], it = App.item(id);
    if (!el || !it) return;
    el.querySelector('.win-name').textContent = it.kind === 'book' ? `${it.name} - ${it.sheet}` : it.name;
  }

  function place(id) {
    const el = els[id], st = winState(id);
    if (!el) return;
    el.style.zIndex = st.z;
    el.classList.toggle('max', st.mode === 'max');
    el.classList.toggle('min', st.mode === 'min');
    el.querySelector('[data-w="max"]').innerHTML = st.mode === 'max' ? ICON_RESTORE : ICON_MAX;
    if (st.mode === 'normal') Object.assign(el.style, { left: st.x + 'px', top: st.y + 'px', width: st.w + 'px', height: st.h + 'px', bottom: '' });
    else if (st.mode === 'max') Object.assign(el.style, { left: '', top: '', width: '', height: '', bottom: '' });
    layoutMinimized();
  }

  function layoutMinimized() {
    const mins = Object.keys(els).filter((id) => winState(id).mode === 'min');
    mins.forEach((id, i) => Object.assign(els[id].style, { left: (4 + i * 184) + 'px', top: '', bottom: '4px', width: '180px', height: '' }));
  }

  function fitPage(id) {
    const el = els[id], gr = App.graph(id);
    if (!el || !gr) return;
    const area = el.querySelector('.page-area'), page = el.querySelector('.page');
    const W = +gr.g.pageW || 640, H = +gr.g.pageH || 480;
    const s = Math.max(0.1, Math.min((area.clientWidth - 24) / W, (area.clientHeight - 24) / H));
    page.style.width = Math.round(W * s) + 'px';
    page.style.height = Math.round(H * s) + 'px';
    page.style.background = gr.g.bg;
    App.resizeGraph(id);
  }

  function activate(id) {
    const st = winState(id);
    if (App.state.active === id && els[id] && els[id].classList.contains('active')) return;
    st.z = ++App.state.zTop;
    App.state.active = id;
    const it = App.item(id);
    if (it && it.kind === 'book') App.state.lastBook = id;
    Object.entries(els).forEach(([k, el]) => el.classList.toggle('active', k === id));
    place(id);
    App.emit('active', id);
  }

  function topVisible(except) {
    const ids = Object.keys(els).filter((k) => k !== except);
    ids.sort((a, b) => winState(b).z - winState(a).z);
    return ids[0] || null;
  }

  function removeEl(id) {
    const el = els[id];
    if (!el) return;
    const plot = el.querySelector('.plot');
    if (plot && window.Plotly) Plotly.purge(plot);
    el.remove();
    delete els[id];
    delete App.grids[id];
  }

  const W = {
    open(id) {
      const st = winState(id);
      st.hidden = false;
      if (st.mode === 'min') st.mode = 'normal';
      if (!els[id]) create(id); else place(id);
      activate(id);
      if (App.graph(id)) setTimeout(() => fitPage(id));
      App.emit('windows');
    },
    hide(id) {
      winState(id).hidden = true;
      removeEl(id);
      if (App.state.active === id) { const t = topVisible(); App.state.active = null; if (t) activate(t); else App.emit('active', null); }
      App.emit('windows');
    },
    destroy(id) {
      removeEl(id);
      delete App.state.wins[id];
      if (App.state.active === id) { App.state.active = null; const t = topVisible(); if (t) activate(t); else App.emit('active', null); }
      App.emit('windows');
    },
    activate,
    minimize(id) { winState(id).mode = 'min'; place(id); const t = topVisible(id); if (t && winState(t).mode !== 'min') activate(t); App.emit('windows'); },
    toggleMax(id) {
      const st = winState(id);
      st.mode = st.mode === 'max' ? 'normal' : 'max';
      place(id); activate(id);
      if (App.graph(id)) fitPage(id);
      App.emit('windows');
    },
    cascade() {
      const ids = Object.keys(els).sort((a, b) => winState(a).z - winState(b).z);
      const area = ws();
      ids.forEach((id, i) => {
        Object.assign(winState(id), { mode: 'normal', x: 8 + i * 26, y: 8 + i * 24, w: Math.max(360, area.clientWidth * 0.6), h: Math.max(260, area.clientHeight * 0.65) });
        place(id); if (App.graph(id)) fitPage(id);
      });
      if (ids.length) activate(ids[ids.length - 1]);
    },
    tile(dir) {
      const ids = Object.keys(els).sort((a, b) => winState(a).z - winState(b).z);
      if (!ids.length) return;
      const area = ws(), n = ids.length;
      let cols, rows;
      if (dir === 'v') { cols = Math.min(n, 3); rows = Math.ceil(n / cols); } else { rows = Math.min(n, 3); cols = Math.ceil(n / rows); }
      const w = area.clientWidth / cols, h = area.clientHeight / rows;
      ids.forEach((id, i) => {
        const c = dir === 'v' ? i % cols : Math.floor(i / rows), r = dir === 'v' ? Math.floor(i / cols) : i % rows;
        Object.assign(winState(id), { mode: 'normal', x: Math.round(c * w), y: Math.round(r * h), w: Math.round(w), h: Math.round(h) });
        place(id); if (App.graph(id)) fitPage(id);
      });
    },
    renderAll() {
      Object.keys(els).forEach(removeEl);
      const ids = App.items().map((i) => i.id).filter((id) => App.state.wins[id] && !App.state.wins[id].hidden);
      ids.sort((a, b) => winState(a).z - winState(b).z).forEach(create);
      const act = App.state.active && els[App.state.active] ? App.state.active : topVisible();
      App.state.active = null;
      if (act) activate(act); else App.emit('active', null);
      App.emit('windows');
    },
    isOpen: (id) => !!els[id],
    visible: () => Object.keys(els),
    setTitle, fitPage, el: (id) => els[id]
  };
  App.Win = W;

  function bind(el, id) {
    el.addEventListener('mousedown', () => activate(id), true);
    const titleBar = el.querySelector('.win-title');
    titleBar.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      const st = winState(id);
      if (st.mode !== 'normal') return;
      e.preventDefault();
      const sx = e.clientX - st.x, sy = e.clientY - st.y;
      const move = (ev) => { st.x = Math.max(-st.w + 80, ev.clientX - sx); st.y = Math.max(0, ev.clientY - sy); place(id); };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
    titleBar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) { if (winState(id).mode === 'min') W.open(id); else W.toggleMax(id); } });
    titleBar.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-w]');
      if (!b) { if (winState(id).mode === 'min') W.open(id); return; }
      if (b.dataset.w === 'min') W.minimize(id);
      else if (b.dataset.w === 'max') { if (winState(id).mode === 'min') W.open(id); else W.toggleMax(id); }
      else W.hide(id);
    });
    el.querySelector('.win-rs').addEventListener('mousedown', (e) => {
      const st = winState(id);
      if (st.mode !== 'normal') return;
      e.preventDefault(); e.stopPropagation();
      const sx = e.clientX, sy = e.clientY, w0 = st.w, h0 = st.h;
      const move = (ev) => { st.w = Math.max(260, w0 + ev.clientX - sx); st.h = Math.max(180, h0 + ev.clientY - sy); place(id); if (App.graph(id)) fitPage(id); };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
    if (App.graph(id)) {
      const page = el.querySelector('.page');
      page.addEventListener('dblclick', (e) => App.emit('graphDblClick', { id, target: e.target, event: e }));
      // A click (press + release without moving) selects a text object, or places text with the Text tool.
      // Captured on mousedown because Plotly's drag handlers can swallow the click event.
      page.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const down = { x: e.clientX, y: e.clientY, target: e.target };
        const up = (ev) => {
          document.removeEventListener('mouseup', up, true);
          if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 4) return;
          if (App.tool === 'text') App.emit('textTool', { id, x: ev.clientX, y: ev.clientY });
          else App.emit('graphClick', { id, target: down.target });
        };
        document.addEventListener('mouseup', up, true);
      }, true);
      page.addEventListener('contextmenu', (e) => { e.preventDefault(); App.emit('graphMenu', { id, x: e.clientX, y: e.clientY, target: e.target }); });
    }
  }

  window.addEventListener('resize', () => Object.keys(els).forEach((id) => { if (App.graph(id)) fitPage(id); }));
  App.on('items', () => Object.keys(els).forEach(setTitle));
  App.on('graph', (id) => {
    const gr = App.graph(id), el = els[id];
    if (!gr || !el) return;
    const p = el.querySelector('.page');
    p.style.background = gr.g.bg;
    const wh = gr.g.pageW + 'x' + gr.g.pageH;
    if (p.dataset.wh !== wh) { p.dataset.wh = wh; fitPage(id); }
  });
})();
