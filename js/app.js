(function () {
  'use strict';

  var C = window.CONFIG;
  var qs = new URLSearchParams(location.search);
  var DEBUG = qs.get('debug') === '1';
  var AUTO = DEBUG && qs.get('autopilot') === '1';
  if (DEBUG && qs.get('noupload') === '1') C.ENDPOINT = '';   // 測試時不上傳，資料顯示在最後一頁
  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');

  // ---------- 工具 ----------
  function $(sel) { return app.querySelector(sel); }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function uid() {
    var s = Date.now().toString(36);
    for (var i = 0; i < 8; i++) s += Math.floor(Math.random() * 36).toString(36);
    return s;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch (e) { return null; }
  }
  var toastTimer;
  function toast(msg, ms) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 1200);
  }

  // ---------- 畫面切換與自動測試 ----------
  var autoTimer;
  function show(html, cls) {
    app.className = cls || 'page';
    app.innerHTML = html;
    window.scrollTo(0, 0);
    if (AUTO) autopilot();
  }
  // 自動測試：隨機作答並點擊帶有 data-auto 的按鈕（僅 ?debug=1&autopilot=1）
  function autopilot() {
    clearInterval(autoTimer);
    autoTimer = setInterval(function () {
      var names = {};
      app.querySelectorAll('input[type=radio]').forEach(function (r) { (names[r.name] = names[r.name] || []).push(r); });
      Object.keys(names).forEach(function (n) {
        var g = names[n];
        if (!g.some(function (r) { return r.checked; })) g[Math.floor(Math.random() * g.length)].checked = true;
      });
      app.querySelectorAll('.q[data-type=check]').forEach(function (q) {
        var boxes = [].slice.call(q.querySelectorAll('input[type=checkbox]'));
        if (boxes.some(function (b) { return b.checked; })) return;
        if (q.dataset.n) { shuffle(boxes).slice(0, +q.dataset.n).forEach(function (b) { b.checked = true; }); return; }
        boxes.forEach(function (b) { if (b.value !== 'none') b.checked = Math.random() < 0.5; });
        if (!boxes.some(function (b) { return b.checked; })) boxes[0].checked = true;
      });
      app.querySelectorAll('textarea').forEach(function (t) { if (!t.value) t.value = '自動測試'; });
      app.querySelectorAll('input[type=number]').forEach(function (t) { if (!t.value) t.value = '25'; });
      var b = app.querySelector('[data-auto]');
      if (b) { clearInterval(autoTimer); b.click(); }
    }, 80);
  }

  // ---------- 問卷元件 ----------
  function likert(name, text, lo, hi) {
    var o = '';
    for (var i = 1; i <= 7; i++) {
      o += '<label class="lk"><input type="radio" name="' + name + '" value="' + i + '"><span>' + i + '</span></label>';
    }
    return '<div class="q" data-name="' + name + '" data-type="radio">' + (text ? '<p class="qt">' + text + '</p>' : '') +
      '<div class="lkrow">' + o + '</div>' +
      '<div class="anchors"><span>' + (lo || '非常不同意') + '</span><span>' + (hi || '非常同意') + '</span></div></div>';
  }
  // opts: [值, 文字, 圖片（選填）]；n: 複選題必須剛好勾選的數量（選填）
  function choice(name, text, opts, multi, n) {
    var o = opts.map(function (p) {
      return '<label class="opt"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="' + name +
        '" value="' + esc(p[0]) + '">' + (p[2] ? '<img src="' + esc(p[2]) + '" alt="">' : '') + '<span>' + esc(p[1]) + '</span></label>';
    }).join('');
    return '<div class="q" data-name="' + name + '" data-type="' + (multi ? 'check' : 'radio') + '"' + (n ? ' data-n="' + n + '"' : '') + '>' +
      '<p class="qt">' + text + '</p>' + o + '</div>';
  }
  function textarea(name, text, optional) {
    return '<div class="q" data-name="' + name + '" data-type="text"' + (optional ? ' data-opt="1"' : '') + '>' +
      '<p class="qt">' + text + '</p><textarea name="' + name + '" maxlength="500"></textarea></div>';
  }
  function collect() {
    var out = {}, first = null;
    app.querySelectorAll('.q').forEach(function (q) {
      var t = q.dataset.type, v = '';
      if (t === 'radio') { var c = q.querySelector('input:checked'); v = c ? c.value : ''; }
      else if (t === 'check') {
        v = [].map.call(q.querySelectorAll('input:checked'), function (x) { return x.value; });
        if (!v.length || (q.dataset.n && v.length !== +q.dataset.n)) v = '';
      } else if (t === 'num') {
        var n = parseInt(q.querySelector('input').value, 10);
        v = (n >= 10 && n <= 99) ? n : '';
      } else { v = q.querySelector('textarea').value.trim(); }
      var miss = v === '' && q.dataset.opt !== '1';
      q.classList.toggle('missing', miss);
      if (miss && !first) first = q;
      out[q.dataset.name] = v;
    });
    if (first) { first.scrollIntoView({ block: 'center' }); return null; }
    return out;
  }
  function form(html, after) {
    return new Promise(function (resolve) {
      show('<div>' + html + '<p class="err" hidden>還有題目尚未作答，請檢查標示的題目。</p>' +
        '<button class="primary" id="next" data-auto>下一步</button></div>');
      if (after) after();
      app.querySelectorAll('.q').forEach(function (q) {
        q.addEventListener('input', function () { q.classList.remove('missing'); });
        q.addEventListener('change', function () { q.classList.remove('missing'); });
      });
      $('#next').onclick = function () {
        var v = collect();
        if (v) { resolve(v); return; }
        var bad = [].filter.call(app.querySelectorAll('.q.missing[data-n]'), function (q) { return q.querySelectorAll('input:checked').length; })[0];
        $('.err').textContent = bad ? '請剛好勾選 ' + bad.dataset.n + ' 項。' : '還有題目尚未作答，請檢查標示的題目。';
        $('.err').hidden = false;
      };
    });
  }
  function info(html, btn) {
    return new Promise(function (resolve) {
      show(html + '<button class="primary" id="next" data-auto>' + btn + '</button>');
      $('#next').onclick = resolve;
    });
  }

  // ---------- 受試者狀態與隨機分派 ----------
  var S = { pid: uid(), startedAt: new Date().toISOString(), rounds: [], ans: {} };

  // 2 × 2 受試者間設計：位置（fixed／feed）× 相關性（rel／irr），每人只落在四種組合之一。
  // 回合、列表、商品排序與廣告商品對所有人都相同（見 CONFIG.ROUNDS）；
  // 「相關」組每回合看到與列表同小類的商品廣告，「無關」組看到與購物無關的數位服務廣告（遊戲、影音串流）。
  function assign() {
    var fp = DEBUG && qs.get('pos'), fr = DEBUG && qs.get('rel');
    S.position = (fp === 'fixed' || fp === 'feed') ? fp : (Math.random() < 0.5 ? 'fixed' : 'feed');
    S.relevance = (fr === 'rel' || fr === 'irr') ? fr : (Math.random() < 0.5 ? 'rel' : 'irr');
    var R = C.ROUNDS, used = [];
    S.targets = R.map(function (r, i) {
      var ad = byId(S.relevance === 'rel' ? r.ad : r.irr);
      used.push(ad.id);
      return { product: ad, list: C.LISTS.filter(function (l) { return l.id === r.list; })[0], type: S.relevance };
    });
    S.foils = C.PRODUCTS.filter(function (p) { return used.indexOf(p.id) < 0; }).map(function (p) { return { product: p }; });
    S.cart = 0;
  }

  // ---------- 虛構購物 app ----------
  var ICONS = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    cart: '<path d="M3 4h2l2.4 11h10.2L20 7H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>'
  };
  function ic(name) {
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  }
  var TABS = [['home', '首頁'], ['grid', '分類'], ['cart', '購物車'], ['user', '我的']];

  function item(list, id) {
    var it = list.items.filter(function (x) { return x[0] === id; })[0];
    return { id: it[0], brand: it[1], name: it[2], price: it[3], icon: it[4], spec: it[5] || '', img: C.LIST_IMG ? 'img/l/' + it[0] + '.jpg' : '' };
  }
  function pic(p) { return p.img ? '<img src="' + esc(p.img) + '" alt="">' : esc(p.icon); }

  // 廣告橫幅：固定組與混入組使用完全相同的元件，尺寸與一列商品相同。
  function adHTML(p) {
    if (p.banner) return '<div class="ad ad-banner"><img src="' + esc(p.banner) + '" alt="' + esc(p.brand + ' ' + p.name) + ' 廣告"></div>';
    return '<div class="ad"><div class="ad-icon">' + pic(p) + '</div><div class="ad-body">' +
      '<div class="ad-title">' + esc(p.brand) + ' ' + esc(p.name) + '</div>' +
      '<div class="pspec">' + esc(p.spec || '') + '</div>' +
      '<div class="ad-copy">特價 $' + p.price + '</div></div><span class="ad-tag">廣告</span></div>';
  }
  function rowHTML(p) {
    return '<div class="prow" data-id="' + p.id + '"><div class="thumb">' + pic(p) + '</div><div class="pinfo">' +
      '<div class="pname">' + esc(p.brand) + ' ' + esc(p.name) + '</div><div class="pspec">' + esc(p.spec) + '</div><div class="pprice">$' + p.price + '</div></div>' +
      '<button class="add" data-add="' + p.id + '">加入</button></div>';
  }
  // 商品列表頁。order 為商品編號的呈現順序。
  // 混入組的廣告插在第 FEED_AD_AFTER 項商品之後，隨列表一起滑動。商品數與廣告位置的搭配見 config.js。
  function shopHTML(list, order, product) {
    var ad = product ? adHTML(product) : '';   // 練習回合沒有廣告（product 為 null）
    var rows = order.map(function (id, i) {
      return rowHTML(item(list, id)) + (S.position === 'feed' && i === C.FEED_AD_AFTER - 1 ? ad : '');
    }).join('');
    return '<div class="shop" id="shop">' +
      '<header class="topbar"><span class="iconbtn" data-fn="back">' + ic('back') + '</span>' +
      '<div class="search" data-fn="search">' + ic('search') + '<span>搜尋商品</span></div>' +
      '<span class="iconbtn cartbtn" data-fn="cart">' + ic('cart') + (S.cart ? '<i>' + S.cart + '</i>' : '') + '</span></header>' +
      '<div class="catbar"><b>' + esc(list.title) + '</b><span>共 ' + order.length + ' 項商品</span><span class="sort" data-fn="sort">' + ic('filter') + '篩選</span><button class="peek" data-peek>查看任務</button></div>' +
      '<div class="plist" id="plist">' + rows + '</div>' +
      (S.position === 'fixed' ? ad : '') +
      '<nav class="tabbar">' + TABS.map(function (t, i) {
        return '<button' + (i === 1 ? ' class="on"' : '') + ' data-fn="tab">' + ic(t[0]) + t[1] + '</button>';
      }).join('') + '</nav></div>';
  }

  // 一個回合：任務卡 → 啟動畫面 → 商品列表（含廣告）→ 比較後選出符合條件且最便宜的商品 → 完成畫面
  // 按「加入」後商品進購物車，可按「移除」更換；到購物車按「結帳」才送出。選錯不提示（練習回合除外），只記錄對錯。
  // 購物車頁蓋在列表之上，兩組相同；開啟期間不累計廣告曝光時間。
  function runRound(label, list, product, type) {
    var target = item(list, list.target), n = list.items.length;
    // 商品依設定檔的順序呈現，所有受試者相同。
    var order = list.items.map(function (x) { return x[0]; });
    var rec = { product: product ? product.id : '', type: type, list: list.id, target: target.id, target_pos: order.indexOf(target.id) + 1,
                picked: '', correct: 0, first_pick: '', first_pick_ms: '', removes: 0, cart_opens: 0, peeks: 0, ad_clicks: 0, other_clicks: 0, ad_view_ms: 0, ad_seen: 0, scroll_max: 0, plist_h: '', n_ads: 0 };
    return new Promise(function (resolve) {
      show('<div class="scenario"><div class="round">' + label + '</div>' +
        '<div class="box">請在「' + esc(C.APP_NAME) + '」的<b>' + esc(list.title) + '</b>分類中，找出下面這項商品，<b>加入購物車並結帳</b>：' +
        '<div class="goal"><div><b>' + esc(list.task) + '</b>' +
        '<small>列表中有多個品牌，請看完整份列表、比較後加入購物車，再到購物車結帳。</small></div></div></div>' +
        '<button class="primary" id="go" data-auto>開始</button></div>', 'phone');
      $('#go').onclick = function () {
        show('<div class="splash"><div class="logo">' + esc(C.APP_NAME) + '</div><div class="spin"></div></div>', 'phone');
        setTimeout(shop, C.SPLASH_MS);
      };

      function shop() {
        show(shopHTML(list, order, product), 'phone');
        var t0 = performance.now(), last = t0, done = false;
        var plist = $('#plist'), ads = [].slice.call(app.querySelectorAll('#shop .ad'));
        rec.plist_h = plist.clientHeight; rec.n_ads = ads.length;
        // 每 100 毫秒檢查一次：只要有任何一則廣告有一半以上的高度落在可視範圍內，就累計曝光時間。
        function visible() {
          var box = S.position === 'feed' ? plist.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
          return ads.some(function (ad) {
            var a = ad.getBoundingClientRect();
            var h = Math.min(a.bottom, box.bottom) - Math.max(a.top, box.top);
            return a.height > 0 && h >= a.height / 2;
          });
        }
        var timer = setInterval(function () {
          if (done || !document.body.contains(plist)) { clearInterval(timer); return; }
          var now = performance.now();
          if (!inCart && visible() && !document.hidden) { rec.ad_view_ms += Math.round(now - last); rec.ad_seen = 1; }
          last = now;
          if (plist.scrollTop > rec.scroll_max) rec.scroll_max = Math.round(plist.scrollTop);
        }, 100);
        if (AUTO) setTimeout(function () {
          var b = app.querySelector('[data-add="' + target.id + '"]');
          b.scrollIntoView({ block: 'center' });
          setTimeout(function () { b.click(); setTimeout(function () { $('.cartbtn').click(); setTimeout(function () { $('[data-checkout]').click(); }, 150); }, 150); }, 150);
        }, 350);
        var sel = null;
        var inCart = false;
        // 更新選取狀態：該列按鈕變成「移除」，右上角購物車顯示數量。
        function paint() {
          app.querySelectorAll('[data-add]').forEach(function (b) {
            var on = b.dataset.add === sel;
            b.textContent = on ? '移除' : '加入'; b.classList.toggle('rm', on);
          });
          $('.cartbtn').innerHTML = ic('cart') + (sel ? '<i>1</i>' : '');
        }
        // 購物車頁：蓋在列表之上（列表的捲動位置保留）。開啟期間廣告被遮住，不累計曝光時間。
        function cart(open) {
          var old = $('#cartpage'); if (old) old.remove();
          inCart = open; if (!open) return;
          toastEl.hidden = true;
          var it = sel && item(list, sel), el = document.createElement('div');
          el.id = 'cartpage'; el.className = 'cartpage';
          el.innerHTML = '<header class="topbar"><span class="iconbtn" data-cartback>' + ic('back') + '</span><div class="carttitle">購物車</div></header>' +
            (it ? '<div class="prow"><div class="thumb">' + pic(it) + '</div><div class="pinfo"><div class="pname">' + esc(it.brand) + ' ' + esc(it.name) + '</div>' +
                  '<div class="pspec">' + esc(it.spec) + '</div><div class="pprice">$' + it.price + '</div></div><button class="add" data-cartrm>移除</button></div>' +
                  '<div class="cartfoot"><div class="carttotal">合計 <b>$' + it.price + '</b></div>' +
                  '<button class="primary" data-checkout>結帳</button><button class="secondary" data-cartback>繼續選購</button></div>'
                : '<div class="cartempty">購物車是空的</div><div class="cartfoot"><button class="secondary" data-cartback>回到商品列表</button></div>');
          $('#shop').appendChild(el);
        }
        $('#shop').onclick = function (e) {
          var add = e.target.closest('[data-add]');
          if (done) return;
          if (e.target.closest('[data-cartback]')) { cart(false); return; }
          if (e.target.closest('[data-cartrm]')) { sel = null; rec.removes++; paint(); cart(false); toast('已移除，請重新選擇'); return; }
          if (e.target.closest('[data-fn="cart"]') || (e.target.closest('.tabbar button') && e.target.closest('.tabbar button').textContent.indexOf('購物車') >= 0)) {
            rec.cart_opens++; cart(true); return;
          }
          if (add) {
            if (sel === add.dataset.add) { sel = null; rec.removes++; paint(); }
            else if (sel) toast('購物車已有 1 項商品，要更換請先按「移除」');
            else {
              sel = add.dataset.add;
              if (!rec.first_pick) { rec.first_pick = sel; rec.first_pick_ms = Math.round(performance.now() - t0); }
              paint(); toast('已加入購物車，確定後請到購物車結帳', 2200);
            }
          } else if (e.target.closest('[data-checkout]')) {
            done = true; clearInterval(timer);
            rec.task_ms = Math.round(performance.now() - t0);
            rec.picked = sel; rec.correct = rec.picked === target.id ? 1 : 0;
            var got = item(list, rec.picked);
            var fb = type !== 'practice' ? '' : (rec.correct ? '<div class="timing">答對了，這就是符合條件且最便宜的商品。</div>' :
              '<div class="timing">正確答案是「' + esc(target.brand + ' ' + target.name) + '」（' + esc(target.spec) + '，$' + target.price + '）。正式任務不會顯示答案。</div>');
            show('<div class="paypage"><div class="paybody center-all"><div class="okmark">✓</div><div class="done">結帳完成</div>' +
              '<div class="goal plain"><div class="thumb">' + pic(got) + '</div><div><b>' + esc(got.brand) + ' ' + esc(got.name) + '</b>' +
              '<small>' + esc(got.spec) + '　$' + got.price + '</small></div></div>' + fb +
              (type === 'practice' ? '<button class="primary" id="cont" data-auto style="margin-top:18px">繼續</button>' : '') + '</div></div>', 'phone');
            // 練習回合停在答案頁，按「繼續」才往下；正式回合自動前進。
            if (type === 'practice') $('#cont').onclick = function () { resolve(rec); };
            else setTimeout(function () { resolve(rec); }, 1400);
          } else if (e.target.closest('[data-peek]')) {
            rec.peeks++; toast('任務：' + list.task, 3000);
          } else if (e.target.closest('.ad')) {
            rec.ad_clicks++; toast('測試版尚未開放此功能');
          } else if (e.target.closest('[data-fn]')) {
            rec.other_clicks++; toast('測試版尚未開放此功能');
          }
        };
      }
    });
  }

  // ---------- 資料整理與上傳 ----------
  var RATINGS = ['ad1', 'ad2', 'ad3', 'pi1', 'pi2', 'pi3', 'ci'];
  function buildData() {
    var a = S.ans, d = {};
    var picked = a.recog === '' ? [] : a.recog.filter(function (x) { return x !== 'none'; });
    d.pid = S.pid; d.started_at = S.startedAt; d.finished_at = new Date().toISOString();
    d.duration_s = Math.round((Date.parse(d.finished_at) - Date.parse(d.started_at)) / 1000);
    d.position = S.position; d.relevance = S.relevance; d.cond = S.position + '_' + S.relevance;
    d.debug = DEBUG ? 1 : 0;
    d.prior_starts = S.priorStarts;
    d.vw = window.innerWidth; d.vh = window.innerHeight; d.dpr = window.devicePixelRatio || 1;
    d.ua = navigator.userAgent;
    d.practice_task_ms = S.practice.task_ms; d.practice_correct = S.practice.correct;

    var hits = 0;
    S.targets.forEach(function (t, i) {
      var k = 'r' + (i + 1) + '_', r = S.rounds[i], p = t.product;
      var rec = picked.indexOf(p.id) >= 0 ? 1 : 0;
      hits += rec;
      d[k + 'product'] = p.id; d[k + 'ad_cat'] = p.cat; d[k + 'list'] = r.list;
      d[k + 'target'] = r.target; d[k + 'target_pos'] = r.target_pos;
      d[k + 'task_ms'] = r.task_ms; d[k + 'ad_view_ms'] = r.ad_view_ms; d[k + 'ad_seen'] = r.ad_seen;
      d[k + 'scroll_max'] = r.scroll_max; d[k + 'plist_h'] = r.plist_h; d[k + 'n_ads'] = r.n_ads; d[k + 'picked'] = r.picked; d[k + 'correct'] = r.correct; d[k + 'first_pick'] = r.first_pick; d[k + 'first_pick_ms'] = r.first_pick_ms; d[k + 'removes'] = r.removes; d[k + 'cart_opens'] = r.cart_opens; d[k + 'peeks'] = r.peeks;
      d[k + 'ad_clicks'] = r.ad_clicks; d[k + 'other_clicks'] = r.other_clicks;
      d[k + 'recog'] = rec;
      d[k + 'price_correct'] = rec ? (String(a['price_' + p.id]) === String(p.price) ? 1 : 0) : '';
      RATINGS.forEach(function (x) { d[k + x] = a[x + '_' + p.id]; });
      d[k + 'relcheck'] = a['relcheck_' + p.id];
    });
    var fa = 0;
    S.foils.forEach(function (f, i) {
      var k = 'f' + (i + 1) + '_', p = f.product, rec = picked.indexOf(p.id) >= 0 ? 1 : 0;
      fa += rec;
      d[k + 'product'] = p.id; d[k + 'ad_cat'] = p.cat; d[k + 'recog'] = rec;
    });
    d.recog_selected = picked.join(',');
    d.hits = hits; d.false_alarms = fa; d.recog_score = hits - fa;
    d.n_correct = S.rounds.reduce(function (n, r) { return n + r.correct; }, 0);
    d.low_accuracy = d.n_correct === 0 ? 1 : 0;   // 排除標準：2 回合都答錯

    ['umux_1', 'umux_2', 'sus_7', 'sus_9', 'saw_ads', 'recall_text',
     'att_1', 'att_2', 'att_3', 'av_1', 'av_2', 'av_3',
     'in_1', 'in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'attn_check',
     'pos_check', 'pc_1', 'pc_2',
     'age', 'gender', 'shop_freq', 'probe_text', 'expected_test'].forEach(function (k) { d[k] = a[k]; });
    d.attn_pass = a.attn_check === '2' ? 1 : 0;
    d.pos_check_correct = a.pos_check === S.position ? 1 : 0;
    d.raw_json = JSON.stringify({ rounds: S.rounds, practice: S.practice, ans: a });
    return d;
  }

  // 回傳 'ok' | 'unconfirmed' | 'fail' | 'test'
  function send(payload) {
    if (!C.ENDPOINT) return Promise.resolve('test');
    var opt = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) };
    return fetch(C.ENDPOINT, opt).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok) return 'ok';
      throw new Error('server');
    }).catch(function () {
      // 無法讀取回應時改用 no-cors 再送一次；後端以 pid 去除重複
      opt.mode = 'no-cors';
      return fetch(C.ENDPOINT, opt).then(function () { return 'unconfirmed'; }, function () { return 'fail'; });
    });
  }

  // ---------- 主流程 ----------
  function isMobile() {
    return window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, screen.width) <= 820;
  }
  function byId(id) { return C.PRODUCTS.filter(function (x) { return x.id === id; })[0]; }

  async function main() {
    if (!DEBUG && !isMobile()) {
      show('<h1>請使用手機開啟</h1><p>本測試模擬手機 app 的操作，需要以手機瀏覽器進行。請用手機開啟此頁面的網址，謝謝。</p>');
      return;
    }
    if (!DEBUG && store('hci_done3')) {
      show('<h1>你已經完成本測試</h1><p>每人只需參與一次，感謝你的協助。</p>');
      return;
    }
    // 停用上一頁
    history.pushState(null, '', location.href);
    window.addEventListener('popstate', function () { history.pushState(null, '', location.href); });

    assign();
    // 版面預覽：?debug=1&preview=1&pos=fixed|feed&prod=p9…q4、s1…s4&list=g1|g2|t1|t2；preview=task 顯示任務卡
    if (DEBUG && qs.get('preview')) {
      var pl = C.LISTS.filter(function (l) { return l.id === qs.get('list'); })[0] || C.LISTS[0];
      var pp = byId(qs.get('prod')) || C.PRODUCTS[0];
      if (qs.get('preview') === 'task') { runRound('第 1 / ' + S.targets.length + ' 回合', pl, pp, 'rel'); return; }
      runRound('預覽', pl, pp, 'rel'); $('#go').click();
      // &scroll=像素：預覽時先把列表捲到指定位置
      if (qs.get('scroll')) setTimeout(function () { $('#plist').scrollTop = +qs.get('scroll'); }, C.SPLASH_MS + 200);
      return;
    }
    if (DEBUG) {
      var b = document.createElement('div'); b.className = 'badge';
      b.textContent = 'debug · ' + S.position + ' · ' + S.relevance + (C.ENDPOINT ? '' : ' · 未上傳');
      document.body.appendChild(b);
    }

    // 1. 知情同意
    await info('<h1>購物 App 易用性測試</h1>' +
      '<p>你好，我們是修習研究方法課程的學生，正在進行一項關於購物 app 介面易用性的研究。</p>' +
      '<p>你將操作一個測試版的購物 app 完成幾次找商品的任務，並回答一些問題，全程約 5 分鐘。</p>' +
      lotteryHTML() +
      '<p><b>資料上傳說明：</b>你的操作紀錄與作答內容（包含最後的年齡層、性別等基本資料）會上傳並儲存，供本課程的研究分析使用。作答內容完全匿名，不會蒐集姓名、帳號或其他可辨識個人身分的資料，結果僅用於課程報告。' +
      (hasLottery() ? '若你選擇留下 Email 參加抽獎，信箱會與作答內容分開儲存。' : '') + '</p>' +
      '<p>你可以隨時關閉頁面退出，中途退出的資料不會被使用，也不會有任何影響。</p>' +
      '<p class="note">請在安靜、不被打擾的環境下一次完成，過程中請勿重新整理頁面。</p>', '我同意參與並上傳作答資料，開始');
    S.priorStarts = parseInt(store('hci_starts3') || '0', 10);
    store('hci_starts3', String(S.priorStarts + 1));
    send({ event: 'start', pid: S.pid, position: S.position + '_' + S.relevance });

    // 2. 說明與練習
    await info('<h2>操作說明</h2>' +
      '<p>我們正在測試購物 app「' + esc(C.APP_NAME) + '」的商品列表介面，想了解使用者在裡面<b>挑選商品的過程與感受</b>。</p>' +
      '<p>你會完成 1 次練習與 ' + S.targets.length + ' 次正式任務。每次會先給你一個條件（例如「容量至少 900 ml、價格最低的鮮乳」），請在商品列表中<b>比較各項商品</b>，找出符合條件的那一項，按下「加入」放進購物車，再到購物車結帳。</p>' +
      '<p>按「加入」後，如果想換，可以按同一項商品的「<b>移除</b>」再選別的。確定後請點右上角的<b>購物車</b>，按「<b>結帳</b>」送出，結帳後就不能更改。不需要趕時間。</p>' +
      '<p>這是測試版，<b>只開放商品列表</b>：請直接上下滑動列表來找商品。搜尋、篩選等其他功能尚未開放，點了不會有作用。</p>' +
      '<p>如果途中忘記條件，可以按列表上方的「<b>查看任務</b>」。</p>' +
      '<p>先進行 1 次練習，練習結束時會告訴你正確答案。</p>', '開始練習');
    // 練習回合不放廣告：兩組的練習畫面完全相同，廣告只在正式回合出現。
    S.practice = await runRound('練習回合', C.PRACTICE_LIST, null, 'practice');

    // 3. 正式回合（之後才進入問卷，回合之間不插入任何題目）
    await info('<h2>練習結束</h2><p>接下來是正式的 ' + S.targets.length + ' 次任務。正式任務不會顯示答案，請仔細比較後再選。</p>', '開始正式回合');
    for (var i = 0; i < S.targets.length; i++) {
      var t = S.targets[i];
      S.rounds.push(await runRound('第 ' + (i + 1) + ' / ' + S.targets.length + ' 回合', t.list, t.product, t.type));
    }

    // 4. 對 app 的評價（UMUX-LITE 與 SUS 第 7、9 題）
    Object.assign(S.ans, await form('<h2>使用感受</h2><p class="note">請依你剛才的操作經驗作答。</p>' +
      likert('umux_1', '我可以用這個商品列表很快找到符合條件的商品。') +
      likert('umux_2', '這個 app 很容易使用。') +
      likert('sus_7', '我想大多數人都能很快學會使用這個 app。') +
      likert('sus_9', '使用這個 app 時我覺得很有信心。')));

    // 5. 自由回憶
    Object.assign(S.ans, await form('<h2>關於剛才的畫面</h2>' +
      choice('saw_ads', '剛才操作 app 時，畫面上有沒有出現廣告？', [['yes', '有'], ['no', '沒有'], ['unsure', '不確定']]) +
      textarea('recall_text', '請盡量寫下你記得的任何廣告內容（品牌、商品、價格等）。不記得可以留空。', true)));

    // 6. 再認
    var options = shuffle(C.PRODUCTS).map(function (p) { return [p.id, p.brand + ' ' + p.name]; });
    options.push(['none', '以上我都沒有印象']);
    Object.assign(S.ans, await form('<h2>廣告商品辨認</h2>' +
      choice('recog', '以下哪些商品的<b>廣告</b>曾出現在剛才的 app 畫面中？（可複選）<br><span class="note">指的是標有「廣告」的橫幅，不是列表中的一般商品。</span>', options, true), function () {
      $('.q').addEventListener('change', function (e) {
        var none = e.target.value === 'none';
        if (!e.target.checked) return;
        this.querySelectorAll('input').forEach(function (x) { if ((x.value === 'none') !== none) x.checked = false; });
      });
    }));

    // 7. 細節再認（僅針對勾選的商品）
    var picked = S.ans.recog.filter(function (x) { return x !== 'none'; });
    if (picked.length) {
      var html = '<h2>廣告內容</h2><p class="note">針對你剛才勾選的商品，請回答它的廣告內容。</p>';
      picked.forEach(function (id) {
        var p = byId(id);
        var prices = shuffle([p.price - 20, p.price, p.price + 20]).map(function (v) { return [String(v), '$' + v]; });
        prices.push(['dk', '不記得']);
        html += '<div class="block"><h2>' + esc(p.brand + ' ' + p.name) + '</h2>' +
          choice('price_' + id, '這則廣告標示的價格是？', prices) + '</div>';
      });
      Object.assign(S.ans, await form(html));
    }

    // 8a. 對廣告的注意（Laczniak et al., 1989）與廣告迴避（Cho & Cheon, 2004，認知迴避）
    Object.assign(S.ans, await form('<h2>對畫面上廣告的注意</h2><p class="note">請回想剛才挑選商品時的情形作答。</p>' +
      likert('att_1', '找商品時，你對畫面上的廣告投入了多少注意？', '完全沒有', '非常多') +
      likert('att_2', '找商品時，你有多專注在畫面上的廣告？', '完全沒有', '非常多') +
      likert('att_3', '找商品時，你有多留意到畫面上的廣告？', '完全沒有', '非常多') +
      likert('av_1', '找商品時，我刻意忽略畫面上的廣告。') +
      likert('av_2', '找商品時，我刻意不把視線放在廣告上。') +
      likert('av_3', '找商品時，我刻意不去注意廣告。')));

    // 8b. 廣告干擾感（Li, Edwards & Lee, 2002），含注意力檢查
    Object.assign(S.ans, await form('<h2>對畫面上廣告的感受</h2><p><b>當畫面上出現廣告時，我覺得它是……</b></p>' +
      likert('in_1', '令人分心的') +
      likert('in_2', '令人心煩的') +
      likert('in_3', '讓我不得不看到的') +
      likert('in_4', '拖慢我找商品速度的') +
      likert('in_5', '打斷我瀏覽商品的') +
      likert('attn_check', '為確認你有仔細閱讀題目，本題請選擇「2」。') +
      likert('in_6', '多餘的') +
      likert('in_7', '與畫面格格不入的')));

    // 9. 廣告評價：只評曝光過的廣告（未曝光的不評），廣告態度（MacKenzie & Lutz, 1989）、
    //    購買意願（改編自 Spears & Singh, 2004，取 3 題）與點擊意願
    var order = shuffle(S.targets);
    for (var k = 0; k < order.length; k++) {
      var p = order[k].product;
      Object.assign(S.ans, await form('<h2>廣告評價（' + (k + 1) + ' / ' + order.length + '）</h2>' +
        '<p class="note">你剛才在「' + esc(order[k].list.title) + '」分類中找「' + esc(order[k].list.task) + '」時，畫面上出現過這則廣告。請看完後作答。</p>' +
        '<div style="margin:0 -20px 8px">' + adHTML(p) + '</div>' +
        '<p class="qt">我對這則廣告的整體感覺是：</p>' +
        likert('ad1_' + p.id, '', '不好的', '好的') +
        likert('ad2_' + p.id, '', '令人不愉快的', '令人愉快的') +
        likert('ad3_' + p.id, '', '不喜歡的', '喜歡的') +
        '<p class="qt">你在「' + esc(order[k].list.title) + '」分類選購商品的時候，看到了這則廣告。對於廣告中的這項商品：</p>' +
        likert('pi1_' + p.id, '', '完全不打算購買', '非常打算購買') +
        likert('pi2_' + p.id, '', '購買興趣非常低', '購買興趣非常高') +
        likert('pi3_' + p.id, '', '大概不會買', '大概會買') +
        likert('ci_' + p.id, '剛才在找指定商品時，如果時間允許，我會想點進這則廣告看看。')));
    }

    // 9b. 操弄檢核（相關性）：曝光過的廣告與當時任務的相關性。放在所有廣告評價之後，避免洩漏哪些廣告曾經出現。
    var rc = '<h2>廣告與任務的關係</h2><p class="note">以下 ' + S.targets.length + ' 則廣告曾出現在剛才的任務中。</p>';
    S.targets.forEach(function (t) {
      rc += '<div class="block"><div style="margin:0 -20px 8px">' + adHTML(t.product) + '</div>' +
        '<p>這則廣告出現時，你正在「' + esc(t.list.title) + '」分類中找「' + esc(t.list.task) + '」。</p>' +
        likert('relcheck_' + t.product.id, '這則廣告的商品，與我當時要找的商品屬於同一個商品分類（例如同為飲料、同為零食，或同為 3C 配件）。') + '</div>';
    });
    Object.assign(S.ans, await form(rc));

    // 9c. 操弄檢核（位置）：一題選擇題加兩題量表。必須排在所有記憶測驗之後。
    Object.assign(S.ans, await form('<h2>廣告出現的方式</h2><p class="note">請回想剛才操作 app 時，畫面上廣告出現的方式。</p>' +
      choice('pos_check', '剛才 app 畫面上的廣告，是以哪一種方式出現的？',
        [['fixed', '固定在畫面下方，滑動商品列表時不會跟著移動'], ['feed', '夾在商品與商品之間，會隨著商品列表一起滑動'], ['dk', '沒有注意到／不記得']]) +
      likert('pc_1', '滑動商品列表時，廣告一直停留在畫面上的同一個位置。') +
      likert('pc_2', '廣告夾在商品與商品之間，隨著商品列表一起滑動。')));

    // 10. 探測題
    Object.assign(S.ans, await form('<h2>關於這個研究</h2>' +
      textarea('probe_text', '你覺得這個研究主要想了解什麼？') +
      choice('expected_test', '在被問到「畫面上有沒有出現廣告」之前，你是否已經預期之後會被問到廣告的內容？',
        [['yes', '是'], ['no', '否'], ['unsure', '不確定']])));

    // 11. 背景資料（放在最後）
    Object.assign(S.ans, await form('<h2>基本資料</h2>' +
      choice('age', '你的年齡', [['18-19', '18–19 歲'], ['20-24', '20–24 歲'], ['25-29', '25–29 歲'], ['30-39', '30–39 歲'], ['40-49', '40–49 歲'], ['50+', '50 歲以上'], ['na', '不願透露']]) +
      choice('gender', '你的性別', [['f', '女'], ['m', '男'], ['o', '其他'], ['na', '不願透露']]) +
      choice('shop_freq', '你平常使用購物或外送 app（如蝦皮、momo、Uber Eats 等）的頻率？',
        [['5', '幾乎每天'], ['4', '每週數次'], ['3', '每月數次'], ['2', '很少使用'], ['1', '從未使用']])));

    // 12. 事後說明與上傳
    var data = buildData();
    store('hci_backup', JSON.stringify(data));
    store('hci_done3', '1');
    debrief(data);
  }

  function hasLottery() { return !!(C.LOTTERY && C.LOTTERY.prizes && C.LOTTERY.prizes.length); }
  function lotteryHTML() {
    if (!hasLottery()) return '';
    return '<div class="lottery"><b>🎁 完成問卷可參加抽獎</b>' +
      C.LOTTERY.prizes.map(function (x) { return '<div>' + esc(x) + '</div>'; }).join('') +
      '<p>問卷最後可自由選擇是否留下 Email 參加抽獎；信箱只用於聯繫中獎者，不會與作答內容一起分析。</p></div>';
  }

  function debrief(data) {
    show('<h1>感謝你的參與</h1>' +
      '<p>畫面中的 app、品牌與商品皆為虛構。你的作答資料完全匿名，僅用於課程報告。</p>' +
      '<p class="note">若有任何疑問，請聯絡：' + esc(C.CONTACT) + '</p>' +
      '<p id="status" class="note">資料上傳中，請稍候，先不要關閉此頁面…</p>' +
      '<button class="secondary" id="retry" hidden>重新上傳</button>' +
      (hasLottery() ? '<div class="lottery" id="lot" hidden><b>🎁 參加抽獎（自由選擇）</b>' +
        '<p>想參加抽獎的話，請留下 Email。信箱只用於聯繫中獎者，與作答內容分開儲存，不會一起分析。</p>' +
        '<input type="email" id="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="name@example.com">' +
        '<button class="secondary" id="lotsend">送出 Email</button><p class="note" id="lotmsg" hidden></p></div>' : '') +
      '<button class="secondary" id="withdraw" hidden>撤回我的資料</button>' +
      (C.ENDPOINT ? '' : '<pre class="debug" id="dump">' + esc(JSON.stringify(data, null, 1)) + '</pre>'));
    var status = $('#status'), retry = $('#retry'), withdrawn = false;
    function upload() {
      retry.hidden = true; status.textContent = '資料上傳中，請稍候，先不要關閉此頁面…';
      send({ event: 'complete', pid: data.pid, data: data }).then(function (r) {
        if (withdrawn) return;
        if (r === 'fail') { status.textContent = '資料上傳失敗，請確認網路連線後按「重新上傳」。'; retry.hidden = false; }
        else if (r === 'test') status.textContent = '測試模式：尚未設定上傳網址，資料未上傳（內容顯示於下方）。';
        else status.textContent = '資料已送出，可以關閉此頁面。';
        status.dataset.result = r;
        $('#withdraw').hidden = false;
        if (r !== 'fail' && $('#lot') && !lotDone) $('#lot').hidden = false;
      });
    }
    // 抽獎 Email：另外送出，不帶受試者編號，後端寫在獨立的「lottery」工作表。
    var lotDone = false;
    if ($('#lot')) $('#lotsend').onclick = function () {
      var v = $('#email').value.trim(), msg = $('#lotmsg');
      msg.hidden = false;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { msg.textContent = '請輸入正確的 Email。'; return; }
      $('#lotsend').disabled = true; msg.textContent = '送出中…';
      send({ event: 'lottery', email: v }).then(function (r) {
        if (r === 'fail') { msg.textContent = '送出失敗，請確認網路連線後再試一次。'; $('#lotsend').disabled = false; return; }
        lotDone = true;
        $('#email').disabled = true;
        msg.textContent = r === 'test' ? '測試模式：Email 未上傳。' : '已收到，中獎的話我們會寫信通知你。';
      });
    };
    retry.onclick = upload;
    $('#withdraw').onclick = function () {
      withdrawn = true;
      send({ event: 'withdraw', pid: data.pid, position: data.position });
      try { localStorage.removeItem('hci_backup'); } catch (e) {}
      show('<h1>已撤回</h1><p>我們會刪除你的資料，仍然感謝你撥空參與。</p>' +
        (lotDone ? '<p class="note">抽獎用的 Email 與作答資料分開儲存；若也想刪除，請來信：' + esc(C.CONTACT) + '</p>' : ''));
    };
    upload();
  }

  main();
})();
