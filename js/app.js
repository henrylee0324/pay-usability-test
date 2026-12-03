(function () {
  'use strict';

  var C = window.CONFIG;
  var qs = new URLSearchParams(location.search);
  var DEBUG = qs.get('debug') === '1';
  var AUTO = DEBUG && qs.get('autopilot') === '1';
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
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch (e) { return null; }
  }
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 1200);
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
      var boxes = [].slice.call(app.querySelectorAll('input[type=checkbox]'));
      if (boxes.length && !boxes.some(function (b) { return b.checked; })) {
        boxes.forEach(function (b) { if (b.value !== 'none') b.checked = Math.random() < 0.5; });
        if (!boxes.some(function (b) { return b.checked; })) boxes[0].checked = true;
      }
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
  function choice(name, text, opts, multi) {
    var o = opts.map(function (p) {
      return '<label class="opt"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="' + name +
        '" value="' + esc(p[0]) + '"><span>' + esc(p[1]) + '</span></label>';
    }).join('');
    return '<div class="q" data-name="' + name + '" data-type="' + (multi ? 'check' : 'radio') + '">' +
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
        if (!v.length) v = '';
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
      $('#next').onclick = function () {
        var v = collect();
        if (v) resolve(v); else $('.err').hidden = false;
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

  function assign() {
    var forced = DEBUG && qs.get('pos');
    S.position = (forced === 'near' || forced === 'far') ? forced : (Math.random() < 0.5 ? 'near' : 'far');
    // 相關性（rel 與超市結帳相關／irr 無關）：每類 4 個商品，隨機 2 個為目標、2 個為再認干擾項。
    var pool = {
      rel: shuffle(C.PRODUCTS.filter(function (p) { return p.rel; })),
      irr: shuffle(C.PRODUCTS.filter(function (p) { return !p.rel; }))
    };
    // 相關性 × 密碼流程完全交叉：4 回合各對應一個細格，順序隨機。密碼流程是掩護用的干擾變項。
    var cells = shuffle([['rel', 'entry'], ['rel', 'pay'], ['irr', 'entry'], ['irr', 'pay']]);
    S.targets = cells.map(function (c) { return { product: pool[c[0]].pop(), type: c[0], flow: c[1] }; });
    S.foils = shuffle(pool.rel.concat(pool.irr)).map(function (p) { return { product: p, type: p.rel ? 'rel' : 'irr' }; });
    S.wallet = { balance: 2450, points: 1280, txs: TXS.slice() };
  }

  // ---------- 虛構 app ----------
  var BARCODE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 5h2v14H2zM6 5h1v14H6zM9 5h3v14H9zM14 5h1v14h-1zM17 5h2v14h-2zM21 5h1v14h-1z"/></svg>';
  var ICONS = {
    topup: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    transfer: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    ticket: '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 7v10"/>',
    invoice: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    more: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.01"/>'
  };
  function ic(name) {
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  }
  var FNS = [['topup', '儲值'], ['transfer', '轉帳'], ['receipt', '交易紀錄'], ['ticket', '優惠券'],
             ['invoice', '電子發票'], ['star', '集點卡'], ['bulb', '生活繳費'], ['more', '更多']];
  var TABS = [['home', '首頁'], ['list', '交易'], ['user', '會員'], ['gear', '設定']];
  var TXS = [['好鄰超市 中山店', '11/30 18:42', '−$216'], ['錢包儲值', '11/28 09:15', '+$1,000'],
             ['好鄰超市 南京店', '11/25 20:03', '−$89'], ['好鄰超市 中山店', '11/21 12:30', '−$374'],
             ['好鄰超市 民生店', '11/18 19:11', '−$152'], ['錢包儲值', '11/15 08:50', '+$500']];

  function adHTML(p) {
    var pic = p.img ? '<img src="' + esc(p.img) + '" alt="">' : p.icon;
    return '<div class="ad" id="ad"><div class="ad-icon">' + pic + '</div><div>' +
      '<div class="ad-title">' + esc(p.brand) + ' ' + esc(p.name) + '</div>' +
      '<div class="ad-copy">特價 $' + p.price + '</div></div>' +
      '<div class="dots"><i class="on"></i><i></i><i></i></div></div>';
  }
  function homeHTML(p) {
    var ad = adHTML(p);
    return '<div class="home" id="home">' +
      '<header class="topbar"><div><div class="brand">' + esc(C.APP_NAME) + '</div><div class="hello">歡迎回來，王小明</div></div>' +
      '<div class="tools"><button class="iconbtn" data-fn="通知" aria-label="通知">' + ic('bell') + '</button>' +
      '<button class="paybtn loading" id="payBtn"><span class="spin"></span>' + BARCODE + '<span>付款碼</span></button></div></header>' +
      (S.position === 'near' ? ad : '') +
      '<section class="card" data-fn="card"><div class="card-top"><div><small>錢包餘額 ' + ic('eye') + '</small><b>' + money(S.wallet.balance) + '</b></div>' +
      '<button class="topup" data-fn="儲值">＋ 儲值</button></div>' +
      '<div class="card-sub"><span>會員點數 <b>' + money(S.wallet.points).slice(1) + '</b> 點</span><span>電子發票 <b>12</b> 張</span></div></section>' +
      '<section class="grid">' + FNS.map(function (f) {
        return '<button class="fn" data-fn="' + f[1] + '"><i>' + ic(f[0]) + '</i>' + f[1] + '</button>';
      }).join('') + '</section>' +
      '<section class="recent"><div class="recent-h"><b>最近交易</b><span data-fn="查看全部">查看全部 ›</span></div>' + S.wallet.txs.map(function (t) {
        return '<div class="tx" data-fn="tx"><i>' + ic(t[2].charAt(0) === '+' ? 'topup' : 'receipt') + '</i><div><b>' + t[0] + '</b><small>' + t[1] + '</small></div><span>' + t[2] + '</span></div>';
      }).join('') + '</section>' +
      (S.position === 'far' ? ad : '') +
      '<nav class="tabbar">' + TABS.map(function (t, i) {
        return '<button' + (i ? '' : ' class="on"') + ' data-fn="tab">' + ic(t[0]) + t[1] + '</button>';
      }).join('') + '</nav></div>';
  }
  // 外觀用的假 QR code，不含任何資訊
  function qrSVG() {
    var n = 21, s = '', i, j, a, b, on;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i < 7 && j < 7) || (i < 7 && j >= n - 7) || (i >= n - 7 && j < 7)) {
        a = i < 7 ? i : i - (n - 7); b = j < 7 ? j : j - (n - 7);
        on = a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4);
      } else if ((i < 8 && j < 8) || (i < 8 && j >= n - 8) || (i >= n - 8 && j < 8)) on = false;
      else on = Math.random() < 0.5;
      if (on) s += '<rect x="' + j + '" y="' + i + '" width="1" height="1"/>';
    }
    return '<svg class="qr" viewBox="0 0 21 21" shape-rendering="crispEdges">' + s + '</svg>';
  }

  function money(n) { return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  // 支付密碼頁（全螢幕，不疊在首頁上）。受試者須憑記憶輸入開頭告知的密碼，畫面上不提示。
  // 輸入錯誤會清空重來；連錯 3 次後才顯示提示，避免受試者卡住而中途退出。
  // 通過後顯示置中的「驗證成功」，把視線從螢幕下方的鍵盤拉回中央。
  function pinScreen(next, title) {
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
    var val = '', t0 = performance.now(), finished = false, errors = 0;
    show('<div class="paypage"><header class="topbar"><div class="brand">' + esc(C.APP_NAME) + '</div></header>' +
      '<div class="pinbody"><div class="pin-title">' + (title || '請輸入支付密碼') + '</div>' +
      '<div class="pin-dots" id="dots"><i></i><i></i><i></i><i></i></div>' +
      '<div class="pin-msg" id="pinmsg"></div></div>' +
      '<div class="keypad" id="keypad">' + keys.map(function (k) {
        return k === '' ? '<span></span>' : '<button data-k="' + k + '">' + (k === 'del' ? '⌫' : k) + '</button>';
      }).join('') + '</div></div>', 'phone');
    function dots() {
      [].forEach.call($('#dots').children, function (d, i) { d.className = i < val.length ? 'on' : ''; });
    }
    function check() {
      if (finished) return;
      if (val !== C.PIN) {
        errors++; val = ''; dots();
        $('#pinmsg').textContent = errors >= 3 ? '密碼錯誤。提示：密碼是 ' + C.PIN.split('').join(' ') : '密碼錯誤，請再輸入一次';
        return;
      }
      finished = true;
      var info = { pin_ms: Math.round(performance.now() - t0), pin_errors: errors };
      show('<div class="paypage"><div class="paybody center-all"><div class="okmark">✓</div><div class="done">驗證成功</div></div></div>', 'phone');
      setTimeout(function () { next(info); }, 500);
    }
    $('#keypad').onclick = function (e) {
      var b = e.target.closest('button');
      if (!b || finished || val.length >= 4) return;
      if (b.dataset.k === 'del') val = val.slice(0, -1); else val += b.dataset.k;
      dots();
      if (val.length === 4) setTimeout(check, 150);
    };
    if (AUTO) setTimeout(function () { val = C.PIN; check(); }, 120);
  }

  // 一個回合：情境卡 → 啟動畫面 →（進入時輸入密碼）→ 首頁（含廣告）→（點付款碼後輸入密碼）→ 付款碼頁 → 付款成功
  // flow：'none' 不需密碼、'entry' 進入 app 時輸入、'pay' 點付款碼後輸入
  function runRound(label, scenario, product, type, flow) {
    var rec = { product: product.id, type: type, flow: flow, scenario: scenario.amount,
                early_taps: 0, ad_clicks: 0, other_clicks: 0, pin_ms: '', pin_errors: '' };
    function savePin(p) { rec.pin_ms = p.pin_ms; rec.pin_errors = p.pin_errors; }
    return new Promise(function (resolve) {
      var tStart;
      // 自助結帳：逐一點選商品完成掃描，全部掃完才能前往付款。用來建立「正在超市購物」的情境。
      var tScan = performance.now(), scanned = 0, sum = 0;
      show('<div class="scenario"><div class="round">' + label + '</div>' +
        '<div class="co"><div class="co-head">好鄰超市 中山店・自助結帳</div>' +
        '<p class="co-tip">你正在超市結帳，請逐一點選商品完成掃描。</p>' +
        scenario.list.map(function (it, i) {
          return '<button class="co-row" data-i="' + i + '"><span class="co-ic">' + it[0] + '</span>' +
            '<span class="co-name">' + esc(it[1]) + '</span><span class="co-price">點選掃描</span></button>';
        }).join('') +
        '<div class="co-total"><span>合計</span><b id="coTotal">$0</b></div></div>' +
        '<div id="coGo" hidden><div class="box">商品掃描完成。請打開「' + esc(C.APP_NAME) + '」的<b>付款碼</b>，支付 <b>$' + scenario.amount + '</b>。</div>' +
        '<p class="note" style="margin-top:10px">按下後開始計時，請盡快完成。</p>' +
        '<button class="primary" id="go">前往付款</button></div></div>', 'phone');
      app.querySelectorAll('.co-row').forEach(function (row) {
        row.onclick = function () {
          if (row.classList.contains('done')) return;
          var it = scenario.list[+row.dataset.i];
          row.classList.add('done');
          row.querySelector('.co-price').textContent = '$' + it[2];
          sum += it[2]; scanned++;
          $('#coTotal').textContent = '$' + sum;
          if (scanned === scenario.list.length) {
            rec.scan_ms = Math.round(performance.now() - tScan);
            $('#coGo').hidden = false; $('#go').setAttribute('data-auto', '');
            $('#go').scrollIntoView({ block: 'end' });
          }
        };
        if (AUTO) setTimeout(function () { row.click(); }, 60);
      });
      $('#go').onclick = function () {
        tStart = performance.now();
        show('<div class="splash"><div class="logo">' + esc(C.APP_NAME) + '</div><div class="spin"></div></div>', 'phone');
        setTimeout(function () {
          if (flow === 'entry') pinScreen(function (p) { savePin(p); home(); }); else home();
        }, C.SPLASH_MS);
      };

      function home() {
        show(homeHTML(product), 'phone');
        var t0 = performance.now(), ready = false, btn = $('#payBtn');
        var r = $('#ad').getBoundingClientRect();
        rec.ad_in_view = (r.top >= 0 && r.bottom <= window.innerHeight) ? 1 : 0;
        setTimeout(function () {
          ready = true; btn.classList.remove('loading'); btn.setAttribute('data-auto', '');
        }, C.BUTTON_DELAY_MS);
        $('#home').onclick = function (e) {
          if (e.target.closest('#payBtn')) {
            if (!ready) { rec.early_taps++; return; }
            rec.rt_ms = Math.round(performance.now() - t0);
            if (flow === 'pay') pinScreen(function (p) { savePin(p); pay(); }); else pay();
          } else if (e.target.closest('.ad')) {
            rec.ad_clicks++; toast('測試版尚未開放此功能');
          } else if (e.target.closest('[data-fn]')) {
            rec.other_clicks++; toast('測試版尚未開放此功能');
          }
        };
      }
      function pay() {
        show('<div class="paypage"><header class="topbar"><div class="tools"><span class="iconbtn">' + ic('back') + '</span><div class="brand">付款碼</div></div></header>' +
          '<div class="paybody"><div class="method">' + ic('wallet') + '<span>付款方式</span><b>錢包餘額 ' + money(S.wallet.balance) + '</b></div>' +
          '<div class="paycard"><div class="note">好鄰超市 中山店・' + scenario.list.length + ' 件商品・應付金額</div><div class="amount">$' + scenario.amount + '</div>' +
          '<div class="barcode"></div><div class="codenum">2850 1934 7716 0425</div>' + qrSVG() +
          '<div class="note">付款碼將於 <span id="cd">60</span> 秒後更新</div></div>' +
          '<button class="primary" id="confirm" data-auto>確認付款</button></div></div>', 'phone');
        var t1 = performance.now(), left = 60;
        var tick = setInterval(function () {
          var el = $('#cd');
          if (!el) { clearInterval(tick); return; }
          left = left > 1 ? left - 1 : 60; el.textContent = left;
        }, 1000);
        $('#confirm').onclick = function () {
          clearInterval(tick);
          rec.pay_rt_ms = Math.round(performance.now() - t1);
          rec.total_ms = Math.round(performance.now() - tStart);
          // 更新錢包：下一回合的首頁會顯示新的餘額與這筆交易
          var pts = Math.max(1, Math.floor(scenario.amount / 100));
          S.wallet.balance -= scenario.amount; S.wallet.points += pts;
          S.wallet.txs.unshift(['好鄰超市 中山店', '剛剛', '−$' + scenario.amount]);
          show('<div class="paypage"><div class="paybody center-all"><div class="okmark">✓</div><div class="done">付款成功</div>' +
            '<div class="amount">$' + scenario.amount + '</div>' +
            '<div class="note">好鄰超市 中山店　獲得會員點數 ' + pts + ' 點</div>' +
            '<div class="receipt">' + scenario.list.map(function (it) {
              return '<div><span>' + it[0] + ' ' + esc(it[1]) + '</span><span>$' + it[2] + '</span></div>';
            }).join('') + '</div>' +
            '<div class="timing">本次結帳用時 <b>' + (rec.total_ms / 1000).toFixed(1) + '</b> 秒</div></div></div>', 'phone');
          setTimeout(function () { resolve(rec); }, 1800);
        };
      }
    });
  }

  // 每回合結束後的簡短評分：拉開回合之間的間隔，並配合「比較密碼驗證時機」的掩護說詞。題目不可提到廣告。
  function rateRound(rec) {
    return form('<h2>這次結帳的感受</h2>' +
      likert('smooth', '這次結帳的過程很順暢。') +
      (rec.flow === 'none' ? '' : likert('pin_ok', '這次輸入密碼的時機很合適。'))).then(function (v) {
      rec.smooth = v.smooth; rec.pin_ok = v.pin_ok || '';
      return rec;
    });
  }

  // ---------- 資料整理與上傳 ----------
  var RATINGS = ['ad1', 'ad2', 'ad3', 'relcheck'];
  function buildData() {
    var a = S.ans, d = {};
    var picked = a.recog === '' ? [] : a.recog.filter(function (x) { return x !== 'none'; });
    d.pid = S.pid; d.started_at = S.startedAt; d.finished_at = new Date().toISOString();
    d.duration_s = Math.round((Date.parse(d.finished_at) - Date.parse(d.started_at)) / 1000);
    d.position = S.position;
    d.debug = DEBUG ? 1 : 0;
    d.prior_starts = S.priorStarts;
    d.vw = window.innerWidth; d.vh = window.innerHeight; d.dpr = window.devicePixelRatio || 1;
    d.ua = navigator.userAgent;
    d.button_delay_ms = C.BUTTON_DELAY_MS;
    d.practice_rt_ms = S.practice.rt_ms;
    d.pin_setup_errors = S.pinSetupErrors;

    var hits = 0, hitsRel = 0, hitsIrr = 0;
    S.targets.forEach(function (t, i) {
      var k = 'r' + (i + 1) + '_', r = S.rounds[i], p = t.product;
      var rec = picked.indexOf(p.id) >= 0 ? 1 : 0;
      hits += rec; if (t.type === 'rel') hitsRel += rec; else hitsIrr += rec;
      d[k + 'product'] = p.id; d[k + 'relevance'] = t.type; d[k + 'amount'] = r.scenario;
      d[k + 'rt_ms'] = r.rt_ms; d[k + 'pay_rt_ms'] = r.pay_rt_ms;
      d[k + 'early_taps'] = r.early_taps; d[k + 'ad_clicks'] = r.ad_clicks; d[k + 'other_clicks'] = r.other_clicks;
      d[k + 'ad_in_view'] = r.ad_in_view;
      d[k + 'flow'] = r.flow; d[k + 'pin_ms'] = r.pin_ms; d[k + 'pin_errors'] = r.pin_errors; d[k + 'total_ms'] = r.total_ms; d[k + 'scan_ms'] = r.scan_ms;
      d[k + 'smooth'] = r.smooth; d[k + 'pin_ok'] = r.pin_ok;
      d[k + 'recog'] = rec;
      d[k + 'price_correct'] = rec ? (String(a['price_' + p.id]) === String(p.price) ? 1 : 0) : '';
      RATINGS.forEach(function (x) { d[k + x] = a[x + '_' + p.id]; });
    });
    var fa = 0, faRel = 0, faIrr = 0;
    S.foils.forEach(function (f, i) {
      var k = 'f' + (i + 1) + '_', p = f.product, rec = picked.indexOf(p.id) >= 0 ? 1 : 0;
      fa += rec; if (f.type === 'rel') faRel += rec; else faIrr += rec;
      d[k + 'product'] = p.id; d[k + 'relevance'] = f.type; d[k + 'recog'] = rec;
      RATINGS.forEach(function (x) { d[k + x] = a[x + '_' + p.id]; });
    });
    d.recog_selected = picked.join(',');
    d.hits = hits; d.false_alarms = fa; d.recog_score = hits - fa;
    d.hits_rel = hitsRel; d.hits_irr = hitsIrr; d.fa_rel = faRel; d.fa_irr = faIrr;

    ['umux_1', 'umux_2', 'sus_7', 'sus_9', 'pin_pref', 'saw_ads', 'recall_text',
     'att_1', 'att_2', 'att_3',
     'in_1', 'in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'attn_check',
     'age', 'gender', 'pay_freq', 'pxpay', 'probe_text', 'expected_test'].forEach(function (k) { d[k] = a[k]; });
    d.attn_pass = a.attn_check === '2' ? 1 : 0;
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

  async function main() {
    if (!DEBUG && !isMobile()) {
      show('<h1>請使用手機開啟</h1><p>本測試模擬手機 app 的操作，需要以手機瀏覽器進行。請用手機開啟此頁面的網址，謝謝。</p>');
      return;
    }
    if (!DEBUG && store('hci_done')) {
      show('<h1>你已經完成本測試</h1><p>每人只需參與一次，感謝你的協助。</p>');
      return;
    }
    // 停用上一頁
    history.pushState(null, '', location.href);
    window.addEventListener('popstate', function () { history.pushState(null, '', location.href); });

    assign();
    // 版面預覽：?debug=1&preview=1&pos=near|far&prod=p1…q4
    if (DEBUG && qs.get('preview') === 'pin') { pinScreen(function () {}); return; }
    if (DEBUG && qs.get('preview') === 'co') { runRound('第 3 / 4 回合', C.SCENARIOS[3], C.PRODUCTS[0], 'rel', 'none'); return; }
    if (DEBUG && qs.get('preview') === 'pay') {
      runRound('預覽', C.SCENARIOS[1], C.PRODUCTS[0], 'normal', 'none');
      $('#go').click();
      setTimeout(function () { $('#payBtn').click(); }, C.SPLASH_MS + C.BUTTON_DELAY_MS + 100);
      return;
    }
    if (DEBUG && qs.get('preview') === '1') {
      show(homeHTML(C.PRODUCTS.filter(function (x) { return x.id === qs.get('prod'); })[0] || C.PRODUCTS[0]), 'phone');
      $('#payBtn').classList.remove('loading');
      return;
    }
    if (DEBUG) {
      var b = document.createElement('div'); b.className = 'badge';
      b.textContent = 'debug · ' + S.position + (C.ENDPOINT ? '' : ' · 未上傳');
      document.body.appendChild(b);
    }

    // 1. 知情同意
    await info('<h1>行動支付 App 易用性測試</h1>' +
      '<p>你好，我們是修習研究方法課程的學生，正在進行一項關於行動支付 app 介面易用性的研究。</p>' +
      '<p>你將操作一個測試版的支付 app 完成幾次結帳，並回答一些問題，全程約 8 到 10 分鐘。</p>' +
      '<p>本研究完全匿名，不會蒐集可辨識個人身分的資料，結果僅用於課程報告。你可以隨時關閉頁面退出，不會有任何影響。</p>' +
      '<p class="note">請在安靜、不被打擾的環境下一次完成，過程中請勿重新整理頁面。</p>', '我同意參與，開始');
    S.priorStarts = parseInt(store('hci_starts') || '0', 10);
    store('hci_starts', String(S.priorStarts + 1));
    send({ event: 'start', pid: S.pid, position: S.position });

    // 2. 說明與練習（練習回合不需密碼）
    await info('<h2>操作說明</h2>' +
      '<p>我們正在測試行動支付 app「' + esc(C.APP_NAME) + '」的新版介面，想了解<b>不同的支付密碼驗證時機</b>，哪一種結帳起來比較快、比較順。</p>' +
      '<p>你會完成 1 次練習與 4 次正式結帳。每次你會先在超市的自助結帳機掃描商品，接著請<b>盡快且正確地</b>打開付款碼並完成付款，系統會記錄每次的付款時間。每次結帳後會請你簡單評分。</p>' +
      '<p>有些回合會要求輸入支付密碼。你的支付密碼是：</p>' +
      '<p class="pin-show">' + C.PIN.split('').join(' ') + '</p>' +
      '<p><b>請現在記住這組密碼</b>，之後輸入時畫面上不會再提示。按下一步後請先輸入一次確認。</p>', '我記住了，下一步');
    S.pinSetupErrors = await new Promise(function (resolve) {
      pinScreen(function (p) { resolve(p.pin_errors); }, '請輸入剛才的支付密碼');
    });
    await info('<h2>密碼確認完成</h2><p>先進行 1 次練習，這次不需要輸入密碼。</p>', '開始練習');
    S.practice = await rateRound(await runRound('練習回合', C.SCENARIOS[0], C.FILLER_AD, 'normal', 'none'));

    // 3. 正式 4 回合
    await info('<h2>練習結束</h2><p>接下來是正式的 4 次結帳。其中有的是<b>進入 app 時</b>輸入密碼，有的是<b>點選付款碼後</b>才輸入密碼。</p>' +
      '<p>請盡快且正確地完成每一次結帳。</p>', '開始正式回合');
    for (var i = 0; i < 4; i++) {
      var t = S.targets[i];
      S.rounds.push(await rateRound(await runRound('第 ' + (i + 1) + ' / 4 回合', C.SCENARIOS[i + 1], t.product, t.type, t.flow)));
    }

    // 4. 填充題（易用性）
    Object.assign(S.ans, await form('<h2>使用感受</h2><p class="note">請依你剛才的操作經驗作答。</p>' +
      likert('umux_1', '這個 app 的功能符合我的需求。') +
      likert('umux_2', '這個 app 很容易使用。') +
      likert('sus_7', '我想大多數人都能很快學會使用這個 app。') +
      likert('sus_9', '使用這個 app 時我覺得很有信心。') +
      choice('pin_pref', '你比較喜歡哪一種支付密碼的驗證時機？',
        [['entry', '進入 app 時輸入'], ['pay', '點選付款碼後輸入'], ['none', '沒有差別']])));

    // 5. 自由回憶
    Object.assign(S.ans, await form('<h2>關於剛才的畫面</h2>' +
      choice('saw_ads', '剛才操作 app 時，首頁上有沒有出現廣告？', [['yes', '有'], ['no', '沒有'], ['unsure', '不確定']]) +
      textarea('recall_text', '請盡量寫下你記得的任何廣告內容（品牌、商品、價格、活動等）。不記得可以留空。', true)));

    // 6. 再認
    var options = shuffle(C.PRODUCTS).map(function (p) { return [p.id, p.brand + ' ' + p.name]; });
    options.push(['none', '以上都沒有看過']);
    Object.assign(S.ans, await form('<h2>商品辨認</h2>' +
      choice('recog', '以下哪些商品的廣告曾出現在剛才的 app 首頁？（可複選）', options, true), function () {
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
        var p = C.PRODUCTS.filter(function (x) { return x.id === id; })[0];
        var prices = shuffle([p.price - 20, p.price, p.price + 20]).map(function (v) { return [String(v), '$' + v]; });
        prices.push(['dk', '不記得']);
        html += '<div class="block"><h2>' + esc(p.brand + ' ' + p.name) + '</h2>' +
          choice('price_' + id, '這則廣告標示的價格是？', prices) + '</div>';
      });
      Object.assign(S.ans, await form(html));
    }

    // 8a. 對廣告的注意（Laczniak et al., 1989）
    Object.assign(S.ans, await form('<h2>對首頁廣告的注意</h2><p class="note">請回想剛才結帳時的情形作答。</p>' +
      likert('att_1', '結帳時，你對首頁上的廣告投入了多少注意？', '完全沒有', '非常多') +
      likert('att_2', '結帳時，你有多專注在首頁上的廣告？', '完全沒有', '非常多') +
      likert('att_3', '結帳時，你有多留意到首頁上的廣告？', '完全沒有', '非常多')));

    // 8b. 廣告干擾感（Li, Edwards & Lee, 2002），含注意力檢查
    Object.assign(S.ans, await form('<h2>對首頁廣告的感受</h2><p><b>當首頁出現廣告時，我覺得它是……</b></p>' +
      likert('in_1', '令人分心的') +
      likert('in_2', '擾人的') +
      likert('in_3', '強迫我看的') +
      likert('in_4', '妨礙我的') +
      likert('in_5', '侵擾的') +
      likert('attn_check', '為確認你有仔細閱讀題目，本題請選擇「2」。') +
      likert('in_6', '侵入性的') +
      likert('in_7', '突兀礙眼的')));

    // 9. 廣告評價：曝光過的 4 則與未曝光的 4 則，廣告態度（MacKenzie & Lutz, 1989）與相關性（操弄檢核）
    var order = shuffle(S.targets.concat(S.foils));
    for (var k = 0; k < order.length; k++) {
      var p = order[k].product;
      Object.assign(S.ans, await form('<h2>廣告評價（' + (k + 1) + ' / ' + order.length + '）</h2>' +
        '<p class="note">請看完以下這則廣告後作答。</p>' +
        '<div style="margin:0 -12px 8px">' + adHTML(p) + '</div>' +
        '<p class="qt">我對這則廣告的整體感覺是：</p>' +
        likert('ad1_' + p.id, '', '不好的', '好的') +
        likert('ad2_' + p.id, '', '令人不愉快的', '令人愉快的') +
        likert('ad3_' + p.id, '', '不喜歡的', '喜歡的') +
        likert('relcheck_' + p.id, '這則廣告的商品，與我剛才在超市結帳的情境有關。')));
    }

    // 10. 背景資料
    Object.assign(S.ans, await form('<h2>基本資料</h2>' +
      '<div class="q" data-name="age" data-type="num"><p class="qt">你的年齡（歲）</p>' +
      '<input type="number" name="age" inputmode="numeric" min="10" max="99"></div>' +
      choice('gender', '你的性別', [['f', '女'], ['m', '男'], ['o', '其他'], ['na', '不願透露']]) +
      choice('pay_freq', '你平常使用行動支付（如 LINE Pay、街口、全支付等）的頻率？',
        [['5', '幾乎每天'], ['4', '每週數次'], ['3', '每月數次'], ['2', '很少使用'], ['1', '從未使用']]) +
      choice('pxpay', '你是否使用過全聯的「全支付」？', [['often', '經常使用'], ['some', '偶爾使用'], ['never', '沒有用過']])));

    // 11. 探測題
    Object.assign(S.ans, await form('<h2>最後兩題</h2>' +
      textarea('probe_text', '你覺得這個研究主要想了解什麼？') +
      choice('expected_test', '在被問到「首頁上有沒有出現廣告」之前，你是否已經預期之後會被問到廣告的內容？',
        [['yes', '是'], ['no', '否'], ['unsure', '不確定']])));

    // 12. 事後說明與上傳
    var data = buildData();
    store('hci_backup', JSON.stringify(data));
    store('hci_done', '1');
    debrief(data);
  }

  function debrief(data) {
    show('<h1>感謝你的參與</h1>' +
      '<p>在此向你說明本研究的真實目的：我們想了解在使用者有明確目標（例如趕著結帳）的情況下，<b>廣告擺放的位置，以及廣告商品與當下任務是否相關，如何影響人們對廣告的記憶與感受</b>。</p>' +
      '<p>為了觀察自然狀態下的反應，我們事先告訴你這是在比較支付密碼驗證時機的易用性測試，沒有告知之後會詢問廣告內容。<b>密碼驗證時機的比較並不是本研究真正的目的</b>，結帳用時也不會用來評比個人表現。若事先告知真實目的，大家會刻意去記廣告，就無法得到真實的結果。對此我們深感抱歉，也請不要把研究內容告訴其他可能參與的人。</p>' +
      '<p>畫面中的 app、品牌與商品皆為虛構。你的資料完全匿名，僅用於課程報告。</p>' +
      '<p class="note">若有任何疑問，請聯絡：' + esc(C.CONTACT) + '</p>' +
      '<p id="status" class="note">資料上傳中…</p>' +
      '<button class="secondary" id="retry" hidden>重新上傳</button>' +
      '<button class="secondary" id="withdraw">我不同意，請撤回我的資料</button>' +
      (C.ENDPOINT ? '' : '<pre class="debug" id="dump">' + esc(JSON.stringify(data, null, 1)) + '</pre>'));
    var status = $('#status'), retry = $('#retry'), withdrawn = false;
    function upload() {
      retry.hidden = true; status.textContent = '資料上傳中…';
      send({ event: 'complete', pid: data.pid, data: data }).then(function (r) {
        if (withdrawn) return;
        if (r === 'fail') { status.textContent = '資料上傳失敗，請確認網路連線後按「重新上傳」。'; retry.hidden = false; }
        else if (r === 'test') status.textContent = '測試模式：尚未設定上傳網址，資料未上傳（內容顯示於下方）。';
        else status.textContent = '資料已送出，可以關閉此頁面。';
        status.dataset.result = r;
      });
    }
    retry.onclick = upload;
    $('#withdraw').onclick = function () {
      withdrawn = true;
      send({ event: 'withdraw', pid: data.pid, position: data.position });
      try { localStorage.removeItem('hci_backup'); } catch (e) {}
      show('<h1>已撤回</h1><p>我們會刪除你的資料，仍然感謝你撥空參與。</p>');
    };
    upload();
  }

  main();
})();
