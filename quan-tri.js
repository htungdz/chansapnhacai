/* TUNG METSI — Admin Control Center v10.0 */
(function () {
  'use strict';
  var CFG = window.TT_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var base = (CFG.apiBase || '/api') + '/admin';
  var sessionReady = false;
  var lastHistoryRows = [];
  var lastGenKeys = [];

  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('on'); }, 2400);
  }
  function applyAdminTheme() {
    var theme = 'dark';
    try { theme = localStorage.getItem('tt_theme_v88') === 'light' ? 'light' : 'dark'; } catch (e) {}
    document.documentElement.setAttribute('data-theme', theme);
    var btn = $('admTheme');
    if (btn) btn.textContent = theme === 'dark' ? 'GIAO DIỆN SÁNG' : 'GIAO DIỆN TỐI';
  }
  function toggleAdminTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tt_theme_v88', next); } catch (e) {}
    applyAdminTheme();
  }

  function request(path, options) {
    options = options || {};
    options.credentials = 'same-origin';
    options.cache = 'no-store';
    options.headers = Object.assign({ 'Accept': 'application/json' }, options.headers || {});
    return fetch(base + path, options).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j || j.ok !== true) throw new Error((j && j.error) || 'request-failed');
        return j;
      });
    });
  }
  function post(path, data) {
    return request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}) });
  }

  function showAdmin() {
    $('gate').hidden = true;
    $('adm').hidden = false;
    sessionReady = true;
    initFilters();
    loadStats();
    loadFeeds();
    renderKeys();
    renderGames();
  }
  function showLogin(msg) {
    $('gate').hidden = false;
    $('adm').hidden = true;
    if (msg) $('loginError').textContent = msg;
  }

  function login(ev) {
    if (ev) ev.preventDefault();
    var pass = $('pw').value || '';
    $('go').disabled = true;
    $('loginError').textContent = '';
    post('/login', { password: pass }).then(function () {
      $('pw').value = '';
      showAdmin();
      toast('Đăng nhập TUNG METSI Admin thành công');
    }).catch(function () {
      $('loginError').textContent = 'Sai mật khẩu hoặc chưa cấu hình ADMIN_PASS.';
    }).finally(function () { $('go').disabled = false; });
  }

  function loadStats() {
    if (!sessionReady) return;
    request('/summary').then(function (j) {
      var total = 0, win = 0, wrong = 0, worst = 0, html = '';
      (j.games || []).forEach(function (g) {
        (g.modes || []).forEach(function (m) {
          total += m.graded || 0;
          win += m.correct || 0;
          wrong += m.wrong || 0;
          worst = Math.max(worst, m.worst || 0);
          html += '<div class="adm-row"><span><strong>' + escapeHtml(g.game.toUpperCase() + ' · ' + m.mode.toUpperCase()) + '</strong> (' + (m.sessions || 0) + ' phiên lưu)</span>' +
            '<b>' + ((m.graded || 0) ? m.rate + '%' : '—') + ' <span class="muted-txt">(' + m.correct + '/' + m.graded + ' · max sai ' + (m.worst || 0) + ')</span></b></div>';
        });
      });
      $('kSess').textContent = total;
      $('kRate').textContent = total ? (Math.round(win * 1000 / total) / 10) + '%' : '—';
      $('kWrong').textContent = wrong;
      $('kStreak').textContent = worst;
      $('gameStats').innerHTML = html || '<p class="muted-txt">Chưa có dữ liệu đã chấm.</p>';
    }).catch(function () { toast('Không tải được thống kê'); });
  }

  function loadFeeds() {
    if (!sessionReady) return;
    fetch((CFG.apiBase || '/api') + '/status?t=' + Date.now(), { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        $('feedStatus').innerHTML = (j.feeds || []).map(function (f) {
          var live = f.sourceStatus === 'live';
          var ping = f.latencyMs != null ? f.latencyMs + 'ms' : '—';
          return '<div class="adm-row"><span><strong>' + escapeHtml(f.game.toUpperCase() + ' · ' + f.mode.toUpperCase()) + '</strong> (' + (f.sessions || 0) + ' phiên)</span>' +
            '<b style="color:' + (live ? 'var(--ok)' : 'var(--warn)') + '">' + (live ? 'LIVE' : 'OFFLINE/SYNC') + ' · PING ' + ping + ' · ' + (f.age >= 0 ? f.age + 's' : 'chưa có') + '</b></div>';
        }).join('') || '<p class="muted-txt">Chưa có nguồn.</p>';
      }).catch(function () { $('feedStatus').textContent = 'Không tải được trạng thái API.'; });
  }

  function initFilters() {
    var gs = CFG.games || [];
    $('historyGame').innerHTML = gs.map(function (g) {
      return '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(g.name) + '</option>';
    }).join('');
    updateHistoryModes();
  }
  function updateHistoryModes() {
    var g = (CFG.games || []).filter(function (x) { return x.id === $('historyGame').value; })[0];
    var modes = g && g.feeds ? Object.keys(g.feeds) : [];
    $('historyMode').innerHTML = modes.map(function (m) {
      return '<option value="' + m + '">' + (m === 'md5' ? 'TX MD5' : 'TX THƯỜNG') + '</option>';
    }).join('');
  }

  function loadHistory() {
    if (!sessionReady) return;
    var game = $('historyGame').value, mode = $('historyMode').value, limit = $('historyLimit').value, filter = $('historyFilter').value;
    $('historyRows').innerHTML = '<tr><td colspan="7">Đang tải dữ liệu…</td></tr>';
    request('/history?game=' + encodeURIComponent(game) + '&mode=' + encodeURIComponent(mode) + '&limit=' + encodeURIComponent(limit))
      .then(function (j) {
        lastHistoryRows = (j.history || []).slice().reverse();
        var rows = lastHistoryRows.filter(function (r) {
          return filter === 'all' || r.judge === filter;
        });
        $('historyRows').innerHTML = rows.map(function (r) {
          var judge = r.judge || 'CHUA_CO_KQ', cls = judge === 'DUNG' ? 'ok' : judge === 'SAI' ? 'bad' : '';
          var dice = (r.dice || []).join(' · ');
          return '<tr><td>#' + escapeHtml(r.session) + '</td><td>' + escapeHtml(dice || '—') + '</td><td>' + escapeHtml(r.sum == null ? '—' : r.sum) + '</td>' +
            '<td>' + escapeHtml(r.result || '—') + '</td><td><b>' + escapeHtml(r.predicted || '—') + '</b></td>' +
            '<td>' + (r.confidence != null ? Number(r.confidence).toFixed(1) + '%' : '—') + '</td>' +
            '<td><span class="judge ' + cls + '">' + (judge === 'DUNG' ? '✓ ĐÚNG' : judge === 'SAI' ? '✕ SAI' : '… CHỜ') + '</span></td></tr>';
        }).join('') || '<tr><td colspan="7" class="muted-txt">Không có phiên phù hợp.</td></tr>';
      }).catch(function () { $('historyRows').innerHTML = '<tr><td colspan="7">Không tải được lịch sử.</td></tr>'; });
  }

  function runBacktest() {
    if (!sessionReady) return;
    var game = $('historyGame').value, mode = $('historyMode').value;
    $('backtestOut').textContent = 'Đang chạy Backtest trên toàn bộ phiên đã lưu…';
    request('/backtest?game=' + encodeURIComponent(game) + '&mode=' + encodeURIComponent(mode)).then(function (j) {
      var b = j.backtest || {};
      $('backtestOut').innerHTML = '<b>KẾT QUẢ BACKTEST (' + escapeHtml(game.toUpperCase() + ' · ' + mode.toUpperCase()) + '):</b> ' +
        'Tổng ' + (b.total || 0) + ' phiên · Thắng <b style="color:var(--ok)">' + (b.win || 0) + '</b> · Thua <b style="color:var(--tai)">' + (b.lose || 0) + '</b> · ' +
        'Tỉ lệ <b style="color:var(--gold)">' + (b.rate || 0) + '%</b> · Chuỗi sai max: <b>' + (b.worst || 0) + '</b>';
    }).catch(function () { $('backtestOut').textContent = 'Không chạy được Backtest.'; });
  }

  function exportCsv() {
    if (!lastHistoryRows.length) { toast('Chưa có dữ liệu để xuất'); return; }
    var lines = ['session,dice,sum,result,predicted,confidence,judge'];
    lastHistoryRows.forEach(function (r) {
      lines.push([r.session, '"' + (r.dice || []).join('-') + '"', r.sum || '', r.result || '', r.predicted || '', r.confidence || '', r.judge || ''].join(','));
    });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tung-metsi-history-' + $('historyGame').value + '-' + $('historyMode').value + '.csv';
    a.click();
    toast('Đã xuất file CSV');
  }

  function renderKeys() {
    if (!sessionReady) return;
    request('/keys').then(function (j) {
      var all = j.keys || [];
      $('keyTotalCount').textContent = String(all.length);
      var q = ($('search').value || '').toLowerCase();
      var stFilter = $('keyStatusFilter').value;
      var now = Date.now();
      var rows = all.slice().reverse().filter(function (k) {
        var expired = new Date(k.expiresAt || 0).getTime() <= now;
        var stOk = stFilter === 'all' ||
          (stFilter === 'blocked' && k.blocked) ||
          (stFilter === 'expired' && expired && !k.blocked) ||
          (stFilter === 'unbound' && !k.deviceId && !k.blocked && !expired) ||
          (stFilter === 'active' && k.deviceId && !k.blocked && !expired);
        var qOk = !q || (String(k.key || '') + ' ' + String(k.note || '') + ' ' + String(k.deviceId || '')).toLowerCase().indexOf(q) >= 0;
        return stOk && qOk;
      });

      $('keyList').innerHTML = rows.map(function (k) {
        var exp = new Date(k.expiresAt || 0);
        var expired = exp.getTime() <= now;
        var statusTxt = k.blocked ? '<span style="color:var(--tai)">ĐÃ KHÓA</span>' :
          expired ? '<span style="color:var(--warn)">HẾT HẠN</span>' :
          k.deviceId ? '<span style="color:var(--ok)">ĐÃ KÍCH HOẠT</span>' : '<span style="color:var(--blue)">CHƯA DÙNG</span>';
        return '<div class="adm-keyrow" data-key="' + escapeHtml(k.key) + '">' +
          '<div class="adm-key-meta"><code>' + escapeHtml(k.key) + '</code>' +
          '<small>' + statusTxt + ' · HSD: ' + exp.toLocaleDateString('vi-VN') + (k.note ? ' · ' + escapeHtml(k.note) : '') + (k.deviceId ? ' · Dev: ' + escapeHtml(k.deviceId.slice(0, 10)) + '…' : '') + '</small></div>' +
          '<div class="adm-key-btns">' +
            '<button type="button" class="btn ghost sm" data-copy>SAO CHÉP</button>' +
            '<button type="button" class="btn ghost sm" data-act="extend">+ CỘNG NGÀY</button>' +
            '<button type="button" class="btn ghost sm" data-act="reset-device">GỠ THIẾT BỊ</button>' +
            '<button type="button" class="btn ghost sm" data-act="toggle-block">' + (k.blocked ? 'MỞ KHÓA' : 'KHÓA') + '</button>' +
            '<button type="button" class="btn danger sm" data-act="delete">XÓA</button>' +
          '</div></div>';
      }).join('') || '<p class="muted-txt">Không có key phù hợp.</p>';
    }).catch(function () { $('keyList').textContent = 'Không tải được kho key.'; });
  }

  function createKeys() {
    var days = Number($('plan').value) || 30, qty = Math.max(1, Math.min(50, Number($('qty').value) || 1)), note = ($('note').value || '').trim();
    $('gen').disabled = true;
    post('/gen', { days: days, qty: qty, note: note }).then(function (j) {
      lastGenKeys = (j.keys || []).map(function (k) { return k.key; });
      $('copyAllGen').hidden = lastGenKeys.length < 2;
      $('genOut').innerHTML = (j.keys || []).map(function (k) {
        return '<div class="adm-keyrow" data-key="' + escapeHtml(k.key) + '"><div class="adm-key-meta"><code>' + escapeHtml(k.key) + '</code><small>' + days + ' ngày</small></div><button type="button" class="btn ghost sm" data-copy>SAO CHÉP</button></div>';
      }).join('');
      renderKeys();
      toast('Đã tạo ' + lastGenKeys.length + ' key thành công');
    }).catch(function (e) {
      toast(e.message === 'secret-not-configured' ? 'Chưa cấu hình KEY_SECRET' : 'Không tạo được key');
    }).finally(function () { $('gen').disabled = false; });
  }

  function loadSiteConfig() {
    if (!sessionReady) return;
    request('/site-config').then(function (j) {
      var s = j.site || {}, pkgs = j.packages || [];
      if ($('scSupport')) $('scSupport').value = s.support || '';
      if ($('scSupportUrl')) $('scSupportUrl').value = s.supportUrl || '';
      if ($('scEmail')) $('scEmail').value = s.contactEmail || '';
      if ($('scAddress')) $('scAddress').value = s.contactAddress || '';
      if ($('scTicker')) $('scTicker').value = s.tickerText || '';
      if ($('scBotToken')) $('scBotToken').value = s.tgBotToken || '';
      if ($('scBotUser')) $('scBotUser').value = s.tgBotUsername || '';
      if ($('scAdminChat')) $('scAdminChat').value = s.tgAdminChatId || '';
      if ($('scWebUrl')) $('scWebUrl').value = s.webUrl || '';
      if ($('scNotifyChannelUrl')) $('scNotifyChannelUrl').value = s.notifyChannelUrl || '';
      if ($('scNotifyChats')) $('scNotifyChats').value = s.notifyChatIds || '';
      if ($('scNotifyReg')) $('scNotifyReg').value = s.notifyOnRegister === false ? '0' : '1';
      if ($('scNotifyVisit')) $('scNotifyVisit').value = s.notifyOnVisit ? '1' : '0';
      pkgs.forEach(function (p) {
        if ($('pkg' + p.id)) $('pkg' + p.id).value = p.price;
      });
    }).catch(function () {});
  }

  function loadOrders() {
    if (!sessionReady) return;
    request('/orders').then(function (j) {
      if (j.bank) {
        if ($('bankId')) $('bankId').value = j.bank.bankId || '';
        if ($('bankAcc')) $('bankAcc').value = j.bank.accountNo || '';
        if ($('bankName')) $('bankName').value = j.bank.accountName || '';
      }
      var bdsdEl = $('admBdsdStatus');
      if (bdsdEl && j.bdsd) {
        var b = j.bdsd;
        bdsdEl.innerHTML = b.connected
          ? '<span style="color:var(--ok);font-weight:800">✅ Userbot BDSD đang chạy (@' + escapeHtml(b.username) + ')</span>' + (b.lastMsgPreview ? '<br><small class="muted-txt">Tin mới nhất: ' + escapeHtml(b.lastMsgPreview) + '</small>' : '')
          : '<span style="color:var(--tai);font-weight:800">⚠️ Userbot BDSD chưa kết nối</span> <small class="muted-txt">(' + escapeHtml(b.lastError || 'Chưa cấu hình biến TG_USER_SESSION') + ')</small>';
      }
      var list = j.orders || [];
      $('admOrderList').innerHTML = list.map(function (o) {
        var isPending = o.status === 'pending';
        return '<div class="adm-keyrow" data-oid="' + escapeHtml(o.id) + '">' +
          '<div class="adm-key-meta"><code>' + escapeHtml(o.code) + ' · ' + Number(o.amount).toLocaleString('vi-VN') + 'đ</code>' +
          '<small>@' + escapeHtml(o.username) + ' · Trạng thái: <b>' + escapeHtml(o.status) + '</b> · ' + new Date(o.createdAt).toLocaleString('vi-VN') + '</small></div>' +
          (isPending ? '<div class="adm-key-btns"><button type="button" class="btn primary sm" data-oact="approve">DUYỆT CỘNG TIỀN</button><button type="button" class="btn danger sm" data-oact="reject">TỪ CHỐI</button></div>' : '') +
          '</div>';
      }).join('') || '<p class="muted-txt">Chưa có đơn hàng nào.</p>';
    }).catch(function () { $('admOrderList').textContent = 'Không tải được đơn hàng.'; });
  }

  function loadDevices() {
    if (!sessionReady || !$('deviceList')) return;
    request('/devices').then(function (j) {
      var list = (j.devices || []).slice().reverse();
      $('deviceList').innerHTML = list.map(function (d) {
        var st = d.blocked ? '<span style="color:var(--tai)">ĐÃ KHÓA</span>' : '<span style="color:var(--ok)">HOẠT ĐỘNG</span>';
        return '<div class="adm-keyrow" data-did="' + escapeHtml(d.id) + '">' +
          '<div class="adm-key-meta"><code>' + escapeHtml(d.id) + '</code>' +
            '<small>Tài khoản (' + d.accounts.length + '/' + d.maxAccounts + '): <b>' + escapeHtml(d.accounts.join(', ') || '—') + '</b></small>' +
            '<small>IP: ' + escapeHtml(d.lastIp || '—') + ' · Trial: ' + (d.trialGranted ? 'Đã nhận' : 'Chưa') + ' · ' + st + '</small>' +
          '</div>' +
          '<div class="adm-key-btns">' +
            '<button type="button" class="btn primary sm" data-dact="unlock-limit">🔓 MỞ +3 TK</button>' +
            '<button type="button" class="btn ghost sm" data-dact="reset-trial">🔄 RESET TRIAL</button>' +
            '<button type="button" class="btn danger sm" data-dact="toggle-block">' + (d.blocked ? 'MỞ KHÓA' : 'KHÓA MÁY') + '</button>' +
          '</div></div>';
      }).join('') || '<p class="muted-txt">Chưa có thiết bị nào.</p>';
    }).catch(function () {});
  }

  function loadUsers() {
    if (!sessionReady) return;
    loadDevices();
    request('/users').then(function (j) {
      var all = j.users || [];
      if ($('userTotalCount')) $('userTotalCount').textContent = String(all.length);
      var q = ($('userSearch') && $('userSearch').value || '').toLowerCase();
      var rows = all.slice().reverse().filter(function (u) {
        return !q || (u.username + ' ' + (u.key || '')).toLowerCase().indexOf(q) >= 0;
      });
      $('userList').innerHTML = rows.map(function (u) {
        var st = u.blocked ? '<span style="color:var(--tai)">ĐÃ KHÓA</span>' :
          u.hasKey ? '<span style="color:var(--ok)">HOẠT ĐỘNG (' + u.daysLeft + ' ngày)</span>' : '<span style="color:var(--warn)">CHƯA KÍCH HOẠT</span>';
        return '<div class="adm-keyrow" data-username="' + escapeHtml(u.username) + '">' +
          '<div class="adm-key-meta"><code>@' + escapeHtml(u.username) + ' · UID ' + escapeHtml(u.uid6 || '—') + '</code>' +
          '<small>' + st + ' · Số dư: <b style="color:var(--gold)">' + Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ</b></small></div>' +
          '<div class="adm-key-btns">' +
            '<button type="button" class="btn primary sm" data-uact="add-balance">+ CỘNG TIỀN</button>' +
            '<button type="button" class="btn ghost sm" data-uact="sub-balance">- TRỪ TIỀN</button>' +
            '<button type="button" class="btn ghost sm" data-uact="extend">+ CỘNG NGÀY</button>' +
            '<button type="button" class="btn ghost sm" data-uact="reset-password">RESET MK</button>' +
            '<button type="button" class="btn ghost sm" data-uact="toggle-block">' + (u.blocked ? 'MỞ KHÓA' : 'KHÓA') + '</button>' +
            '<button type="button" class="btn danger sm" data-uact="delete">XÓA</button>' +
          '</div></div>';
      }).join('') || '<p class="muted-txt">Chưa có tài khoản nào.</p>';
    }).catch(function () { $('userList').textContent = 'Không tải được danh sách tài khoản.'; });
  }

  function loadAdminNotifs() {
    if (!sessionReady) return;
    fetch((CFG.apiBase || '/api') + '/notifications?t=' + Date.now(), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        $('admNotifList').innerHTML = (j.notifications || []).map(function (n) {
          return '<div class="adm-keyrow" data-nid="' + escapeHtml(n.id) + '">' +
            '<div class="adm-key-meta"><code>' + escapeHtml(n.title) + '</code><small>' + escapeHtml(n.message) + '</small></div>' +
            '<button type="button" class="btn danger sm" data-del-notif>XÓA</button></div>';
        }).join('') || '<p class="muted-txt">Chưa có thông báo nào.</p>';
      }).catch(function () {});
  }

  function loadAutoBets() {
    if (!sessionReady) return;
    request('/autobets').then(function (j) {
      var list = j.sessions || [];
      $('admAutoList').innerHTML = list.map(function (s) {
        return '<div class="adm-row"><div><strong>' + escapeHtml(s.nickname) + '</strong> <small class="muted-txt">(' + escapeHtml(s.id) + ')</small><br>' +
          '<small class="muted-txt">Trạng thái: ' + escapeHtml(s.status) + ' · Thắng/Thua: ' + s.winBets + '/' + s.loseBets + '</small></div>' +
          '<div style="text-align:right"><b>' + Number(s.balance).toLocaleString('vi-VN') + 'đ</b><br>' +
          '<small style="color:' + (s.profit >= 0 ? 'var(--ok)' : 'var(--tai)') + '">P/L: ' + (s.profit >= 0 ? '+' : '') + Number(s.profit).toLocaleString('vi-VN') + 'đ</small></div></div>';
      }).join('') || '<p class="muted-txt">Hiện chưa có phiên Auto Cược nào đang kết nối.</p>';
    }).catch(function () { $('admAutoList').textContent = 'Không tải được danh sách Auto Cược.'; });
  }

  function renderGames() {
    var gs = CFG.games || [];
    $('gameRows').innerHTML = gs.map(function (g) {
      return '<div class="adm-field" data-grow="' + escapeHtml(g.id) + '" style="margin-bottom:14px;padding:10px;border:1px solid var(--line);border-radius:12px">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
          '<label style="margin:0;font-weight:800">' + escapeHtml(g.name) + ' <span data-gstat="' + escapeHtml(g.id) + '"></span></label>' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
            '<select data-gbadge="' + escapeHtml(g.id) + '" style="padding:4px 8px;border-radius:8px;background:var(--surface2);color:var(--txt);border:1px solid var(--line);font-size:12px">' +
              '<option value="">Bình thường</option>' +
              '<option value="hot">🔥 HOT</option>' +
              '<option value="new">✨ NEW</option>' +
            '</select>' +
            '<label style="display:flex;align-items:center;gap:5px;margin:0;font-size:12px;cursor:pointer">' +
              '<input type="checkbox" data-gmaint="' + escapeHtml(g.id) + '"> 🔒 Bảo trì' +
            '</label>' +
            '<button type="button" class="btn danger sm" data-gdel="' + escapeHtml(g.id) + '" data-hidden="0">🗑 XÓA / BỎ</button>' +
          '</div>' +
        '</div>' +
        '<input data-gid="' + escapeHtml(g.id) + '" value="' + escapeHtml(g.play || '') + '" placeholder="https://...">' +
      '</div>';
    }).join('');
    request('/games')
      .then(function (j) {
        (j.games || []).forEach(function (it) {
          var el = document.querySelector('[data-gid="' + it.id + '"]'); if (el) el.value = it.play || '';
          var bg = document.querySelector('[data-gbadge="' + it.id + '"]'); if (bg) bg.value = it.badge || '';
          var mt = document.querySelector('[data-gmaint="' + it.id + '"]'); if (mt) mt.checked = !!it.maintenance;
          var row = document.querySelector('[data-grow="' + it.id + '"]');
          var st = document.querySelector('[data-gstat="' + it.id + '"]');
          var btn = document.querySelector('[data-gdel="' + it.id + '"]');
          if (it.hidden) {
            if (row) row.style.opacity = '0.58';
            if (st) st.innerHTML = '<span style="color:var(--tai);font-size:11px">(ĐÃ BỎ / ẨN)</span>';
            if (btn) {
              btn.setAttribute('data-hidden', '1');
              btn.className = 'btn primary sm';
              btn.textContent = '♻️ KHÔI PHỤC';
            }
          } else {
            if (row) row.style.opacity = '1';
            if (st) st.innerHTML = '';
            if (btn) {
              btn.setAttribute('data-hidden', '0');
              btn.className = 'btn danger sm';
              btn.textContent = '🗑 XÓA / BỎ';
            }
          }
        });
      })
      .catch(function () {});
  }

  function saveGames() {
    var rows = Array.prototype.slice.call(document.querySelectorAll('[data-gid]'));
    Promise.all(rows.map(function (el) {
      var id = el.getAttribute('data-gid');
      var bg = document.querySelector('[data-gbadge="' + id + '"]');
      var mt = document.querySelector('[data-gmaint="' + id + '"]');
      return post('/set-game', {
        game: id,
        play: (el.value || '').trim(),
        badge: bg ? bg.value : '',
        maintenance: mt ? !!mt.checked : false
      });
    }))
      .then(function () { toast('Đã lưu cấu hình sảnh (link, nhãn HOT/NEW, bảo trì)'); })
      .catch(function () { toast('Chỉ chấp nhận URL HTTPS hợp lệ'); });
  }

  function changePassword() {
    var password = $('npw').value || '';
    if (password.length < 12) { toast('Mật khẩu tối thiểu 12 ký tự'); return; }
    post('/password', { password: password }).then(function () { $('npw').value = ''; toast('Đã đổi mật khẩu quản trị'); })
      .catch(function () { toast('Không cập nhật được mật khẩu'); });
  }

  document.querySelectorAll('.adm-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.toggle('on', x === b); });
      var tab = b.getAttribute('data-t');
      ['overview', 'history', 'keys', 'list', 'users', 'orders', 'site', 'notifs', 'autobets', 'games', 'security'].forEach(function (t) {
        var el = $('t-' + t);
        if (el) el.hidden = t !== tab;
      });
      if (tab === 'overview') { loadStats(); loadFeeds(); }
      if (tab === 'history') loadHistory();
      if (tab === 'list') renderKeys();
      if (tab === 'users') loadUsers();
      if (tab === 'orders') loadOrders();
      if (tab === 'site') loadSiteConfig();
      if (tab === 'notifs') loadAdminNotifs();
      if (tab === 'autobets') loadAutoBets();
      if (tab === 'games') renderGames();
    });
  });

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest('[data-copy]')) {
      var row = t.closest('.adm-keyrow');
      var code = row && row.querySelector('code');
      if (code && navigator.clipboard) navigator.clipboard.writeText(code.textContent).then(function () { toast('Đã sao chép key'); });
    }
    var actBtn = t.closest('[data-act]');
    if (actBtn) {
      var key = actBtn.closest('.adm-keyrow').getAttribute('data-key');
      var act = actBtn.getAttribute('data-act');
      if (act === 'delete' && !window.confirm('Xóa vĩnh viễn key ' + key + '?')) return;
      var kDays = 30;
      if (act === 'extend') {
        var kinp = window.prompt('Nhập số ngày muốn cộng thêm cho key ' + key + ' (1 - 3650):', '30');
        if (kinp === null) return;
        kDays = Math.max(1, Math.min(3650, parseInt(kinp, 10) || 0));
        if (!kDays) return toast('Số ngày không hợp lệ', 'err');
      }
      post('/key-action', { key: key, action: act, days: kDays }).then(function () {
        renderKeys();
        toast('Đã cập nhật key ' + key);
      }).catch(function () { toast('Thao tác thất bại'); });
    }
    var uBtn = t.closest('[data-uact]');
    if (uBtn) {
      var uname = uBtn.closest('.adm-keyrow').getAttribute('data-username');
      var uact = uBtn.getAttribute('data-uact');
      if (uact === 'delete' && !window.confirm('Xóa tài khoản @' + uname + '?')) return;
      var amt = 0;
      if (uact === 'add-balance' || uact === 'sub-balance') {
        var inp = window.prompt((uact === 'add-balance' ? 'Nhập số tiền CỘNG cho @' : 'Nhập số tiền TRỪ của @') + uname + ' (VNĐ):', '100000');
        if (!inp) return;
        amt = Math.round(Number(inp));
        if (!Number.isFinite(amt) || amt < 1000) { toast('Số tiền tối thiểu 1.000đ'); return; }
      }
      var uDays = 30;
      if (uact === 'extend') {
        var dinp = window.prompt('Nhập số ngày VIP muốn cộng cho @' + uname + ' (1 - 3650 ngày):', '30');
        if (dinp === null) return;
        uDays = Math.max(1, Math.min(3650, parseInt(dinp, 10) || 0));
        if (!uDays) return toast('Số ngày không hợp lệ', 'err');
      }
      post('/user-action', { username: uname, action: uact, days: uDays, amount: amt }).then(function (j) {
        loadUsers();
        if (j.tempPassword) toast('Mật khẩu tạm của @' + uname + ': ' + j.tempPassword);
        else toast('Đã cập nhật @' + uname);
      }).catch(function () { toast('Thao tác thất bại'); });
    }
    if (t.hasAttribute('data-del-notif')) {
      var nid = t.closest('.adm-keyrow').getAttribute('data-nid');
      post('/notify-delete', { id: nid }).then(function () { loadAdminNotifs(); toast('Đã xóa thông báo'); });
    }
    var oBtn = t.closest('[data-oact]');
    if (oBtn) {
      var oid = oBtn.closest('.adm-keyrow').getAttribute('data-oid');
      var oact = oBtn.getAttribute('data-oact');
      post('/order-action', { orderId: oid, action: oact }).then(function () { loadOrders(); toast('Đã xử lý đơn ' + oid); })
        .catch(function () { toast('Không xử lý được đơn'); });
    }
    if (t.id === 'btnReloadOrders') loadOrders();
    if (t.id === 'btnSaveSite') {
      post('/site-config', {
        support: $('scSupport') && $('scSupport').value,
        supportUrl: $('scSupportUrl') && $('scSupportUrl').value,
        contactEmail: $('scEmail') && $('scEmail').value,
        contactAddress: $('scAddress') && $('scAddress').value,
        tickerText: $('scTicker') && $('scTicker').value,
        tgBotToken: $('scBotToken') && $('scBotToken').value,
        tgBotUsername: $('scBotUser') && $('scBotUser').value,
        tgAdminChatId: $('scAdminChat') && $('scAdminChat').value,
        webUrl: $('scWebUrl') && $('scWebUrl').value,
        notifyChannelUrl: $('scNotifyChannelUrl') && $('scNotifyChannelUrl').value,
        notifyChatIds: $('scNotifyChats') && $('scNotifyChats').value,
        notifyOnRegister: $('scNotifyReg') ? $('scNotifyReg').value === '1' : true,
        notifyOnVisit: $('scNotifyVisit') ? $('scNotifyVisit').value === '1' : false,
        pkgPrices: {
          '1d': $('pkg1d') && $('pkg1d').value,
          '3d': $('pkg3d') && $('pkg3d').value,
          '30d': $('pkg30d') && $('pkg30d').value,
          'lifetime': $('pkglifetime') && $('pkglifetime').value
        }
      }).then(function () { toast('Đã lưu cấu hình Web & Bảng giá VIP'); })
        .catch(function () { toast('Không lưu được cấu hình'); });
    }
    if (t.id === 'btnSaveBank') {
      post('/set-bank', { bankId: $('bankId').value, accountNo: $('bankAcc').value, accountName: $('bankName').value })
        .then(function () { toast('Đã lưu cấu hình ngân hàng QR'); })
        .catch(function () { toast('Nhập đủ thông tin ngân hàng'); });
    }
    if (t.id === 'btnReloadUsers') loadUsers();
    if (t.id === 'btnSendNotif') {
      var title = ($('notifTitle').value || '').trim(), message = ($('notifMsg').value || '').trim(), level = $('notifLevel').value;
      if (!title || !message) { toast('Nhập đủ tiêu đề và nội dung'); return; }
      post('/notify', { title: title, message: message, level: level }).then(function () {
        $('notifTitle').value = ''; $('notifMsg').value = '';
        loadAdminNotifs(); toast('Đã phát thông báo tới toàn hệ thống');
      }).catch(function () { toast('Không gửi được thông báo'); });
    }
    if (t.id === 'gen') createKeys();
    if (t.id === 'copyAllGen' && lastGenKeys.length && navigator.clipboard) {
      navigator.clipboard.writeText(lastGenKeys.join('\n')).then(function () { toast('Đã sao chép tất cả ' + lastGenKeys.length + ' key'); });
    }
    if (t.id === 'btnRefreshAll') {
      t.disabled = true;
      post('/refresh-all', {}).then(function () { loadStats(); loadFeeds(); toast('Đã làm mới toàn bộ API'); })
        .finally(function () { t.disabled = false; });
    }
    if (t.id === 'btnRunBacktest') runBacktest();
    if (t.id === 'btnExportCsv') exportCsv();
    if (t.id === 'btnClearHist') {
      if (!window.confirm('Xóa lịch sử dự đoán của mode này?')) return;
      post('/clear-history', { game: $('historyGame').value, mode: $('historyMode').value }).then(function () { loadHistory(); toast('Đã xóa lịch sử mode'); });
    }
    if (t.id === 'btnReloadKeys') renderKeys();
    if (t.id === 'btnReloadAuto') loadAutoBets();
    var gDelBtn = t.closest('[data-gdel]');
    if (gDelBtn) {
      var gid = gDelBtn.getAttribute('data-gdel');
      var isHidden = gDelBtn.getAttribute('data-hidden') === '1';
      if (!isHidden && !window.confirm('Xóa / bỏ sảnh ' + gid.toUpperCase() + ' khỏi web người dùng? (Bạn có thể khôi phục lại bất kỳ lúc nào)')) return;
      post('/set-game', { game: gid, hidden: !isHidden }).then(function () {
        renderGames();
        toast(!isHidden ? 'Đã xóa / ẩn sảnh ' + gid.toUpperCase() : 'Đã khôi phục sảnh ' + gid.toUpperCase());
      }).catch(function () { toast('Thao tác thất bại'); });
    }
    if (t.id === 'saveGames') saveGames();
    if (t.id === 'savePw') changePassword();
    if (t.id === 'out') request('/logout', { method: 'POST' }).finally(function () { sessionReady = false; showLogin('Đã đăng xuất.'); });
  });

  $('loginForm').addEventListener('submit', login);
  $('historyGame').addEventListener('change', function () { updateHistoryModes(); loadHistory(); });
  $('historyMode').addEventListener('change', loadHistory);
  $('historyFilter').addEventListener('change', loadHistory);
  $('historyLimit').addEventListener('change', loadHistory);
  $('search').addEventListener('input', renderKeys);
  if ($('userSearch')) $('userSearch').addEventListener('input', loadUsers);
  $('keyStatusFilter').addEventListener('change', renderKeys);

  applyAdminTheme();
  if ($('admTheme')) $('admTheme').addEventListener('click', toggleAdminTheme);
  request('/me').then(showAdmin).catch(function () { showLogin(''); });
})();

  if ($('btnReloadUsers')) $('btnReloadUsers').addEventListener('click', loadUsers);
  if ($('btnReloadDevices')) $('btnReloadDevices').addEventListener('click', loadDevices);
  document.addEventListener('click', function (e) {
    var dbtn = e.target.closest('[data-dact]');
    if (!dbtn) return;
    var row = dbtn.closest('[data-did]');
    if (!row) return;
    var did = row.getAttribute('data-did');
    var dact = dbtn.getAttribute('data-dact');
    post('/device-action', { id: did, action: dact }).then(function () {
      toast('Đã cập nhật thiết bị!');
      loadDevices();
    }).catch(function () { toast('Lỗi cập nhật thiết bị'); });
  });