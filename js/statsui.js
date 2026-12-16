/* PlotLab — Origin-style statistics dialogs and reports (owner: Claude). Uses window.PlotStatsX (js/statsx.js).
   Descriptive statistics, frequency counts, normality, outliers, t-tests, ANOVA (one-way + means comparison, two-way,
   repeated measures), nonparametric tests, contingency tables, correlation, power & sample size, ROC, Kaplan-Meier,
   PCA, k-means and hierarchical clustering (with dendrogram). Results open in a report window, go to the Results Log,
   and can be sent to a worksheet. */
(function () {
  'use strict';
  const App = window.App;
  const S = () => window.PlotStatsX;
  const fin = Number.isFinite;
  const esc = (s) => App.esc(String(s ?? ''));
  const fld = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  const chk = (id, l, on) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${l}</label>`;
  const opts = (list, cur) => list.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const N = (v, d) => (v == null || v === '' ? '' : typeof v !== 'number' ? String(v) : !fin(v) ? (Number.isNaN(v) ? '—' : v > 0 ? '∞' : '−∞') : Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(d ?? 4).replace('e', 'E') : String(+v.toPrecision(d ?? 6)));
  const P = (p) => (!fin(p) ? '—' : p < 1e-4 ? p.toExponential(3).replace('e', 'E') : String(+p.toPrecision(4)));
  const yes = (p, a) => (p < a ? 'Significant' : 'Not significant');

  /* ====================================================================== */
  /* Report window                                                           */
  /* ====================================================================== */
  App.statReport = function (title, sections, o) {
    o = o || {};
    const table = (s) => `<div class="sr-sec"><div class="sr-h">${esc(s.title)}</div>${s.note ? `<div class="sr-note">${esc(s.note)}</div>` : ''}<table class="sr-t"><thead><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const text = sections.map((s) => [s.title, s.note || '', s.head.join('\t')].concat(s.rows.map((r) => r.join('\t'))).filter(Boolean).join('\n')).join('\n\n');
    App.log(title, text + (o.conclusion ? '\n\n' + o.conclusion : ''));
    App.lastReport = { title, sections, conclusion: o.conclusion };
    if (o.silent) return App.lastReport;
    App.dialog({ title, width: 680, modal: false, html: `<div class="stat-report">${sections.map(table).join('')}${o.conclusion ? `<div class="sr-concl">${esc(o.conclusion)}</div>` : ''}</div>`,
      buttons: [{ label: 'Output to Worksheet', value: 'ws' }, { label: 'Copy', value: 'copy' }, { label: 'Close', value: 'cancel', primary: true }],
      onButton(v) {
        if (v === 'ws') { reportToSheet(title, sections, o.conclusion); return false; }
        if (v === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => App.status('Report copied'), () => App.status('Copy is not available here')); return false; }
      } });
    return App.lastReport;
  };
  function reportToSheet(title, sections, conclusion) {
    const w = Math.max(2, ...sections.map((s) => s.head.length));
    const b = App.makeBook(App.nextName('Report'), w, 0);
    b.columns.forEach((c) => { c.role = 'Label'; c.cells = []; });
    b.columns[0].longName = title;
    const push = (row) => b.columns.forEach((c, i) => c.cells.push(row[i] == null ? '' : String(row[i])));
    sections.forEach((s) => { push([s.title]); push(s.head); s.rows.forEach(push); push([]); });
    if (conclusion) push([conclusion]);
    App.state.books.push(b); App.normalizeRows(b, 32); App.changed('items'); App.Win.open(b.id);
    return b;
  }
  App.reportToSheet = reportToSheet;

  /* ====================================================================== */
  /* Input helpers                                                           */
  /* ====================================================================== */
  function book() { const b = App.activeBook() || App.state.books.find((x) => !x.matrix); if (!b) throw new Error('Open a workbook with data first'); return b; }
  const label = (b, c) => `${App.colLetter(b.columns.indexOf(c))}(${c.role}) ${c.longName || ''}`.trim();
  const isNum = (c) => c.cells.some((v) => v !== '' && fin(App.toNum(v)));
  function selectedIds(b) { const g = App.grids[b.id], s = g ? g.selection() : null; return s && !s.single ? s.cols : []; }
  function colSel(b, id, o) {
    o = o || {}; const cols = b.columns.filter((c) => (o.text ? true : isNum(c) || o.any)), pre = o.pre || [];
    return `<select id="${id}"${o.multi ? ` multiple size="${Math.min(8, Math.max(3, cols.length))}"` : ''} style="min-width:220px">${o.none ? '<option value="">(none)</option>' : ''}${cols.map((c) => `<option value="${c.id}"${pre.includes(c.id) ? ' selected' : ''}>${esc(label(b, c))}</option>`).join('')}</select>`;
  }
  const vals = (id) => App.num(id);
  const multi = (el) => [...el.selectedOptions].map((o) => o.value).filter(Boolean);
  const name = (id) => App.colLabel(id);
  function groupsFrom(q, b) {            // q('mode'), q('cols') / q('data'), q('grp')
    if (q('mode').value === 'indexed') {
      const d = vals(q('data').value), g = App.colById(q('grp').value).cells, map = new Map();
      d.forEach((v, i) => { const k = String(g[i] ?? '').trim(); if (!fin(v) || !k) return; if (!map.has(k)) map.set(k, []); map.get(k).push(v); });
      return { names: [...map.keys()], groups: [...map.values()] };
    }
    const ids = multi(q('cols'));
    return { names: ids.map(name), groups: ids.map((id) => vals(id).filter(fin)) };
  }
  const groupInput = (b, pre, minG) => fld('Input data', `<select id="sx-mode">${opts([['raw', 'Raw (each column is a group)'], ['indexed', 'Indexed (data column + group column)']], 'raw')}</select>`) +
    `<div class="sx-raw">${fld('Group columns' + (minG ? ` (≥ ${minG})` : ''), colSel(b, 'sx-cols', { multi: true, pre }))}</div>` +
    `<div class="sx-idx" style="display:none">${fld('Data column', colSel(b, 'sx-data', { pre }))}${fld('Group column', colSel(b, 'sx-grp', { text: true }))}</div>`;
  const wireMode = (d) => { const m = d.querySelector('#sx-mode'); if (!m) return; const f = () => { d.querySelector('.sx-raw').style.display = m.value === 'raw' ? '' : 'none'; d.querySelector('.sx-idx').style.display = m.value === 'raw' ? 'none' : ''; }; m.onchange = f; f(); };
  const levelFld = (def) => fld('Significance level α', `<input id="sx-alpha" type="number" min="0.0001" max="0.5" step="0.01" value="${def || 0.05}">`);
  const tailFld = () => fld('Alternative hypothesis', `<select id="sx-tail">${opts([['two', 'Two-tailed (≠)'], ['right', 'Upper-tailed (>)'], ['left', 'Lower-tailed (<)']], 'two')}</select>`);
  function statDialog(title, html, run) {
    App.dialog({ title, width: 480, html, onOpen: wireMode, buttons: [{ label: 'OK', value: 'ok', primary: true }, { label: 'Cancel', value: 'cancel' }],
      onButton(v, d) {
        if (v !== 'ok') return;
        const q = (id) => d.querySelector('#sx-' + id);
        try { run(q, d); } catch (e) { App.toast(e.message, true); console.error(e); return false; }
      } });
  }
  const tailOf = (q) => (q('tail') && q('tail').value !== 'two' ? q('tail').value : undefined);
  const alphaOf = (q) => +(q('alpha') ? q('alpha').value : 0.05) || 0.05;
  const need = (ok, msg) => { if (!ok) throw new Error(msg); };

  /* new workbook / graph helpers for plots produced by tests */
  function mkBook(nm, cols) {
    const b = App.makeBook(App.nextName(nm), cols.length, 0);
    cols.forEach((c, i) => Object.assign(b.columns[i], { longName: c.name, role: c.role || (i ? 'Y' : 'X'), unit: c.unit || '', cells: Array.from(c.values, (v) => (typeof v === 'number' ? (fin(v) ? String(+v.toPrecision(10)) : '') : String(v ?? ''))) }));
    App.state.books.push(b); App.normalizeRows(b, 32); App.changed('items');
    return b;
  }
  function mkGraph(b, specs, g) {
    const gr = App.makeGraph();
    specs.forEach((sp) => { const s = App.newSeries(gr, sp.type || 'line', b.columns[sp.y].id); s.x = sp.x == null ? null : b.columns[sp.x].id; Object.assign(s, sp.extra || {}); gr.series.push(s); });
    App.state.graphs.push(gr); App.changed('items'); App.autoLabels(gr); Object.assign(gr.g, g || {}); App.changed('graph', gr.id); App.Win.open(gr.id);
    return gr;
  }

  /* ====================================================================== */
  /* Descriptive                                                             */
  /* ====================================================================== */
  App.descStatsDialog = function () {
    const b = book();
    statDialog('Descriptive Statistics', fld('Columns', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + chk('sx-box', 'Also plot a box chart', false), (q) => {
      const ids = multi(q('cols')); need(ids.length, 'Choose one or more columns');
      const rows = ids.map((id) => { const d = S().describe(vals(id)); return [name(id), d.n, d.missing, N(d.mean), N(d.sd), N(d.se), N(d.ciLo), N(d.ciHi), N(d.variance), N(d.min), N(d.q1), N(d.median), N(d.q3), N(d.max), N(d.range), N(d.iqr), N(d.sum), N(d.skewness), N(d.kurtosis), N(d.cv), N(d.geomean)]; });
      App.statReport('Descriptive Statistics', [{ title: 'Descriptive Statistics', head: ['Column', 'N', 'Missing', 'Mean', 'SD', 'SE of mean', '95% CI lower', '95% CI upper', 'Variance', 'Min', 'Q1', 'Median', 'Q3', 'Max', 'Range', 'IQR', 'Sum', 'Skewness', 'Kurtosis', 'CV', 'Geometric mean'], rows }]);
      if (q('box').checked && App.grids[b.id]) { App.Win.activate(b.id); App.grids[b.id].selectColumns(ids.map((id) => b.columns.findIndex((c) => c.id === id))); App.plot('box', 'new'); }
    });
  };
  App.frequencyDialog = function () {
    const b = book();
    statDialog('Frequency Counts', fld('Column', colSel(b, 'sx-col', { pre: selectedIds(b) })) + fld('Bin width', '<input id="sx-bw" type="number" step="any" placeholder="auto (Sturges)">') + fld('Start', '<input id="sx-st" type="number" step="any" placeholder="auto">') + chk('sx-plot', 'Plot as columns', true), (q) => {
      const id = q('col').value, f = S().frequency(vals(id), { binWidth: q('bw').value, start: q('st').value });
      const rows = f.count.map((c, i) => [N(f.start[i]), N(f.end[i]), N(f.center[i]), c, f.cumulative[i], N(f.percent[i], 4), N(100 * f.cumulative[i] / f.cumulative[f.cumulative.length - 1], 4)]);
      App.statReport('Frequency Counts — ' + name(id), [{ title: 'Frequency counts', head: ['Bin start', 'Bin end', 'Bin center', 'Count', 'Cumulative count', 'Percent', 'Cumulative percent'], rows }]);
      const nb = mkBook('Freq', [{ name: 'Bin center', values: f.center }, { name: 'Count', values: f.count }, { name: 'Cumulative count', values: f.cumulative }, { name: 'Percent', values: f.percent }]);
      if (q('plot').checked) mkGraph(nb, [{ type: 'bar', x: 0, y: 1 }], { title: 'Frequency of ' + name(id) });
    });
  };
  App.normalityDialog = function () {
    const b = book();
    statDialog('Normality Test', fld('Columns', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + '<fieldset><legend>Tests</legend>' + chk('sx-sw', 'Shapiro-Wilk', true) + chk('sx-ks', 'Kolmogorov-Smirnov (Lilliefors)', true) +
      chk('sx-ad', 'Anderson-Darling', false) + chk('sx-dk', "D'Agostino K²", false) + '</fieldset>' + levelFld() + chk('sx-qq', 'Also make a Q-Q plot', false), (q) => {
      const ids = multi(q('cols')), a = alphaOf(q), rows = []; need(ids.length, 'Choose one or more columns');
      ids.forEach((id) => {
        const v = vals(id).filter(fin);
        const add = (nm, fn) => { try { const r = fn(v); rows.push([name(id), nm, r.n || v.length, N(r.W ?? r.stat), P(r.p), r.p < a ? 'Reject normality' : 'Cannot reject normality']); } catch (e) { rows.push([name(id), nm, v.length, '—', '—', e.message]); } };
        if (q('sw').checked) add('Shapiro-Wilk', S().shapiroWilk);
        if (q('ks').checked) add('Kolmogorov-Smirnov', S().kolmogorovSmirnov);
        if (q('ad').checked) add('Anderson-Darling', S().andersonDarling);
        if (q('dk').checked) add("D'Agostino K²", S().dagostinoK2);
      });
      App.statReport('Normality Test', [{ title: 'Normality tests', note: `H0: the data come from a normal distribution (α = ${a})`, head: ['Column', 'Test', 'N', 'Statistic', 'p-value', 'Decision'], rows }]);
      if (q('qq').checked && App.plotSpecial2) { App.Win.activate(b.id); App.grids[b.id].selectColumns(ids.map((id) => b.columns.findIndex((c) => c.id === id))); App.plotSpecial2('qq'); }
    });
  };
  App.outlierDialog = function () {
    const b = book();
    statDialog('Outlier Test', fld('Columns', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + fld('Test', `<select id="sx-t">${opts([['grubbs', 'Grubbs'], ['dixon', 'Dixon Q (n ≤ 30)']], 'grubbs')}</select>`) + levelFld(), (q) => {
      const rows = multi(q('cols')).map((id) => {
        const v = vals(id);
        if (q('t').value === 'dixon') { const r = S().dixonQ(v); return [name(id), 'Dixon Q', N(r.value), N(r.Q), N(r.critical95), '—', r.outlier ? 'Outlier' : 'No outlier']; }
        const r = S().grubbs(v, { alpha: alphaOf(q) }); return [name(id), 'Grubbs', N(r.value), N(r.G), N(r.critical), P(r.p), r.outlier ? 'Outlier' : 'No outlier'];
      });
      App.statReport('Outlier Test', [{ title: 'Outlier test (most extreme value)', head: ['Column', 'Test', 'Suspect value', 'Statistic', 'Critical value', 'p-value', 'Decision'], rows }]);
    });
  };

  /* ====================================================================== */
  /* t-tests                                                                 */
  /* ====================================================================== */
  App.tTest1Dialog = function () {
    const b = book();
    statDialog('One-Sample t-Test', fld('Column', colSel(b, 'sx-col', { pre: selectedIds(b) })) + fld('Test mean μ0', '<input id="sx-mu" type="number" step="any" value="0">') + tailFld() + levelFld(), (q) => {
      const id = q('col').value, a = alphaOf(q), r = S().tTest1(vals(id), +q('mu').value, { tail: tailOf(q), level: 1 - a });
      App.statReport('One-Sample t-Test', [
        { title: 'Descriptive statistics', head: ['', 'N', 'Mean', 'SD', 'SE of mean'], rows: [[name(id), r.n, N(r.mean), N(r.sd), N(r.se)]] },
        { title: 't-test', note: `H0: mean = ${q('mu').value}`, head: ['t statistic', 'DF', 'p-value', `${100 * (1 - a)}% CI lower`, 'CI upper', "Cohen's d", 'Decision'], rows: [[N(r.t), r.df, P(r.p), N(r.ci[0]), N(r.ci[1]), N(r.d), yes(r.p, a)]] }],
      { conclusion: `At the ${a} level, the population mean is ${r.p < a ? '' : 'not '}significantly different from ${q('mu').value}.` });
    });
  };
  App.tTest2Dialog = function () {
    const b = book(), pre = selectedIds(b);
    statDialog('Two-Sample t-Test', groupInput(b, pre) + fld('Variances', `<select id="sx-ev">${opts([['auto', 'Decide with Levene test'], ['equal', 'Assume equal (Student)'], ['welch', 'Do not assume equal (Welch)']], 'welch')}</select>`) +
      fld('Difference of means μ1 − μ2', '<input id="sx-mu" type="number" step="any" value="0">') + tailFld() + levelFld(), (q) => {
      const g = groupsFrom(q, b), a = alphaOf(q); need(g.groups.length === 2, 'Choose exactly two groups');
      const lev = S().levene(g.groups), equal = q('ev').value === 'equal' || (q('ev').value === 'auto' && lev.p >= a);
      const r = S().tTest2(g.groups[0], g.groups[1], { equalVar: equal, mu: +q('mu').value, tail: tailOf(q), level: 1 - a });
      App.statReport('Two-Sample t-Test', [
        { title: 'Descriptive statistics', head: ['Group', 'N', 'Mean', 'SD', 'SE of mean'], rows: [[g.names[0], r.nA, N(r.meanA), N(r.sdA), N(r.sdA / Math.sqrt(r.nA))], [g.names[1], r.nB, N(r.meanB), N(r.sdB), N(r.sdB / Math.sqrt(r.nB))]] },
        { title: equal ? "Student's t-test (equal variances)" : "Welch's t-test (unequal variances)", note: `H0: μ1 − μ2 = ${q('mu').value}`, head: ['Difference', 't statistic', 'DF', 'p-value', `${100 * (1 - a)}% CI lower`, 'CI upper', "Cohen's d", 'Decision'],
          rows: [[N(r.diff), N(r.t), N(r.df), P(r.p), N(r.ci[0]), N(r.ci[1]), N(r.d), yes(r.p, a)]] },
        { title: 'Equality of variances (Levene, median-centred)', head: ['F', 'DF1', 'DF2', 'p-value', 'Decision'], rows: [[N(lev.stat), lev.df1, lev.df2, P(lev.p), lev.p < a ? 'Variances differ' : 'Equal variances assumed OK']] }],
      { conclusion: `At the ${a} level, the difference of the population means is ${r.p < a ? '' : 'not '}significantly different from ${q('mu').value}.` });
    });
  };
  App.tTestPairedDialog = function () {
    const b = book(), pre = selectedIds(b);
    statDialog('Paired-Sample t-Test', fld('Sample 1', colSel(b, 'sx-a', { pre: pre.slice(0, 1) })) + fld('Sample 2', colSel(b, 'sx-b', { pre: pre.slice(1, 2) })) + fld('Mean difference μd', '<input id="sx-mu" type="number" step="any" value="0">') + tailFld() + levelFld(), (q) => {
      const a = alphaOf(q), r = S().tTestPaired(vals(q('a').value), vals(q('b').value), { mu: +q('mu').value, tail: tailOf(q), level: 1 - a });
      App.statReport('Paired-Sample t-Test', [
        { title: 'Differences (sample 1 − sample 2)', head: ['N', 'Mean difference', 'SD', 'SE'], rows: [[r.n, N(r.meanDiff), N(r.sdDiff), N(r.se)]] },
        { title: 'Paired t-test', head: ['t statistic', 'DF', 'p-value', `${100 * (1 - a)}% CI lower`, 'CI upper', 'Decision'], rows: [[N(r.t), r.df, P(r.p), N(r.ci[0]), N(r.ci[1]), yes(r.p, a)]] }],
      { conclusion: `At the ${a} level, the mean difference is ${r.p < a ? '' : 'not '}significantly different from ${q('mu').value}.` });
    });
  };

  /* ====================================================================== */
  /* ANOVA                                                                   */
  /* ====================================================================== */
  App.anova1Dialog = function () {
    const b = book();
    statDialog('One-Way ANOVA', groupInput(b, selectedIds(b), 2) + '<fieldset><legend>Means comparison</legend>' + chk('sx-tukey', 'Tukey', true) + chk('sx-bonf', 'Bonferroni', false) + chk('sx-holm', 'Holm-Bonferroni', false) + chk('sx-sch', 'Scheffé', false) + chk('sx-lsd', 'Fisher LSD', false) + '</fieldset>' +
      '<fieldset><legend>Homogeneity of variance</legend>' + chk('sx-lev', 'Levene', true) + chk('sx-bart', 'Bartlett', false) + '</fieldset>' + levelFld() + chk('sx-plot', 'Plot means with SD error bars', false), (q) => {
      const g = groupsFrom(q, b), a = alphaOf(q); need(g.groups.length >= 2, 'Choose two or more groups');
      const r = S().anova1(g.groups), secs = [
        { title: 'Descriptive statistics', head: ['Group', 'N', 'Mean', 'SD', 'SE of mean'], rows: g.names.map((nm, i) => [nm, r.ns[i], N(r.means[i]), N(r.sds[i]), N(r.sds[i] / Math.sqrt(r.ns[i]))]) },
        { title: 'ANOVA', head: ['Source', 'DF', 'Sum of squares', 'Mean square', 'F value', 'p-value'], rows: [['Model', r.dfBetween, N(r.ssBetween), N(r.msBetween), N(r.F), P(r.p)], ['Error', r.dfWithin, N(r.ssWithin), N(r.msWithin), '', ''], ['Total', r.dfBetween + r.dfWithin, N(r.ssTotal), '', '', '']] },
        { title: 'Fit statistics', head: ['R² (η²)', 'Root MSE', 'Grand mean'], rows: [[N(r.etaSq), N(Math.sqrt(r.msWithin)), N(r.grandMean)]] }];
      [['tukey', 'Tukey'], ['bonf', 'Bonferroni'], ['holm', 'Holm-Bonferroni'], ['sch', 'Scheffé'], ['lsd', 'Fisher LSD']].forEach(([k, lab]) => {
        if (!q(k).checked) return;
        const m = { tukey: 'tukey', bonf: 'bonferroni', holm: 'holm', sch: 'scheffe', lsd: 'lsd' }[k], c = S().comparisons(g.groups, m, a);
        secs.push({ title: 'Means comparison — ' + lab, head: ['Comparison', 'Mean difference', 'SE', m === 'tukey' ? 'q value' : m === 'scheffe' ? 'F value' : 't value', 'p-value', 'CI lower', 'CI upper', `Significant at ${a}`],
          rows: c.map((x) => [`${g.names[x.i]} − ${g.names[x.j]}`, N(x.diff), N(x.se), N(x.stat), P(x.p), m === 'holm' ? '—' : N(x.lo), m === 'holm' ? '—' : N(x.hi), x.sig ? 'Yes' : 'No']) });
      });
      if (q('lev').checked) { const l = S().levene(g.groups); secs.push({ title: 'Levene test (median)', head: ['F', 'DF1', 'DF2', 'p-value', 'Decision'], rows: [[N(l.stat), l.df1, l.df2, P(l.p), l.p < a ? 'Variances differ' : 'Equal variances OK']] }); }
      if (q('bart').checked) { const l = S().bartlett(g.groups); secs.push({ title: 'Bartlett test', head: ['χ²', 'DF', 'p-value', 'Decision'], rows: [[N(l.stat), l.df, P(l.p), l.p < a ? 'Variances differ' : 'Equal variances OK']] }); }
      App.statReport('One-Way ANOVA', secs, { conclusion: `At the ${a} level, the population means are ${r.p < a ? '' : 'not '}significantly different (F(${r.dfBetween}, ${r.dfWithin}) = ${N(r.F, 4)}, p = ${P(r.p)}).` });
      if (q('plot').checked) { const nb = mkBook('Means', [{ name: 'Group', role: 'X', values: g.names }, { name: 'Mean', values: r.means }, { name: 'SD', role: 'Yerr', values: r.sds }]); nb.columns[0].role = 'Label'; mkGraph(nb, [{ type: 'bar', x: 0, y: 1, extra: { yerr: nb.columns[2].id } }], { xType: 'category' }); }
    });
  };
  App.anova2Dialog = function () {
    const b = book();
    statDialog('Two-Way ANOVA', fld('Data column', colSel(b, 'sx-y', { pre: selectedIds(b) })) + fld('Factor A column', colSel(b, 'sx-a', { text: true })) + fld('Factor B column', colSel(b, 'sx-b', { text: true })) + chk('sx-int', 'Include the A × B interaction', true) + levelFld() +
      '<p class="hint">Type III sums of squares, so unbalanced designs are handled.</p>', (q) => {
      const ida = q('a').value, idb = q('b').value, a = alphaOf(q);
      const r = S().anova2(vals(q('y').value), App.colById(ida).cells, App.colById(idb).cells, { interaction: q('int').checked, nameA: name(ida), nameB: name(idb) });
      App.statReport('Two-Way ANOVA', [
        { title: 'ANOVA (Type III)', head: ['Source', 'DF', 'Sum of squares', 'Mean square', 'F value', 'p-value', `Significant at ${a}`], rows: r.rows.map((x) => [x.source, x.df, N(x.ss), x.ms == null ? '' : N(x.ms), x.F == null ? '' : N(x.F), x.p == null ? '' : P(x.p), x.p == null ? '' : x.p < a ? 'Yes' : 'No']) },
        { title: 'Cell means', head: [name(ida) + ' \\ ' + name(idb)].concat(r.levelsB), rows: r.levelsA.map((la, i) => [la].concat(r.cellMeans[i].map((v) => N(v)))) },
        { title: 'Fit statistics', head: ['N', 'R²'], rows: [[r.N, N(r.r2)]] }]);
    });
  };
  App.anovaRMDialog = function () {
    const b = book();
    statDialog('One-Way Repeated Measures ANOVA', fld('Condition columns (one row per subject)', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + levelFld(), (q) => {
      const ids = multi(q('cols')); need(ids.length >= 2, 'Choose two or more condition columns');
      const cols = ids.map(vals), n = Math.max(...cols.map((c) => c.length)), M = [...Array(n).keys()].map((i) => cols.map((c) => c[i]));
      const r = S().anovaRM(M), a = alphaOf(q);
      App.statReport('Repeated Measures ANOVA', [
        { title: 'Condition means', head: ['Condition', 'Mean'], rows: ids.map((id, i) => [name(id), N(r.means[i])]) },
        { title: 'ANOVA (within subjects)', head: ['Source', 'DF', 'Sum of squares', 'Mean square', 'F value', 'p-value', 'p (Greenhouse-Geisser)'],
          rows: [['Conditions', r.df1, N(r.ssConditions), N(r.ssConditions / r.df1), N(r.F), P(r.p), P(r.pGG)], ['Subjects', r.n - 1, N(r.ssSubjects), '', '', '', ''], ['Error', r.df2, N(r.ssError), N(r.ssError / r.df2), '', '', ''], ['Total', r.n * r.k - 1, N(r.ssTotal), '', '', '', '']] },
        { title: 'Sphericity correction', head: ['Greenhouse-Geisser ε', 'Subjects used'], rows: [[N(r.ggEpsilon), r.n]] }],
      { conclusion: `At the ${a} level, the condition means are ${r.pGG < a ? '' : 'not '}significantly different (Greenhouse-Geisser corrected).` });
    });
  };

  /* ====================================================================== */
  /* Nonparametric                                                           */
  /* ====================================================================== */
  App.nonparamDialog = function (kind) {
    const b = book(), pre = selectedIds(b);
    const titles = { mw: 'Mann-Whitney U Test', wil: 'Wilcoxon Signed Rank Test', kw: 'Kruskal-Wallis ANOVA', fr: 'Friedman ANOVA', sign: 'Sign Test' };
    let html = '';
    if (kind === 'mw' || kind === 'kw') html = groupInput(b, pre, 2);
    else if (kind === 'wil') html = fld('Sample 1', colSel(b, 'sx-a', { pre: pre.slice(0, 1) })) + fld('Sample 2 (paired; none = one sample)', colSel(b, 'sx-b', { pre: pre.slice(1, 2), none: true })) + fld('Test median', '<input id="sx-mu" type="number" step="any" value="0">');
    else if (kind === 'fr') html = fld('Treatment columns (one row per block)', colSel(b, 'sx-cols', { multi: true, pre }));
    else html = fld('Column', colSel(b, 'sx-a', { pre })) + fld('Test median', '<input id="sx-mu" type="number" step="any" value="0">');
    if (kind === 'mw' || kind === 'wil') html += tailFld();
    statDialog(titles[kind], html + levelFld(), (q) => {
      const a = alphaOf(q); let secs;
      if (kind === 'mw') { const g = groupsFrom(q, b); need(g.groups.length === 2, 'Choose exactly two groups'); const r = S().mannWhitney(g.groups[0], g.groups[1], { tail: tailOf(q) });
        secs = [{ title: 'Medians', head: ['Group', 'N', 'Median'], rows: [[g.names[0], r.nA, N(r.medianA)], [g.names[1], r.nB, N(r.medianB)]] },
          { title: 'Mann-Whitney test (' + r.method + ')', head: ['U', 'U1', 'z', 'p-value', 'Decision'], rows: [[N(r.U), N(r.U1), N(r.z), P(r.p), yes(r.p, a)]] }]; }
      else if (kind === 'wil') { const bb = q('b').value; const r = S().wilcoxonSignedRank(vals(q('a').value), bb ? vals(bb) : null, { mu: +q('mu').value, tail: tailOf(q) });
        secs = [{ title: 'Wilcoxon signed rank test (' + r.method + ')', head: ['N (non-zero)', 'W+', 'z', 'p-value', 'Decision'], rows: [[r.n, N(r.W), N(r.z), P(r.p), yes(r.p, a)]] }]; }
      else if (kind === 'kw') { const g = groupsFrom(q, b); const r = S().kruskalWallis(g.groups);
        secs = [{ title: 'Medians', head: ['Group', 'N', 'Median'], rows: g.names.map((nm, i) => [nm, g.groups[i].length, N(r.medians[i])]) }, { title: 'Kruskal-Wallis test', head: ['H (χ²)', 'DF', 'p-value', 'Decision'], rows: [[N(r.H), r.df, P(r.p), yes(r.p, a)]] }]; }
      else if (kind === 'fr') { const ids = multi(q('cols')); need(ids.length >= 2, 'Choose two or more columns'); const cols = ids.map(vals), n = Math.max(...cols.map((c) => c.length)); const r = S().friedman([...Array(n).keys()].map((i) => cols.map((c) => c[i])));
        secs = [{ title: 'Rank sums', head: ['Treatment', 'Rank sum'], rows: ids.map((id, i) => [name(id), N(r.rankSums[i])]) }, { title: 'Friedman test', head: ['Q (χ²)', 'DF', 'Blocks', 'p-value', 'Decision'], rows: [[N(r.Q), r.df, r.n, P(r.p), yes(r.p, a)]] }]; }
      else { const r = S().signTest(vals(q('a').value), +q('mu').value); secs = [{ title: 'Sign test (exact binomial)', head: ['N (non-zero)', 'Values above median', 'p-value', 'Decision'], rows: [[r.n, r.stat, P(r.p), yes(r.p, a)]] }]; }
      App.statReport(titles[kind], secs);
    });
  };

  /* ====================================================================== */
  /* Contingency, correlation, power                                         */
  /* ====================================================================== */
  App.chiSquareDialog = function () {
    const b = book();
    statDialog('Chi-Square Test (contingency table)', fld('Table from', `<select id="sx-src">${opts([['cols', 'Selected numeric columns = table (counts)'], ['raw', 'Two category columns (cross-tabulate)']], 'cols')}</select>`) +
      fld('Count columns', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + fld('Row factor', colSel(b, 'sx-r', { text: true })) + fld('Column factor', colSel(b, 'sx-c', { text: true })) +
      chk('sx-yates', "Yates' continuity correction (2 × 2)", false) + levelFld(), (q) => {
      let table, rl, cl;
      if (q('src').value === 'raw') {
        const r = App.colById(q('r').value).cells, c = App.colById(q('c').value).cells, n = Math.max(r.length, c.length);
        rl = [...new Set(r.filter((v) => v !== ''))]; cl = [...new Set(c.filter((v) => v !== ''))];
        table = rl.map(() => cl.map(() => 0)); for (let i = 0; i < n; i++) { const a = rl.indexOf(r[i]), z = cl.indexOf(c[i]); if (a >= 0 && z >= 0) table[a][z]++; }
      } else {
        const ids = multi(q('cols')); need(ids.length >= 2, 'Choose two or more count columns'); const cols = ids.map(vals), n = Math.max(...cols.map((x) => x.length));
        table = [...Array(n).keys()].map((i) => cols.map((x) => x[i])).filter((row) => row.every(fin)); cl = ids.map(name); rl = table.map((_, i) => 'Row ' + (i + 1));
      }
      const r = S().chiSquareTest(table, { yates: q('yates').checked }), a = alphaOf(q);
      const secs = [{ title: 'Observed (expected)', head: [''].concat(cl), rows: table.map((row, i) => [rl[i]].concat(row.map((v, j) => `${v} (${N(r.expected[i][j], 4)})`))) },
        { title: 'Pearson chi-square test', head: ['χ²', 'DF', 'p-value', "Cramér's V", 'Decision'], rows: [[N(r.chi2), r.df, P(r.p), N(r.cramersV), yes(r.p, a)]] }];
      if (table.length === 2 && table[0].length === 2) { const f = S().fisherExact2x2(table); secs.push({ title: "Fisher's exact test", head: ['p-value (two-sided)', 'Odds ratio', 'Decision'], rows: [[P(f.p), N(f.oddsRatio), yes(f.p, a)]] }); }
      App.statReport('Chi-Square Test', secs);
    });
  };
  App.correlationTestDialog = function () {
    const b = book();
    statDialog('Correlation Coefficient', fld('Columns', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + chk('sx-p', 'Pearson', true) + chk('sx-s', 'Spearman', false) + chk('sx-k', 'Kendall τ-b', false) + levelFld(), (q) => {
      const ids = multi(q('cols')); need(ids.length >= 2, 'Choose two or more columns'); const a = alphaOf(q), secs = [];
      [['p', 'Pearson', 'pearson'], ['s', 'Spearman', 'spearman'], ['k', 'Kendall τ-b', 'kendall']].forEach(([k, lab, fn]) => {
        if (!q(k).checked) return;
        const res = ids.map((x) => ids.map((y) => (x === y ? { r: 1, p: 0, n: vals(x).filter(fin).length } : S()[fn](vals(x), vals(y)))));
        secs.push({ title: lab + ' correlation coefficient', head: [''].concat(ids.map(name)), rows: ids.map((x, i) => [name(x)].concat(res[i].map((c) => N(c.r, 4)))) });
        secs.push({ title: lab + ' p-values (two-tailed)', head: [''].concat(ids.map(name)), rows: ids.map((x, i) => [name(x)].concat(res[i].map((c, j) => (i === j ? '—' : P(c.p) + (c.p < a ? ' *' : ''))))) });
      });
      App.statReport('Correlation Coefficient', secs, { conclusion: `* significant at the ${a} level.` });
    });
  };
  App.powerDialog = function () {
    statDialog('Power and Sample Size (t-test)', fld('Test', `<select id="sx-type">${opts([['one', 'One-sample t-test'], ['two', 'Two-sample t-test (equal n)'], ['paired', 'Paired t-test']], 'two')}</select>`) +
      fld('Compute', `<select id="sx-what">${opts([['power', 'Power for given sample sizes'], ['n', 'Sample size for given power']], 'power')}</select>`) +
      fld('Difference of means δ', '<input id="sx-d" type="number" step="any" value="1">') + fld('Standard deviation σ', '<input id="sx-sd" type="number" step="any" value="1">') + levelFld() +
      fld('Sample size(s) per group', '<input id="sx-n" value="10, 20, 30">') + fld('Power(s)', '<input id="sx-pw" value="0.8, 0.9">') + fld('Tails', `<select id="sx-sides">${opts([['2', 'Two-tailed'], ['1', 'One-tailed']], '2')}</select>`), (q) => {
      const base = { type: q('type').value, delta: +q('d').value, sd: +q('sd').value, alpha: alphaOf(q), sides: +q('sides').value };
      const list = (s) => s.split(/[,\s]+/).map(Number).filter((v) => fin(v) && v > 0);
      if (q('what').value === 'power') App.statReport('Power Analysis', [{ title: 'Power', note: `δ = ${base.delta}, σ = ${base.sd}, α = ${base.alpha}`, head: ['Sample size (per group)', 'Power'], rows: list(q('n').value).map((n) => [n, N(S().powerTTest(Object.assign({ n }, base)).power, 5)]) }]);
      else App.statReport('Sample Size', [{ title: 'Sample size', note: `δ = ${base.delta}, σ = ${base.sd}, α = ${base.alpha}`, head: ['Target power', 'Sample size (per group)', 'Actual power'], rows: list(q('pw').value).filter((p) => p < 1).map((p) => { const r = S().sampleSizeTTest(Object.assign({ power: p }, base)); return [p, r.n, N(r.power, 5)]; }) }]);
    });
  };

  /* ====================================================================== */
  /* ROC, survival                                                           */
  /* ====================================================================== */
  App.rocDialog = function () {
    const b = book();
    statDialog('ROC Curve', fld('Test result (score) column', colSel(b, 'sx-s', { pre: selectedIds(b) })) + fld('State (diagnosis) column', colSel(b, 'sx-l', { text: true })) +
      fld('Positive state value', '<input id="sx-pos" placeholder="largest value">') + fld('Higher score means', `<select id="sx-dir">${opts([['hi', 'Positive'], ['lo', 'Negative']], 'hi')}</select>`), (q) => {
      const r = S().roc(vals(q('s').value), App.colById(q('l').value).cells, { positive: q('pos').value || null, lowerIsPositive: q('dir').value === 'lo' });
      App.statReport('ROC Curve', [{ title: 'Area under the curve', head: ['Positive state', 'N positive', 'N negative', 'AUC', 'SE', '95% CI lower', 'CI upper', 'p (AUC = 0.5)'], rows: [[r.positive, r.nPos, r.nNeg, N(r.auc), N(r.aucSE), N(Math.max(0, r.ci[0])), N(Math.min(1, r.ci[1])), P(r.p)]] },
        { title: 'Best cut-off (Youden index)', head: ['Cut-off', 'Sensitivity', 'Specificity'], rows: [[N(r.bestThreshold), N(r.sensitivity, 4), N(r.specificity, 4)]] }]);
      const nb = mkBook('ROC', [{ name: '1 − Specificity', values: r.fpr }, { name: 'Sensitivity', values: r.tpr }, { name: 'Reference', values: r.fpr }]);
      mkGraph(nb, [{ type: 'line', x: 0, y: 1, extra: { name: `ROC (AUC = ${N(r.auc, 4)})` } }, { type: 'line', x: 0, y: 2, extra: { name: 'Reference', dash: 'dash', color: '#888888' } }], { xMin: 0, xMax: 1, yMin: 0, yMax: 1.02, title: 'ROC Curve' });
    });
  };
  App.survivalDialog = function () {
    const b = book();
    statDialog('Kaplan-Meier Estimator', fld('Time column', colSel(b, 'sx-t', { pre: selectedIds(b) })) + fld('Censor column (1 = event, 0 = censored)', colSel(b, 'sx-e')) + fld('Group column', colSel(b, 'sx-g', { text: true, none: true })) + chk('sx-ci', 'Plot 95% confidence limits', false) + levelFld(), (q) => {
      const gid = q('g').value, r = S().kaplanMeier(vals(q('t').value), vals(q('e').value), gid ? App.colById(gid).cells : null), a = alphaOf(q);
      const secs = [{ title: 'Summary', head: ['Group', 'N', 'Events', 'Censored', 'Median survival'], rows: r.groups.map((g, i) => { const c = r.curves[i], ev = c.events.reduce((x, y) => x + y, 0); return [g, c.atRisk[0], ev, c.atRisk[0] - ev, N(c.median)]; }) }];
      r.groups.forEach((g, i) => { const c = r.curves[i]; secs.push({ title: 'Survival table — ' + g, head: ['Time', 'At risk', 'Events', 'Survival', '95% lower', '95% upper'], rows: c.t.map((t, k) => [N(t), c.atRisk[k], c.events[k], N(c.S[k], 5), N(c.lo[k], 5), N(c.hi[k], 5)]) }); });
      if (r.logRank) secs.push({ title: 'Log-rank test', head: ['χ²', 'DF', 'p-value', 'Decision'], rows: [[N(r.logRank.chi2), r.logRank.df, P(r.logRank.p), yes(r.logRank.p, a)]] });
      App.statReport('Kaplan-Meier Estimator', secs);
      const cols = []; r.groups.forEach((g, i) => { const c = r.curves[i]; cols.push({ name: 'Time ' + g, values: c.t, role: 'X' }, { name: 'Survival ' + g, values: c.S }); if (q('ci').checked) cols.push({ name: 'Lower ' + g, values: c.lo }, { name: 'Upper ' + g, values: c.hi }); cols.push({ name: 'Censored time ' + g, values: c.censored.map((x) => x.t), role: 'X' }, { name: 'Censored ' + g, values: c.censored.map((x) => x.S) }); });
      const nb = mkBook('Survival', cols), step = q('ci').checked ? 6 : 4, specs = [];
      r.groups.forEach((g, i) => {
        const o = i * step, color = App.PALETTE[(i + 1) % App.PALETTE.length];
        specs.push({ type: 'step', x: o, y: o + 1, extra: { name: g, color, stepShape: 'hv' } });
        if (q('ci').checked) specs.push({ type: 'step', x: o, y: o + 2, extra: { color, dash: 'dot', stepShape: 'hv', showLegend: false } }, { type: 'step', x: o, y: o + 3, extra: { color, dash: 'dot', stepShape: 'hv', showLegend: false } });
        if (r.curves[i].censored.length) specs.push({ type: 'scatter', x: o + step - 2, y: o + step - 1, extra: { color, symbol: 'cross-thin', markerSize: 9, showLegend: false } });
      });
      mkGraph(nb, specs, { yMin: 0, yMax: 1.05, xLabel: name(q('t').value), yLabel: 'Survival probability', title: 'Kaplan-Meier Survival' });
    });
  };

  /* ====================================================================== */
  /* Multivariate                                                            */
  /* ====================================================================== */
  const matrixOf = (ids) => { const cols = ids.map(vals), n = Math.max(...cols.map((c) => c.length)); const rows = [], idx = []; for (let i = 0; i < n; i++) { const r = cols.map((c) => c[i]); if (r.every(fin)) { rows.push(r); idx.push(i); } } return { rows, idx }; };
  App.pcaDialog = function () {
    const b = book();
    statDialog('Principal Component Analysis', fld('Variables (columns)', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + fld('Analyze', `<select id="sx-std">${opts([['corr', 'Correlation matrix (standardized)'], ['cov', 'Covariance matrix']], 'corr')}</select>`) +
      fld('Components to extract', '<input id="sx-k" type="number" min="1" value="2">') + chk('sx-scree', 'Scree plot', true) + chk('sx-score', 'Score plot (PC1 vs PC2)', true) + chk('sx-out', 'Scores to a worksheet', true), (q) => {
      const ids = multi(q('cols')); need(ids.length >= 2, 'Choose two or more variables');
      const m = matrixOf(ids), r = S().pca(m.rows, { standardize: q('std').value === 'corr' }), k = Math.min(ids.length, Math.max(1, +q('k').value || 2));
      App.statReport('Principal Component Analysis', [
        { title: 'Eigenvalues', head: ['Component', 'Eigenvalue', '% of variance', 'Cumulative %'], rows: r.eigenvalues.map((v, i) => ['PC' + (i + 1), N(v), N(r.explained[i], 4), N(r.cumulative[i], 4)]) },
        { title: 'Loadings (eigenvectors)', head: ['Variable'].concat([...Array(k).keys()].map((i) => 'PC' + (i + 1))), rows: ids.map((id, j) => [name(id)].concat([...Array(k).keys()].map((i) => N(r.loadings[i][j], 4)))) }],
      { conclusion: `${r.n} observations used. The first ${k} component(s) explain ${N(r.cumulative[k - 1], 4)}% of the variance.` });
      if (q('scree').checked) { const nb = mkBook('Scree', [{ name: 'Component', values: r.eigenvalues.map((_, i) => i + 1) }, { name: 'Eigenvalue', values: r.eigenvalues }]); mkGraph(nb, [{ type: 'linesymbol', x: 0, y: 1 }], { title: 'Scree Plot' }); }
      if (q('out').checked || q('score').checked) {
        const nb = mkBook('PCAScores', [{ name: 'Row', values: m.idx.map((i) => i + 1), role: 'Label' }].concat([...Array(Math.max(2, k)).keys()].filter((i) => i < ids.length).map((i) => ({ name: 'PC' + (i + 1) + ' score', values: r.scores.map((s) => s[i]), role: i ? 'Y' : 'X' }))));
        if (q('score').checked && ids.length >= 2) mkGraph(nb, [{ type: 'scatter', x: 1, y: 2 }], { title: 'Score Plot', xLabel: `PC1 (${N(r.explained[0], 3)}%)`, yLabel: `PC2 (${N(r.explained[1], 3)}%)` });
      }
    });
  };
  App.kmeansDialog = function () {
    const b = book();
    statDialog('K-Means Cluster Analysis', fld('Variables (columns)', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + fld('Number of clusters', '<input id="sx-k" type="number" min="2" value="3">') +
      chk('sx-std', 'Standardize variables', true) + chk('sx-add', 'Add a "Cluster" column to the worksheet', true), (q) => {
      const ids = multi(q('cols')); need(ids.length >= 1, 'Choose one or more variables');
      const m = matrixOf(ids), k = Math.max(2, Math.round(+q('k').value)); need(m.rows.length >= k, 'Not enough complete rows');
      let X = m.rows;
      if (q('std').checked) { const mu = ids.map((_, j) => X.reduce((s, r) => s + r[j], 0) / X.length), sg = ids.map((_, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - mu[j]) ** 2, 0) / (X.length - 1)) || 1); X = X.map((r) => r.map((v, j) => (v - mu[j]) / sg[j])); }
      const r = S().kmeans(X, k, { seed: 7 });
      const centers = [...Array(k).keys()].map((c) => ids.map((_, j) => { const mem = m.rows.filter((_, i) => r.labels[i] === c); return mem.reduce((s, x) => s + x[j], 0) / (mem.length || 1); }));
      App.statReport('K-Means Cluster Analysis', [
        { title: 'Cluster summary', head: ['Cluster', 'Size', 'Within-cluster SS'], rows: centers.map((_, c) => [c + 1, r.sizes[c], N(r.withinSS[c])]) },
        { title: 'Cluster centers (original units)', head: ['Cluster'].concat(ids.map(name)), rows: centers.map((cc, c) => [c + 1].concat(cc.map((v) => N(v)))) }],
      { conclusion: `Total within-cluster sum of squares: ${N(r.totalWithinSS)}${q('std').checked ? ' (standardized units)' : ''}.` });
      if (q('add').checked) { const col = App.makeColumn('Label', 0, 'Cluster'); col.cells = []; m.idx.forEach((row, i) => { col.cells[row] = String(r.labels[i] + 1); }); for (let i = 0; i < col.cells.length; i++) if (col.cells[i] == null) col.cells[i] = ''; b.columns.push(col); App.normalizeRows(b, 32); App.changed('book', b.id); }
    });
  };
  App.hclusterDialog = function () {
    const b = book();
    statDialog('Hierarchical Cluster Analysis', fld('Variables (columns)', colSel(b, 'sx-cols', { multi: true, pre: selectedIds(b) })) + fld('Linkage', `<select id="sx-link">${opts([['average', 'Group average'], ['single', 'Nearest neighbour (single)'], ['complete', 'Furthest neighbour (complete)'], ['ward', 'Ward']], 'average')}</select>`) +
      fld('Number of clusters to report', '<input id="sx-k" type="number" min="1" value="3">') + chk('sx-std', 'Standardize variables', true) + fld('Observation labels', colSel(b, 'sx-lab', { text: true, none: true })) + chk('sx-add', 'Add a "Cluster" column to the worksheet', true), (q) => {
      const ids = multi(q('cols')); need(ids.length >= 1, 'Choose one or more variables');
      const m = matrixOf(ids); need(m.rows.length >= 2 && m.rows.length <= 2000, 'Need 2 – 2000 complete rows');
      let X = m.rows;
      if (q('std').checked) { const mu = ids.map((_, j) => X.reduce((s, r) => s + r[j], 0) / X.length), sg = ids.map((_, j) => Math.sqrt(X.reduce((s, r) => s + (r[j] - mu[j]) ** 2, 0) / (X.length - 1)) || 1); X = X.map((r) => r.map((v, j) => (v - mu[j]) / sg[j])); }
      const h = S().hcluster(X, { linkage: q('link').value }), k = Math.max(1, Math.min(m.rows.length, Math.round(+q('k').value || 1))), lab = S().cutTree(h, k);
      const labCol = q('lab').value ? App.colById(q('lab').value).cells : null, obs = (i) => (labCol ? labCol[m.idx[i]] || String(m.idx[i] + 1) : String(m.idx[i] + 1));
      App.statReport('Hierarchical Cluster Analysis', [
        { title: 'Agglomeration schedule', head: ['Stage', 'Cluster 1', 'Cluster 2', 'Distance', 'Size'], rows: h.merges.map((mg, i) => [i + 1, mg[0] < h.n ? obs(mg[0]) : 'C' + (mg[0] - h.n + 1), mg[1] < h.n ? obs(mg[1]) : 'C' + (mg[1] - h.n + 1), N(mg[2]), mg[3]]) },
        { title: `Cluster membership (${k} clusters)`, head: ['Observation', 'Cluster'], rows: lab.map((c, i) => [obs(i), c + 1]) }]);
      dendrogram(h, obs);
      if (q('add').checked) { const col = App.makeColumn('Label', 0, 'Cluster'); col.cells = []; m.idx.forEach((row, i) => { col.cells[row] = String(lab[i] + 1); }); for (let i = 0; i < col.cells.length; i++) if (col.cells[i] == null) col.cells[i] = ''; b.columns.push(col); App.normalizeRows(b, 32); App.changed('book', b.id); }
    });
  };
  function dendrogram(h, obs) {
    const pos = new Map(), height = new Map(); h.order.forEach((id, i) => { pos.set(id, i + 1); height.set(id, 0); });
    const shapes = [];
    h.merges.forEach((mg, i) => {
      const id = h.n + i, xa = pos.get(mg[0]), xb = pos.get(mg[1]), ya = height.get(mg[0]), yb = height.get(mg[1]), y = mg[2];
      const L = (x0, y0, x1, y1) => shapes.push({ id: App.newId('sh'), type: 'line', xref: 'x', yref: 'y', x0, y0, x1, y1, line: { color: '#1f3a93', width: 1.5 }, fillcolor: 'rgba(0,0,0,0)', opacity: 1 });
      L(xa, ya, xa, y); L(xb, yb, xb, y); L(xa, y, xb, y);
      pos.set(id, (xa + xb) / 2); height.set(id, y);
    });
    const nb = mkBook('Dendrogram', [{ name: 'Position', values: h.order.map((_, i) => i + 1) }, { name: 'Height', values: h.order.map(() => 0) }]);
    const top = h.merges.length ? h.merges[h.merges.length - 1][2] : 1;
    const gr = mkGraph(nb, [{ type: 'scatter', x: 0, y: 1, extra: { markerSize: 4, showLegend: false } }], { title: 'Dendrogram', xLabel: 'Observation', yLabel: 'Distance', legend: false, xMin: 0.5, xMax: h.n + 0.5, yMin: 0, yMax: +(top * 1.05).toPrecision(4) });
    gr.g.shapes = (gr.g.shapes || []).concat(shapes);
    Object.assign(App.tickLabelSettings(gr, 0, 'x'), { mode: 'custom', custom: h.order.map((id, i) => `${i + 1}=${obs(id)}`).join('\n'), angle: h.n > 15 ? 90 : 0 });
    App.changed('graph', gr.id);
    return gr;
  }

  /* ---------- menu entries (picked up by app.js's Statistics menu) ---------- */
  const guard = (fn) => () => { try { fn(); } catch (e) { App.toast(e.message, true); } };
  App.statsMenuItems = () => ['-',
    { label: 'Descriptive (full report)', sub: [{ label: 'Descriptive Statistics…', cmd: guard(App.descStatsDialog) }, { label: 'Frequency Counts…', cmd: guard(App.frequencyDialog) },
      { label: 'Normality Test…', cmd: guard(App.normalityDialog) }, { label: 'Outlier Test (Grubbs / Dixon)…', cmd: guard(App.outlierDialog) }, { label: 'Correlation Coefficient (Pearson / Spearman / Kendall)…', cmd: guard(App.correlationTestDialog) }] },
    { label: 'Hypothesis Testing', sub: [{ label: 'One-Sample t-Test…', cmd: guard(App.tTest1Dialog) }, { label: 'Two-Sample t-Test…', cmd: guard(App.tTest2Dialog) }, { label: 'Paired-Sample t-Test…', cmd: guard(App.tTestPairedDialog) }, '-',
      { label: 'Chi-Square / Fisher Exact Test…', cmd: guard(App.chiSquareDialog) }] },
    { label: 'ANOVA', sub: [{ label: 'One-Way ANOVA…', cmd: guard(App.anova1Dialog) }, { label: 'Two-Way ANOVA…', cmd: guard(App.anova2Dialog) }, { label: 'One-Way Repeated Measures ANOVA…', cmd: guard(App.anovaRMDialog) }] },
    { label: 'Nonparametric Tests', sub: [{ label: 'Mann-Whitney U Test…', cmd: guard(() => App.nonparamDialog('mw')) }, { label: 'Wilcoxon Signed Rank Test…', cmd: guard(() => App.nonparamDialog('wil')) },
      { label: 'Sign Test…', cmd: guard(() => App.nonparamDialog('sign')) }, { label: 'Kruskal-Wallis ANOVA…', cmd: guard(() => App.nonparamDialog('kw')) }, { label: 'Friedman ANOVA…', cmd: guard(() => App.nonparamDialog('fr')) }] },
    { label: 'Multivariate Analysis', sub: [{ label: 'Principal Component Analysis…', cmd: guard(App.pcaDialog) }, { label: 'K-Means Cluster Analysis…', cmd: guard(App.kmeansDialog) }, { label: 'Hierarchical Cluster Analysis…', cmd: guard(App.hclusterDialog) }] },
    { label: 'Survival Analysis', sub: [{ label: 'Kaplan-Meier Estimator…', cmd: guard(App.survivalDialog) }] },
    { label: 'Power and Sample Size', sub: [{ label: 't-Test Power / Sample Size…', cmd: guard(App.powerDialog) }] },
    { label: 'ROC Curve…', cmd: guard(App.rocDialog) }];
})();
