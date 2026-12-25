/* The numbers and charts on claude-code.html.
   Data: data/claude-usage.json, written by tools/claude_usage.py.
   Charts are plain SVG and HTML; every value is also in a "Show the numbers" table. */
(function () {
  'use strict';
  var root = document.getElementById('usage');
  if (!root || !window.fetch) return;

  var SVGNS = 'http://www.w3.org/2000/svg';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var EFFORT = { low: 'low', medium: 'medium', high: 'high', xhigh: 'extra high', max: 'max' };

  /* ---------- small helpers ---------- */
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function sv(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    return e;
  }
  function int(n) { return Math.round(n).toLocaleString('en-US'); }
  function compact(n) {
    var units = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (var i = 0; i < units.length; i++) {
      if (n >= units[i][0]) {
        var v = n / units[i][0];
        return (v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')) + units[i][1];
      }
    }
    return int(n);
  }
  function money(n) { return '$' + (n < 100 ? n.toFixed(2) : int(n)); }
  function pct(a, b) { var p = b ? Math.round(100 * a / b) : 0; return p === 0 && a > 0 ? '<1%' : p + '%'; }
  function parts(s) { var p = s.split('-'); return [+p[0], +p[1] - 1, +p[2]]; }
  function shortDay(s) { var p = parts(s); return MONTHS[p[1]] + ' ' + p[2]; }
  function fullDay(s) { var p = parts(s); return LONG_MONTHS[p[1]] + '\u00a0' + p[2] + ',\u00a0' + p[0]; }   // stays on one line
  function weekday(s) { var p = parts(s); return WEEKDAYS[(new Date(Date.UTC(p[0], p[1], p[2])).getUTCDay() + 6) % 7]; }
  function hour12(h) { var s = h % 12 === 0 ? 12 : h % 12; return s + (h < 12 ? ' am' : ' pm'); }
  function time12(hm) { var p = hm.split(':'); return hour12(+p[0]).replace(' ', ':' + p[1] + ' '); }
  function setting(s) { return s.model + ', ' + (EFFORT[s.effort] || s.effort); }
  function family(name) { return name.split(' ')[0]; }   // "Opus 5.5" and "Opus 5.6" are both Opus
  function k(name) { return root.querySelector('[data-k="' + name + '"]'); }
  function put(name, text) { var e = k(name); if (e) e.textContent = text; }
  function slot(name) { return root.querySelector('[data-chart="' + name + '"]'); }

  function niceTicks(max, count) {
    if (max <= 0) return [0, 1];
    var raw = max / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    var ticks = [];
    for (var v = 0; v < max + step * 0.999; v += step) ticks.push(+v.toFixed(10));
    if (ticks.length < 2) ticks.push(step);
    return ticks;
  }
  function barPath(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, h, w / 2);
    var b = y + h;
    if (r <= 0) return 'M' + x + ',' + b + 'V' + y + 'H' + (x + w) + 'V' + b + 'Z';
    return 'M' + x + ',' + b + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + b + 'Z';
  }

  /* A "Show the numbers" table: head = column names, rows = arrays of strings. */
  function numbers(head, rows, summary, about) {
    var d = el('details', { class: 'numbers' });
    d.appendChild(el('summary', null, summary || 'Show the numbers'));
    var wrap = el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': summary || 'The numbers: ' + about });
    var t = el('table', { class: 'stack' });
    var thead = el('thead'), tr = el('tr');
    head.forEach(function (h) { tr.appendChild(el('th', { scope: 'col' }, h)); });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = el('tbody');
    rows.forEach(function (r) {
      var row = el('tr');
      r.forEach(function (c, i) { row.appendChild(el('td', { 'data-label': head[i] }, c)); });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    d.appendChild(wrap);
    return d;
  }

  function legend(series, extra) {
    var ul = el('ul', { class: 'legend' });
    series.forEach(function (s) {
      var li = el('li');
      li.appendChild(el('span', { class: 'sw ' + s.cls, 'aria-hidden': 'true' }));
      li.appendChild(document.createTextNode(s.name));
      ul.appendChild(li);
    });
    if (extra) ul.appendChild(extra);
    return ul;
  }

  /* ---------- column chart (single or stacked), with hover and keyboard ---------- */
  function columns(box, o) {
    // o: n, series [{name, cls, values}], fmt, label(i) (tooltip title), tick(i) -> text|null,
    //    marks(i) -> [text]|null, desc (accessible name), height, table {head, rows}
    box.textContent = '';
    if (o.series.length > 1) {
      var tri = null;
      if (o.markLabel) {
        tri = el('li');
        tri.appendChild(el('span', { class: 'tri', 'aria-hidden': 'true' }, '▼'));
        tri.appendChild(document.createTextNode(o.markLabel));
      }
      box.appendChild(legend(o.series, tri));
    } else if (o.markLabel) {
      var only = el('ul', { class: 'legend' }), li = el('li');
      li.appendChild(el('span', { class: 'tri', 'aria-hidden': 'true' }, '▼'));
      li.appendChild(document.createTextNode(o.markLabel));
      only.appendChild(li);
      box.appendChild(only);
    }
    var wrap = el('div', { class: 'chart' });
    var tip = el('div', { class: 'tip', hidden: '' });
    var live = el('p', { class: 'sr-only', 'aria-live': 'polite' });
    wrap.appendChild(tip);
    box.appendChild(wrap);
    box.appendChild(live);
    if (o.table) box.appendChild(numbers(o.table.head, o.table.rows, o.table.summary, o.desc));

    var totals = [];
    for (var i = 0; i < o.n; i++) {
      var t = 0;
      o.series.forEach(function (s) { t += s.values[i] || 0; });
      totals.push(t);
    }
    var current = -1, geom = null, svg = null;

    function tipRows(i) {
      var rows = [];
      if (o.series.length > 1) {
        var none = o.fmt(0);
        o.series.forEach(function (s) {
          var v = o.fmt(s.values[i] || 0);
          if (v !== none) rows.push([s.cls, v, s.name]);   // leave out series that round to nothing
        });
        rows.push(['', o.fmt(totals[i]), 'in all']);
      } else {
        rows.push([o.series[0].cls, o.fmt(totals[i]), o.series[0].name]);
      }
      return rows;
    }

    function show(i) {
      current = i;
      if (!svg || i < 0) return;
      var hl = svg.querySelector('.hl');
      hl.setAttribute('x', geom.x0 + i * geom.band);
      hl.setAttribute('width', geom.band);
      hl.removeAttribute('hidden');
      tip.textContent = '';
      tip.appendChild(el('p', { class: 't' }, o.label(i)));
      var said = [o.label(i)];
      tipRows(i).forEach(function (r) {
        var p = el('p', { class: 'r' });
        if (r[0]) p.appendChild(el('i', { class: r[0], 'aria-hidden': 'true' }));
        p.appendChild(el('strong', null, r[1]));
        p.appendChild(document.createTextNode(' ' + r[2]));
        tip.appendChild(p);
        said.push(r[1] + ' ' + r[2]);
      });
      var marks = o.marks ? o.marks(i) : null;
      (marks || []).forEach(function (m) {
        tip.appendChild(el('p', { class: 'warn' }, '▼ ' + m));
        said.push(m);
      });
      tip.removeAttribute('hidden');
      var cx = (geom.x0 + (i + 0.5) * geom.band) * geom.scale;
      var w = tip.offsetWidth, W = wrap.clientWidth;
      tip.style.left = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, cx)) + 'px';
      tip.style.top = '6px';
      live.textContent = said.join(', ');
    }
    function hide() {
      current = -1;
      tip.setAttribute('hidden', '');
      if (svg) svg.querySelector('.hl').setAttribute('hidden', '');
    }

    function draw() {
      var W = Math.max(260, Math.round(wrap.clientWidth - 20));
      var H = o.height || 220;
      var padL = 46, padR = 6, padT = o.marks ? 18 : 10, padB = 24;
      var max = Math.max.apply(null, totals.concat([0]));
      var ticks = niceTicks(max, 4), top = ticks[ticks.length - 1];
      var plotW = W - padL - padR, plotH = H - padT - padB;
      var band = plotW / o.n, bw = Math.max(2, Math.min(24, band * 0.72, band - 2));
      geom = { x0: padL, band: band, scale: 1 };
      var y = function (v) { return padT + plotH - (v / top) * plotH; };

      svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', tabindex: '0',
        'aria-label': o.desc + '. Use the left and right arrow keys to read each value.' });
      svg.appendChild(sv('rect', { class: 'hl', x: 0, y: padT, width: 0, height: plotH, rx: 4, hidden: '' }));
      ticks.forEach(function (tv) {
        var yy = Math.round(y(tv)) + 0.5;
        if (tv > 0) svg.appendChild(sv('line', { class: 'grid', x1: padL, x2: W - padR, y1: yy, y2: yy }));
        var tx = sv('text', { class: 'tick', x: padL - 8, y: yy + 4, 'text-anchor': 'end' });
        tx.textContent = o.axis ? o.axis(tv) : o.fmt(tv);
        svg.appendChild(tx);
      });
      var names = [];
      for (var i = 0; i < o.n; i++) {
        var x = padL + i * band + (band - bw) / 2, base = padT + plotH, acc = 0;
        var nonzero = o.series.filter(function (s) { return (s.values[i] || 0) > 0; });
        o.series.forEach(function (s) {
          var v = s.values[i] || 0;
          if (v <= 0) return;
          var y0 = y(acc), y1 = y(acc + v);
          acc += v;
          var isTop = s === nonzero[nonzero.length - 1];
          var bottom = y0 - (acc - v > 0 ? 2 : 0); // 2px surface gap between stacked parts
          var h = bottom - y1;
          if (h < 0.5) h = Math.min(1, bottom - padT);
          svg.appendChild(sv('path', { class: 'bar ' + s.cls, d: barPath(x, bottom - h, bw, h, isTop ? 4 : 0) }));
        });
        var marks = o.marks ? o.marks(i) : null;
        if (marks && marks.length) {
          var my = y(totals[i]) - 6, mx = x + bw / 2;
          svg.appendChild(sv('path', { class: 'mark-limit', d: 'M' + (mx - 5) + ',' + (my - 8) + 'H' + (mx + 5) + 'L' + mx + ',' + my + 'Z' }));
        }
        var tk = o.tick(i);
        if (tk) {
          var t = sv('text', { class: 'tick', x: padL + (i + 0.5) * band, y: H - 6, 'text-anchor': 'middle' });
          t.textContent = tk;
          svg.appendChild(t);
          names.push(t);
        }
      }
      var baseY = Math.round(padT + plotH) + 0.5;
      svg.appendChild(sv('line', { class: 'base', x1: padL, x2: W - padR, y1: baseY, y2: baseY }));
      var hit = sv('rect', { x: padL, y: 0, width: plotW, height: H, fill: 'transparent' });
      svg.appendChild(hit);
      svg.addEventListener('pointermove', function (e) {
        var r = svg.getBoundingClientRect();
        geom.scale = r.width / W;
        var i = Math.floor(((e.clientX - r.left) / geom.scale - padL) / band);
        if (i >= 0 && i < o.n) show(i); else hide();
      });
      svg.addEventListener('pointerleave', hide);
      svg.addEventListener('focus', function () { show(current >= 0 ? current : o.n - 1); });
      svg.addEventListener('blur', hide);
      svg.addEventListener('keydown', function (e) {
        var i = current < 0 ? o.n - 1 : current;
        if (e.key === 'ArrowLeft') i = Math.max(0, i - 1);
        else if (e.key === 'ArrowRight') i = Math.min(o.n - 1, i + 1);
        else if (e.key === 'Home') i = 0;
        else if (e.key === 'End') i = o.n - 1;
        else if (e.key === 'Escape') { hide(); return; }
        else return;
        e.preventDefault();
        show(i);
      });
      var old = wrap.querySelector('svg');
      if (old) wrap.replaceChild(svg, old); else wrap.appendChild(svg);
      // On a phone the names under the columns can run into each other. Then every other one moves down a line.
      var end = -6;
      if (names.some(function (n) { var b = n.getBBox(), hit = b.x < end + 6; end = b.x + b.width; return hit; })) {
        names.forEach(function (n, k) { if (k % 2) n.setAttribute('y', H + 8); });
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + (H + 14));
        svg.setAttribute('height', H + 14);
      }
      if (current >= 0) show(current);
    }

    draw();
    var lastW = wrap.clientWidth, pending = false;
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (pending || Math.abs(wrap.clientWidth - lastW) < 2) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; lastW = wrap.clientWidth; draw(); });
      }).observe(wrap);
    }
  }

  /* ---------- horizontal bars in HTML (every value is printed, so no tooltip) ---------- */
  function hbars(box, rows, fmt) {
    box.textContent = '';
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    var ul = el('ul', { class: 'hbars' });
    rows.forEach(function (r) {
      var li = el('li');
      li.appendChild(el('span', { class: 'hb-label' }, r.label));
      var track = el('span', { class: 'hb-track' });
      var bar = el('span', { class: 'hb-bar', 'aria-hidden': 'true' });
      bar.style.width = Math.max(0.5, 100 * r.value / max) * 0.82 + '%';
      track.appendChild(bar);
      track.appendChild(el('span', { class: 'hb-val' }, fmt(r)));
      li.appendChild(track);
      ul.appendChild(li);
    });
    box.appendChild(ul);
  }

  /* ---------- the page ---------- */
  function render(d) {
    var T = d.totals;
    var weeksSpan = Math.round((Date.parse(d.through) - Date.parse(d.first_day)) / 864e5) + 1;
    put('dateline', 'Updated every week · numbers from ' + fullDay(d.first_day) + ' to ' + fullDay(d.through));
    put('prompts', int(T.prompts));
    put('sessions', int(T.sessions));
    put('days', int(T.days_active));
    put('days-label', 'days with\u00a0work, out of\u00a0' + weeksSpan);
    put('steps', int(T.steps));
    put('words', int(T.words));
    put('images', int(T.images));
    var tok = T.tokens.in + T.tokens.out + T.tokens.cache_read + T.tokens.cache_write;
    put('tokens', compact(tok));
    put('cost', money(T.cost));
    put('tz', d.timezone.replace(':00', '').replace('+0', '+'));

    /* Over time */
    var limitsByDay = {};
    d.limits.forEach(function (l) { (limitsByDay[l.d] = limitsByDay[l.d] || []).push(l); });
    function limitText(l) { return 'Hit the ' + (l.kind === '5-hour' ? '5-hour' : l.kind === 'Weekly' ? 'weekly' : l.kind) + ' limit at ' + time12(l.time); }
    var METRICS = {
      prompts: { name: 'prompts', fmt: int, get: function (r) { return r.prompts; } },
      sessions: { name: 'sessions', fmt: int, get: function (r) { return r.sessions; } },
      steps: { name: 'steps', fmt: int, get: function (r) { return r.steps; } },
      out: { name: 'tokens written', fmt: compact, get: function (r) { return r.out; } },
      cost: { name: 'API price', fmt: money, axis: function (v) { return '$' + compact(v); } }
    };
    var state = { metric: 'prompts', group: 'day' };
    /* The cost chart shows Opus, Fable and everything else, adding up the versions of each. */
    var FAMILY_CLS = { Opus: 's-opus', Fable: 's-fable' };
    function costGroups() {
      var groups = [];
      ['Opus', 'Fable', ''].forEach(function (f) {
        var names = d.models.filter(function (n) { return f ? family(n) === f : !FAMILY_CLS[family(n)]; });
        if (!names.length) return;
        groups.push({ names: names, cls: FAMILY_CLS[f] || 's-other',
          name: f && names.length > 1 ? names[0] + names.slice(1).map(function (n) { return ' and ' + n.split(' ')[1]; }).join('') : names.join(', ') });
      });
      return groups;
    }

    function drawTime() {
      var m = METRICS[state.metric], byWeek = state.group === 'week';
      var rows = byWeek ? d.weeks : d.days;
      var series;
      if (state.metric === 'cost') {
        series = costGroups().map(function (g) {
          return { name: g.name, cls: g.cls, values: rows.map(function (r) {
            return g.names.reduce(function (sum, n) { return sum + ((r.cost_by_model || {})[n] || 0); }, 0);
          }) };
        }).filter(function (s) { return s.values.some(function (v) { return v > 0; }); });
      } else {
        series = [{ name: m.name, cls: 's-main', values: rows.map(m.get) }];
      }
      var label = byWeek
        ? function (i) { var w = rows[i]; return 'Week of ' + shortDay(w.w) + (w.partial ? ' (' + w.days + ' day' + (w.days === 1 ? '' : 's') + ' so far)' : ''); }
        : function (i) { return weekday(rows[i].d) + ', ' + shortDay(rows[i].d); };
      var tick = byWeek
        ? function (i) { return shortDay(rows[i].w); }
        : function (i) { var day = rows[i].d; return weekday(day) === 'Mon' ? shortDay(day) : null; };
      var marks = function (i) {
        if (!byWeek) return (limitsByDay[rows[i].d] || []).map(limitText);
        var out = [];
        d.limits.forEach(function (l) { if (weekOf(l.d) === rows[i].w) out.push(limitText(l) + ', ' + shortDay(l.d)); });
        return out;
      };
      var head = [byWeek ? 'Week of' : 'Day'].concat(series.length > 1 ? series.map(function (s) { return s.name; }).concat(['In all']) : [m.name.charAt(0).toUpperCase() + m.name.slice(1)]).concat(['Limits hit']);
      var tableRows = rows.map(function (r, i) {
        var cells = [byWeek ? shortDay(r.w) + (r.partial ? ' (partial)' : '') : weekday(r.d) + ', ' + shortDay(r.d)];
        if (series.length > 1) {
          var all = 0;
          series.forEach(function (s) { cells.push(m.fmt(s.values[i])); all += s.values[i]; });
          cells.push(m.fmt(all));
        } else cells.push(m.fmt(series[0].values[i]));
        cells.push(marks(i).join('; ') || '–');
        return cells;
      });
      columns(slot('time'), {
        n: rows.length, series: series, fmt: m.fmt, axis: m.axis, label: label, tick: tick, marks: marks,
        markLabel: 'hit a usage limit', height: 240,
        desc: (m.name.charAt(0).toUpperCase() + m.name.slice(1)) + (byWeek ? ' per week' : ' per day'),
        table: { head: head, rows: tableRows }
      });
    }
    function weekOf(s) {
      var p = parts(s), dt = new Date(Date.UTC(p[0], p[1], p[2]));
      dt.setUTCDate(dt.getUTCDate() - (dt.getUTCDay() + 6) % 7);
      return dt.toISOString().slice(0, 10);
    }
    root.querySelectorAll('[data-ctl]').forEach(function (group) {
      group.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        state[group.getAttribute('data-ctl')] = b.getAttribute('data-v');
        group.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        drawTime();
      });
    });
    drawTime();
    var busiest = d.days.reduce(function (a, b) { return b.prompts > a.prompts ? b : a; }, d.days[0]);
    var dearest = d.days.reduce(function (a, b) { return b.cost > a.cost ? b : a; }, d.days[0]);
    put('time-note', 'My busiest day was ' + fullDay(busiest.d) + ', with ' + int(busiest.prompts) + ' prompts. ' +
      (dearest.d === busiest.d ? 'It was also the biggest by API price, at ' : 'The biggest by API price was ' + fullDay(dearest.d) + ', at ') +
      money(dearest.cost) + '. Most of the tokens are Claude re-reading the conversation from its cache: ' +
      pct(T.tokens.cache_read, tok) + ' of everything it read and wrote.');

    /* Models and effort */
    var main = d.settings.filter(function (s) { return s.prompts >= 5; });
    var rest = d.settings.filter(function (s) { return s.prompts < 5; });
    var tbox = slot('settings-table');
    var head = ['Setting', 'Prompts', 'Steps per prompt', 'Minutes per prompt', 'API price per prompt'];
    var wrap = el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Models and effort compared' });
    var t = el('table', { class: 'stack settings' });
    var thead = el('thead'), tr = el('tr');
    head.forEach(function (h) { tr.appendChild(el('th', { scope: 'col' }, h)); });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = el('tbody');
    main.forEach(function (s) {
      var row = el('tr');
      var first = el('td', { 'data-label': head[0] });
      first.appendChild(el('span', { class: 'sw ' + settingCls(s), 'aria-hidden': 'true' }));
      first.appendChild(document.createTextNode(' ' + setting(s)));
      row.appendChild(first);
      [int(s.prompts) + ' (' + pct(s.prompts, T.prompts) + ')', s.steps_mean.toFixed(1), String(s.minutes_median), money(s.cost_mean)]
        .forEach(function (c, i) { row.appendChild(el('td', { 'data-label': head[i + 1] }, c)); });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    tbox.textContent = '';
    tbox.appendChild(wrap);
    if (rest.length) {
      tbox.appendChild(el('p', { class: 'note' }, 'Left out: ' + rest.map(function (s) {
        return setting(s) + ' (' + s.prompts + ' prompt' + (s.prompts === 1 ? '' : 's') + ')';
      }).join(', ') + '.'));
    }

    function settingCls(s) {
      if (family(s.model) === 'Fable') return 's-fable';
      if (family(s.model) === 'Opus') return { medium: 's-med', high: 's-high', xhigh: 's-xhigh' }[s.effort] || 's-other';
      return 's-other';
    }
    /* One series per colour, so every week adds up to all of its prompts. */
    var wseries = [['s-med', 'Opus, medium'], ['s-high', 'Opus, high'], ['s-xhigh', 'Opus, extra high'], ['s-fable', 'Fable'], ['s-other', 'Other']]
      .map(function (g) {
        return { name: g[1], cls: g[0], values: d.weeks.map(function (w) {
          return Object.keys(w.settings).reduce(function (sum, key) {
            var p = key.split(' · ');
            return sum + (settingCls({ model: p[0], effort: p[1] }) === g[0] ? w.settings[key] : 0);
          }, 0);
        }) };
      }).filter(function (s) { return s.values.some(function (v) { return v > 0; }); });
    columns(slot('settings-weeks'), {
      n: d.weeks.length, series: wseries, fmt: int, height: 220,
      label: function (i) { return 'Week of ' + shortDay(d.weeks[i].w) + (d.weeks[i].partial ? ' (' + d.weeks[i].days + ' days)' : ''); },
      tick: function (i) { return shortDay(d.weeks[i].w); },
      desc: 'Prompts per week by model and effort',
      table: { head: ['Week of'].concat(wseries.map(function (s) { return s.name; })),
        rows: d.weeks.map(function (w, i) { return [shortDay(w.w)].concat(wseries.map(function (s) { return int(s.values[i]); })); }) }
    });

    /* Limits */
    var kinds = {};
    d.limits.forEach(function (l) { (kinds[l.kind] = kinds[l.kind] || []).push(l); });
    function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }
    var bits = [];
    if (kinds['5-hour']) bits.push('the 5-hour limit on ' + kinds['5-hour'].length + ' day' + (kinds['5-hour'].length === 1 ? '' : 's'));
    if (kinds.Weekly) bits.push('the weekly limit ' + times(kinds.Weekly.length));
    Object.keys(kinds).forEach(function (kk) { if (kk !== '5-hour' && kk !== 'Weekly') bits.push('the ' + kk + ' limit ' + times(kinds[kk].length)); });
    put('limits-summary', bits.length ? 'So far I’ve hit ' + bits.slice(0, -1).join(', ') + (bits.length > 1 ? ' and ' : '') + bits[bits.length - 1] + '.' : 'I haven’t hit a limit yet.');
    var lbox = slot('limits');
    lbox.textContent = '';
    var lwrap = el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'aria-label': 'Limits I hit' });
    var lt = el('table', { class: 'limits' });   // three short columns fit a phone, so no stacking
    var lh = ['Date', 'Time', 'Limit'];
    var lth = el('thead'), ltr = el('tr');
    lh.forEach(function (h) { ltr.appendChild(el('th', { scope: 'col' }, h)); });
    lth.appendChild(ltr);
    lt.appendChild(lth);
    var ltb = el('tbody');
    d.limits.forEach(function (l) {
      var row = el('tr');
      [weekday(l.d) + ', ' + fullDay(l.d), time12(l.time), l.kind === 'Weekly' ? 'Weekly' : l.kind === '5-hour' ? '5-hour' : l.kind + ' (weekly)']
        .forEach(function (c, i) { row.appendChild(el('td', { 'data-label': lh[i] }, c)); });
      ltb.appendChild(row);
    });
    lt.appendChild(ltb);
    lwrap.appendChild(lt);
    lbox.appendChild(lwrap);

    /* What I ask for */
    put('kinds-intro', 'The ' + int(d.kinds_base) + ' prompts that weren’t quick replies, by topic.');
    hbars(slot('kinds'), d.kinds.filter(function (r) { return r.prompts > 0; }).map(function (r) {
      return { label: r.label, value: r.prompts };
    }), function (r) { return int(r.value) + ' (' + pct(r.value, d.kinds_base) + ')'; });

    /* How I prompt */
    put('quick-intro', int(T.quick) + ' of my ' + int(T.prompts) + ' prompts (' + pct(T.quick, T.prompts) +
      ') were quick replies of eight words or fewer: a go-ahead, a “verified!” after my playtest, or a pick between options Claude offered. ' +
      int(T.prompts_with_images) + ' prompts came with screenshots, ' + int(T.images) + ' in all.');
    hbars(slot('quick'), d.quick.groups.filter(function (g) { return g.prompts > 0; }).sort(function (a, b) { return b.prompts - a.prompts; })
      .map(function (g) { return { label: g.label, value: g.prompts }; }), function (r) { return int(r.value); });
    var rbox = slot('replies');
    rbox.textContent = '';
    d.quick.top.forEach(function (p) {
      var li = el('li');
      li.appendChild(document.createTextNode('“' + p.text + '” '));
      li.appendChild(el('span', { class: 'times' }, '×' + p.n));
      rbox.appendChild(li);
    });
    put('length-intro', 'Half my prompts are ' + int(d.words_median) + ' words or fewer. Leaving out the quick replies, the middle prompt is ' +
      int(d.words_median_real) + ' words, and the longest was ' + int(d.words_max) + '.');
    columns(slot('lengths'), {
      n: d.lengths.length, series: [{ name: 'prompts', cls: 's-main', values: d.lengths.map(function (b) { return b.prompts; }) }],
      fmt: int, height: 200,
      label: function (i) { return d.lengths[i].label + ' words'; },
      tick: function (i) { return d.lengths[i].label; },
      desc: 'Prompts by length in words',
      table: { head: ['Words', 'Prompts'], rows: d.lengths.map(function (b) { return [b.label, int(b.prompts)]; }) }
    });

    /* When I work */
    var peak = d.hours.indexOf(Math.max.apply(null, d.hours));
    var late = d.hours.slice(18).reduce(function (a, b) { return a + b; }, 0) + d.hours[0] + d.hours[1];
    put('when-intro', 'Prompts by hour of the day and day of the week. My busiest hour is ' + hour12(peak) + ' to ' + hour12((peak + 1) % 24) +
      ', and ' + pct(late, T.prompts) + ' of my prompts come between 6 pm and 2 am.');
    columns(slot('hours'), {
      n: 24, series: [{ name: 'prompts', cls: 's-main', values: d.hours }], fmt: int, height: 200,
      label: function (i) { return hour12(i) + ' to ' + hour12((i + 1) % 24); },
      tick: function (i) { return i % 3 === 0 ? hour12(i).replace(' ', '') : null; },
      desc: 'Prompts by hour of the day',
      table: { head: ['Hour', 'Prompts'], rows: d.hours.map(function (v, i) { return [hour12(i) + ' to ' + hour12((i + 1) % 24), int(v)]; }) }
    });
    columns(slot('weekdays'), {
      n: 7, series: [{ name: 'prompts', cls: 's-main', values: d.weekdays }], fmt: int, height: 180,
      label: function (i) { return WEEKDAYS[i]; },
      tick: function (i) { return WEEKDAYS[i]; },
      desc: 'Prompts by day of the week',
      table: { head: ['Day', 'Prompts'], rows: d.weekdays.map(function (v, i) { return [WEEKDAYS[i], int(v)]; }) }
    });

    /* Tools */
    hbars(slot('tools'), d.tools.map(function (r) { return { label: r.label, value: r.n }; }), function (r) { return int(r.value); });
  }

  fetch('data/claude-usage.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(function (text) {
      /* A model newer than the counter's list arrives as its ID: claude-sonnet-5-5 reads "Sonnet 5.5". */
      render(JSON.parse(text.replace(/claude-([a-z])([a-z]+)-(\d+)-(\d+)(?:-\d{8})?/g, function (m, a, b, major, minor) {
        return a.toUpperCase() + b + ' ' + major + '.' + minor;
      })));
    })
    .catch(function () {
      var p = el('p', { class: 'note' }, 'The numbers didn’t load. Try reloading the page.');
      var h = root.querySelector('ul.stats');
      h.parentNode.insertBefore(p, h);
    });
})();
