/* me.js: the account page (/me/). Signed out, the page shows the sign-up widget (account.js).
 * Signed in, it draws the dashboard from /api/account/me (the account) and
 * data/reads.json (every covered name's standard signal and read): the stocks you follow,
 * your email alerts, a shortcut into the Theory tester, the member tools and settings.
 * Also handles the links in emails: ?reset= (new password), ?stop= (stop emails),
 * ?confirmed=1 / ?confirm=expired and ?welcome=1. */
(function () {
  'use strict';
  var app = document.getElementById('me-app');
  if (!app || !window.BPAuth) return;
  var BP = window.BPAuth;
  var STOCK = app.getAttribute('data-stock');
  var POPULAR = ['NVDA', 'AAPL', 'MSFT', 'SHOP.TO', 'RY.TO', 'BTC-USD', 'TSLA', 'TD.TO'];
  var q = new URLSearchParams(location.search);
  var R = null, A = null;

  function $(s, r) { return (r || app).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || app).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v, d) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pct(v, d) { if (v == null || isNaN(v)) return '–'; return (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v * 100), d == null ? 1 : d) + '%'; }
  function cls(v) { return v > 0 ? 'up' : v < 0 ? 'down' : ''; }
  function money(v, cur) { if (v == null) return '–'; var d = Math.abs(v) < 1 ? 4 : 2; return (cur || '$') + num(v, d); }
  function day(iso) { if (!iso) return ''; var d = new Date(iso + 'T12:00:00Z'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); }
  function bar(k, n) { return '<span class="fillbar" aria-hidden="true"><i style="width:' + (n ? Math.round(100 * k / n) : 0) + '%"></i></span>'; }
  function toast(text, kind) {
    var t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.setAttribute('role', 'status');
    t.textContent = text;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 400); }, 4200);
  }
  function getJSON(u) { return fetch(u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.json(); }); }
  function clean(keys) { keys.forEach(function (k) { q.delete(k); }); var s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  function greeting() { var h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

  // ---------------------------------------------------------------- links from emails
  function resetFlow() {
    var t = q.get('reset');
    if (!t) return false;
    var box = $('[data-me-reset]');
    box.hidden = false;
    $('[data-me-out]').hidden = true;
    var f = $('[data-reset-form]'), out = $('.auth-msg', f);
    $('.pw-eye', f).addEventListener('click', function () { var i = $('input', f); var on = i.type === 'password'; i.type = on ? 'text' : 'password'; this.textContent = on ? 'Hide' : 'Show'; });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var pw = $('input', f).value;
      if (pw.length < 8) { out.textContent = 'Passwords need at least 8 characters.'; return; }
      $('button[type=submit]', f).disabled = true;
      BP.post('reset', { t: t, password: pw }).then(function (j) {
        if (!j.ok) { out.textContent = j.error || "That didn't work."; $('button[type=submit]', f).disabled = false; return; }
        location.href = location.pathname + '?pwreset=1';
      });
    });
    return true;
  }
  function notices() {
    if (q.get('welcome')) { toast('Check your email to confirm your address and open live research.'); clean(['welcome']); }
    if (q.get('confirmed')) { toast('Email confirmed. Your free research is ready.'); clean(['confirmed']); }
    if (q.get('confirm') === 'expired') { toast('That confirm link has expired or was replaced. Send a new one below.', 'warn'); clean(['confirm']); }
    if (q.get('pwreset')) { toast('New password saved. You are signed in.'); clean(['pwreset']); }
  }

  // ---------------------------------------------------------------- dashboard
  // plays in for a name: the plays the reader counts (plays.js), else every play from reads.json
  var PS = window.BPPlays;
  function kn(s) {
    var t = R.t[s];
    if (PS && PS.loaded() && !PS.isAll() && PS.data().t[s]) { var c = PS.count(s); return [c.k, c.n]; }
    return [t.k || 0, t.of || 0];
  }
  // the reader's signal on a name (plays.js), or null before it loads
  // your signal on a name: the reader's weights once plays.js has loaded, else the standard one from reads.json
  var SIGW = { '1': ['Buy', 'buy'], '0': ['Hold', 'hold'], '-1': ['Sell', 'sell'] };
  function sg(s) {
    if (PS && PS.loaded() && PS.data().x[s]) return PS.score(s);
    var t = R.t[s];
    return t && t.sc != null ? { s: t.sc, sig: t.S } : { s: null, sig: null };
  }
  function pillOnly(sig) { var w = SIGW[sig]; return w ? '<span class="sig-pill ' + w[1] + '">' + w[0] + '</span>' : '<span class="sig-pill na">–</span>'; }
  function sgPill(r) {
    var w = r && r.sig != null ? SIGW[r.sig] : null;
    return w ? '<span class="sig-pill ' + w[1] + '">' + w[0] + '</span> <b class="sig-n ' + w[1] + '">' + r.s + '</b>' : '<span class="sig-pill na">–</span>';
  }
  function psChip() {
    return '<button type="button" class="ps-chip ps-chip-sm" data-ps-open aria-haspopup="dialog"><span class="ps-chip-k">Plays counted</span><b data-ps-label>' +
      esc(PS && PS.loaded() ? PS.label(false) : 'All 100') + '</b><span class="ps-caret" aria-hidden="true">▾</span></button>';
  }
  // signals that changed on the stocks you follow since this browser last looked (plays.js changes())
  function changesHtml(list) {
    if (!PS || !PS.loaded()) return '';
    var ch = PS.changes('me', list);
    if (!ch || !ch.since) return '';
    var when = day(ch.since);
    if (!ch.list.length) return '<p class="small muted me-ch-none">No signal changed on your stocks since the ' + esc(when) + ' close.</p>';
    return '<div class="me-changes"><p class="h3">Changed since the ' + esc(when) + ' close</p><ul>' + ch.list.map(function (c) {
      var t = R.t[c.sym];
      return '<li><a href="' + esc(STOCK.replace('{u}', t.u)) + '"><b>' + esc(t.s) + '</b></a> ' + pillOnly(c.from) + ' → ' + sgPill({ sig: c.to, s: c.s }) + '</li>';
    }).join('') + '</ul></div>';
  }
  // your stocks whose signal a move of 5% or less from the close would change (plays.js flips, the stock page's arithmetic)
  var NEAR_PCT = 0.05;
  function nearOf(s) {
    if (!PS || !PS.loaded() || !PS.flips) return null;
    if (NEAR[s] !== undefined) return NEAR[s];
    var fl = null, out = null;
    try { fl = PS.flips(s, null, NEAR_PCT); } catch (e) { fl = null; }
    var p0 = R.t[s] && R.t[s].p, pin = PS.data().pi && PS.data().pi[s];
    if (pin && pin.p) p0 = pin.p;
    if (fl && p0) {
      [['down', 'below'], ['up', 'above']].forEach(function (z) {
        var x = fl[z[0]];
        if (!x) return;
        var m = x[0] / p0 - 1;
        if (Math.abs(m) <= NEAR_PCT + 1e-9 && (!out || Math.abs(m) < Math.abs(out.m))) out = { from: fl.now, to: x[1], px: x[0], m: m, dir: z[1] };
      });
    }
    NEAR[s] = out;
    return out;
  }
  var NEAR = {};
  function nearWords(n, cur) {
    return (PS ? PS.sigWord(n.to) : '') + ' ' + n.dir + ' ' + money(n.px, cur) + ' (' + pct(n.m, 0) + ')';
  }
  function nearHtml(list) {
    if (!PS || !PS.loaded()) return '';
    var near = list.map(function (s) { var n = nearOf(s); return n ? { s: s, n: n } : null; }).filter(Boolean)
      .sort(function (a, b) { return Math.abs(a.n.m) - Math.abs(b.n.m); });
    if (!near.length) return '<div class="me-near"><p class="h3">Close to a flip</p><p class="small muted">None of your stocks is within ' + Math.round(NEAR_PCT * 100) + '% of a price that changes your signal.</p></div>';
    var more = near.length > 6 ? near.length - 6 : 0;
    return '<div class="me-near"><p class="h3">Close to a flip</p><p class="small muted">A move of ' + Math.round(NEAR_PCT * 100) + '% or less from the last close changes your signal on these.</p><ul>' +
      near.slice(0, 6).map(function (x) {
        var t = R.t[x.s];
        return '<li><a href="' + esc(STOCK.replace('{u}', t.u)) + '"><b>' + esc(t.s) + '</b></a> ' + pillOnly(x.n.from) + ' → ' + pillOnly(x.n.to) + ' <span class="small">' + esc(nearWords(x.n, t.cur).replace(/^\S+ /, '')) + '</span></li>';
      }).join('') + '</ul>' + (more ? '<p class="small muted">And ' + more + ' more: sort the table by your signal to see them.</p>' : '') + '</div>';
  }
  // your stocks' earnings: who reports in the next 7 days (soonest first), and how the market read the ones that just did
  // (reads.json ne and lr: newsevents.next_reports, earnreact.last_json)
  var EARN_DAYS = 7;
  function earnHtml(list) {
    var N = window.BPNext;
    if (!N) return '';
    var soon = list.filter(function (s) { var ne = R.t[s].ne; if (!ne) return false; var d = N.days(ne); return d >= 0 && d <= EARN_DAYS; })
      .sort(function (a, b) { return +N.key(R.t[a].ne) - +N.key(R.t[b].ne); });
    var just = list.filter(function (s) { var lr = R.t[s].lr; if (!lr) return false; var d = N.days([lr.d, '']); return d <= 0 && d >= -EARN_DAYS; })
      .sort(function (a, b) { return R.t[b].lr.d < R.t[a].lr.d ? -1 : 1; });
    if (!soon.length && !just.length) return '';
    function when(ne) { var d = N.days(ne); return (d === 0 ? 'today' : d === 1 ? 'tomorrow' : N.day(ne)) + (N.when(ne) ? ', ' + N.when(ne) : ''); }
    var out = '<div class="me-earn"><p class="h3">Earnings</p>';
    if (soon.length) out += '<p class="small muted">Reporting in the next ' + EARN_DAYS + ' days</p><ul>' + soon.map(function (s) {
      var t = R.t[s];
      return '<li><a href="' + esc(STOCK.replace('{u}', t.u)) + '#earnings"><b>' + esc(t.s) + '</b></a> <span class="small">' + esc(when(t.ne)) + '</span></li>';
    }).join('') + '</ul>';
    if (just.length) out += '<p class="small muted">Just reported: the first session against its index, and the best fit from the evidence</p><ul>' + just.map(function (s) {
      var t = R.t[s], lr = t.lr;
      return '<li><a href="' + esc(STOCK.replace('{u}', t.u)) + '#earnings"><b>' + esc(t.s) + '</b></a> <b class="' + cls(lr.ab) + '">' + pct(lr.ab) + '</b>' +
        (lr.sur != null ? ' <span class="small muted">EPS ' + (lr.sur > 0 ? '+' : lr.sur < 0 ? '\u2212' : '') + Math.abs(Math.round(lr.sur)) + '%</span>' : '') +
        ' <span class="small">' + esc(lr.lead) + '</span></li>';
    }).join('') + '</ul>';
    return out + '<p class="small"><a href="/earnings/">Every company\u2019s next report</a></p></div>';
  }
  // names asked for that aren't covered yet (account.mjs asked): analysed tonight, then they join My stocks
  var REJ = {};
  function askedHtml() {
    var a = (A.asked || []).filter(function (x) { return !R.t[x.s]; });
    if (!a.length) return '';
    return '<div class="me-asked"><p class="small"><b>Being analysed for you</b> · not covered by Be The Puck yet. Each runs through every play tonight and then appears in this list, for you only: it stays off the site\'s lists.</p><ul>' +
      a.map(function (x) {
        var bad = REJ[x.s];
        return '<li><b class="mono">' + esc(x.s) + '</b> <span class="small ' + (bad ? 'warn-ink' : 'muted') + '">' +
          (bad ? 'not found on Yahoo Finance: check the ticker (Toronto listings end in .TO)' : 'asked ' + esc(day(String(x.at).slice(0, 10))) + ' · ready after the next nightly run') +
          '</span> <button type="button" class="me-x me-x-in" data-unask="' + esc(x.s) + '" aria-label="Stop asking for ' + esc(x.s) + '">×</button></li>';
      }).join('') + '</ul></div>';
  }
  function followRows() {
    if (TAB === 'find') return findRows();
    var list = (A.follow || []).filter(function (s) { return R.t[s]; });
    if (!list.length && (A.asked || []).length) return askedHtml();
    if (!list.length) {
      return '<div class="me-empty"><p><b>Add a few stocks to get started.</b> You\'ll see your signal on each one here, and get an email the evening it flips.</p>' +
        '<div class="me-chips">' + POPULAR.filter(function (s) { return R.t[s]; }).map(function (s) { return '<button type="button" class="chip-btn" data-add="' + esc(s) + '">+ ' + esc(R.t[s].s) + '</button>'; }).join('') + '</div>' +
        '<p><button type="button" class="btn" data-tab="find">Find stocks to add</button></p></div>';
    }
    var D = fxD(), all = rowsData(), w = changesHtml(list) + nearHtml(list) + earnHtml(list);
    return (w ? '<div class="me-watch">' + w + '</div>' : '') + askedHtml() + '<div data-vtools>' + toolsHtml(all, D) + '</div><div data-vtbl>' + tableHtml(all, D) + '</div>';
  }
  // ------------------------------------------------------------ find stocks to add: every covered stock you don't follow
  // The same table, over the rest of the list: your Buys first, or the names a small move would turn Buy, or the
  // most plays in. A tap on + adds it to My stocks (and to its emails); it then moves to Monitor.
  var FKEY = 'bp.me.find.v1', FSTEP = 25, FN = FSTEP;
  var VF = (function () { try { var v = JSON.parse(localStorage.getItem(FKEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
  if (!VF.lens) VF.lens = 'buy';
  var TAB = location.hash === '#find' ? 'find' : 'mon';
  var LENS = [['buy', 'Your Buys'], ['near', 'Close to a Buy'], ['plays', 'Most plays in'], ['all', 'All']];
  function cv() { return TAB === 'find' ? VF : V; }
  function csave() { try { localStorage.setItem(TAB === 'find' ? FKEY : VKEY, JSON.stringify(cv())); } catch (e) { /* storage off */ } }
  function lensOk(o, lens) {
    if (lens === 'buy') return o.r.sig === 1;
    if (lens === 'near') { var n = nearOf(o.s); return o.r.sig !== 1 && !!n && n.to === 1; }
    return true;
  }
  function lensSort(rows, lens) {
    function sc(o) { return o.r.s == null ? -1 : o.r.s; }
    function pl(o) { return o.c[1] ? o.c[0] / o.c[1] : -1; }
    if (lens === 'near') return rows.sort(function (a, b) { return Math.abs(nearOf(a.s).m) - Math.abs(nearOf(b.s).m) || sc(b) - sc(a); });
    if (lens === 'plays') return rows.sort(function (a, b) { return pl(b) - pl(a) || sc(b) - sc(a); });
    return rows.sort(function (a, b) { return sc(b) - sc(a) || pl(b) - pl(a); });
  }
  function findRows() {
    if (!R || !R.t) return '';
    var D = fxD(), all = rowsData();
    var intro = '<p class="small muted me-find-intro">Every stock Be The Puck covers that isn\'t in My stocks yet, scored with your weights. Tap <b>+</b> to add one: it moves to Monitor and its signal emails start.' +
      ' More filters in the <a href="/#screen">screener</a>.</p>';
    return intro + '<div data-vtools>' + toolsHtml(all, D) + '</div><div data-vtbl id="me-find">' + tableHtml(all, D) + '</div>';
  }

  // ------------------------------------------------------------ your stocks: a table you can widen and filter
  // Any of the factors your signal can weight, as columns you choose (plays.js data: each name's points 0-100 and
  // the value shown); filters by your signal, group, name, and "favours buying" (60+ points) or "counts against"
  // (40 or fewer) on any factor. The headers sort (sortable.js). The view is kept per browser.
  var VKEY = 'bp.me.view.v1', FF_OPEN = false, PICK_OPEN = false;
  var V = (function () { try { var v = JSON.parse(localStorage.getItem(VKEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
  function vsave() { try { localStorage.setItem(VKEY, JSON.stringify(V)); } catch (e) { /* storage off: the view lasts until reload */ } }
  var SHORT = { upside: 'Upside', rating: 'Analysts', pe: 'P/E', fpe: 'Fwd P/E', peg: 'PEG', ps: 'P/S', pb: 'P/B', dy: 'Yield', eg: 'EPS growth',
    rg: 'Sales growth', pm: 'Margin', roe: 'ROE', de: 'Debt/equity', offhigh: 'Off high', trend: 'vs 200\u2011day', mom: '1-yr move', calm: 'Crash exposure' };
  var DEF_COLS = ['pe', 'rg', 'dy', 'calm'];
  var CONDS = { hi: 'favours buying (60+ points)', lo: 'counts against (40 or fewer)' };
  function fxD() { return PS && PS.loaded() ? PS.data() : null; }
  function fxAt(D, k) { for (var i = 0; i < D.fx.length; i++) if (D.fx[i].k === k) return i; return -1; }
  function myFactors() {
    var W = PS && PS.loaded() ? PS.weights() : null;
    return W ? Object.keys(W.w).filter(function (k) { return W.w[k] > 0 && k !== 'plays'; }) : [];
  }
  function viewCols(D) {
    if (!D) return [];
    var c = V.cols && V.cols.length ? V.cols : myFactors().concat(DEF_COLS), out = [];
    c.forEach(function (k) { if (k !== 'plays' && fxAt(D, k) >= 0 && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  function vshort(k, v) {                 // "−7% from its 1-year high" -> "−7%"; "1.3 · strong buy" -> "strong buy"
    if (v == null || v === '') return '–';
    var p = String(v).split(' · ');
    if (/^at its /.test(p[0])) return 'at high';
    return k === 'rating' ? (p[1] || p[0]) : p[0].split(/ from | vs /)[0];
  }
  function ptsCls(p) { return p == null ? '' : p >= 60 ? ' fx-good' : p <= 40 ? ' fx-bad' : ''; }
  function rowsData() {
    var D = fxD(), f = A.follow || [];
    var syms = TAB === 'find' ? Object.keys(R.t).filter(function (s) { return f.indexOf(s) < 0 && !R.t[s].pv; }) : f.filter(function (s) { return R.t[s]; });
    return syms.map(function (s) {
      return { s: s, t: R.t[s], r: sg(s), c: kn(s), x: D && D.x[s], v: D && D.v[s] };
    });
  }
  function passes(o, D) {
    var C = cv();
    if (TAB === 'find') { if (!lensOk(o, C.lens)) return false; }
    else if (C.sig != null && (o.r.sig == null || String(o.r.sig) !== String(C.sig))) return false;
    if (C.g && o.t.g !== C.g) return false;
    if (C.q) { var q = String(C.q).trim().toUpperCase(); if (q && o.t.s.toUpperCase().indexOf(q) < 0 && o.t.n.toUpperCase().indexOf(q) < 0) return false; }
    if (D) {
      for (var i = 0; i < (C.ff || []).length; i++) {
        var j = fxAt(D, C.ff[i][0]);
        if (j < 0) continue;
        var p = o.x ? o.x[j] : null;
        if (C.ff[i][1] === 'hi' && !(p != null && p >= 60)) return false;
        if (C.ff[i][1] === 'lo' && !(p != null && p <= 40)) return false;
      }
    }
    return true;
  }
  function filtered() { var C = cv(); return (TAB !== 'find' && C.sig != null) || !!C.g || !!(C.q && String(C.q).trim()) || !!(C.ff && C.ff.length); }
  function fxOptions(D) {
    return D.fg.map(function (g) {
      var o = D.fx.filter(function (f) { return f.g === g[0] && f.k !== 'plays'; }).map(function (f) { return '<option value="' + esc(f.k) + '">' + esc(f.n) + '</option>'; }).join('');
      return o ? '<optgroup label="' + esc(g[1]) + '">' + o + '</optgroup>' : '';
    }).join('');
  }
  function toolsHtml(all, D) {
    var C = cv(), segs;
    if (TAB === 'find') {
      segs = LENS.map(function (x) {
        if (x[0] === 'near' && !(PS && PS.loaded())) return '';
        var k = x[0] === 'plays' ? '' : all.filter(function (o) { return lensOk(o, x[0]); }).length;
        return '<button type="button" class="chip-btn" data-vlens="' + x[0] + '" aria-pressed="' + (C.lens === x[0]) + '">' + x[1] + (k === '' ? '' : ' <span class="muted">' + k + '</span>') + '</button>';
      }).join('');
    } else {
      var n = { '': all.length, '1': 0, '0': 0, '-1': 0 }, cur = C.sig == null ? '' : String(C.sig);
      all.forEach(function (o) { if (o.r.sig != null) n[String(o.r.sig)]++; });
      segs = [['', 'All'], ['1', 'Buy'], ['0', 'Hold'], ['-1', 'Sell']].map(function (x) {
        return '<button type="button" class="chip-btn" data-vsig="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + ' <span class="muted">' + n[x[0]] + '</span></button>';
      }).join('');
    }
    var groups = [];
    all.forEach(function (o) { if (o.t.g && groups.indexOf(o.t.g) < 0) groups.push(o.t.g); });
    groups.sort();
    if (C.g && groups.indexOf(C.g) < 0) C.g = '';
    var gsel = groups.length > 1 ? '<select class="me-vsel" data-vg aria-label="Group"><option value="">All groups</option>' +
      groups.map(function (g) { return '<option' + (g === C.g ? ' selected' : '') + '>' + esc(g) + '</option>'; }).join('') + '</select>' : '';
    var find = TAB === 'find'
      ? '<input type="search" class="me-vq" data-vq placeholder="Name or ticker" value="' + esc(C.q || '') + '" aria-label="Find a stock to add" autocomplete="off">'
      : '<input type="search" class="me-vq" data-vq placeholder="Find in your list" value="' + esc(C.q || '') + '" aria-label="Find in your stocks" autocomplete="off">';
    var more = D ? '<button type="button" class="chip-btn" data-vff-open aria-expanded="' + FF_OPEN + '">+ Factor filter</button>' +
      '<button type="button" class="chip-btn" data-vcols aria-expanded="' + PICK_OPEN + '">Columns ▾</button>' : '';
    var chips = D ? (C.ff || []).map(function (f, i) {
      var j = fxAt(D, f[0]);
      return j < 0 ? '' : '<span class="me-ffchip">' + esc(D.fx[j].n) + ' ' + esc(CONDS[f[1]] || '') + '<button type="button" data-vff-del="' + i + '" aria-label="Remove this filter">×</button></span>';
    }).join('') : '';
    var add = D && FF_OPEN ? '<div class="me-ffadd"><select class="me-vsel" data-vff-k aria-label="Factor">' + fxOptions(D) + '</select>' +
      '<select class="me-vsel" data-vff-c aria-label="Condition"><option value="hi">' + CONDS.hi + '</option><option value="lo">' + CONDS.lo + '</option></select>' +
      '<button type="button" class="btn sm" data-vff-add>Add filter</button></div>' : '';
    return '<div class="me-tools"><div class="me-seg" role="group" aria-label="' + (TAB === 'find' ? 'Which stocks' : 'Your signal') + '">' + segs + '</div>' + gsel + find + more + '</div>' +
      (chips || add ? '<div class="me-ff">' + chips + add + '</div>' : '') + pickHtml(D);
  }
  function pickHtml(D) {
    if (!D || !PICK_OPEN) return '';
    var on = viewCols(D);
    var presets = [['mine', 'Your weights'], ['value', 'Value'], ['quality', 'Growth and quality'], ['price', 'Price and risk'], ['signals', 'Analysts'], ['all', 'All'], ['default', 'Default']]
      .map(function (x) { return '<button type="button" class="chip-btn" data-vpreset="' + x[0] + '">' + x[1] + '</button>'; }).join('');
    var groups = D.fg.map(function (g) {
      var boxes = D.fx.filter(function (f) { return f.g === g[0] && f.k !== 'plays'; }).map(function (f) {
        return '<label class="me-colbox" title="' + esc(f.d) + '"><input type="checkbox" data-vcol="' + esc(f.k) + '"' + (on.indexOf(f.k) >= 0 ? ' checked' : '') + '> ' + esc(f.n) + '</label>';
      }).join('');
      return boxes ? '<fieldset><legend>' + esc(g[1]) + '</legend>' + boxes + '</fieldset>' : '';
    }).join('');
    return '<div class="me-colpick"><div class="me-presets"><span class="small muted">Quick picks</span>' + presets + '</div><div class="me-colgrid">' + groups + '</div></div>';
  }
  var NX = window.BPNext;   // the next earnings report (site.js)
  function tableHtml(all, D) {
    var rows = all.filter(function (o) { return passes(o, D); }), cs = viewCols(D), F = TAB === 'find';
    if (F) lensSort(rows, VF.lens);
    else rows.sort(function (a, b) {       // My stocks: the next earnings report first, soonest first; then your signal
      var ka = NX ? NX.key(a.t.ne) : '', kb = NX ? NX.key(b.t.ne) : '';
      if (ka !== kb) return ka === '' ? 1 : kb === '' ? -1 : +ka - +kb;
      return (b.r.s == null ? -1 : b.r.s) - (a.r.s == null ? -1 : a.r.s);
    });
    var head = '<tr><th class="stick">Stock</th><th data-sort-first="desc">Your signal</th><th data-sort-first="desc">Plays in</th>' +
      '<th class="r" data-sort-first="desc" title="The latest close, and the change on the day; sorts by the day">Price</th><th class="r" data-sort-first="desc">1 year</th>' +
      '<th data-sort-first="asc" title="' + esc(NX ? NX.title : '') + '">Next earnings</th>' +
      cs.map(function (k) {
        var f = D.fx[fxAt(D, k)];
        return '<th class="r" data-sort-first="desc" title="' + esc(f.n + '. ' + f.d + ' Sorts by points: most in favour of buying first.') + '">' + esc(SHORT[k] || f.n) + '</th>';
      }).join('') + (F ? '<th aria-label="Add to My stocks"></th></tr>' : '<th aria-label="Remove"></th></tr>');
    var body = rows.map(function (o) {
      var t = o.t, r = o.r;
      return '<tr><td class="stick"><a class="me-sym" href="' + esc(STOCK.replace('{u}', t.u)) + '"><b>' + esc(t.s) + '</b><span>' + esc(t.n) + '</span></a></td>' +
        '<td class="nowrap" data-v="' + (r.s == null ? '' : r.s) + '">' + sgPill(r) + (r.held ? '<small class="me-held" title="A Buy holds until the score drops below 50, a Sell until it rises above 50">held</small>' : '') +
          (F && VF.lens === 'near' && nearOf(o.s) ? '<small class="me-nearline">' + esc(nearWords(nearOf(o.s), t.cur)) + '</small>' : '') + '</td>' +
        '<td class="nowrap" data-v="' + (o.c[1] ? (o.c[0] / o.c[1]).toFixed(4) : '') + '" title="' + o.c[0] + ' of ' + o.c[1] + ' plays hold it">' + bar(o.c[0], o.c[1]) + ' <span class="mono small">' + (o.c[1] ? Math.round(100 * o.c[0] / o.c[1]) + '%' : '–') + '</span></td>' +
        '<td class="r nowrap" data-v="' + (t.d1 == null ? '' : t.d1) + '"><span class="mono">' + money(t.p, t.cur) + '</span>' + (t.d1 != null ? '<small class="me-d1 ' + cls(t.d1) + '">' + pct(t.d1) + '</small>' : '') + '</td>' +
        '<td class="r nowrap ' + cls(t.y1) + '" data-v="' + (t.y1 == null ? '' : t.y1) + '">' + pct(t.y1, 0) + '</td>' +
        (NX && t.ne ? '<td class="nowrap ne-cell" data-v="' + NX.key(t.ne) + '">' + NX.html(t.ne) + '</td>' : '<td class="muted" data-v="">–</td>') +
        cs.map(function (k) {
          var j = fxAt(D, k), p = o.x ? o.x[j] : null, v = o.v ? o.v[j] : null;
          return '<td class="r nowrap fx' + ptsCls(p) + '" data-v="' + (p == null ? '' : p) + '" title="' + esc(v ? v + ' · ' + p + ' points' : 'No number for this stock') + '">' + esc(vshort(k, v)) + '</td>';
        }).join('') +
        (F ? '<td class="c"><button type="button" class="me-plus" data-fadd="' + esc(o.s) + '" aria-label="Add ' + esc(t.s) + ' to My stocks" title="Add to My stocks">+</button></td></tr>'
          : '<td class="c"><button type="button" class="me-x" data-remove="' + esc(o.s) + '" aria-label="Remove ' + esc(t.s) + ' from My stocks">×</button></td></tr>');
    }).join('');
    var none = rows.length ? '' : F && VF.lens === 'near' && !(PS && PS.loaded()) ? '<p class="me-vnone">Working out which stocks are close to a Buy…</p>' : F
      ? '<p class="me-vnone">' + (VF.lens === 'buy' ? 'None of the stocks you don\'t follow reads Buy with your weights right now.' : VF.lens === 'near' ? 'No stock you don\'t follow is within 5% of a Buy right now.' : 'No stocks match these filters.') +
        (filtered() ? ' <button type="button" class="linkish" data-vreset>Clear filters</button>' : ' <button type="button" class="linkish" data-vlens="all">Show all</button>') + '</p>'
      : '<p class="me-vnone">No stocks match these filters. <button type="button" class="linkish" data-vreset>Clear filters</button></p>';
    // Find lists every match, sorted, and shows the first FN: the rest stay in the table so a header sort covers them all
    var lim = F && rows.length > FN ? '<style>#me-find .me-tbl tbody tr:nth-child(n+' + (FN + 1) + '){display:none}</style>' : '';
    var foot = '<p class="small muted me-vfoot">' + (F
      ? (rows.length ? 'Showing ' + Math.min(FN, rows.length) + ' of ' + rows.length + (rows.length > FN ? ' · <button type="button" class="linkish" data-fmore>Show ' + Math.min(FSTEP, rows.length - FN) + ' more</button>' : '') + ' · ' : '') +
        (filtered() ? '<button type="button" class="linkish" data-vreset>Clear filters</button> · ' : '')
      : (filtered() ? 'Showing ' + rows.length + ' of ' + all.length + ' · <button type="button" class="linkish" data-vreset>Clear filters</button> · ' : '')) +
      (D ? '<span class="fx-key fx-good">Green</span>: the factor favours buying (60+ points) · <span class="fx-key fx-bad">red</span>: it counts against (40 or fewer). ' : '') +
      (F ? '' : 'Soonest earnings report first. ') + 'Click a header to sort.</p>';
    return (rows.length ? lim + '<div class="tbl-wrap me-tblwrap"><table class="tbl me-tbl' + (F ? ' me-ftbl" data-nocap' : '"') + '><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' : none) + foot;
  }
  function vRefresh(tools) {
    var D = fxD(), all = rowsData();
    if (tools) { var tb = $('[data-vtools]'); if (tb) tb.innerHTML = toolsHtml(all, D); }
    var tt = $('[data-vtbl]');
    if (tt) tt.innerHTML = tableHtml(all, D);
  }
  function vPreset(name, D) {
    if (name === 'default') { delete V.cols; return; }
    if (name === 'mine') { V.cols = myFactors().length ? myFactors() : DEF_COLS.slice(); return; }
    V.cols = D.fx.filter(function (f) { return f.k !== 'plays' && (name === 'all' || f.g === name); }).map(function (f) { return f.k; });
  }
  function sigTile(list) {
    var n = { '1': 0, '0': 0, '-1': 0 };
    list.forEach(function (s) { var r = sg(s); if (r && r.sig != null) n[r.sig]++; });
    var wl = PS && PS.loaded() ? PS.wlabel() : 'Plays + exit rules';
    return '<div class="card tile"><span class="tile-label">Your signal on your stocks</span><span class="tile-value"><b class="sig-n buy" data-count="' + n['1'] + '">' + n['1'] + '</b><small> Buy of ' + list.length + '</small></span>' +
      bar(n['1'], list.length || 1) + '<span class="tile-note">' + (list.length ? n['0'] + ' Hold · ' + n['-1'] + ' Sell · weights: ' + esc(wl) : 'Add a few to begin') + '</span></div>';
  }
  function playsTile(avg) {
    return '<div class="card tile"><span class="tile-label">Plays holding your stocks</span><span class="tile-value">' + (avg == null ? '–' : avg + '<small>%</small>') + '</span><span class="tile-note">' + (avg == null ? 'Add a few to see it' : 'On average across your list') + '</span></div>';
  }
  function kpis() {
    var list = (A.follow || []).filter(function (s) { return R.t[s]; });
    var al = A.alerts || {};
    var mailState = !A.email ? ['Add your email', 'warn'] : !A.email_ok ? ['Confirm your email', 'warn'] : al.on ? ['On', 'on'] : ['Off', ''];
    var k = 0, n = 0;
    list.forEach(function (s) { var c = kn(s); k += c[0]; n += c[1]; });
    var avg = n ? Math.round(100 * k / n) : null;
    return '<div class="me-kpis">' +
      sigTile(list) + playsTile(avg) +
      '<div class="card tile"><span class="tile-label">Email alerts</span><span class="tile-value me-mail ' + mailState[1] + '">' + mailState[0] + '</span><span class="tile-note">' + (A.last_sent ? 'Last sent after the ' + esc(day(A.last_sent)) + ' close' : 'Sent after the close, only on a change') + '</span></div>' +
      '</div>';
  }
  function notice() {
    if (!A.email) {
      return '<div class="me-note warn"><b>Add your email to unlock the member tools</b> and get alerts. Your username stays as it is.' +
        ' <a href="#account">Add it below</a></div>';
    }
    if (!A.email_ok) {
      return '<div class="me-note"><b>Confirm your email</b> to open current research. Alerts are optional. ' +
        (A.mail_on ? 'Check your inbox for a link at ' + esc(A.email) + '. <button type="button" class="linkish" data-resend>Send it again</button>'
          : 'Emails switch on shortly; your link to ' + esc(A.email) + ' will arrive as soon as they do.') + '</div>';
    }
    return '';
  }
  // a write that replaced the list and dropped three or more stocks kept the old list (follow_was, account.mjs keepWas)
  function wasMissing() {
    var w = A.follow_was, f = A.follow || [];
    if (!w || !w.list || !w.at || Date.now() - Date.parse(w.at) > 30 * 864e5) return [];
    return w.list.filter(function (s) { return R.t[s] && f.indexOf(s) < 0; });
  }
  function wasNote() {
    var m = wasMissing();
    if (m.length < 3) return '';
    var when = new Date(A.follow_was.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return '<div class="me-note warn"><b>' + m.length + ' stocks left My stocks on ' + esc(when) + '</b> when the list was replaced: ' + esc(names(m)) + '. ' +
      '<button type="button" class="btn sm" data-was-restore>Put them back</button> <button type="button" class="linkish" data-was-dismiss>Keep it as it is</button></div>';
  }
  function alertsCard() {
    var al = A.alerts || {}, member = A.member && A.member.active;
    var stop = q.get('stop');
    var body;
    if (!A.email) {
      body = '<p class="small muted">Alerts need an email address. Add one under <a href="#account">Account</a>.</p>';
    } else {
      body = '<p class="small">Emails go to <b>' + esc(A.email) + '</b>' + (A.email_ok ? ' <span class="tag">Confirmed</span>' : ' <span class="tag warn">Not confirmed yet</span>') + '</p>' +
        '<label class="switch"><input type="checkbox" data-al-on' + (al.on ? ' checked' : '') + '><span class="sw" aria-hidden="true"></span><span>Email me when something changes on my stocks</span></label>' +
        '<fieldset class="me-level"' + (al.on ? '' : ' disabled') + '><legend class="small muted">What to send</legend>' +
        '<label class="radio"><input type="radio" name="lvl" value="light"' + (al.level === 'light' ? ' checked' : '') + '><span><b>When your signal flips</b><small>Free for good</small></span></label>' +
        '<label class="radio"><input type="radio" name="lvl" value="all"' + (al.level !== 'light' ? ' checked' : '') + (member ? '' : ' disabled') + '><span><b>Flips, every play that moves, and prices near a play\'s line</b><small>Free with verification</small></span></label>' +
        '</fieldset><p class="small muted">Sent after the U.S. close, only when something changed. Every email has a one-click unsubscribe.</p>';
    }
    if (stop) {
      body = '<div class="me-note warn"><b>Stop all Be The Puck emails?</b> <button type="button" class="btn sm" data-stop>Stop emails</button></div>' + body;
    }
    return '<section class="card me-card" id="alerts"><div class="me-card-h"><h2 class="h3">Email alerts</h2></div>' + body + '<p class="pt-msg" data-al-msg role="status"></p></section>';
  }
  // ---------------------------------------------------------------- the API key for AI tools (/developers/; account.mjs apikey)
  var NEWKEY = null;                               // the key just made: shown until the page is left, never again
  function apiKeyCard() {
    var m = A.member || {}, k = A.apikey, body;
    var how = '<a class="small" href="/developers/">How to connect Claude, ChatGPT and others</a>';
    if (!m.active) {
      body = '<p class="small muted">A personal key lets Claude, ChatGPT and other AI tools read Be The Puck\'s full data for you: the screener, factor points, every play and market conditions. Confirm your email before requesting a key.</p>' +
        '<p class="small"><a class="btn sm" href="/members/">Membership</a> ' + how + '</p>';
    } else {
      body = '<p class="small muted">Let Claude, ChatGPT and other AI tools read Be The Puck\'s full data for you: the screener, factor points, every play, market conditions and your own weights, 2,000 calls a day. ' +
        (m.kind === 'free' ? 'Included with a verified account.' : 'Included with your membership.') + '</p>';
      if (NEWKEY) {
        body += '<div class="me-key-new" role="status"><p class="small"><b>Copy your key now.</b> It is shown once: Be The Puck keeps only a fingerprint of it.</p>' +
          '<label class="small muted" for="me-key-v">API key (send as Authorization: Bearer)</label><div class="me-key-row"><input id="me-key-v" readonly value="' + esc(NEWKEY.key) + '"><button type="button" class="btn sm" data-key-copy="me-key-v">Copy</button></div>' +
          '<label class="small muted" for="me-key-u">Secret MCP address (for a claude.ai custom connector; keep it private)</label><div class="me-key-row"><input id="me-key-u" readonly value="' + esc(NEWKEY.url) + '"><button type="button" class="btn sm" data-key-copy="me-key-u">Copy</button></div></div>';
      }
      if (k) {
        body += '<p class="small">Your key <code>' + esc(k.pre) + '…</code> was made ' + esc(new Date(k.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) + '.</p>' +
          '<div class="me-key-acts"><button type="button" class="btn sm" data-key-create="replace">Replace it</button><button type="button" class="btn sm" data-key-revoke>Revoke</button> ' + how + '</div>';
      } else {
        body += '<div class="me-key-acts"><button type="button" class="btn primary sm" data-key-create>Create a key</button> ' + how + '</div>';
      }
    }
    return '<section class="card me-card me-key" id="apikey"><div class="me-card-h"><h2 class="h3">API key for AI tools</h2>' + (k ? '<span class="tag">On</span>' : '') + '</div>' + body +
      '<p class="small muted">Assistants read the signal and can draft orders; nothing is placed until you approve it in your own broker, and paper trading comes first. Be The Puck never places trades.</p></section>';
  }
  function keyAction(b) {
    if (b.hasAttribute('data-key-copy')) {
      var inp = document.getElementById(b.getAttribute('data-key-copy'));
      if (!inp) return;
      var done = function () { toast('Copied.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(inp.value).then(done, function () { inp.select(); });
      else { inp.select(); try { document.execCommand('copy'); done(); } catch (e) { /* selected for the reader to copy */ } }
      return;
    }
    var revoke = b.hasAttribute('data-key-revoke');
    if (revoke && !confirm('Revoke this key? Anything using it stops working at once.')) return;
    if (!revoke && b.getAttribute('data-key-create') === 'replace' && !confirm('Make a new key? The old one stops working at once.')) return;
    b.disabled = true;
    BP.post('apikey', { action: revoke ? 'revoke' : 'create' }).then(function (j) {
      b.disabled = false;
      if (!j.ok) return toast(j.error || "That didn't work. Try again.", 'warn');
      A.apikey = j.apikey || null;
      NEWKEY = revoke ? null : { key: j.key, url: j.mcp_url };
      draw();
      var el = document.getElementById('apikey');
      if (el) el.scrollIntoView({ block: 'nearest' });
      toast(revoke ? 'Key revoked.' : 'Key made. Copy it now: it is shown once.');
    });
  }
  function theoryCard() {
    var list = (A.follow || []).filter(function (s) { return R.t[s]; });
    var opts = list.map(function (s) { return '<option value="' + esc(R.t[s].u) + '">' + esc(R.t[s].s) + ' · ' + esc(R.t[s].n) + '</option>'; }).join('');
    var fams = [['all', 'All 100 plays'], ['fam:trend', 'Trend following'], ['fam:breakout', 'Breakouts & channels'], ['fam:momentum', 'Momentum'],
      ['fam:reversion', 'Mean reversion'], ['fam:volume', 'Volume & money flow'], ['fam:pattern', 'Candles & chart patterns'], ['fam:calendar', 'Calendar']];
    return '<section class="card me-card" id="theory"><div class="me-card-h"><h2 class="h3">Test a theory</h2></div>' +
      '<p class="small muted">Pick one of your stocks and a theory: see the reading, why, and every play\'s reason to buy or not.</p>' +
      (list.length ? '<form class="me-th" action="/theory/" method="get"><label class="small muted" for="me-th-s">Stock</label><select id="me-th-s" name="s">' + opts + '</select>' +
        '<label class="small muted" for="me-th-t">Theory</label><select id="me-th-t" name="t">' + fams.map(function (f) { return '<option value="' + f[0] + '">' + esc(f[1]) + '</option>'; }).join('') + '</select>' +
        '<button class="btn primary" type="submit">Test it</button></form>'
        : '<a class="btn primary" href="/theory/">Open the Theory tester</a>') + '</section>';
  }
  function rulesLine() {
    var r = A.rules;
    if (!r) return 'Check your holdings against your own limits: biggest stock, biggest sector, crash exposure.';
    var names = { all: 'Every play', best: 'Best record', protect: 'Crash protection', trend: 'Trend riders', dip: 'Dip buyers', custom: 'Your own pick of plays' };
    return (names[r.preset] || 'Your plays') + ': Start at ' + Math.round(r.on * 100) + '%, Stop at ' + Math.round(r.off * 100) + '%.';
  }
  function toolsCard() {
    var m = A.member || {};
    var badge = m.kind === 'paid' ? '<span class="tag live">Member</span>' : m.active ? '<span class="tag mem">Verified</span>' : '<span class="tag">Confirm email</span>';
    var tools = [['/picks/', 'Top picks', 'Five rule-based picks, reviewed every Friday.'], ['/rules/', 'Portfolio limits', rulesLine()],
      ['/articles/', 'Reports', 'Every long read and plain-English stock brief.'], ['/guides/', 'Which predictions work?', 'Guides to all ' + (R && R.n ? R.n : 100) + ' plays. Free for everyone.']];
    return '<section class="me-tools"><div class="sec-head"><h2 class="h2">Member tools</h2>' + badge + '</div><div class="grid grid-4">' +
      tools.map(function (t) { return '<a class="card mem-card" href="' + t[0] + '"><span class="name">' + esc(t[1]) + '</span><span class="muted small">' + esc(t[2]) + '</span></a>'; }).join('') +
      '</div></section>';
  }
  function accountCard() {
    return '<section class="card me-card me-acct" id="account"><div class="me-card-h"><h2 class="h3">Account</h2><button type="button" class="btn sm" data-signout>Sign out</button></div>' +
      '<dl class="me-dl"><dt>Username</dt><dd>' + esc(A.name) + '</dd><dt>Email</dt><dd>' + (A.email ? esc(A.email) : '<span class="muted">None yet</span>') + '</dd>' +
      '<dt>Member since</dt><dd>' + esc(new Date(A.created).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })) + '</dd></dl>' +
      '<details class="pt-more"' + (A.email ? '' : ' open') + '><summary>' + (A.email ? 'Change email' : 'Add your email') + '</summary><form class="auth-form" data-acct="email" novalidate>' +
      '<label>Email<input name="email" type="email" autocomplete="email" required></label>' +
      '<label>Your password<input name="password" type="password" autocomplete="current-password" required></label>' +
      (A.email ? '' : '<label class="auth-check"><input type="checkbox" name="alerts"><span>Email me when my signal flips on stocks I follow. I can stop any time.</span></label>') +
      '<button class="btn primary" type="submit">' + (A.email ? 'Change email' : 'Add email') + '</button><p class="auth-msg" role="alert"></p></form></details>' +
      '<details class="pt-more"><summary>Change password</summary><form class="auth-form" data-acct="password" novalidate>' +
      '<label>Current password<input name="old" type="password" autocomplete="current-password" required></label>' +
      '<label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>' +
      '<button class="btn" type="submit">Change password</button><p class="auth-msg" role="alert"></p></form></details>' +
      '<details class="pt-more"><summary>Delete my account</summary><form class="auth-form" data-acct="delete" novalidate>' +
      '<p class="small muted">Removes your account, followed stocks and emails for good.</p>' +
      '<label>Password<input name="password" type="password" autocomplete="current-password" required></label>' +
      '<button class="btn" type="submit">Delete my account</button><p class="auth-msg" role="alert"></p></form></details></section>';
  }
  // ------------------------------------------------------------ following stocks: what people type
  // One name or ticker ("NVDA", "Shopify"), or several split by commas, semicolons or new lines
  // ("NVDA, AMD, Shopify"); plain tickers split by spaces work too ("NVDA AMD MU").
  function norm(x) { return String(x || '').trim().toUpperCase().replace(/^\$/, '').replace(/^(TSX|TSE|TSXV|NASDAQ|NYSE|NYSEARCA|ARCA|AMEX|BATS)\s*:\s*/, ''); }
  function exact(x) {                      // a ticker as typed -> the covered symbol, or null
    var s = norm(x);
    if (!s) return null;
    if (R.t[s]) return s;
    var hit = null;
    Object.keys(R.t).forEach(function (k) { if (!hit && R.t[k].s.toUpperCase() === s) hit = k; });
    if (hit) return hit;
    var dash = s.replace(/\.([A-Z])$/, '-$1');            // BRK.B -> BRK-B
    if (R.t[dash]) return dash;
    if (R.t[s + '.TO']) return s + '.TO';                 // RY -> RY.TO
    if (R.t[s + '-USD']) return s + '-USD';               // BTC -> BTC-USD
    return null;
  }
  function pieces(text) {
    var out = [];
    String(text || '').split(/[,;\n]+/).forEach(function (p) {
      p = p.trim();
      if (!p) return;
      var words = p.split(/\s+/);
      if (words.length > 1 && words.every(exact)) words.forEach(function (w) { out.push(w); });
      else out.push(p);
    });
    return out;
  }
  function rank(qs, all) {                 // [[score, length, sym]], best first; all: keep stocks already followed
    qs = norm(qs);
    if (!qs) return [];
    var out = [], ex = exact(qs);
    Object.keys(R.t).forEach(function (s) {
      var t = R.t[s], sh = t.s.toUpperCase(), nm = t.n.toUpperCase();
      var score = s === ex || sh === qs || s === qs ? 0 : sh.indexOf(qs) === 0 ? 1 : nm.indexOf(qs) === 0 ? 2 : nm.indexOf(' ' + qs) >= 0 ? 3 : -1;
      if (score >= 0 && (all || (A.follow || []).indexOf(s) < 0)) out.push([score, sh.length, s]);
    });
    out.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return out;
  }
  function suggest(qs) { return rank(qs).slice(0, 7).map(function (x) { return x[2]; }); }
  // one piece of a list -> {sym} when it's a ticker or names one stock clearly, else {bad, many}
  function resolveOne(p) {
    var s = exact(p);
    if (s) return { sym: s };
    var r = rank(p, true);
    if (r.length === 1 || (r.length > 1 && r[0][0] < r[1][0])) return { sym: r[0][2] };
    return { bad: p.trim(), many: r.length > 1 };
  }
  function draw() {
    NEAR = {};                                     // weights or plays may have changed: work the flip prices out again
    var box = $('[data-me-in]');
    if (!A.email_ok) {
      box.innerHTML = '<section class="pair-head"><h1 class="h1">Verify your email to open research</h1>' +
        notice() + '<p>Already confirmed on another device? <a href="/me/">Check again</a></p></section>' + accountCard();
      box.hidden = false;
      wire(box, []);
      return;
    }
    var local = [];
    try { var v = JSON.parse(localStorage.getItem('quiplee.watch.v1') || 'null'); local = ((v && v.items) || []).map(function (x) { return x.sym; }).filter(function (s) { return R.t[s] && (A.follow || []).indexOf(s) < 0; }); } catch (e) { /* storage off */ }
    box.innerHTML =
      '<div class="me-top"><div><p class="eyebrow">Your account</p><h1 class="h1 me-hi">' + greeting() + ', <em>' + esc(A.name) + '</em></h1>' +
      '<p class="muted">The ' + esc(day(R.asof)) + ' close · ' + (A.follow || []).length + ' in My stocks</p></div>' +
      '<div class="hero-links"><a class="btn primary glow" href="/theory/">Theory tester</a><a class="btn" href="/#screen">Screener</a></div></div>' +
      notice() + wasNote() + kpis() +
      '<section class="card me-card me-stocks" id="stocks"><div class="me-card-h"><h2 class="h3">My stocks</h2><span class="small muted">' + (A.follow || []).length + ' of 100</span></div>' +
      '<div class="me-tabs" role="tablist" aria-label="My stocks">' +
      '<button type="button" role="tab" data-tab="mon" aria-selected="' + (TAB !== 'find') + '">Monitor <span class="muted">' + (A.follow || []).filter(function (s) { return R.t[s]; }).length + '</span></button>' +
      '<button type="button" role="tab" data-tab="find" aria-selected="' + (TAB === 'find') + '">Find stocks to add</button></div>' +
      '<div class="ps-bar ps-bar-me">' + psChip() + '<p class="small muted">Plays in counts only the plays you pick, here and across the site.</p></div>' +
      '<div class="me-add"><input type="search" data-add-q placeholder="Add stocks: NVDA, Shopify, RY…" autocomplete="off" enterkeyhint="done" aria-label="Add to My stocks: one name or ticker, or several separated by commas"><div class="me-sug" data-sug hidden></div></div>' +
      '<p class="small muted me-add-msg" data-add-msg hidden></p>' +
      (local.length ? '<p class="small"><button type="button" class="linkish" data-import>Add the ' + local.length + ' stock' + (local.length === 1 ? '' : 's') + ' on this browser\'s watchlist to My stocks</button></p>' : '') +
      '<div data-rows>' + followRows() + '</div></section>' +
      '<div class="me-grid me-grid2">' + alertsCard() + apiKeyCard() + theoryCard() + '</div>' +
      toolsCard() + accountCard();
    box.hidden = false;
    wire(box, local);
  }
  function setFollow(list) { A.follow = list; draw(); }
  function mailOn() { return !!(A.email && A.email_ok && A.alerts && A.alerts.on); }
  function setTab(x) {
    if (x === TAB) return;
    TAB = x;
    FN = FSTEP;
    try { history.replaceState(null, '', location.pathname + location.search + (x === 'find' ? '#find' : '#stocks')); } catch (e) { /* old browser */ }
    $$('[data-tab]').forEach(function (b) { if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === x)); });
    FF_OPEN = false;
    PICK_OPEN = false;
    $('[data-rows]').innerHTML = followRows();
  }
  // add these covered stocks to the account's list, then redraw (Find keeps its place)
  function followSyms(syms, then) {
    if (BUSY) return;
    BUSY = true;
    BP.post('follow', { add: syms }).then(function (j) {
      BUSY = false;
      if (!j.ok) return toast(j.error || "Couldn't add that.", 'warn');
      var added = syms.filter(function (x) { return (j.follow || []).indexOf(x) >= 0; });
      added.forEach(function (x) { document.dispatchEvent(new CustomEvent('bp:follow', { detail: { sym: x, on: true } })); });
      if (j.asked) A.asked = j.asked;
      setFollow(j.follow);
      if (then) then(added);
    }, function () { BUSY = false; toast("Couldn't reach your account. Try again in a moment.", 'warn'); });
  }
  function names(syms) {
    var n = syms.map(function (x) { return R.t[x] ? R.t[x].s : x; });
    return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  }
  var LOCAL = [], BUSY = false;
  // follow every stock in what was typed; anything that couldn't be matched stays in the box, with a note under it
  // a ticker as Yahoo Finance writes it (netlify/lib/watchq.mjs VALID): AAPL, BRK-B, SHOP.TO, BTC-USD
  var TICKER = /^\^?[A-Z0-9]{1,6}(?:-[A-Z0-9]{1,2})?(?:[.-][A-Z0-9]{1,4})?$/;
  function addText(text) {
    var ps = pieces(text), syms = [], bad = [], many = [], had = [], ask = [], asking = [];
    ps.forEach(function (p) {
      var r = resolveOne(p);
      if (!r.sym) {
        var tk = norm(p);
        // not covered yet but written as a ticker: queued for tonight's run, private to the readers who follow it
        if (!r.many && TICKER.test(tk) && !/\s/.test(tk)) { if (askedHas(tk)) asking.push(tk); else if (ask.indexOf(tk) < 0) ask.push(tk); }
        else (r.many ? many : bad).push(r.bad);
      }
      else if ((A.follow || []).indexOf(r.sym) >= 0) had.push(r.sym);
      else if (syms.indexOf(r.sym) < 0) syms.push(r.sym);
    });
    var room = 100 - (A.follow || []).length, over = syms.length > room ? syms.slice(room) : [];
    if (over.length) syms = syms.slice(0, room);
    var keep = bad.concat(many).concat(over.map(function (x) { return R.t[x].s; }));
    function report() {
      var msg = [];
      if (had.length) msg.push(names(had) + (had.length === 1 ? ' is' : ' are') + ' already in My stocks.');
      if (asking.length) msg.push(names(asking) + (asking.length === 1 ? ' is' : ' are') + ' already being analysed for you.');
      if (many.length) msg.push('"' + many.join('", "') + '" matches more than one stock: pick one from the list.');
      if (over.length) msg.push('Your list holds 100 stocks; ' + names(over) + " didn't fit.");
      var note = $('[data-add-msg]');
      if (note) {
        note.innerHTML = (bad.length ? 'Couldn\'t find <b>' + esc(bad.join(', ')) + '</b>. Type the ticker as Yahoo Finance writes it (Toronto listings end in .TO, Venture in .V). ' : '') + esc(msg.join(' '));
        note.hidden = !note.innerHTML;
      }
      var i = $('[data-add-q]');
      if (i) { i.value = keep.join(', '); i.focus(); }
    }
    if (!syms.length && !ask.length) { report(); return; }
    followSyms(syms.concat(ask), function (added) {
      var queued = ask.filter(function (x) { return askedHas(x); });
      var bits = [];
      if (added.length) bits.push('Added ' + names(added) + ' to My stocks.');
      if (queued.length) bits.push(names(queued) + (queued.length === 1 ? ' isn\u2019t' : ' aren\u2019t') + ' covered yet: analysed tonight, then ' + (queued.length === 1 ? 'it shows' : 'they show') + ' here for you, and nowhere else on the site.');
      if (bits.length) toast(bits.join(' '));
      report();
    });
  }
  function askedHas(sym) { return (A.asked || []).some(function (x) { return x.s === sym; }); }
  function wire(box, local) {
    LOCAL = local;
    var input = $('[data-add-q]', box), sug = $('[data-sug]', box);
    if (input) input.addEventListener('input', function () {
      var ps = pieces(input.value), multi = ps.length > 1 || /[,;]\s*$/.test(input.value);
      var last = /[,;]\s*$/.test(input.value) ? '' : (ps[ps.length - 1] || '');
      var list = suggest(last), html = '';
      if (multi) {
        var ok = ps.map(resolveOne).filter(function (r) { return r.sym && (A.follow || []).indexOf(r.sym) < 0; }).map(function (r) { return r.sym; });
        ok = ok.filter(function (x, i) { return ok.indexOf(x) === i; });
        if (ok.length) html += '<button type="button" class="me-sug-all" data-add-all><b>Add ' + (ok.length === 1 ? 'it' : ok.length === 2 ? 'both' : 'all ' + ok.length) + ':</b><span>' + esc(names(ok)) + '</span></button>';
      }
      // with a list, picking a suggestion fills in the name being typed; with one name it follows it
      html += list.map(function (s) { var t = R.t[s]; return '<button type="button" ' + (multi ? 'data-pick' : 'data-add') + '="' + esc(s) + '"><b>' + esc(t.s) + '</b><span>' + esc(t.n) + '</span></button>'; }).join('');
      sug.innerHTML = html;
      sug.hidden = !html;
    });
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      var ps = pieces(input.value);
      if (ps.length > 1) return addText(input.value);
      var l = suggest(input.value);
      if (l.length) addText(R.t[l[0]].s);
      else addText(input.value);
    });
    if (box.getAttribute('data-wired')) return;   // the page's buttons are wired once; the box is redrawn often
    box.setAttribute('data-wired', '1');
    box.addEventListener('input', function (e) {
      if (!e.target.hasAttribute || !e.target.hasAttribute('data-vq')) return;
      cv().q = e.target.value;
      FN = FSTEP;
      csave();
      vRefresh(false);                            // the table only, so the box keeps its focus
    });
    box.addEventListener('change', function (e) {
      var el = e.target;
      if (!el.hasAttribute) return;
      if (el.hasAttribute('data-vg')) { cv().g = el.value; FN = FSTEP; csave(); vRefresh(false); }
      else if (el.hasAttribute('data-vcol')) {
        var D = fxD(), on = viewCols(D), k = el.getAttribute('data-vcol');
        on = el.checked ? (on.indexOf(k) < 0 ? on.concat([k]) : on) : on.filter(function (x) { return x !== k; });
        V.cols = on.length ? on : ['pe'];
        vsave();
        vRefresh(false);
      }
    });
    box.addEventListener('click', function (e) {
      var kb = e.target.closest ? e.target.closest('[data-key-create],[data-key-revoke],[data-key-copy]') : null;
      if (kb) { keyAction(kb); return; }
      var tb = e.target.closest ? e.target.closest('[data-tab],[data-fadd],[data-fmore]') : null;
      if (tb) {
        if (tb.hasAttribute('data-tab')) { setTab(tb.getAttribute('data-tab')); if (tb.getAttribute('role') !== 'tab') { var st = document.getElementById('stocks'); if (st) st.scrollIntoView({ block: 'start' }); } }
        else if (tb.hasAttribute('data-fmore')) { FN += FSTEP; vRefresh(false); }
        else {
          var sym = tb.getAttribute('data-fadd');
          tb.disabled = true;
          followSyms([sym], function (added) {
            if (added.length) toast('Added ' + names(added) + ' to My stocks: ' + (added.length === 1 ? 'it\u2019s' : 'they\u2019re') + ' on Monitor now.' + (mailOn() ? ' You\u2019ll get an email the evening your signal flips.' : ''));
          });
        }
        return;
      }
      var v = e.target.closest ? e.target.closest('[data-vsig],[data-vlens],[data-vff-open],[data-vff-add],[data-vff-del],[data-vcols],[data-vpreset],[data-vreset]') : null;
      if (v) {
        var D = fxD(), C = cv();
        FN = FSTEP;
        if (v.hasAttribute('data-vsig')) { var x = v.getAttribute('data-vsig'); C.sig = x === '' ? null : +x; }
        else if (v.hasAttribute('data-vlens')) { VF.lens = v.getAttribute('data-vlens'); }
        else if (v.hasAttribute('data-vff-open')) { FF_OPEN = !FF_OPEN; PICK_OPEN = false; }
        else if (v.hasAttribute('data-vcols')) { PICK_OPEN = !PICK_OPEN; FF_OPEN = false; }
        else if (v.hasAttribute('data-vff-add')) {
          var fk = $('[data-vff-k]'), fc = $('[data-vff-c]');
          if (fk && fc) {
            C.ff = (C.ff || []).filter(function (f) { return f[0] !== fk.value; });
            C.ff.push([fk.value, fc.value]);
          }
          FF_OPEN = false;
        } else if (v.hasAttribute('data-vff-del')) { (C.ff || []).splice(+v.getAttribute('data-vff-del'), 1); }
        else if (v.hasAttribute('data-vpreset') && D) vPreset(v.getAttribute('data-vpreset'), D);
        else if (v.hasAttribute('data-vreset')) { if (TAB === 'find') VF = { lens: VF.lens }; else V = { cols: V.cols }; FF_OPEN = false; }
        csave();
        vsave();
        vRefresh(true);
        return;
      }
      var ua = e.target.closest ? e.target.closest('[data-unask]') : null;
      if (ua) {
        BP.post('follow', { remove: ua.getAttribute('data-unask') }).then(function (j) { if (j.ok) { A.asked = j.asked || []; setFollow(j.follow); } });
        return;
      }
      var wb = e.target.closest ? e.target.closest('[data-was-restore],[data-was-dismiss]') : null;
      if (wb) {
        var restore = wb.hasAttribute('data-was-restore');
        BP.post('follow', restore ? { add: wasMissing(), clear_was: true } : { clear_was: true }).then(function (j) {
          if (!j.ok) return toast(j.error || "That didn't save. Try again.", 'warn');
          A.follow_was = null;
          if (restore) (j.follow || []).forEach(function (x) { document.dispatchEvent(new CustomEvent('bp:follow', { detail: { sym: x, on: true } })); });
          setFollow(j.follow);
          if (restore) toast('Put back. My stocks has ' + j.follow.length + ' stocks.');
        });
        return;
      }
      var t = e.target.closest ? e.target.closest('[data-add],[data-add-all],[data-pick],[data-remove],[data-import],[data-resend],[data-signout],[data-stop]') : null;
      if (!t) return;
      var inp = $('[data-add-q]');
      if (t.hasAttribute('data-add')) addText(R.t[t.getAttribute('data-add')].s);
      else if (t.hasAttribute('data-add-all')) addText(inp ? inp.value : '');
      else if (t.hasAttribute('data-pick')) {
        if (!inp) return;
        var parts = inp.value.split(/[,;]/);
        parts[parts.length - 1] = ' ' + R.t[t.getAttribute('data-pick')].s;
        inp.value = parts.join(',').replace(/^\s+/, '') + ', ';
        inp.focus();
        inp.dispatchEvent(new Event('input'));
      }
      else if (t.hasAttribute('data-remove')) {
        e.preventDefault();
        var rs = t.getAttribute('data-remove');
        BP.follow(rs, false).then(function (j) {
          if (!j.ok) return toast(j.error || "That didn't save. Try again.", 'warn');
          document.dispatchEvent(new CustomEvent('bp:follow', { detail: { sym: rs, on: false } }));
          setFollow(j.follow);
        });
      } else if (t.hasAttribute('data-import')) {
        BP.post('follow', { add: LOCAL }).then(function (j) { if (j.ok) { setFollow(j.follow); toast('Your watchlist is in My stocks now.'); } });
      } else if (t.hasAttribute('data-resend')) {
        BP.post('resend', {}).then(function (j) { toast(j.ok ? 'Sent. Check your inbox (and spam folder).' : (j.error || "That didn't send."), j.ok ? '' : 'warn'); });
      } else if (t.hasAttribute('data-signout')) {
        BP.post('logout', {}).then(function () { location.href = '/me/'; });
      } else if (t.hasAttribute('data-stop')) {
        BP.post('unsubscribe', { t: q.get('stop') }).then(function () { clean(['stop']); A.alerts = { on: false, level: (A.alerts || {}).level }; draw(); toast('Emails stopped. Switch them back on here any time.'); });
      }
    });
    var on = $('[data-al-on]', box);
    if (on) on.addEventListener('change', function () {
      BP.post('alerts', { on: on.checked }).then(function (j) { if (j.ok) { A.alerts = j.alerts; draw(); toast(j.alerts.on ? 'Alerts on.' : 'Alerts off.'); } });
    });
    $$('input[name=lvl]', box).forEach(function (r) {
      r.addEventListener('change', function () { BP.post('alerts', { level: r.value }).then(function (j) { if (j.ok) { A.alerts = j.alerts; toast('Saved.'); } }); });
    });
    $$('form[data-acct]', box).forEach(function (f) {
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var kind = f.getAttribute('data-acct'), out = $('.auth-msg', f), body = {};
        $$('input', f).forEach(function (i) { body[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
        $('button[type=submit]', f).disabled = true;
        BP.post(kind, body).then(function (j) {
          $('button[type=submit]', f).disabled = false;
          if (!j.ok) { out.textContent = j.error || "That didn't work."; return; }
          if (kind === 'delete') { location.href = '/me/'; return; }
          if (kind === 'password') { out.className = 'auth-msg ok'; out.textContent = 'Password changed.'; f.reset(); return; }
          var after = body.alerts ? BP.post('alerts', { on: true }) : Promise.resolve();
          after.then(function () { location.replace('/me/'); });
        });
      });
    });
  }

  function start() {
    notices();
    if (resetFlow()) return;
    BP.me().then(function (a) {
      if (!a || !a.signed_in) { $('[data-me-out]').hidden = false; return; }
      A = a;
      if (A.email_ok && !location.hash && !q.has('stop') && !q.has('reset')) {
        try {
          var back = JSON.parse(localStorage.getItem('btp.research.return') || 'null');
          localStorage.removeItem('btp.research.return');
          if (back && back.at <= Date.now() && Date.now()-back.at < 3600000 &&
            /^\/(?:index\.html|(?:stocks|strategies|markets|earnings|watchlist|theory|rules|picks|articles)\/(?:[a-z0-9_.-]+\/)*(?:index\.html)?)?$/.test(back.path) &&
            back.path.indexOf('..') < 0) { location.replace(back.path); return; }
        } catch (_) {}
      }
      $('[data-me-out]').hidden = true;
      $('[data-me-in]').hidden = false;
      $('[data-me-in]').innerHTML = '<div class="me-skel"><div></div><div></div><div></div></div>';
      if (!a.email_ok) { R = {asof:null,t:{}}; draw(); return; }
      return getJSON(app.getAttribute('data-reads')).catch(function () { return { asof: null, t: {} }; }).then(function (res) {
        R = res;
        draw();
        if ((A.asked || []).length) getJSON('/data/universe/rejected.json').then(function (j) { (j.tickers || []).forEach(function (r) { REJ[r.sym] = 1; }); draw(); }).catch(function () {});
        if (PS) {
          PS.ready(function () { if (A.plays || A.signal) PS.adopt(A.plays, A.signal); draw(); });
          PS.onChange(function () { draw(); });
        }
        if (location.hash) { var el = document.getElementById(location.hash === '#find' ? 'stocks' : location.hash.slice(1)); if (el) el.scrollIntoView({ block: 'start' }); }
      });
    });
  }
  start();
})();
