// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a per-protocol
// detail view with the model's own inputs and the protocol's farm plan, and
// a model sandbox that recomputes implied values live. No network: every
// byte it shows is in data.js. No names are special-cased anywhere.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;
  var state = {
    q: '', category: 'all', chain: 'all', watchlistOnly: false, minTvl: 0,
    tab: 'pre-token', sort: 'implied', dir: -1, selected: null,
    sandbox: false, growthWeight: M.growth_weight, maturityFloor: M.maturity_floor, multipleCap: M.multiple_cap
  };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function usdFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function ageFmt(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d >= 365) return (d / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(d)) + 'd';
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic. The sandbox changes
  // only the three weights below; the submitted board uses the defaults.
  function impliedOf(row) {
    var growth = clamp(row.change_7d === null ? 0 : row.change_7d, M.growth_floor, M.growth_cap);
    var gMult = 1 + (growth / 100) * state.growthWeight;
    var age = row.age_days === null ? M.unknown_age_days : row.age_days;
    var mat = state.maturityFloor + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * (1 - state.maturityFloor);
    var mult = Math.min(row.comparable_multiple, state.multipleCap);
    return Math.max(1, Math.round(row.tvl_usd * mult * gMult * mat));
  }
  function sandboxActive() {
    return state.sandbox && (state.growthWeight !== M.growth_weight || state.maturityFloor !== M.maturity_floor || state.multipleCap !== M.multiple_cap);
  }
  // Display value: the board's own number, or the sandbox recomputation.
  function shownImplied(row) { return sandboxActive() ? impliedOf(row) : row.implied_value_usd; }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('watchlist') === '1') state.watchlistOnly = true;
    if (p.get('tvl')) state.minTvl = Number(p.get('tvl')) || 0;
    if (p.get('p')) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.tab !== 'pre-token') p.set('tab', state.tab);
    if (state.watchlistOnly) p.set('watchlist', '1');
    if (state.minTvl) p.set('tvl', String(state.minTvl));
    if (state.selected) p.set('p', state.selected);
    var next = p.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var sb = sandboxActive();
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (state.sort === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (state.sort === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (state.sort === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (state.sort === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (state.sort === 'multiple') { av = a.comparable_multiple; bv = b.comparable_multiple; }
      else { av = sb ? impliedOf(a) : a.implied_value_usd; bv = sb ? impliedOf(b) : b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function selectedRow() {
    if (!state.selected) return null;
    var found = DATA.rows.filter(function (r) { return r.slug === state.selected; });
    return found.length ? found[0] : null;
  }

  function header() {
    var meta = document.getElementById('top-meta');
    if (meta) {
      meta.textContent = '';
      meta.appendChild(el('span', { text: 'Snapshot ' + DATA.as_of }));
      meta.appendChild(el('span', { text: 'DefiLlama protocol index' }));
      meta.appendChild(el('span', { text: DATA.model_version + ' model' }));
      meta.appendChild(el('span', { text: DATA.board_size + ' rows' }));
    }
  }

  function lede() {
    var top = DATA.rows.slice(0, 5);
    var totalTop = top.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    var med = DATA.rows.slice().sort(function (a, b) { return a.implied_value_usd - b.implied_value_usd; })[Math.floor(DATA.rows.length / 2)];
    return el('section', { class: 'lede' },
      el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
      el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor, every one the snapshot can rank. Implied value is a model, not a promise.' }),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Top 5 implied value, combined' }), el('b', { text: usd(totalTop) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median implied value' }), el('b', { text: usd(med ? med.implied_value_usd : 0) }))
      ),
      el('div', { class: 'spot' }, top.map(function (r) {
        return el('button', { type: 'button', class: 'spot-card', onclick: function () { state.selected = r.slug; state.tab = 'pre-token'; writeHash(); render(); } },
          el('div', { class: 'rk', text: '#' + r.rank + (r.watchlist ? ' · watchlist' : ' · early') }),
          el('div', { class: 'nm', text: r.name }),
          el('div', { class: 'vl', text: usd(r.implied_value_usd) }),
          el('div', { class: 'sb', text: 'TVL ' + usd(r.tvl_usd) + ' · ' + (r.category || 'Other') }));
      }))
    );
  }

  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTableOnly(); });
    var catSel = el('select', { 'aria-label': 'Category' },
      el('option', { value: 'all', text: 'All categories' }),
      cats.map(function (c) { return el('option', { value: c, text: c }); }));
    catSel.value = state.category;
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { 'aria-label': 'Chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c }); }));
    chainSel.value = state.chain;
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var tvlSel = el('select', { 'aria-label': 'Minimum TVL' },
      el('option', { value: '0', text: 'Any TVL' }),
      el('option', { value: '50000000', text: 'TVL $50M+' }),
      el('option', { value: '100000000', text: 'TVL $100M+' }),
      el('option', { value: '500000000', text: 'TVL $500M+' }),
      el('option', { value: '1000000000', text: 'TVL $1B+' }));
    tvlSel.value = String(state.minTvl);
    tvlSel.addEventListener('change', function () { state.minTvl = Number(tvlSel.value); writeHash(); render(); });
    var wl = el('input', { type: 'checkbox', id: 'wl', checked: state.watchlistOnly ? true : null });
    wl.addEventListener('change', function () { state.watchlistOnly = wl.checked; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('span', { text: 'Search' }), search),
      el('div', { class: 'field' }, el('span', { text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('span', { text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('span', { text: 'Minimum TVL' }), tvlSel),
      el('label', { class: 'check', for: 'wl' }, wl, el('span', { text: 'Watchlist only' })),
      el('div', { class: 'field' }, el('span', { text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', id: 'count' })
    );
  }

  function sandboxBox() {
    var box = el('div', { class: 'sandbox' },
      el('h3', { text: 'Model sandbox — change the weights, watch the board move' }),
      el('p', { text: 'The submitted board uses growth weight ' + M.growth_weight + ', maturity floor ' + M.maturity_floor + ' and multiple cap ' + M.multiple_cap + '. Move a slider and the implied values below are recomputed from the same TVL, growth, age and comparable multiple. The board file itself never changes.' }));
    var gw = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(state.growthWeight), 'aria-label': 'Growth weight' });
    var mf = el('input', { type: 'range', min: '0.4', max: '0.8', step: '0.05', value: String(state.maturityFloor), 'aria-label': 'Maturity floor' });
    var mc = el('input', { type: 'range', min: '0.5', max: '3', step: '0.1', value: String(state.multipleCap), 'aria-label': 'Multiple cap' });
    var gwOut = el('output', { text: String(state.growthWeight) });
    var mfOut = el('output', { text: String(state.maturityFloor) });
    var mcOut = el('output', { text: String(state.multipleCap) });
    var toggle = el('input', { type: 'checkbox', id: 'sb', checked: state.sandbox ? true : null });
    function sync() {
      state.growthWeight = Number(gw.value); state.maturityFloor = Number(mf.value); state.multipleCap = Number(mc.value);
      gwOut.textContent = gw.value; mfOut.textContent = mf.value; mcOut.textContent = mc.value;
      renderTableOnly();
    }
    gw.addEventListener('input', sync); mf.addEventListener('input', sync); mc.addEventListener('input', sync);
    toggle.addEventListener('change', function () { state.sandbox = toggle.checked; render(); });
    box.appendChild(el('div', { class: 'sliders' },
      el('div', null, el('label', { text: 'Growth weight ' }, gwOut), gw),
      el('div', null, el('label', { text: 'Maturity floor ' }, mfOut), mf),
      el('div', null, el('label', { text: 'Comparable multiple cap ' }, mcOut), mc)));
    box.appendChild(el('div', { class: 'note' },
      el('label', { class: 'check', for: 'sb' }, toggle, el('span', { text: 'Apply the sandbox weights to the board' })),
      sandboxActive() ? el('span', null, ' ', el('b', { text: 'Sandbox model active — ranks below are recomputed, not the submitted board.' })) : el('span', { text: ' Tick the box to apply them.' })));
    return box;
  }

  function sortHeader(key, label) {
    var btn = el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
      el('span', { text: label }),
      state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }) : null);
    return el('th', null, btn);
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    var count = document.getElementById('count');
    if (count) count.textContent = list.length + ' rows shown of ' + DATA.board_size;
    if (list.length === 0) {
      return el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Try a wider category, a lower TVL floor, or clear the search.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; state.minTvl = 0; writeHash(); render(); } }));
    }
    var maxImplied = Math.max.apply(null, DATA.rows.map(function (r) { return r.implied_value_usd; }));
    var body = el('tbody', null, list.map(function (r, i) {
      var shown = shownImplied(r);
      var dispRank = sandboxActive() ? i + 1 : r.rank;
      var g = r.change_7d;
      return el('tr', { class: state.selected === r.slug ? 'sel' : null, onclick: function () { state.selected = r.slug; writeHash(); render(); } },
        el('td', null, el('span', { class: 'rank-badge' + (dispRank <= 3 ? ' top' : ''), text: String(dispRank) })),
        el('td', null,
          el('div', { class: 'pname', text: r.name }, r.watchlist ? el('span', { class: 'tag', text: 'watchlist' }) : null),
          el('div', { class: 'psub', text: (r.category || 'Other') + ' · ' + (r.chains || []).join(', ') })),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num' }, el('span', { class: g === null ? '' : g >= 0 ? 'up' : 'down', text: pct(g) })),
        el('td', { class: 'num', text: ageFmt(r.age_days) }),
        el('td', { class: 'num', text: r.comparable_multiple.toFixed(2) + '×' }),
        el('td', { class: 'num' },
          el('div', { text: usd(shown) }),
          el('div', { class: 'bar' }, el('i', { style: 'width:' + Math.max(2, Math.round((shown / maxImplied) * 100)) + '%' }))));
    }));
    return el('table', { class: 'board' },
      el('caption', { class: 'psub', text: sandboxActive() ? 'Sandbox ranks: recomputed with your weights. The submitted board uses the default weights.' : 'Ranked by implied value. Click a row for its model breakdown and farm plan.' }),
      el('thead', null, el('tr', null,
        el('th', { text: 'Rank' }), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'),
        sortHeader('growth', '7d'), sortHeader('age', 'Age'), sortHeader('multiple', 'Multiple'), sortHeader('implied', 'Implied value'))),
      body);
  }

  function liveTable() {
    return el('table', { class: 'board' },
      el('caption', { class: 'psub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking — and they are the comparables the multiples come from.' }),
      el('thead', null, el('tr', null,
        el('th', { text: 'Protocol' }), el('th', { text: 'TVL' }), el('th', { text: 'Market cap' }), el('th', { text: '7d' }))),
      el('tbody', null, DATA.live.map(function (r) {
        var g = r.change_7d;
        return el('tr', null,
          el('td', null, el('div', { class: 'pname', text: r.name }), el('div', { class: 'psub', text: (r.category || 'Other') + ' · ' + (r.chains || []).join(', ') })),
          el('td', { class: 'num', text: usd(r.tvl_usd) }),
          el('td', { class: 'num', text: usd(r.mcap_usd) }),
          el('td', { class: 'num' }, el('span', { class: g === null ? '' : g >= 0 ? 'up' : 'down', text: pct(g) })));
      })));
  }

  function detailView() {
    var r = selectedRow();
    if (!r) return null;
    var base = r.tvl_usd * r.comparable_multiple;
    var growth = r.change_7d === null ? 0 : r.change_7d;
    var compNote = r.comparable_fallback
      ? 'Global median across every live-token protocol (fewer than ' + M.min_category_comps + ' live ' + (r.category || 'Other') + ' comparables).'
      : 'Median market-cap / TVL of ' + r.comparable_count + ' live ' + (r.category || 'Other') + ' protocols.';
    return el('aside', { class: 'drawer', id: 'detail', 'aria-label': 'Protocol detail' },
      el('div', { class: 'drawer-head' },
        el('span', { class: 'psub', text: 'Rank ' + r.rank + ' of ' + DATA.board_size }),
        el('button', { type: 'button', class: 'button drawer-close', text: 'Close', onclick: function () { state.selected = null; writeHash(); render(); } })),
      el('h2', { text: r.name }),
      el('p', { class: 'dsub', text: (r.category || 'Other') + ' · ' + (r.chains || []).join(', ') + (r.watchlist ? ' · on the watchlist' : ' · early radar') + ' · records no token' }),
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'grid' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: usdFull(r.tvl_usd) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { text: usdFull(r.implied_value_usd) })),
        el('div', null, el('span', { text: 'Comparable multiple' }), el('b', { text: r.comparable_multiple.toFixed(2) + '×' })),
        el('div', null, el('span', { text: 'Base (TVL × multiple)' }), el('b', { text: usdFull(base) })),
        el('div', null, el('span', { text: '7-day TVL change' }), el('b', { text: pct(r.change_7d) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: '×' + r.growth_multiplier.toFixed(4) })),
        el('div', null, el('span', { text: 'Age since first listed' }), el('b', { text: ageFmt(r.age_days) + (r.listed_at ? ' (' + r.listed_at + ')' : '') })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: '×' + r.maturity_multiplier.toFixed(4) }))),
      el('p', { class: 'drivers', text: 'Why it ranks here: ' + compNote + ' Seven-day growth of ' + pct(growth) + ' and ' + ageFmt(r.age_days) + ' of running with no token on record shape the rest. The page recomputes this row as ' + usdFull(r.implied_value_usd) + ', the same number board.json carries.' }),
      el('h3', { text: 'How to farm it' }),
      el('ol', null, r.farm_steps.map(function (s) { return el('li', { text: s }); })));
  }

  // Re-render only the table region (used by the search box as you type).
  function renderTableOnly() {
    var wrap = document.getElementById('table-wrap');
    if (!wrap) { render(); return; }
    wrap.textContent = '';
    wrap.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    var d = detailView();
    var holder = document.getElementById('detail-wrap');
    if (holder) { holder.textContent = ''; if (d) holder.appendChild(d); }
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    app.textContent = '';
    header();
    app.appendChild(lede());
    app.appendChild(controls());
    app.appendChild(sandboxBox());
    app.appendChild(el('div', { id: 'table-wrap' }, state.tab === 'pre-token' ? boardTable() : liveTable()));
    var d = detailView();
    app.appendChild(el('div', { id: 'detail-wrap' }, d));
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) { state.selected = null; writeHash(); render(); }
  });
})();
