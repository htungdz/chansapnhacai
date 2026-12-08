/* TUNG METSI — Client App v10.0
 * 3D Ambient Canvas · Tab Menu · FPS/PING Telemetry · Continuous BGM ·
 * Native PiP · Draggable Game AI HUD · LC79 Auto Bet Pro
 */
(function () {
  'use strict';

  var CFG = window.TT_CONFIG || {};
  var ALL_GAMES_BASE = (CFG.games || []).slice();
  var activeGames = ALL_GAMES_BASE.slice();
  var L = window.TTLicense;
  var $ = function (id) { return document.getElementById(id); };
  var REFRESH = CFG.refreshMs || 6000;

  var LOGOS = {
    sunwin: 'bieu-tuong-sunwin.webp',
    lc79: 'bieu-tuong-lc79.webp',
    max789: 'bieu-tuong-max789.webp',
    betvip: 'bieu-tuong-betvip.webp',
    b52: 'bieu-tuong-b52.webp',
    sunhot: 'bieu-tuong-sunwin.webp',
    tik88: 'bieu-tuong-tik88.webp',
    hitclub: 'bieu-tuong-hitclub.webp',
    '68gb': 'bieu-tuong-68gb.webp',
    e368: 'bieu-tuong-e368.webp',
    '789club': 'bieu-tuong-789club.webp',
    sicbo_789club: 'bieu-tuong-sicbo-789club.webp',
    sicbo_hitclub: 'bieu-tuong-sicbo-hitclub.webp',
    sicbo_sunwin: 'bieu-tuong-sicbo-sunwin.webp',
    sicbo_b52: 'bieu-tuong-sicbo-b52.webp',
    baccarat: 'bieu-tuong-baccarat.webp',
    xoso: 'bieu-tuong-xoso.webp'
  };
  var GAME_NOTES = {
    sunwin: 'Thuật toán AI VIP phân tích cầu SunWin theo thời gian thực.',
    lc79: 'Thuật toán AI VIP song song TX Thường & TX MD5, hỗ trợ Auto Cược.',
    max789: 'Thuật toán AI VIP tối ưu cho cả TX Thường & TX MD5.',
    betvip: 'Thuật toán AI VIP cập nhật liên tục từng phiên BetVIP.',
    b52: 'Thuật toán AI VIP B52 2 bàn TX Thường & TX MD5 chuẩn xác.',
    sunhot: 'Thuật toán AI VIP phân tích cầu SunHot theo thời gian thực.',
    tik88: 'Thuật toán AI VIP Tik88 2 bàn TX Thường & TX MD5 tốc độ cao.',
    hitclub: 'Thuật toán AI VIP HitClub 2 bàn TX Thường & TX MD5.',
    '68gb': 'Thuật toán AI VIP 68GB 2 bàn Bàn Xanh & Bàn Đỏ chuẩn xác.',
    e368: 'Thuật toán AI VIP E368 2 bàn TX Thường & TX MD5 tốc độ cao.',
    '789club': 'Thuật toán AI VIP Tài Xỉu 789CLUB cập nhật từng phiên.',
    sicbo_789club: 'Thuật toán AI VIP Sicbo 789Club tốc độ cao.',
    sicbo_hitclub: 'Thuật toán AI VIP Sicbo HitClub cập nhật tức thì.',
    sicbo_sunwin: 'Thuật toán AI VIP Sicbo SunWin theo từng phiên.',
    sicbo_b52: 'Thuật toán AI VIP Sicbo B52 chuẩn xác.',
    baccarat: 'Thuật toán AI VIP Baccarat soi cầu Banker / Player trực tiếp.',
    xoso: 'AI Soi Cầu Xổ Số 3 Miền (Bắc · Nam · Trung) phân tích Bạch Thủ, Song Thủ, Xiên & Lô Gan 7 ngày.'
  };
  var CAT_LABELS = { taixiu: 'TÀI XỈU', sicbo: 'SICBO', khac: 'KHÁC' };

  var state = {
    tab: 'games',
    game: firstFeedGame(),
    mode: firstFeedMode(),
    key: null,
    user: null,
    sfxOn: readPref('tm_sfx_on', true),
    perfLow: readPref('tm_perf_low', false),
    notifs: [],
    timer: null,
    requestId: 0,
    dualRequest: 0,
    dualViews: Object.create(null),
    screen: 'list',
    pipActive: false,
    pipClocks: Object.create(null),
    clock: { sid: null, at: 0, gaps: [] },
    category: 'all',
    bcrTables: [],
    bcrTable: '',
    bcrView: 'lobby',
    bcrRoadType: 'big',
    bcrSearch: '',
    bcrIntroDone: false,
    bcrLatency: null,
    xosoData: null,
    xosoRegion: 'mb',
    xosoStationIdx: 0,
    xosoLatency: null,
    fps: 60,
    pingMs: null,
    pingByGame: Object.create(null),
    musicOn: readPref('tm_music_on', true),
    musicVol: readPref('tm_music_vol', 0.35),
    musicStarted: false
  };

  var nativePip = null;
  import('./khung-hinh-noi.js?v=100').then(function (mod) {
    nativePip = mod.createPip({
      getState: getPipState,
      title: 'TUNG METSI',
      onOpen: function () { state.pipActive = true;  },
      onClose: function () { state.pipActive = false; if (state.screen === 'choice') stopLoop(); },
      onError: function () {  }
    });
  }).catch(function () {});

  function readPref(k, def) {
    try {
      var v = localStorage.getItem(k);
      return v === null ? def : JSON.parse(v);
    } catch (e) { return def; }
  }
  function writePref(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }

  function firstFeedGame() {
    var gs = CFG.games || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].feeds && Object.keys(gs[i].feeds).length) return gs[i].id;
    return gs.length ? gs[0].id : 'lc79';
  }
  function firstFeedMode() {
    var gs = CFG.games || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].id === firstFeedGame()) {
      return gs[i].feeds && gs[i].feeds.md5 ? 'md5' : 'tx';
    }
    return 'md5';
  }
  function firstModeFor(g) { return g && g.feeds && g.feeds.md5 ? 'md5' : 'tx'; }
  function gameObj(id) {
    var gs = CFG.games || [], key = id || state.game;
    for (var i = 0; i < gs.length; i++) if (gs[i].id === key) return gs[i];
    return {};
  }
  function availableModes() {
    var f = gameObj().feeds || {};
    return ['tx', 'md5'].filter(function (m) { return !!f[m]; });
  }
  function modeName(mode, gid) {
    var gId = gid || state.game || '';
    if (gId === '68gb') return mode === 'md5' ? 'BÀN ĐỎ' : 'BÀN XANH';
    if (gId.indexOf('sicbo_') === 0 && mode === 'tx') return 'SICBO LIVE';
    return mode === 'md5' ? 'TX MD5' : 'TX THƯỜNG';
  }
  function modeKey(mode) { return mode === 'md5' ? 'Md5' : 'Tx'; }

  function uiIcon(name) {
    var svgs = {
      play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
      stop: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
      bolt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
      plug: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>',
      pip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><rect x="11" y="11" width="9" height="7" rx="1.5" fill="currentColor"/></svg>',
      ext: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
      send: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
      save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>',
      close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
    };
    return svgs[name] || '';
  }
  function escapeHTML(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  var SoundFX = (function () {
    var ctx = null;
    function tone(freq, dur, type, vol) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!ctx) ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        var osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.06, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        osc.connect(g).connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + dur);
      } catch (e) {}
    }
    var map = {
      click: function () { tone(620, 0.045, 'sine', 0.05); },
      toggle: function () { tone(520, 0.06, 'triangle', 0.05); },
      success: function () { tone(660, 0.08, 'sine', 0.06); setTimeout(function () { tone(880, 0.11, 'sine', 0.06); }, 70); },
      notification: function () { tone(740, 0.09, 'triangle', 0.06); },
      popup_open: function () { tone(440, 0.07, 'sine', 0.045); },
      popup_close: function () { tone(360, 0.06, 'sine', 0.045); }
    };
    return {
      play: function (name) { if (state.sfxOn && map[name]) map[name](); }
    };
  })();

  function toast(msg, typeOrMs, msArg) {
    var type = 'info', ms = 1800;
    if (typeof typeOrMs === 'number') ms = typeOrMs;
    else if (typeof typeOrMs === 'string') { type = typeOrMs; if (msArg) ms = msArg; }
    var stack = $('toastStack');
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'toast-item ' + type;
    el.innerHTML = '<span>' + escapeHTML(msg) + '</span>';
    stack.appendChild(el);
    while (stack.children.length > 2) stack.removeChild(stack.firstChild);
    if (type === 'success') SoundFX.play('success');
    else if (type === 'warn' || type === 'error') SoundFX.play('notification');
    setTimeout(function () {
      el.style.opacity = '0';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
    }, ms);
  }

  function pushNotif(title, message, level, id) {
    var readSet = readPref('tm_read_notifs', {});
    var clearedSet = readPref('tm_cleared_notifs', {});
    var nid = id || ('loc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6));
    if (clearedSet[nid]) return;
    if (state.notifs.some(function (n) { return n.id === nid; })) return;
    state.notifs.unshift({ id: nid, title: title, message: message, level: level || 'info', createdAt: Date.now(), read: !!readSet[nid] });
    state.notifs = state.notifs.slice(0, 30);
    renderNotifs();
  }

  function renderNotifs() {
    var badge = $('notifBadge'), list = $('notifList');
    var unread = state.notifs.filter(function (n) { return !n.read; }).length;
    if (badge) {
      badge.hidden = unread === 0;
      badge.textContent = unread > 9 ? '9+' : String(unread);
    }
    if ($('btnNotif')) $('btnNotif').classList.toggle('has-unread', unread > 0);
    if ($('tickerText')) {
      if (state.notifs.length) {
        var topN = state.notifs[0];
        $('tickerText').textContent = topN.title + ': ' + topN.message;
      } else {
        $('tickerText').textContent = 'Chào mừng bạn đến với TUNG METSI · Hệ thống cập nhật cầu 24/7';
      }
    }
    if (!list) return;
    if (!state.notifs.length) {
      list.innerHTML = '<div class="notif-empty">Không có thông báo mới</div>';
      return;
    }
    list.innerHTML = state.notifs.map(function (n) {
      return '<div class="notif-item ' + escapeHTML(n.level || 'info') + (n.read ? '' : ' unread') + '" data-nid="' + escapeHTML(n.id) + '">' +
        '<div class="notif-item-title"><i class="notif-dot"></i>' + escapeHTML(n.title) + '</div>' +
        '<div class="notif-item-body">' + escapeHTML(n.message) + '</div>' +
        '<div class="notif-item-time">' + new Date(n.createdAt || Date.now()).toLocaleString('vi-VN') + '</div>' +
        '</div>';
    }).join('');
    list.querySelectorAll('.notif-item').forEach(function (el) {
      el.onclick = function () {
        var nid = el.getAttribute('data-nid');
        var readSet = readPref('tm_read_notifs', {});
        readSet[nid] = true;
        writePref('tm_read_notifs', readSet);
        state.notifs.forEach(function (n) { if (n.id === nid) n.read = true; });
        SoundFX.play('click');
        renderNotifs();
      };
    });
  }

  function fetchServerNotifs() {
    fetchJSON((CFG.apiBase || '/api') + '/notifications?t=' + Date.now(), 5000).then(function (j) {
      var readSet = readPref('tm_read_notifs', {});
      var clearedSet = readPref('tm_cleared_notifs', {});
      (j.notifications || []).forEach(function (n) {
        if (!clearedSet[n.id] && !state.notifs.some(function (x) { return x.id === n.id; })) {
          state.notifs.push({ id: n.id, title: n.title, message: n.message, level: n.level || 'info', createdAt: n.createdAt || Date.now(), read: !!readSet[n.id] });
        }
      });
      state.notifs.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      state.notifs = state.notifs.slice(0, 30);
      renderNotifs();
    }).catch(function () {});
  }

  function supportUrl() { return CFG.supportUrl || ('https://t.me/' + String(CFG.support || '').replace('@', '')); }
  function openSupport() { window.open(supportUrl(), '_blank'); }
  function fmtDate(d) {
    try { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
    catch (e) { return '—'; }
  }
  function avgGap() {
    var g = state.clock.gaps;
    if (!g.length) return 60;
    var s = 0; for (var i = 0; i < g.length; i++) s += g[i];
    return Math.max(20, Math.min(180, s / g.length));
  }

  /* ================= Visual Viewport (iOS) ================= */
  function syncVisualViewport() {
    var h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (h && h > 100) document.documentElement.style.setProperty('--app-vh', Math.round(h) + 'px');
    if (window.visualViewport) document.documentElement.style.setProperty('--app-vv-top', Math.max(0, Math.round(window.visualViewport.offsetTop || 0)) + 'px');
  }
  syncVisualViewport();
  window.addEventListener('resize', syncVisualViewport, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncVisualViewport, { passive: true });
    window.visualViewport.addEventListener('scroll', syncVisualViewport, { passive: true });
  }

  /* ================= 3D Ambient Canvas ================= */
  function init3DBackground() {
    var canvas = $('bg3d');
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var w = 0, h = 0;
    var nodes = [];
    var COUNT = 24;
    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    for (var i = 0; i < COUNT; i++) {
      nodes.push({
        x: (Math.random() - 0.5) * 2,
        y: (Math.random() - 0.5) * 2,
        z: Math.random() * 1.8 + 0.2,
        vz: 0.0022 + Math.random() * 0.0025
      });
    }

    var angle = 0;
    var lastDraw = 0;
    function draw(ts) {
      requestAnimationFrame(draw);
      if (state.perfLow || document.hidden) return;
      if (ts && ts - lastDraw < 32) return;
      lastDraw = ts || 0;
      ctx.clearRect(0, 0, w, h);
      var isLight = document.documentElement.getAttribute('data-theme') === 'light';
      var dotColor = isLight ? 'rgba(15, 159, 130, 0.45)' : 'rgba(79, 223, 191, 0.55)';
      var lineColor = isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(118, 178, 255, 0.14)';

      angle += 0.003;
      var cx = w / 2, cy = h / 2;
      var projected = [];

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        n.z -= n.vz;
        if (n.z <= 0.12) {
          n.x = (Math.random() - 0.5) * 2;
          n.y = (Math.random() - 0.5) * 2;
          n.z = 2.0;
        }
        var rx = n.x * Math.cos(angle * 0.2) - n.y * Math.sin(angle * 0.2);
        var ry = n.x * Math.sin(angle * 0.2) + n.y * Math.cos(angle * 0.2);
        var scale = 380 / n.z;
        var sx = cx + rx * scale;
        var sy = cy + ry * scale;
        var r = Math.max(1, (2.2 - n.z) * 1.6);
        projected.push({ x: sx, y: sy, r: r });

        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1;
      for (var a = 0; a < projected.length; a++) {
        for (var b = a + 1; b < projected.length; b++) {
          var dx = projected[a].x - projected[b].x;
          var dy = projected[a].y - projected[b].y;
          if (dx * dx + dy * dy < 16500) {
            ctx.beginPath();
            ctx.moveTo(projected[a].x, projected[a].y);
            ctx.lineTo(projected[b].x, projected[b].y);
            ctx.stroke();
          }
        }
      }
    }
    requestAnimationFrame(draw);
  }

  /* ================= FPS & PING Telemetry ================= */
  function startFpsMeter() {
    var frames = 0;
    var last = performance.now();
    function tick() {
      frames++;
      var now = performance.now();
      if (now - last >= 700) {
        state.fps = Math.max(1, Math.min(120, Math.round((frames * 1000) / (now - last))));
        frames = 0;
        last = now;
        updateTelemetryUI();
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function updateTelemetryUI() {
    var pingTxt = state.pingMs != null ? state.pingMs + 'ms' : '--ms';
    var combo = state.fps + ' FPS · ' + pingTxt;
    if ($('hdrTele')) $('hdrTele').textContent = combo;
    if ($('globalFpsPing')) $('globalFpsPing').innerHTML = '<b>' + state.fps + ' FPS</b> · <b>' + pingTxt + '</b>';
    if ($('selectedTele')) $('selectedTele').textContent = state.fps + ' FPS · PING ' + pingTxt;
    if ($('footPingBadge')) $('footPingBadge').textContent = combo;
    document.querySelectorAll('.gcard-ping[data-ping-txt]').forEach(function (el) {
      el.textContent = state.fps + ' FPS · ' + el.getAttribute('data-ping-txt');
    });
    if ($('gpdFpsPing')) $('gpdFpsPing').textContent = combo;
  }

  /* ================= Continuous Background Music ================= */
  function updateMusicUI() {
    var audio = $('bgmAudio');
    var playing = !!(audio && !audio.paused && state.musicOn);
    if ($('icoMusicOn')) $('icoMusicOn').hidden = !state.musicOn;
    if ($('icoMusicOff')) $('icoMusicOff').hidden = !!state.musicOn;
    if ($('btnMusic')) $('btnMusic').classList.toggle('is-on', state.musicOn);
    if ($('footMusicState')) $('footMusicState').textContent = state.musicOn ? (playing ? 'Nhạc nền: Đang phát ♫' : 'Nhạc nền: Chạm để phát') : 'Nhạc nền: Đang tắt';
    if ($('setMusicToggle')) $('setMusicToggle').textContent = state.musicOn ? 'ĐANG BẬT · CHẠM ĐỂ TẮT' : 'ĐANG TẮT · CHẠM ĐỂ BẬT';
  }

  function syncMusicPlayback() {
    var audio = $('bgmAudio');
    if (!audio) return;
    audio.volume = Math.max(0.05, Math.min(1, Number(state.musicVol || 0.35)));
    if (state.musicOn) {
      audio.play().then(function () {
        state.musicStarted = true;
        updateMusicUI();
      }).catch(function () { updateMusicUI(); });
    } else {
      audio.pause();
      updateMusicUI();
    }
  }

  function toggleMusic() {
    SoundFX.play('toggle');
    state.musicOn = !state.musicOn;
    writePref('tm_music_on', state.musicOn);
    syncMusicPlayback();
    
  }

  function armMusicAutoplay() {
    function unlock() {
      if (state.musicOn && !state.musicStarted) syncMusicPlayback();
      if (nativePip && nativePip.warmUp) nativePip.warmUp();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    }
    document.addEventListener('pointerdown', unlock, { passive: true });
    document.addEventListener('keydown', unlock, { passive: true });
  }

  /* ================= Theme (Dark / Light) ================= */
  function currentTheme() {
    try { return localStorage.getItem('tt_theme_v88') === 'light' ? 'light' : 'dark'; }
    catch (e) { return 'dark'; }
  }
  function applyTheme(theme) {
    var val = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', val);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', val === 'light' ? '#eff4f8' : '#070e1a');
    if ($('icoSun')) $('icoSun').hidden = val === 'light';
    if ($('icoMoon')) $('icoMoon').hidden = val !== 'light';
    if ($('setThemeTxt')) $('setThemeTxt').textContent = val === 'dark' ? 'TỐI · CHẠM ĐỂ ĐỔI SÁNG' : 'SÁNG · CHẠM ĐỂ ĐỔI TỐI';
  }
  function toggleTheme() {
    SoundFX.play('toggle');
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('tt_theme_v88', next); } catch (e) {}
    applyTheme(next);
    
  }

  /* ================= Tab Navigation ================= */
  function openSideDrawer() {
    if ($('drawerBackdrop')) $('drawerBackdrop').hidden = false;
    if ($('sideDrawer')) {
      $('sideDrawer').hidden = false;
      requestAnimationFrame(function () { $('sideDrawer').classList.add('open'); });
    }
    SoundFX.play('popup_open');
  }
  function closeSideDrawer() {
    if ($('sideDrawer')) {
      $('sideDrawer').classList.remove('open');
      setTimeout(function () { if ($('sideDrawer')) $('sideDrawer').hidden = true; }, 180);
    }
    if ($('drawerBackdrop')) $('drawerBackdrop').hidden = true;
  }

  function syncAuthUI() {
    var logged = !!state.user;
    var u = state.user;
    if ($('btnHdrLogin')) $('btnHdrLogin').hidden = logged;
    if ($('liveBadge')) $('liveBadge').hidden = !logged;
    if ($('guestDock')) $('guestDock').hidden = logged;
    if ($('userDock')) $('userDock').hidden = !logged;
    if ($('sdLogout')) $('sdLogout').hidden = !logged;
    if ($('gamesWelcomeTitle')) {
      $('gamesWelcomeTitle').textContent = (logged && u)
        ? ('Xin chào ' + (u.displayName || u.username) + ', muốn chọn game nào?')
        : 'Xin chào bạn, muốn chọn game nào?';
    }

    if (logged && u) {
      if ($('udPlanName')) $('udPlanName').textContent = u.hasKey ? (u.plan + ' · ' + u.daysLeft + 'd') : 'CHƯA CÓ GÓI';
      if ($('udPlanSub')) $('udPlanSub').textContent = Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ';
    }
    var sdProf = $('sdProfile');
    if (sdProf) {
      if (logged && u) {
        sdProf.innerHTML =
          '<div class="sd-prof-card">' +
            '<div class="sd-ava"><img class="ava-img" src="anh-dai-dien-mac-dinh.webp" alt=""><i></i></div>' +
            '<div class="sd-pinfo">' +
              '<strong>' + escapeHTML(u.displayName || u.username) + '</strong>' +
              '<span class="sd-uid">ID: ' + escapeHTML(u.uid6 || '000000') + '</span>' +
              '<div class="sd-bal-row">' +
                '<span class="sd-bal">' + Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ</span>' +
                '<button type="button" class="sd-topup-btn" id="sdQuickTopup">+ Nạp</button>' +
              '</div>' +
            '</div>' +
          '</div>';
        if ($('sdQuickTopup')) $('sdQuickTopup').onclick = function () { closeSideDrawer(); switchTab('wallet'); };
      } else {
        sdProf.innerHTML =
          '<div class="sd-prof-card">' +
            '<div class="sd-ava"><img class="ava-img" src="anh-dai-dien-mac-dinh.webp" alt=""></div>' +
            '<div class="sd-pinfo">' +
              '<strong>Khách truy cập</strong>' +
              '<span class="sd-uid">Chưa đăng nhập</span>' +
              '<div class="sd-bal-row"><button type="button" class="sd-topup-btn" id="sdQuickLogin">Đăng nhập / Đăng ký</button></div>' +
            '</div>' +
          '</div>';
        if ($('sdQuickLogin')) $('sdQuickLogin').onclick = function () { closeSideDrawer(); showGate('login', false); };
      }
    }
    document.querySelectorAll('[data-sd-tab]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-sd-tab') === state.tab);
    });
  }
  function requireAuth() {
    if (state.user || state.key) return true;
    toast('Bạn cần đăng nhập hoặc đăng ký tài khoản trước khi sử dụng!', 'warn');
    showGate('login', true);
    return false;
  }
  function requireVipAccess() {
    if (!requireAuth()) return false;
    if ((state.user && state.user.hasKey) || state.key) return true;
    if ($('vipReqOv')) { $('vipReqOv').classList.add('on'); SoundFX.play('popup_open'); }
    return false;
  }

  function playSfx(name) {
    if (typeof SoundFX !== 'undefined' && SoundFX && typeof SoundFX.play === 'function') {
      SoundFX.play(name);
    }
  }

  function maybeShowWelcomeNotice() {
    try {
      var hideUntil = Number(localStorage.getItem('tm_welcome_hide_until') || 0);
      if (hideUntil && Date.now() < hideUntil) return;
    } catch (e) {}
    if (document.getElementById('welOv')) return;
    var host = window.location.host || 'tungmetsi.com';
    var uname = (state.user && state.user.username) ? state.user.username : 'bạn';
    var sup = (CFG && CFG.support) ? CFG.support : '@tungmetsi';
    var ov = document.createElement('div');
    ov.id = 'welOv';
    ov.className = 'wel-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="wel-card">' +
        '<div class="wel-top">' +
          '<span class="wel-badge"><i></i> TUNG METSI · V3.6</span>' +
          '<button type="button" class="wel-x" id="welCloseX" aria-label="Đóng">✕</button>' +
        '</div>' +
        '<h3 class="wel-title">Chào mừng <em>' + escapeHTML(uname) + '</em> đến với TUNG METSI!</h3>' +
        '<p class="wel-sub">Nền tảng soi cầu AI Realtime &amp; Auto Cược — độ trễ thấp, kích hoạt tự động 24/7.</p>' +

        '<div class="wel-box wel-box-red">' +
          '<div class="wel-box-head">' +
            '<span class="wel-ico red">!</span>' +
            '<div><b style="color:#fda4af">CẢNH BÁO BẢO MẬT &amp; CHỐNG LỪA ĐẢO</b><small>Vui lòng đọc kỹ trước khi sử dụng hệ thống</small></div>' +
          '</div>' +
          '<ul class="wel-list">' +
            '<li><span>🛡️</span><span>Tên miền chính thức hiện tại là <b>' + escapeHTML(host) + '</b>. Cảnh giác mọi trang web giả mạo.</span></li>' +
            '<li><span>⚠️</span><span>Hệ thống <b>KHÔNG hợp tác</b>, không bán key qua trung gian. Liên hệ hỗ trợ: <b>' + escapeHTML(sup) + '</b>.</span></li>' +
            '<li><span>🔒</span><span>Không chia sẻ <b>mã Key / OTP / mật khẩu</b> cho người khác. Quản lý vốn an toàn.</span></li>' +
          '</ul>' +
        '</div>' +

        '<div class="wel-box wel-box-green">' +
          '<div class="wel-feat-row">' +
            '<div>' +
              '<span class="wel-feat-tag">⚡ TÍNH NĂNG MỚI</span>' +
              '<div style="font-size:13.5px;font-weight:800">Hệ Thống <span style="color:#34d399">Auto Cược AI</span></div>' +
              '<small style="color:var(--mut);font-size:11px">Tự động soi cầu &amp; vào tiền chuẩn xác 24/7, quản lý vốn an toàn.</small>' +
            '</div>' +
            '<button type="button" class="wel-feat-btn" id="welGoAuto">Mở Ngay ›</button>' +
          '</div>' +
        '</div>' +

        '<div class="wel-box wel-box-blue">' +
          '<div class="wel-box-head">' +
            '<span class="wel-ico blue">📱</span>' +
            '<div><b>Cài App TUNG METSI ra Màn Hình (iOS)</b><small>Chạy mượt như App gốc, không bị Safari che</small></div>' +
          '</div>' +
          '<ul class="wel-list">' +
            '<li><span class="wel-step-num">1</span><span>Mở bằng <b>Safari</b> → Bấm nút <b>Chia sẻ (⎙)</b> ở thanh dưới cùng.</span></li>' +
            '<li><span class="wel-step-num">2</span><span>Cuộn xuống chọn <b>Thêm vào MH chính (Add to Home Screen)</b>.</span></li>' +
            '<li><span class="wel-step-num">3</span><span>Bấm <b>Thêm</b> → Mở biểu tượng <b>TUNG METSI</b> ngoài màn hình chính.</span></li>' +
          '</ul>' +
        '</div>' +

        '<div class="wel-domain">' +
          '<div><strong>✓ ' + escapeHTML(host) + '</strong><small>Miền chính thức duy nhất — KHÔNG qua trung gian.</small></div>' +
          '<button type="button" class="wel-copy-btn" id="welCopyDomain">Sao chép</button>' +
        '</div>' +

        '<div class="wel-foot">' +
          '<button type="button" class="wel-btn-24h" id="welHide24h">🕒 Đóng 24h</button>' +
          '<button type="button" class="wel-btn-close" id="welCloseBtn">✓ Đóng</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    function closeWel() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) closeWel(); };
    $('welCloseX').onclick = closeWel;
    $('welCloseBtn').onclick = closeWel;
    $('welHide24h').onclick = function () {
      try { localStorage.setItem('tm_welcome_hide_until', String(Date.now() + 24 * 60 * 60 * 1000)); } catch (e) {}
      closeWel();
    };
    $('welGoAuto').onclick = function () { closeWel(); switchTab('autobet'); };
    $('welCopyDomain').onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(window.location.origin).then(function () { toast('Đã sao chép tên miền!', 'success'); });
    };
  }

  function switchTab(tab) {
    SoundFX.play('click');
    if (tab === 'stats') tab = 'games';
    if (['wallet', 'settings'].indexOf(tab) >= 0 && !requireAuth()) return;
    if (tab === 'autobet') {
      if (!requireVipAccess()) return;
      if (state.user && state.user.hasKey && state.user.allowAutoBet === false) {
        toast('Gói Basic không bao gồm Auto Cược. Vui lòng nâng cấp lên Pro / Pro Max / Vĩnh Viễn!', 'warn');
        tab = 'wallet';
      }
    }
    state.tab = tab;
    ['games', 'wallet', 'autobet', 'faq', 'settings'].forEach(function (t) {
      var view = $('view-' + t);
      if (view) view.hidden = t !== tab;
    });
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === tab);
    });
    if (tab === 'wallet') renderWalletTab();
    if (tab === 'autobet') renderAutoBetPage();
    if (tab === 'settings') renderSettingsTab();
  }

  /* ================= Network Helpers ================= */
  var sealKeyCache = { key: null, b64: '', fetchedAt: 0 };
  function b64ToBytes(b64) {
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }
  function getSealCryptoKey() {
    if (!window.crypto || !window.crypto.subtle) return Promise.resolve(null);
    if (sealKeyCache.key && Date.now() - sealKeyCache.fetchedAt < 10 * 60 * 1000) return Promise.resolve(sealKeyCache.key);
    var hdrs = { 'Accept': 'application/json', 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() };
    return fetch((CFG.apiBase || '/api') + '/session/seal?t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin', headers: hdrs })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok || !j.k) return null;
        return window.crypto.subtle.importKey('raw', b64ToBytes(j.k), { name: 'AES-GCM' }, false, ['decrypt'])
          .then(function (ck) { sealKeyCache = { key: ck, b64: j.k, fetchedAt: Date.now() }; return ck; });
      }).catch(function () { return null; });
  }
  function unsealIfNeeded(data) {
    if (!data || data.sealed !== 1 || !data.iv || !data.ct) return Promise.resolve(data);
    return getSealCryptoKey().then(function (ck) {
      if (!ck) throw new Error('seal-key-missing');
      return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(data.iv) }, ck, b64ToBytes(data.ct))
        .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
    });
  }
  function fetchJSON(u, ms, extraHeaders) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 8000);
    var canSeal = !!(window.crypto && window.crypto.subtle) && /\/(state|baccarat|xoso|predict|autobet\/state)/.test(u);
    var headers = Object.assign({ 'Accept': 'application/json' }, canSeal ? { 'X-TM-Seal': '1' } : {}, extraHeaders || {});
    var t0 = performance.now();
    return fetch(u, { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store', credentials: 'same-origin', headers: headers })
      .then(function (r) {
        clearTimeout(t);
        state.pingMs = Math.max(1, Math.round(performance.now() - t0));
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      })
      .then(function (j) { return unsealIfNeeded(j); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function syncPublicGames() {
    return fetchJSON((CFG.apiBase || '/api') + '/games?t=' + Date.now(), 6000).then(function (data) {
      var rows = (data && data.games) || [];
      if (!rows.length) return true;
      var byId = Object.create(null);
      rows.forEach(function (x) { byId[x.id] = x; });
      activeGames = ALL_GAMES_BASE.filter(function (g) {
        var sg = byId[g.id];
        if (!sg) return false;
        g.play = sg.play || '';
        g.badge = sg.badge || '';
        g.maintenance = !!sg.maintenance;
        if (sg.category) g.category = sg.category;
        if (Array.isArray(sg.modes)) {
          g.feeds = {};
          sg.modes.forEach(function (m) { if (m === 'tx' || m === 'md5') g.feeds[m] = true; });
        }
        return true;
      });
      if (CFG.games && !Object.isFrozen(CFG.games)) {
        CFG.games.length = 0;
        Array.prototype.push.apply(CFG.games, activeGames);
      }
      if (activeGames.length && !byId[state.game]) {
        state.game = activeGames[0].id;
      }
      return true;
    }).catch(function () { return false; });
  }

  function syncFeedLatencies() {
    fetchJSON((CFG.apiBase || '/api') + '/status?t=' + Date.now(), 5000).then(function (j) {
      (j.feeds || []).forEach(function (f) {
        if (f.latencyMs != null) state.pingByGame[f.game] = f.latencyMs;
      });
      if (state.screen === 'list') renderGames();
    }).catch(function () {});
  }

  /* ================= Game List & Dual Prediction Panels ================= */
  function setScreen(screen) {
    state.screen = screen;
    var list = screen === 'list';
    var choice = screen === 'choice';
    var game = screen === 'game';
    if ($('gamesHeading')) $('gamesHeading').hidden = !list;
    if ($('catTabs')) $('catTabs').hidden = !list;
    if ($('games')) $('games').hidden = !list;
    if ($('selectedGame')) $('selectedGame').hidden = !choice;
    if ($('dualPanels')) $('dualPanels').hidden = !(game || (choice && (state.game === 'xoso' || state.game === 'baccarat')));
  }

  function cardHtml(g) {
    var modes = Object.keys(g.feeds || {}).filter(function (m) { return m === 'tx' || m === 'md5'; });
    var isBcr = g.id === 'baccarat' || g.category === 'baccarat';
    var isXs = g.id === 'xoso' || g.category === 'xoso';
    var isMaint = !!g.maintenance;
    var available = !isMaint && (isBcr || isXs || modes.length > 0);
    var note = GAME_NOTES[g.id] || (g.name + ' · Dữ liệu trực tiếp.');
    var isSicbo = g.category === 'sicbo' || String(g.id).indexOf('sicbo_') === 0;
    var modeLabel = isXs ? '3 MIỀN · BẮC · NAM · TRUNG' : (isBcr ? 'BÀN LIVE · BANKER / PLAYER' : (isSicbo ? 'SICBO · 3 XÚC XẮC' : (g.id === '68gb' ? 'BÀN XANH · BÀN ĐỎ' : (modes.length > 1 ? 'TX THƯỜNG · TX MD5' : (modes.length ? modeName(modes[0], g.id) : 'ĐANG CẬP NHẬT')))));
    var pingVal = isXs ? state.xosoLatency : (isBcr ? state.bcrLatency : state.pingByGame[g.id]);
    var ping = pingVal != null ? pingVal + 'ms' : (state.pingMs != null ? state.pingMs + 'ms' : 'LIVE');
    var badgeHtml = isMaint
      ? '<span class="gbadge maint">🔒 BẢO TRÌ</span>'
      : (g.badge === 'hot' ? '<span class="gbadge hot">🔥 HOT</span>' : (g.badge === 'new' ? '<span class="gbadge new">✨ NEW</span>' : ''));
    return '<button style="--card-accent:' + escapeHTML(g.accent || '#4fdfbf') + '" class="gcard' + (g.id === state.game ? ' current' : '') + (isMaint ? ' is-maint' : '') + (available ? '' : ' off') + '" data-g="' + escapeHTML(g.id) + '" type="button"' + (available ? '' : ' disabled') + '>' +
      '<span class="gcard-logo"><img src="' + escapeHTML(LOGOS[g.id] || 'bieu-tuong-thuong-hieu.webp') + '" alt="' + escapeHTML(g.name) + '" width="80" height="80" loading="lazy"></span>' +
      '<span class="gcard-copy"><span class="gcard-title-row"><strong>' + escapeHTML(g.name) + badgeHtml + '</strong><span class="gcard-ping" data-ping-txt="' + escapeHTML(ping) + '">' + (isMaint ? 'ĐANG KHÓA' : (state.fps + ' FPS · ' + escapeHTML(ping))) + '</span></span>' +
      '<small>' + escapeHTML(isMaint ? 'Sảnh đang bảo trì nâng cấp, vui lòng quay lại sau.' : note) + '</small><em>' + escapeHTML(isMaint ? '🔒 TẠM KHÓA BẢO TRÌ' : modeLabel) + '</em></span>' +
      '<span class="gcard-next" aria-hidden="true">' + (isMaint ? '🔒' : '›') + '</span></button>';
  }

  function renderGames() {
    var box = $('games');
    if (!box) return;
    var games = activeGames;
    var cat = state.category || 'all';
    if ($('catTabs')) {
      $('catTabs').querySelectorAll('.cat-pill').forEach(function (btn) {
        btn.classList.toggle('on', btn.getAttribute('data-cat') === cat);
        btn.onclick = function () {
          playSfx('click');
          state.category = btn.getAttribute('data-cat') || 'all';
          renderGames();
        };
      });
    }
    var visible = cat === 'all' ? games : games.filter(function (g) { return (g.category || 'taixiu') === cat; });
    if ($('gameCount')) $('gameCount').textContent = String(visible.length).padStart(2, '0') + ' SẢNH';

    if (cat === 'all') {
      var order = ['taixiu', 'sicbo', 'khac'];
      box.innerHTML = order.map(function (c) {
        var list = games.filter(function (g) { return (g.category || 'taixiu') === c; });
        if (!list.length) return '';
        return '<section class="cat-group">' +
          '<div class="cat-group-head"><span>' + CAT_LABELS[c] + '</span><small>' + list.length + ' sảnh</small></div>' +
          '<div class="games">' + list.map(cardHtml).join('') + '</div>' +
        '</section>';
      }).join('');
    } else {
      box.innerHTML = '<div class="games">' + visible.map(cardHtml).join('') + '</div>';
    }

    box.querySelectorAll('.gcard').forEach(function (b) {
      b.onclick = function () { selectGame(b.getAttribute('data-g')); };
    });
  }

  function playBaccaratIntro() {
    if (state.bcrIntroDone || state.perfLow) { state.bcrIntroDone = true; return; }
    var ov = $('bcrIntroOv'), fill = $('bcrIntroFill'), pct = $('bcrIntroPct');
    if (!ov || !fill || !pct) return;
    state.bcrIntroDone = true;
    ov.hidden = false;
    var start = performance.now();
    var dur = 1150;
    function step(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 2.2);
      fill.style.transform = 'scaleX(' + eased.toFixed(4) + ')';
      pct.textContent = Math.round(eased * 100) + '%';
      if (p < 1) requestAnimationFrame(step);
      else setTimeout(function () { ov.hidden = true; }, 120);
    }
    requestAnimationFrame(step);
  }

  function bcrBigRoad(seq) {
    var occupied = Object.create(null);
    var cells = [];
    var current = null, start = -1, leadingTies = 0, turned = false;
    for (var i = 0; i < seq.length; i++) {
      var out = seq[i];
      if (out === 'T') {
        if (current) current.ties++;
        else leadingTies++;
        continue;
      }
      var col, row;
      if (current && current.outcome === out) {
        col = current.col; row = current.row;
        if (!turned && row < 5 && !occupied[col + ':' + (row + 1)]) {
          row++;
        } else {
          col++;
          while (occupied[col + ':' + row]) col++;
          turned = true;
        }
      } else {
        start++;
        while (occupied[start + ':0']) start++;
        col = start; row = 0; turned = false;
      }
      current = { col: col, row: row, outcome: out, hand: i + 1, ties: leadingTies };
      leadingTies = 0;
      occupied[col + ':' + row] = true;
      cells.push(current);
    }
    if (!cells.length && leadingTies) return [{ col: 0, row: 0, outcome: 'T', hand: 1, ties: leadingTies }];
    return cells;
  }

  function bcrBeadRoad(seq) {
    var out = [];
    for (var i = 0; i < seq.length; i++) {
      out.push({ col: Math.floor(i / 6), row: i % 6, outcome: seq[i], hand: i + 1, ties: 0 });
    }
    return out;
  }

  function bcrMiniRoadHtml(seq) {
    var cells = bcrBigRoad(seq || '');
    if (!cells.length) return '<div class="bcr-mini-road"><span class="bcr-mini-empty">Chờ ván mới</span></div>';
    var maxCol = cells.reduce(function (m, c) { return Math.max(m, c.col); }, 0);
    var cols = 12;
    var offset = Math.max(0, maxCol - cols + 1);
    var visible = cells.filter(function (c) { return c.col >= offset; });
    return '<div class="bcr-mini-road" style="--cols:' + cols + '">' +
      visible.map(function (c, idx) {
        var cls = 'bcr-mini-cell ' + (c.outcome === 'B' ? 'banker' : c.outcome === 'P' ? 'player' : 'tie') +
          (c.ties ? ' tied' : '') + (idx === visible.length - 1 ? ' latest' : '');
        return '<span class="' + cls + '" style="--col:' + (c.col - offset) + ';--row:' + c.row + '"></span>';
      }).join('') +
    '</div>';
  }

  function renderBaccaratPanels() {
    var box = $('dualPanels');
    if (!box) return;
    box.classList.add('single');
    var tables = state.bcrTables || [];
    var pingTxt = state.bcrLatency != null ? state.bcrLatency + 'ms' : '--ms';

    if (!tables.length) {
      box.innerHTML = '<article class="robot-panel bcr-studio"><div class="robot-panel-top"><span class="robot-mode">BCR STUDIO · BACCARAT</span><span class="robot-tele">' + state.fps + ' FPS · ' + pingTxt + '</span><span class="robot-source"><i></i> ĐANG TẢI BÀN</span></div><p class="muted-txt" style="margin:18px 0 6px">Đang đồng bộ dữ liệu sảnh Baccarat…</p></article>';
      return;
    }

    if (state.bcrView === 'detail' && state.bcrTable) {
      var cur = tables.filter(function (t) { return t.table === state.bcrTable; })[0];
      if (!cur) { state.bcrView = 'lobby'; }
      else {
        var isBead = state.bcrRoadType === 'bead';
        var cells = isBead ? bcrBeadRoad(cur.seq || '') : bcrBigRoad(cur.seq || '');
        var maxCol = cells.reduce(function (m, c) { return Math.max(m, c.col); }, 0);
        var cols = Math.max(14, maxCol + 1);
        var pickCls = cur.pick === 'B' ? 'banker' : 'player';
        var roadHtml = cells.map(function (c, idx) {
          var cls = 'bcr-r-cell ' + (c.outcome === 'B' ? 'banker' : c.outcome === 'P' ? 'player' : 'tie') +
            (isBead ? ' bead' : '') + (c.ties ? ' tied' : '') + (idx === cells.length - 1 ? ' latest' : '');
          var txt = isBead ? (c.outcome === 'T' ? 'T' : c.outcome) : (c.ties > 1 ? String(c.ties) : '');
          return '<span class="' + cls + '" style="--col:' + c.col + ';--row:' + c.row + '" title="Ván #' + c.hand + '">' + txt + '</span>';
        }).join('');

        box.innerHTML =
          '<article class="robot-panel bcr-studio">' +
            '<div class="bcr-detail-head">' +
              '<button type="button" class="bcr-back-btn" id="bcrBackLobby">← Sảnh Baccarat</button>' +
              '<span class="robot-tele">' + state.fps + ' FPS · ' + pingTxt + '</span>' +
            '</div>' +
            '<div class="bcr-pred-panel">' +
              '<div class="bcr-pred-info">' +
                '<span class="bcr-pred-meta">BÀN ' + escapeHTML(cur.table) + ' · ' + cur.total + ' VÁN</span>' +
                '<h3>Dự đoán ván kế</h3>' +
                '<span class="bcr-pattern-tag">' + escapeHTML(cur.cau) + '</span>' +
              '</div>' +
              '<div class="bcr-pred-box ' + pickCls + '">' +
                '<strong>' + (cur.pick === 'B' ? 'BANKER' : 'PLAYER') + '</strong>' +
                '<small>' + cur.pct + '% · Chuỗi ' + cur.streak + '</small>' +
              '</div>' +
            '</div>' +
            '<div class="bcr-road-panel">' +
              '<div class="bcr-road-head">' +
                '<strong>Bảng cầu</strong>' +
                '<div class="bcr-seg">' +
                  '<button type="button" data-road="big" class="' + (!isBead ? 'on' : '') + '">Cầu chính</button>' +
                  '<button type="button" data-road="bead" class="' + (isBead ? 'on' : '') + '">Cầu hạt</button>' +
                '</div>' +
              '</div>' +
              '<div class="bcr-road-scroll"><div class="bcr-road-grid" style="--cols:' + cols + '">' + roadHtml + '</div></div>' +
              '<div class="bcr-score-strip">' +
                '<div class="bcr-sc banker"><i></i><span>Banker</span><b>' + cur.counts.B + '</b></div>' +
                '<div class="bcr-sc player"><i></i><span>Player</span><b>' + cur.counts.P + '</b></div>' +
                '<div class="bcr-sc tie"><i></i><span>Hòa</span><b>' + cur.counts.T + '</b></div>' +
              '</div>' +
            '</div>' +
            '<div class="bcr-hist-box">' +
              '<div class="bcr-hist-head"><strong>Lịch sử 24 ván gần nhất</strong><span>' + (cur.predStats && cur.predStats.total ? ('AI Đúng ' + cur.predStats.win + '/' + cur.predStats.total + ' (' + cur.predStats.rate + '%)') : ('Tổng ' + cur.total + ' ván')) + '</span></div>' +
              '<div class="bcr-hist-pills">' +
                (String(cur.recent || cur.seq || '').slice(-24).split('').map(function (ch, idx, arr) {
                  var cCls = ch === 'B' ? 'banker' : (ch === 'P' ? 'player' : 'tie');
                  return '<span class="bcr-hp ' + cCls + (idx === arr.length - 1 ? ' latest' : '') + '">' + ch + '</span>';
                }).join('') || '<span class="muted-txt">Chưa có ván nào</span>') +
              '</div>' +
              (Array.isArray(cur.predHistory) && cur.predHistory.length ? (
                '<div class="bcr-pred-hist">' +
                  cur.predHistory.slice(-10).map(function (h) {
                    var hc = h.hit === true ? 'hit' : (h.hit === false ? 'miss' : 'tie');
                    var hm = h.hit === true ? '✓' : (h.hit === false ? '×' : '·');
                    return '<span class="ab-pred-pill ' + hc + '">#' + h.round + ' ' + h.pick + '→' + h.actual + ' ' + hm + '</span>';
                  }).join('') +
                '</div>'
              ) : '') +
            '</div>' +
          '</article>';

        if ($('bcrBackLobby')) {
          $('bcrBackLobby').onclick = function () {
            playSfx('click');
            state.bcrView = 'lobby';
            renderDualShell();
          };
        }
        box.querySelectorAll('[data-road]').forEach(function (b) {
          b.onclick = function () {
            playSfx('click');
            state.bcrRoadType = b.getAttribute('data-road') || 'big';
            renderBaccaratPanels();
          };
        });
        return;
      }
    }

    var q = String(state.bcrSearch || '').trim().toLowerCase();
    var filtered = q ? tables.filter(function (t) { return ('baccarat ' + t.table).toLowerCase().indexOf(q) >= 0; }) : tables;

    box.innerHTML =
      '<article class="robot-panel bcr-studio">' +
        '<div class="bcr-lobby-top">' +
          '<div><strong>Sảnh Baccarat Live</strong><small>' + filtered.length + '/' + tables.length + ' bàn đang mở · ' + state.fps + ' FPS · ' + pingTxt + '</small></div>' +
          '<input class="bcr-search-inp" id="bcrSearchInp" type="search" value="' + escapeHTML(state.bcrSearch) + '" placeholder="Tìm bàn (11, C01…)">' +
        '</div>' +
        '<div class="bcr-lobby-grid">' +
          filtered.map(function (t) {
            var pCls = t.pick === 'B' ? 'banker' : 'player';
            return '<button type="button" class="bcr-lobby-tile" data-bcr-open="' + escapeHTML(t.table) + '">' +
              '<div class="bcr-tile-head"><strong>Baccarat ' + escapeHTML(t.table) + '</strong><span>' + t.total + ' ván</span></div>' +
              '<div class="bcr-tile-mid">' +
                '<div class="bcr-tile-portrait"><img src="nhan-vien-chia-bai.webp" alt="" loading="lazy"></div>' +
                bcrMiniRoadHtml(t.seq) +
              '</div>' +
              '<div class="bcr-tile-foot">' +
                '<div class="bcr-tile-stats">' +
                  '<span class="bcr-ts banker"><b>B</b>' + t.counts.B + '</span>' +
                  '<span class="bcr-ts player"><b>P</b>' + t.counts.P + '</span>' +
                  '<span class="bcr-ts tie"><b>T</b>' + t.counts.T + '</span>' +
                '</div>' +
                '<div class="bcr-tile-next ' + pCls + '"><span>' + (t.pick === 'B' ? 'Banker' : 'Player') + ' · ' + t.pct + '%</span> ›</div>' +
              '</div>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</article>';

    if ($('bcrSearchInp')) {
      $('bcrSearchInp').oninput = function (e) {
        state.bcrSearch = e.target.value || '';
        renderBaccaratPanels();
        var el = $('bcrSearchInp');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      };
    }
    box.querySelectorAll('[data-bcr-open]').forEach(function (btn) {
      btn.onclick = function () {
        playSfx('click');
        state.bcrTable = btn.getAttribute('data-bcr-open') || '';
        state.bcrView = 'detail';
        renderDualShell();
        updateGameOverlayHud();
      };
    });
  }

  function renderXoSoPanels() {
    var box = $('dualPanels');
    if (!box) return;
    var data = state.xosoData;
    var pingTxt = state.xosoLatency != null ? state.xosoLatency + 'ms' : 'LIVE';
    if (!data || !data.regions) {
      box.innerHTML = '<article class="robot-panel xs-studio"><div class="bcr-lobby-top"><div><strong>AI Soi Cầu Xổ Số 3 Miền</strong><small>Đang tải kết quả & dữ liệu 7 ngày gần nhất…</small></div></div></article>';
      return;
    }
    var regKey = state.xosoRegion || 'mb';
    var reg = data.regions[regKey] || data.regions.mb || {};
    var pred = reg.prediction || {};
    var stations = Array.isArray(reg.stations) ? reg.stations : [];
    var stIdx = Math.min(state.xosoStationIdx || 0, Math.max(0, stations.length - 1));
    var st = stations[stIdx] || null;
    var giai = (st && st.giai) || {};

    var PRIZE_ROWS = [
      ['giai_dac_biet', 'ĐB', true],
      ['giai_1', 'G1', false],
      ['giai_2', 'G2', false],
      ['giai_3', 'G3', false],
      ['giai_4', 'G4', false],
      ['giai_5', 'G5', false],
      ['giai_6', 'G6', false],
      ['giai_7', 'G7', false],
      ['giai_8', 'G8', false]
    ];

    var prizeHtml = PRIZE_ROWS.map(function (row) {
      var arr = Array.isArray(giai[row[0]]) ? giai[row[0]] : [];
      if (!arr.length) return '';
      return '<div class="xs-prize-row' + (row[2] ? ' is-db' : '') + '">' +
        '<span class="xs-prize-lbl">' + row[1] + '</span>' +
        '<div class="xs-prize-nums">' + arr.map(function (n) { return '<b>' + escapeHTML(n) + '</b>'; }).join('') + '</div>' +
      '</div>';
    }).join('') || '<p class="muted-txt" style="padding:12px">Đang chờ mở thưởng hôm nay...</p>';

    var dauBuckets = (st && st.dauStats) || {};
    var dauHtml = '';
    for (var d = 0; d < 10; d++) {
      var list = dauBuckets[String(d)] || [];
      dauHtml += '<div class="xs-dau-row"><span>Đầu ' + d + '</span><b>' + (list.length ? list.map(escapeHTML).join(', ') : '—') + '</b></div>';
    }

    var histHtml = (reg.historyDays || []).map(function (h) {
      return '<div class="xs-hist-item"><span>' + escapeHTML(h.ngay || '—') + '</span><small>' + escapeHTML(h.ten_dai || '') + '</small><b>' + escapeHTML(h.db || '—') + '</b></div>';
    }).join('');

    box.innerHTML =
      '<article class="robot-panel xs-studio">' +
        '<div class="xs-top">' +
          '<div>' +
            '<strong>🎱 AI Soi Cầu Xổ Số 3 Miền</strong>' +
            '<small>' + escapeHTML(reg.ten_mien || '') + ' · Ngày ' + escapeHTML(reg.ngay || data.ngay || '—') + ' · ' + pingTxt + (reg.dang_cho_ket_qua_hom_nay ? ' · ⏳ Chờ KQ hôm nay' : '') + '</small>' +
          '</div>' +
          '<button type="button" class="btn ghost sm" id="xsRefreshBtn">↻ CẬP NHẬT</button>' +
        '</div>' +

        '<div class="xs-reg-tabs">' +
          [['mb', 'Miền Bắc'], ['mn', 'Miền Nam'], ['mt', 'Miền Trung']].map(function (it) {
            return '<button type="button" class="cat-pill' + (regKey === it[0] ? ' on' : '') + '" data-xs-reg="' + it[0] + '">' + it[1] + '</button>';
          }).join('') +
        '</div>' +

        (stations.length > 1 ? (
          '<div class="xs-station-tabs">' +
            stations.map(function (s, idx) {
              return '<button type="button" class="xs-st-pill' + (idx === stIdx ? ' on' : '') + '" data-xs-st="' + idx + '">' + escapeHTML(s.ten_dai || s.ma_dai) + '</button>';
            }).join('') +
          '</div>'
        ) : '') +

        '<div class="xs-pred-card">' +
          '<div class="xs-pred-head">' +
            '<span>DỰ ĐOÁN AI VIP · ' + escapeHTML(pred.cau || 'SOI CẦU 7 NGÀY') + '</span>' +
            '<b>Độ tin cậy: ' + (pred.pct || 70) + '%</b>' +
          '</div>' +
          '<div class="xs-pred-grid">' +
            '<div class="xs-pred-box hot"><small>BẠCH THỦ ĐỀ</small><strong>' + escapeHTML(pred.bachThuDe || pred.bachThu || '—') + '</strong></div>' +
            '<div class="xs-pred-box hot"><small>BẠCH THỦ LÔ</small><strong>' + escapeHTML(pred.bachThuLo || pred.bachThu || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>SONG THỦ LÔ</small><strong>' + escapeHTML((pred.songThu || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>SONG THỦ ĐỀ</small><strong>' + escapeHTML((pred.songThuDe || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ XIÊN 2</small><strong>' + escapeHTML((pred.xien2 || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ XIÊN 3</small><strong>' + escapeHTML((pred.xien3 || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ XIÊN 4</small><strong>' + escapeHTML((pred.xien4 || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ KÉP ĐẸP</small><strong>' + escapeHTML((pred.loKep || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ RƠI HÔM NAY</small><strong>' + escapeHTML((pred.loRoi || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>LÔ KHUNG 2 NGÀY</small><strong>' + escapeHTML((pred.loKhung2N || []).join(' - ') || '—') + '</strong></div>' +
            '<div class="xs-pred-box"><small>CHẠM ĐỀ · TỔNG ĐỀ</small><strong>C' + escapeHTML((pred.chamDe || []).join('/')) + ' · T' + escapeHTML((pred.tongDe || []).join('/')) + '</strong></div>' +
            '<div class="xs-pred-box"><small>3 CÀNG ĐỀ</small><strong>' + escapeHTML((pred.baCangList || [pred.baCang]).join(' - ') || '—') + '</strong></div>' +
          '</div>' +
          '<div class="xs-sub-row">' +
            (pred.bacNhoNote ? '<div><small>🧠 Bạc nhớ:</small> <b style="color:#fde68a">' + escapeHTML(pred.bacNhoNote) + '</b></div>' : '') +
            '<div><small>🎯 Dàn Đề 10 số:</small> ' + (pred.danDe10 || []).map(function (n) { return '<span class="xs-chip win">' + escapeHTML(n) + '</span>'; }).join('') + '</div>' +
            '<div><small>🔥 Top Lô 7 ngày:</small> ' + (pred.topLo || []).map(function (x) { return '<span class="xs-chip win">' + escapeHTML(x.num) + '</span>'; }).join('') + '</div>' +
            '<div><small>❄️ Lô Gan lâu chưa về:</small> ' + (pred.loGan || []).map(function (x) { return '<span class="xs-chip gan">' + escapeHTML(x.num) + ' (' + x.daysAbsent + 'n)</span>'; }).join('') + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="xs-cols">' +
          '<div class="xs-board">' +
            '<div class="xs-sec-title">KẾT QUẢ ' + escapeHTML((st && st.ten_dai) || reg.ten_mien || '').toUpperCase() + ' (' + escapeHTML(reg.ngay || '') + ')</div>' +
            prizeHtml +
          '</div>' +
          '<div class="xs-side">' +
            '<div class="xs-sec-title">THỐNG KÊ ĐẦU LÔ 0–9</div>' +
            '<div class="xs-dau-grid">' + dauHtml + '</div>' +
            (histHtml ? '<div class="xs-sec-title" style="margin-top:12px">GIẢI ĐẶC BIỆT 7 NGÀY</div><div class="xs-hist-list">' + histHtml + '</div>' : '') +
          '</div>' +
        '</div>' +
      '</article>';

    if ($('xsRefreshBtn')) $('xsRefreshBtn').onclick = function () { playSfx('click'); refreshDual(true); };
    box.querySelectorAll('[data-xs-reg]').forEach(function (b) {
      b.onclick = function () {
        playSfx('click');
        state.xosoRegion = b.getAttribute('data-xs-reg') || 'mb';
        state.xosoStationIdx = 0;
        renderXoSoPanels();
      };
    });
    box.querySelectorAll('[data-xs-st]').forEach(function (b) {
      b.onclick = function () {
        playSfx('click');
        state.xosoStationIdx = Number(b.getAttribute('data-xs-st') || 0);
        renderXoSoPanels();
      };
    });
  }

  function renderDualShell() {
    var box = $('dualPanels');
    if (!box) return;
    var modes = availableModes();
    var isBcr = state.game === 'baccarat';
    var isXs = state.game === 'xoso';
    $('activeGameName').textContent = String(gameObj().name || state.game).toUpperCase();
    $('activeGameModes').textContent = isXs ? 'SOI CẦU 3 MIỀN · BẮC · NAM · TRUNG' : (isBcr ? 'NHIỀU BÀN LIVE · BANKER / PLAYER' : (modes.length > 1 ? '2 CHẾ ĐỘ · DỮ LIỆU ĐỘC LẬP' : (modes.length ? modeName(modes[0]) : 'CHƯA CÓ NGUỒN')));
    if ($('activeGameLogo')) $('activeGameLogo').src = LOGOS[state.game] || 'bieu-tuong-thuong-hieu.webp';
    if ($('activeGameNote')) $('activeGameNote').textContent = isXs
      ? 'Xem soi cầu Bạch Thủ, Song Thủ, Lô Xiên, Chạm Đề & bảng kết quả 3 miền ngay bên dưới.'
      : (isBcr ? 'Chọn 1 bàn Baccarat bên dưới để xem bảng cầu và bật cửa sổ nổi PiP.' : (GAME_NOTES[state.game] || 'Chọn Mở PiP hoặc Mở Game.'));
    if ($('btnOpenChoice')) $('btnOpenChoice').hidden = isBcr || isXs;
    if ($('btnPipChoice')) $('btnPipChoice').hidden = isBcr || isXs;
    if (isXs) {
      renderXoSoPanels();
      return;
    }
    if (isBcr) {
      renderBaccaratPanels();
      return;
    } else if ($('btnPipChoice')) {
      $('btnPipChoice').disabled = false;
      var copyB2 = $('btnPipChoice').querySelector('.choice-copy b');
      var copyS2 = $('btnPipChoice').querySelector('.choice-copy small');
      if (copyB2) copyB2.textContent = 'BẬT CỬA SỔ NỔI (PIP)';
      if (copyS2) copyS2.textContent = 'Xem bảng cầu nổi bên ngoài khi chuyển sang app khác';
    }
    box.classList.toggle('single', modes.length === 1);
    document.documentElement.style.setProperty('--game-accent', gameObj().accent || '#4fdfbf');

    box.innerHTML = modes.map(function (mode) {
      var k = modeKey(mode);
      return '<article class="robot-panel" data-mode="' + mode + '" id="dual-' + mode + '">' +
        '<div class="robot-panel-top"><span class="robot-mode">' + modeName(mode) + '</span>' +
        '<span class="robot-tele" id="dualTele' + k + '">' + state.fps + ' FPS · --ms</span>' +
        '<span class="robot-source" id="dualStatus' + k + '"><i></i> ĐANG KẾT NỐI</span></div>' +
        '<div class="robot-panel-main"><span class="mini-bot-card-ico" aria-hidden="true"><svg width="46" height="46" viewBox="0 0 32 32" fill="none"><rect x="5" y="8" width="22" height="17" rx="6" fill="#0f172a" stroke="#f7be38" stroke-width="1.8"/><line x1="16" y1="2.5" x2="16" y2="8" stroke="#f7be38" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="2.5" r="2" fill="#34d399"/><circle cx="11.5" cy="16.5" r="2.2" fill="#38bdf8"/><circle cx="20.5" cy="16.5" r="2.2" fill="#38bdf8"/><rect x="10.5" y="20.5" width="11" height="2" rx="1" fill="#f7be38"/></svg></span><div class="robot-panel-data">' +
        '<small>PHIÊN KẾ TIẾP</small><strong class="robot-session" id="dualSid' + k + '">—</strong>' +
        '<b class="robot-pick waiting" id="dualPick' + k + '">ĐANG TẢI</b>' +
        '<small class="robot-score" id="dualScore' + k + '">ĐIỂM TÍN HIỆU —</small></div></div>' +
        '<div class="sicbo-sums-row" id="dualSums' + k + '" hidden></div>' +
        '<div class="robot-track"><i id="dualBar' + k + '"></i></div>' +
        '<div class="pred-dots" id="dualDots' + k + '" hidden></div>' +
        '<div class="robot-panel-foot"><span id="dualFoot' + k + '">Đang đồng bộ dữ liệu</span><span class="robot-state" id="dualGuard' + k + '">LIVE</span></div>' +
        '</article>';
    }).join('');
  }

  function paintDualMode(mode, view) {
    var k = modeKey(mode), pred = view && view.pred, feed = (view && view.feed) || {};
    var status = $('dualStatus' + k), sid = $('dualSid' + k), pick = $('dualPick' + k);
    var score = $('dualScore' + k), bar = $('dualBar' + k), foot = $('dualFoot' + k);
    var guard = $('dualGuard' + k), tele = $('dualTele' + k), dots = $('dualDots' + k);
    if (!pick) return;

    var live = feed.sourceStatus === 'live';
    var latency = feed.latencyMs != null ? feed.latencyMs : state.pingMs;
    if (latency != null) state.pingByGame[state.game] = latency;
    if (tele) tele.textContent = state.fps + ' FPS · ' + (latency != null ? latency + 'ms' : '--ms');

    if (status) {
      status.className = 'robot-source ' + (live ? 'is-live' : '');
      status.innerHTML = '<i></i> ' + (live ? 'LIVE' : feed.sourceStatus === 'stale' ? 'DỮ LIỆU CŨ' : 'OFFLINE');
    }

    // Predicted-only history: if empty, keep hidden (show nothing)
    var predHist = Array.isArray(view && view.recentPredicted) ? view.recentPredicted : [];
    if (dots) {
      if (!predHist.length) {
        dots.hidden = true;
        dots.innerHTML = '';
      } else {
        dots.hidden = false;
        dots.innerHTML = '<span class="pred-dots-lbl">ĐÃ DỰ ĐOÁN:</span>' + predHist.slice(-10).map(function (r) {
          var isT = r.pick === 'T';
          var cls = (isT ? 't' : 'x') + (r.hit === true ? ' hit' : (r.hit === false ? ' miss' : ''));
          return '<i class="pdot ' + cls + '" title="Phiên #' + escapeHTML(r.session) + '">' + (isT ? 'T' : 'X') + '</i>';
        }).join('');
      }
    }

    if (!pred || (pred.pick !== 'T' && pred.pick !== 'X')) {
      sid.textContent = '—';
      pick.textContent = 'ĐANG TẢI';
      pick.className = 'robot-pick waiting';
      score.textContent = 'CHỜ DỮ LIỆU PHIÊN';

    var sumsEl = $('dualSums' + k);
    if (sumsEl) {
      if (pred && Array.isArray(pred.topSums) && pred.topSums.length) {
        sumsEl.hidden = false;
        sumsEl.innerHTML = '<span>3 TỔNG DỄ RA:</span>' + pred.topSums.map(function (n) { return '<b>' + n + '</b>'; }).join('');
      } else {
        sumsEl.hidden = true;
        sumsEl.innerHTML = '';
      }
    }      bar.style.width = '0%';
      foot.textContent = feed.error ? 'Đang thử kết nối lại API…' : 'Đang đồng bộ phiên mới';
      guard.textContent = live ? 'LIVE' : 'SYNC';
      return;
    }

    if (state.clock.sid !== pred.session) {
      var now = Date.now();
      if (state.clock.sid != null && state.clock.at) {
        var gap = (now - state.clock.at) / 1000;
        if (gap > 8 && gap < 420) {
          state.clock.gaps.push(gap);
          if (state.clock.gaps.length > 6) state.clock.gaps.shift();
        }
      }
      state.clock.sid = pred.session;
      state.clock.at = now;
    }

    var isT = pred.pick === 'T';
    sid.textContent = '#' + String(pred.session || '—');
    pick.textContent = isT ? 'TÀI' : 'XỈU';
    pick.className = 'robot-pick ' + (isT ? 'tai' : 'xiu');
    score.textContent = (pred.pct != null ? Number(pred.pct).toFixed(1) + '%' : '—') + ' · TIN CẬY' + (pred.cau ? ' · ' + pred.cau : '');
    bar.style.width = Math.max(8, Math.min(100, Number(pred.pct) || 55)) + '%';
    foot.textContent = live ? 'Dự đoán liên tục mọi phiên' : 'Đang đồng bộ nguồn';
    guard.textContent = live ? 'LIVE' : 'SYNC';
  }

  function updateGameOverlayHud() {
    var box = $('gpdModes');
    if (!box) return;
    if (state.game === 'baccarat') {
      var t = (state.bcrTables || []).filter(function (x) { return x.table === state.bcrTable; })[0] || (state.bcrTables || [])[0];
      if (!t) { box.innerHTML = '<div class="gpd-mode-box"><small>ĐANG TẢI BACCARAT…</small></div>'; return; }
      var cls = t.pick === 'B' ? 'tai' : 'xiu';
      box.innerHTML = '<div class="gpd-mode-box">' +
        '<div class="gpd-m-top"><span>BÀN ' + escapeHTML(t.table) + '</span><span>' + escapeHTML(t.cau) + '</span></div>' +
        '<div class="gpd-m-pick ' + cls + '">' + escapeHTML(t.pickLabel) + '</div>' +
        '<div class="gpd-m-sub">' + t.pct + '% · ' + (state.bcrLatency != null ? state.bcrLatency + 'ms' : '--ms') + '</div>' +
      '</div>';
      return;
    }
    var modes = availableModes();
    box.innerHTML = modes.map(function (mode) {
      var v = state.dualViews[mode] || {};
      var p = v.pred || {};
      var f = v.feed || {};
      var isT = p.pick === 'T', isX = p.pick === 'X';
      var pickTxt = isT ? 'TÀI' : isX ? 'XỈU' : 'ĐANG TẢI';
      var cls = isT ? 'tai' : isX ? 'xiu' : '';
      var ping = f.latencyMs != null ? f.latencyMs + 'ms' : '--ms';
      return '<div class="gpd-mode-box">' +
        '<div class="gpd-m-top"><span>' + modeName(mode) + '</span><span>#' + escapeHTML(p.session || '—') + '</span></div>' +
        '<div class="gpd-m-pick ' + cls + '">' + pickTxt + '</div>' +
        '<div class="gpd-m-sub">' + (p.pct != null ? Number(p.pct).toFixed(1) + '%' : '—') + (Array.isArray(p.topSums) && p.topSums.length ? ' · Tổng: ' + p.topSums.join('·') : '') + ' · ' + ping + '</div>' +
        '</div>';
    }).join('');
  }

  function refreshDual(force) {
    if (!state.key && !state.user) return Promise.resolve();
    var game = state.game, modes = availableModes(), reqId = ++state.dualRequest;
    if (game === 'xoso') {
      var xu = (CFG.apiBase || '/api') + '/xoso' + (force ? '?force=1&t=' : '?t=') + Date.now();
      return fetchJSON(xu, 15000, { 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() })
        .then(function (j) {
          if (reqId !== state.dualRequest || state.game !== 'xoso') return;
          if (j && j.ok) {
            state.xosoData = j.xoso || null;
            state.xosoLatency = j.latencyMs != null ? j.latencyMs : state.pingMs;
            renderXoSoPanels();
            updateTelemetryUI();
          }
        }).catch(function () {});
    }
    if (game === 'baccarat') {
      var bu = (CFG.apiBase || '/api') + '/baccarat' + (force ? '?force=1&t=' : '?t=') + Date.now();
      return fetchJSON(bu, 9000, { 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() })
        .then(function (j) {
          if (reqId !== state.dualRequest || state.game !== 'baccarat') return;
          if (j && j.ok) {
            state.bcrTables = j.tables || [];
            state.bcrLatency = j.latencyMs != null ? j.latencyMs : state.pingMs;
            renderBaccaratPanels();
            updateGameOverlayHud();
            updateTelemetryUI();
          }
        }).catch(function () {});
    }
    if (!modes.length) { renderDualShell(); return Promise.resolve(); }
    return Promise.all(modes.map(function (mode) {
      var u = (CFG.apiBase || '/api') + '/state?game=' + encodeURIComponent(game) + '&mode=' + encodeURIComponent(mode) + (force ? '&force=1' : '') + '&t=' + Date.now();
      return fetchJSON(u, 9000, { 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() })
        .then(function (view) {
          if (reqId !== state.dualRequest || game !== state.game) return;
          if (view && view.ok) state.dualViews[mode] = view;
        }).catch(function (err) {
          if (reqId !== state.dualRequest || game !== state.game) return;
          if (err && /http 401|http 403/.test(err.message || '')) {
            L.drop(); state.key = null; state.dualRequest++; stopLoop(); showGate(); toast('Key đã hết hạn hoặc bị khóa');
            return;
          }
          state.dualViews[mode] = { feed: { sourceStatus: 'offline', error: 'network' }, pred: null };
        });
    })).then(function () {
      if (reqId !== state.dualRequest || game !== state.game) return;
      modes.forEach(function (mode) { paintDualMode(mode, state.dualViews[mode]); });
      updateGameOverlayHud();
      var liveCount = modes.filter(function (m) { var v = state.dualViews[m]; return v && v.feed && v.feed.sourceStatus === 'live'; }).length;
      var badge = $('liveBadge');
      if (badge) {
        badge.className = 'live ' + (liveCount === modes.length && modes.length ? 'is-live' : liveCount ? 'is-partial' : 'is-warn');
        badge.innerHTML = '<i></i>' + (modes.length && liveCount === modes.length ? 'LIVE' : liveCount ? (liveCount + '/' + modes.length + ' LIVE') : 'OFFLINE');
      }
      updateTelemetryUI();
    });
  }

  function startLoop() {
    stopLoop();
    renderDualShell();
    refreshDual(false);
    state.timer = setInterval(function () {
      if (document.hidden && !document.pictureInPictureElement && !(nativePip && nativePip.isOpen())) return;
      refreshDual(false);
    }, REFRESH);
  }
  function stopLoop() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }

  function selectGame(id) {
    if (!id) return;
    if (!requireVipAccess()) return;
    var nextGame = gameObj(id);
    if (nextGame && nextGame.maintenance) { toast('Sảnh ' + nextGame.name + ' đang bảo trì, vui lòng quay lại sau!', 'warn'); return; }
    if (id !== 'baccarat' && id !== 'xoso' && (!nextGame.feeds || !Object.keys(nextGame.feeds).length)) return;
    stopLoop();
    closeNativePip();
    state.dualRequest++;
    state.game = id;
    state.mode = nextGame.feeds[state.mode] ? state.mode : firstModeFor(nextGame);
    state.dualViews = Object.create(null);
    state.clock = { sid: null, at: 0, gaps: [] };
    if (id === 'baccarat') { state.bcrView = 'lobby'; playBaccaratIntro(); }
    setScreen('choice');
    startLoop();
  }

  function showGameList() {
    stopLoop();
    state.dualRequest++;
    closeNativePip();
    closeGameOverlayOnly();
    setScreen('list');
    renderGames();
  }

  /* ================= Native System PiP ================= */
  function getPipState() {
    if (state.tab === 'autobet') {
      var s = autoBetStateCache || {};
      var lc = state.dualViews && state.dualViews.md5 ? state.dualViews.md5 : {};
      var pred = lc.pred || {};
      var logs = Array.isArray(s.log) ? s.log.slice(0, 5).map(function (r) {
        return { level: r.level || 'info', text: new Date(r.at || Date.now()).toLocaleTimeString('vi-VN') + ' · ' + (r.message || '') };
      }) : [{ level: 'info', text: 'Chưa có nhật ký cược.' }];
      return {
        game: 'LC79 AUTO CƯỢC',
        accent: '#4ade80',
        pingMs: state.pingByGame.lc79 != null ? state.pingByGame.lc79 : state.pingMs,
        live: !!s.connected,
        modes: [{
          isAutoLog: true,
          label: 'LC79 MD5 AUTO',
          sessionId: pred.session || s.pendingSession || '—',
          prediction: pred.pick || '',
          balanceTxt: Number(s.balance || 0).toLocaleString('vi-VN') + 'đ',
          profitNum: Number(s.profit || 0),
          profitTxt: (Number(s.profit || 0) >= 0 ? '+' : '') + Number(s.profit || 0).toLocaleString('vi-VN') + 'đ',
          status: s.autoEnabled ? 'ĐANG CHẠY' : (s.connected ? 'ĐÃ KẾT NỐI' : 'CHỜ KẾT NỐI'),
          autoLogs: logs,
          accent: '#4ade80'
        }]
      };
    }
    var game = gameObj();
    if (state.game === 'baccarat') {
      var bt = (state.bcrTables || []).filter(function (x) { return x.table === state.bcrTable; })[0] || (state.bcrTables || [])[0];
      var bHist = bt ? String(bt.seq || '').slice(-12).split('').map(function (ch, idx) { return { side: ch === 'T' ? 'TIE' : ch, session: idx + 1 }; }) : [];
      return {
        game: 'BACCARAT' + (bt ? ' · BÀN ' + bt.table : ''),
        accent: game.accent || '#fb7185',
        pingMs: state.bcrLatency != null ? state.bcrLatency : state.pingMs,
        live: !!(state.bcrTables && state.bcrTables.length),
        modes: [{
          label: bt ? ('BÀN ' + bt.table) : 'BACCARAT',
          sessionId: bt ? (bt.total + ' VÁN') : '—',
          prediction: bt ? bt.pick : '',
          skip: false,
          cau: bt ? bt.cau : '',
          confidence: bt ? bt.pct : null,
          expiresAt: Date.now() + 30000,
          cycleSeconds: 30,
          history: bHist,
          wrongStreak: 0,
          latencyMs: state.bcrLatency != null ? state.bcrLatency : state.pingMs,
          live: !!(state.bcrTables && state.bcrTables.length),
          status: 'LIVE',
          accent: '#fb7185'
        }]
      };
    }
    var modes = availableModes().map(function (mode) {
      var view = state.dualViews[mode] || {};
      var pred = view.pred || {};
      var feed = view.feed || {};
      var stats = view.stats || {};
      var pipClock = state.pipClocks[mode];
      if (!pipClock || pipClock.sid !== pred.session) {
        pipClock = state.pipClocks[mode] = { sid: pred.session, at: Date.now() };
      }
      var startedAt = state.clock.sid === pred.session && state.clock.at ? state.clock.at : pipClock.at;
      // Only pass live predicted history (empty if none)
      var history = Array.isArray(view.recentPredicted) ? view.recentPredicted : [];
      return {
        label: modeName(mode),
        sessionId: pred.session || '—',
        prediction: pred.pick || '',
        skip: false,
        cau: pred.cau || '',
        topSums: Array.isArray(pred.topSums) ? pred.topSums : [],
        confidence: pred.pct == null ? null : Number(pred.pct),
        expiresAt: startedAt + avgGap() * 1000,
        cycleSeconds: avgGap(),
        history: history.slice(-12),
        wrongStreak: Number(stats.streak || 0),
        latencyMs: feed.latencyMs != null ? feed.latencyMs : state.pingMs,
        live: feed.sourceStatus === 'live',
        status: feed.sourceStatus === 'live' ? 'LIVE' : 'SYNC',
        accent: game.accent || '#4fdfbf'
      };
    });
    return {
      game: game.name || state.game,
      accent: game.accent,
      pingMs: state.pingByGame[state.game] != null ? state.pingByGame[state.game] : state.pingMs,
      live: modes.some(function (m) { return m.live; }),
      modes: modes
    };
  }

  function openNativePip() {
    if (!state.key && !state.user) { showGate(); return; }
    if (state.screen === 'list' && state.tab !== 'autobet') { toast('Hãy chọn game trước khi mở PiP'); return; }
    if (state.game === 'baccarat' && (state.bcrView !== 'detail' || !state.bcrTable)) {
      toast('Hãy bấm chọn 1 bàn Baccarat bên dưới trước khi bật PiP!', 'warn');
      return;
    }
    startLoop();
    if (!nativePip) { toast('Đang khởi tạo PiP, thử bấm lại sau 1 giây', 'warn'); return; }
    nativePip.open().then(function () {
      state.pipActive = true;
    }).catch(function () {
      toast('Hãy mở bằng trình duyệt Safari (iPhone) hoặc Chrome (Android) để dùng PiP nổi ngoài màn hình!', 'warn');
    });
  }
  function closeNativePip() {
    if (nativePip && nativePip.isOpen()) nativePip.close().catch(function () {});
    state.pipActive = false;
  }

  /* ================= Game Overlay & Draggable HUD ================= */
  var gameTimer = null;
  function openGame() {
    if (!state.key && !state.user) { showGate(); return; }
    var g = gameObj();
    if (!g.play) { toast('Sảnh này chưa có link'); return; }
    closeNativePip();
    state.screen = 'game';
    var ov = $('gameOv'), f = $('gameFrame'), load = $('gLoad'), fall = $('gFall');
    fall.hidden = true;
    load.style.display = 'grid';
    ov.classList.add('on');
    document.body.style.overflow = 'hidden';
    f.src = g.play;
    clearTimeout(gameTimer);
    gameTimer = setTimeout(function () {
      if (!ov.classList.contains('on')) return;
      load.style.display = 'none';
      fall.hidden = false;
    }, 9000);
    f.onload = function () {
      clearTimeout(gameTimer);
      setTimeout(function () { load.style.display = 'none'; }, 300);
    };
    startLoop();
    updateGameOverlayHud();
  }

  function closeGameOverlayOnly() {
    clearTimeout(gameTimer);
    if ($('gameOv').classList.contains('on')) {
      $('gameOv').classList.remove('on');
      $('gameFrame').src = 'about:blank';
      document.body.style.overflow = '';
      $('gLoad').style.display = 'grid';
      $('gFall').hidden = true;
    }
  }

  function closeGame() {
    closeGameOverlayOnly();
    setScreen('choice');
  }

  function makeDraggable(el, handle) {
    if (!el || !handle) return;
    var dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      var rect = el.getBoundingClientRect();
      ox = rect.left; oy = rect.top;
      el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.left = ox + 'px'; el.style.top = oy + 'px';
      if (handle.setPointerCapture) { try { handle.setPointerCapture(e.pointerId); } catch (err) {} }
    });
    handle.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var nx = Math.max(6, Math.min(window.innerWidth - el.offsetWidth - 6, ox + (e.clientX - sx)));
      var ny = Math.max(6, Math.min(window.innerHeight - el.offsetHeight - 6, oy + (e.clientY - sy)));
      el.style.left = nx + 'px'; el.style.top = ny + 'px';
    });
    handle.addEventListener('pointerup', function () { dragging = false; });
    handle.addEventListener('pointercancel', function () { dragging = false; });
  }

  function initHudDrag() {
    var dock = $('gamePredictDock'), handle = $('gpdDragHandle');
    if (!dock || !handle) return;
    var dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      dragging = true;
      sx = e.clientX; sy = e.clientY;
      var rect = dock.getBoundingClientRect();
      ox = rect.left; oy = rect.top;
      dock.style.bottom = 'auto';
      dock.style.left = ox + 'px';
      dock.style.top = oy + 'px';
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var nx = Math.max(6, Math.min(window.innerWidth - dock.offsetWidth - 6, ox + (e.clientX - sx)));
      var ny = Math.max(6, Math.min(window.innerHeight - dock.offsetHeight - 6, oy + (e.clientY - sy)));
      dock.style.left = nx + 'px';
      dock.style.top = ny + 'px';
    });
    handle.addEventListener('pointerup', function () { dragging = false; });
  }

  /* ================= Wallet, QR Top-up & Package Store ================= */
  var currentQrOrder = null;
  var qrCountdownTimer = null;
  var walletPollTimer = null;
  var seenApprovedOrderIds = {};

  function showDepositSuccessModal(info) {
    var existing = document.getElementById('depOkOv');
    if (existing) existing.remove();
    var ov = document.createElement('div');
    ov.id = 'depOkOv';
    ov.className = 'dep-ok-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="dep-ok-card">' +
        '<div class="dep-ok-icon">' +
          '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
        '</div>' +
        '<span class="dep-ok-kicker">GIAO DỊCH HOÀN TẤT</span>' +
        '<h3>Nạp Tiền Thành Công!</h3>' +
        '<div class="dep-ok-amt">+' + Number(info.amount || 0).toLocaleString('vi-VN') + 'đ</div>' +
        '<div class="dep-ok-meta">' +
          '<div class="dep-ok-row"><span>Mã chuyển khoản</span><b>' + escapeHTML(info.code || '—') + '</b></div>' +
          '<div class="dep-ok-row"><span>Số dư hiện tại</span><b style="color:var(--gold)">' + Number(info.balance || 0).toLocaleString('vi-VN') + 'đ</b></div>' +
        '</div>' +
        '<button type="button" class="dep-ok-btn" id="depOkClose">TUYỆT VỜI · ĐÓNG</button>' +
      '</div>';
    document.body.appendChild(ov);
    var close = function () { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); };
    ov.onclick = function (e) { if (e.target === ov) close(); };
    var btn = document.getElementById('depOkClose');
    if (btn) btn.onclick = close;
  }

  function startWalletPoll() {
    if (walletPollTimer) return;
    walletPollTimer = setInterval(function () {
      if (!state.user) return;
      var hasPending = !!(currentQrOrder && currentQrOrder.status === 'pending');
      if (!hasPending && state.tab !== 'wallet') return;
      fetchJSON((CFG.apiBase || '/api') + '/wallet/info?t=' + Date.now(), 5000).then(function (j) {
        if (!j || !j.ok || !j.user) return;
        var prevBal = Number((state.user && state.user.walletBalance) || 0);
        var newBal = Number(j.user.walletBalance || 0);
        var orders = j.orders || [];
        var newlyApproved = null;
        orders.forEach(function (o) {
          if (o && o.status === 'approved' && !seenApprovedOrderIds[o.id]) {
            seenApprovedOrderIds[o.id] = true;
            if (currentQrOrder && currentQrOrder.id === o.id) newlyApproved = o;
            else if (newBal > prevBal) newlyApproved = o;
          }
        });
        state.user = j.user;
        syncAuthUI();
        if (newlyApproved) {
          currentQrOrder = null;
          if (qrCountdownTimer) { clearInterval(qrCountdownTimer); qrCountdownTimer = null; }
          SoundFX.play('notify');
          pushNotif('Nạp tiền thành công', 'Đã cộng +' + Number(newlyApproved.amount || 0).toLocaleString('vi-VN') + 'đ (Mã ' + newlyApproved.code + ').', 'success', 'ok-' + newlyApproved.id);
          showDepositSuccessModal({
            amount: newlyApproved.paidAmount || newlyApproved.amount,
            code: newlyApproved.code,
            balance: newBal
          });
          if (state.tab === 'wallet') renderWalletTab();
        } else if (currentQrOrder) {
          var matched = orders.filter(function (o) { return o.id === currentQrOrder.id; })[0];
          if (matched && matched.status === 'expired') {
            currentQrOrder.status = 'expired';
            if (state.tab === 'wallet') renderWalletTab();
          }
        }
      }).catch(function () {});
    }, 3000);
  }
  function applyPerfMode() {
    document.documentElement.classList.toggle('perf-low', !!state.perfLow);
  }


  function showRegisterTrialModal(regRes) {
    var old = document.getElementById('buyOv');
    if (old) old.remove();
    var u = regRes.user || {};
    var blockedTrial = !!regRes.trialBlockedReason;
    var ov = document.createElement('div');
    ov.id = 'buyOv';
    ov.className = 'buy-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="buy-card ' + (!blockedTrial ? 'is-ok' : '') + '">' +
        '<div class="buy-head">' +
          '<span class="buy-pill">' + (!blockedTrial ? '🎁 QUÀ TÂN THỦ' : '✅ ĐĂNG KÝ XONG') + '</span>' +
          '<button type="button" class="wel-x" id="regTrialX">✕</button>' +
        '</div>' +
        '<h3 class="buy-title">Chào mừng @' + escapeHTML(u.username || '') + '!</h3>' +
        (!blockedTrial
          ? '<div class="buy-price" style="font-size:19px">TẶNG 1 GIỜ PRO MAX MIỄN PHÍ</div>' +
            '<div class="buy-summary">' +
              '<div class="buy-srow"><span>Điều kiện nhận</span><b style="color:#4ade80">Liên kết Telegram ngay</b></div>' +
              '<div class="buy-srow"><span>Quyền lợi</span><b style="color:var(--gold)">Full tính năng + Auto Cược</b></div>' +
            '</div>'
          : '<div class="buy-warn-box">⚠ Thiết bị hoặc IP này đã nhận ưu đãi dùng thử 1 giờ ở tài khoản trước nên tài khoản mới không nhận thêm key miễn phí.</div>') +
        '<p style="margin:0 0 14px;font-size:12.5px;color:var(--mut);line-height:1.45">Liên kết Telegram để bảo vệ tài khoản, nhận cảnh báo đăng nhập IP lạ' + (!blockedTrial ? ' và <b>kích hoạt ngay 1 Giờ PRO MAX miễn phí</b>!' : '.') + '</p>' +
        '<div class="buy-acts">' +
          '<button type="button" class="buy-btn-cancel" id="regTrialLater">Để sau</button>' +
          '<button type="button" class="buy-btn-go emerald" id="regTrialTg">✈ LIÊN KẾT TELEGRAM</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    function close() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('regTrialX').onclick = close;
    $('regTrialLater').onclick = close;
    $('regTrialTg').onclick = function () {
      close();
      if ($('tgLinkOv')) { $('tgLinkOv').classList.add('on'); SoundFX.play('popup_open'); }
    };
  }

  function showBuyPackageModal(pkg, curBal, onConfirm) {
    var old = document.getElementById('buyOv');
    if (old) old.remove();
    var price = Number(pkg.price || 0);
    var bal = Number(curBal || 0);
    var after = bal - price;
    var enough = after >= 0;
    var ov = document.createElement('div');
    ov.id = 'buyOv';
    ov.className = 'buy-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="buy-card">' +
        '<div class="buy-head">' +
          '<span class="buy-pill">⚡ ' + escapeHTML(pkg.badge || 'VIP') + '</span>' +
          '<button type="button" class="wel-x" id="buyCloseX" aria-label="Đóng">✕</button>' +
        '</div>' +
        '<h3 class="buy-title">' + escapeHTML(pkg.name) + '</h3>' +
        '<div class="buy-price">' + price.toLocaleString('vi-VN') + 'đ</div>' +
        '<div class="buy-summary">' +
          '<div class="buy-srow"><span>Thời hạn</span><b>' + (pkg.lifetime ? 'Vĩnh viễn (Không giới hạn)' : (pkg.days + ' ngày')) + '</b></div>' +
          '<div class="buy-srow"><span>Quyền lợi</span><b>' + escapeHTML(pkg.desc || 'Full tính năng') + '</b></div>' +
          '<div class="buy-srow"><span>Số dư hiện tại</span><b style="color:var(--gold)">' + bal.toLocaleString('vi-VN') + 'đ</b></div>' +
          '<div class="buy-srow"><span>Số dư sau khi mua</span><b style="color:' + (enough ? '#4ade80' : '#fb7185') + '">' + (enough ? after.toLocaleString('vi-VN') + 'đ' : 'Không đủ') + '</b></div>' +
        '</div>' +
        (!enough ? '<div class="buy-warn-box">⚠ Số dư ví còn thiếu <b>' + Math.abs(after).toLocaleString('vi-VN') + 'đ</b>. Vui lòng nạp thêm xu để kích hoạt gói này!</div>' : '') +
        '<div class="buy-acts">' +
          '<button type="button" class="buy-btn-cancel" id="buyCancelBtn">Hủy bỏ</button>' +
          (enough
            ? '<button type="button" class="buy-btn-go" id="buyConfirmBtn">✓ XÁC NHẬN MUA</button>'
            : '<button type="button" class="buy-btn-go emerald" id="buyTopupBtn">💳 NẠP XU NGAY</button>') +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    function close() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('buyCloseX').onclick = close;
    $('buyCancelBtn').onclick = close;
    if ($('buyTopupBtn')) $('buyTopupBtn').onclick = function () {
      close();
      if ($('depAmount')) $('depAmount').focus();
    };
    if ($('buyConfirmBtn')) $('buyConfirmBtn').onclick = function () {
      var btn = $('buyConfirmBtn');
      btn.disabled = true; btn.textContent = 'ĐANG KÍCH HOẠT…';
      onConfirm(close, function () { btn.disabled = false; btn.textContent = '✓ XÁC NHẬN MUA'; });
    };
  }

  function showPackageSuccessModal(pkg, user) {
    var old = document.getElementById('buyOv');
    if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'buyOv';
    ov.className = 'buy-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="buy-card is-ok" style="text-align:center">' +
        '<div class="dep-ok-icon">' +
          '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>' +
        '</div>' +
        '<span class="dep-ok-kicker">KÍCH HOẠT THÀNH CÔNG</span>' +
        '<h3 class="buy-title" style="margin-top:10px">' + escapeHTML(pkg.name) + '</h3>' +
        '<div class="buy-price" style="font-size:20px">' + escapeHTML(user.plan || pkg.badge) + ' · ' + (pkg.lifetime ? 'VĨNH VIỄN' : (user.daysLeft + ' NGÀY')) + '</div>' +
        '<div class="buy-summary" style="text-align:left">' +
          '<div class="buy-srow"><span>Tính năng</span><b>' + escapeHTML(pkg.desc || 'Full tính năng') + '</b></div>' +
          '<div class="buy-srow"><span>Số dư còn lại</span><b style="color:var(--gold)">' + Number(user.walletBalance || 0).toLocaleString('vi-VN') + 'đ</b></div>' +
        '</div>' +
        '<button type="button" class="buy-btn-go emerald" id="buyOkDone" style="width:100%">🚀 BẮT ĐẦU SỬ DỤNG NGAY</button>' +
      '</div>';
    document.body.appendChild(ov);
    function close() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('buyOkDone').onclick = close;
  }

  function showConfirmModal(title, subtitle, onYes) {
    var old = document.getElementById('buyOv');
    if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'buyOv';
    ov.className = 'buy-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="buy-card">' +
        '<div class="buy-head"><span class="buy-pill">⚡ XÁC NHẬN</span><button type="button" class="wel-x" id="buyCloseX">✕</button></div>' +
        '<h3 class="buy-title">' + escapeHTML(title) + '</h3>' +
        '<p style="margin:6px 0 16px;font-size:13px;color:var(--mut);line-height:1.5">' + escapeHTML(subtitle) + '</p>' +
        '<div class="buy-acts">' +
          '<button type="button" class="buy-btn-cancel" id="buyCancelBtn">Hủy</button>' +
          '<button type="button" class="buy-btn-go emerald" id="buyConfirmBtn">✓ ĐỒNG Ý BẬT</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    function close() { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('buyCloseX').onclick = close;
    $('buyCancelBtn').onclick = close;
    $('buyConfirmBtn').onclick = function () { close(); onYes(); };
  }

  function renderWalletTab() {
    var root = $('walletPage');
    if (!root) return;
    if (!state.user) {
      root.innerHTML = '<div class="card-head"><div><span class="section-kicker">VÍ &amp; GÓI DỊCH VỤ</span><h3>Nạp Tiền &amp; Mua Gói</h3></div></div>' +
        '<p class="muted-txt">Vui lòng <b>Đăng nhập</b> hoặc <b>Tạo tài khoản</b> để sử dụng ví cá nhân, tạo mã QR nạp tiền và lưu dữ liệu riêng theo tài khoản.</p>' +
        '<button class="btn primary" id="walGoLogin" type="button">ĐĂNG NHẬP / TẠO TÀI KHOẢN</button>';
      $('walGoLogin').onclick = function () { showGate('login'); };
      return;
    }
    root.innerHTML = '<p class="muted-txt">Đang tải thông tin ví và gói dịch vụ…</p>';
    fetchJSON((CFG.apiBase || '/api') + '/wallet/info?t=' + Date.now(), 6000).then(function (j) {
      state.user = j.user;
      syncAuthUI();
      var u = j.user, bank = j.bank || {}, pkgs = j.packages || [], orders = j.orders || [];
      orders.forEach(function (o) { if (o && o.status === 'approved') seenApprovedOrderIds[o.id] = true; });
      startWalletPoll();
      root.innerHTML =
        '<div class="card-head"><div><span class="section-kicker">DỮ LIỆU RIÊNG THEO TÀI KHOẢN</span><h3>Ví Cá Nhân &amp; Gói VIP</h3></div>' +
        '<button class="btn ghost sm" id="walReload" type="button">↻ LÀM MỚI</button></div>' +

        '<div class="wallet-banner">' +
          '<div class="wallet-bal"><small>SỐ DƯ KHẢ DỤNG (@' + escapeHTML(u.username) + ')</small><strong>' + Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ</strong></div>' +
          '<div class="wallet-meta"><div>UID: <code>' + escapeHTML(u.uid) + '</code></div><div>Gói hiện tại: <b>' + escapeHTML(u.hasKey ? u.plan : 'Chưa kích hoạt') + '</b></div><div>Tổng nạp: <b>' + Number(u.totalDeposited || 0).toLocaleString('vi-VN') + 'đ</b></div></div>' +
        '</div>' +

        '<div class="ab-section-title"><span>1. MUA GÓI NGÀY / THÁNG / NĂM</span><span>KÍCH HOẠT TỨC THÌ</span></div>' +
        '<div class="pkg-grid">' + pkgs.map(function (p) {
          var subTxt = p.desc || (p.lifetime ? 'Không giới hạn · AI VIP · Hỗ trợ 24/7' : ('Thời hạn ' + p.days + ' ngày · Full tính năng'));
          var clsExtra = p.lifetime ? ' pkg-lifetime' : (p.id === '3d' ? ' pkg-hot' : '');
          return '<div class="pkg-card' + clsExtra + '">' +
            '<span class="pkg-badge">' + escapeHTML(p.badge) + '</span>' +
            '<strong>' + escapeHTML(p.name) + '</strong>' +
            '<div class="pkg-price">' + Number(p.price).toLocaleString('vi-VN') + 'đ</div>' +
            '<small>' + escapeHTML(subTxt) + '</small>' +
            '<button class="btn primary sm" data-buy-pkg="' + escapeHTML(p.id) + '" type="button">MUA NGAY</button>' +
            '</div>';
        }).join('') + '</div>' +

        '<div class="ab-section-title"><span>2. NẠP TIỀN &amp; TẠO MÃ QR CHUYỂN KHOẢN</span><span>' + escapeHTML(bank.bankId || 'MB') + '</span></div>' +
        '<div class="ab-presets">' +
          '<button type="button" class="ab-chip" data-dep="50000">50K</button>' +
          '<button type="button" class="ab-chip" data-dep="100000">100K</button>' +
          '<button type="button" class="ab-chip" data-dep="200000">200K</button>' +
          '<button type="button" class="ab-chip" data-dep="500000">500K</button>' +
          '<button type="button" class="ab-chip" data-dep="1000000">1.000K</button>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<input id="depAmount" type="number" min="14999" step="1000" value="100000" style="flex:1;min-width:160px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:var(--surface2);color:var(--txt);font-weight:800">' +
          '<button class="btn primary" id="btnCreateQr" type="button">TẠO MÃ QR NẠP TIỀN</button>' +
        '</div>' +
        '<div id="qrBoxMount"></div>' +
        '<p class="wal-support-note">💡 Nếu quá <b>15 phút</b> chưa thấy vào tiền, hãy <a href="' + escapeHTML(CFG.supportUrl || '#') + '" target="_blank" rel="noopener">liên hệ Admin hỗ trợ (' + escapeHTML(CFG.support || '@admin') + ')</a> để được duyệt thủ công.</p>' +

        '<div class="ab-section-title"><span>3. LỊCH SỬ GIAO DỊCH RIÊNG</span><span>' + orders.length + ' GIAO DỊCH</span></div>' +
        '<div class="ab-log">' + (orders.length ? orders.map(function (o) {
          var stTxt = o.status === 'approved' ? 'ĐÃ DUYỆT' : o.status === 'purchased' ? 'ĐÃ MUA GÓI' : o.status === 'rejected' ? 'TỪ CHỐI' : o.status === 'expired' ? 'HẾT HẠN' : 'CHỜ DUYỆT';
          var cls = (o.status === 'approved' || o.status === 'purchased') ? 'success' : (o.status === 'rejected' || o.status === 'expired' ? 'error' : 'warn');
          return '<div class="' + cls + '"><time>' + new Date(o.createdAt).toLocaleString('vi-VN') + ' · MD5: ' + escapeHTML((o.checksumMd5 || '').slice(0, 10)) + '</time>' +
            '<span><b>' + escapeHTML(o.code) + '</b> · ' + Number(o.amount || 0).toLocaleString('vi-VN') + 'đ · <b>' + stTxt + '</b>' + (o.key ? ' · Key: ' + escapeHTML(o.key) : '') + '</span></div>';
        }).join('') : '<p class="muted-txt">Chưa có giao dịch nào.</p>') + '</div>';

      $('walReload').onclick = renderWalletTab;
      root.querySelectorAll('[data-dep]').forEach(function (b) {
        b.onclick = function () {
          $('depAmount').value = b.getAttribute('data-dep');
          root.querySelectorAll('[data-dep]').forEach(function (x) { x.classList.remove('on'); });
          b.classList.add('on');
          SoundFX.play('click');
        };
      });
      root.querySelectorAll('[data-buy-pkg]').forEach(function (b) {
        b.onclick = function () {
          var pid = b.getAttribute('data-buy-pkg');
          var pkg = pkgs.filter(function (x) { return x.id === pid; })[0] || { id: pid, name: pid, price: 0, days: 1, badge: 'VIP' };
          showBuyPackageModal(pkg, u.walletBalance, function (closeModal, resetBtn) {
            fetch((CFG.apiBase || '/api') + '/wallet/buy-package', {
              method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ packageId: pid })
            }).then(function (r) { return r.json(); }).then(function (res) {
              if (!res.ok) throw new Error(res.error || 'err');
              closeModal();
              state.user = res.user;
              syncAuthUI();
              SoundFX.play('notify');
              pushNotif('Mua gói thành công', 'Đã kích hoạt ' + res.package.name + ' (' + res.user.plan + ')', 'success');
              showPackageSuccessModal(res.package, res.user);
              renderWalletTab();
            }).catch(function (e) {
              resetBtn();
              toast(e.message === 'insufficient-balance' ? 'Số dư ví không đủ. Hãy nạp thêm tiền!' : 'Không thể mua gói', 'error');
            });
          });
        };
      });
      $('btnCreateQr').onclick = function () {
        var amt = Number($('depAmount').value || 0);
        if (amt < 14999) { toast('Số tiền nạp tối thiểu 14.999đ', 'warn'); return; }
        fetch((CFG.apiBase || '/api') + '/wallet/create-order', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount: amt })
        }).then(function (r) { return r.json(); }).then(function (res) {
          if (!res.ok) throw new Error(res.error || 'err');
          currentQrOrder = res.order;
          renderQrBox(res.order);
          startWalletPoll();
          toast('Đã tạo mã QR nạp ' + amt.toLocaleString('vi-VN') + 'đ (hiệu lực 5 phút)', 'success');
        }).catch(function () { toast('Không tạo được mã QR', 'error'); });
      };
      if (currentQrOrder) renderQrBox(currentQrOrder);
    }).catch(function () {
      root.innerHTML = '<p class="muted-txt">Không tải được thông tin ví.</p>';
    });
  }

  function renderQrBox(ord) {
    var mount = $('qrBoxMount');
    if (!mount || !ord) return;
    var b = ord.bank || {};
    mount.innerHTML =
      '<div class="qr-vip-card">' +
        '<div class="qrv-head">' +
          '<span>VIETQR CHUYỂN KHOẢN 24/7</span>' +
          '<em class="qrv-status" id="qrCountdown"><i></i> HIỆU LỰC 05:00</em>' +
        '</div>' +
        '<div class="qr-box">' +
          '<div class="qr-scan-col">' +
            '<div class="qr-img-wrap"><img src="' + escapeHTML(ord.qrUrl) + '" alt="QR: ' + escapeHTML(ord.code) + '"></div>' +
            '<small class="qr-cap">Quét bằng App Ngân hàng bất kỳ</small>' +
            '<a class="btn ghost sm w100" href="' + escapeHTML(ord.qrUrl) + '" target="_blank" rel="noopener">MỞ / TẢI ẢNH QR ↗</a>' +
          '</div>' +
          '<div class="qr-details">' +
            '<div class="qr-row"><span>Ngân hàng</span><b>' + escapeHTML(b.bankId || 'MB') + '</b></div>' +
            '<div class="qr-row"><span>Số tài khoản</span><b>' + escapeHTML(b.accountNo || '') + ' <button type="button" class="qr-copy-mini" id="btnCopyAcc">SAO CHÉP</button></b></div>' +
            '<div class="qr-row"><span>Chủ tài khoản</span><b>' + escapeHTML(b.accountName || '') + '</b></div>' +
            '<div class="qr-row"><span>Số tiền nạp</span><b style="color:var(--ok)">' + Number(ord.amount).toLocaleString('vi-VN') + 'đ</b></div>' +
            '<div class="qr-row qr-memo-row"><span>Nội dung CK</span><b style="color:var(--gold)">' + escapeHTML(ord.code) + ' <button type="button" class="qr-copy-mini" id="btnCopyMemo">SAO CHÉP</button></b></div>' +
            '<div class="qr-note-box">⚠ Mã <b>' + escapeHTML(ord.code) + '</b> có hiệu lực <b>5 phút</b>. Chuyển đúng nội dung để hệ thống tự động cộng số dư ngay lập tức.</div>' +
            '<button class="btn primary w100" id="btnCheckOrder" type="button">↻ KIỂM TRA GIAO DỊCH</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    if ($('btnCopyMemo')) $('btnCopyMemo').onclick = function () {
      if (navigator.clipboard) navigator.clipboard.writeText(ord.code).then(function () { toast('Đã sao chép nội dung: ' + ord.code, 'success'); });
    };
    if ($('btnCheckOrder')) $('btnCheckOrder').onclick = function () {
      var btn = $('btnCheckOrder');
      btn.disabled = true; btn.textContent = 'ĐANG KIỂM TRA…';
      fetchJSON((CFG.apiBase || '/api') + '/wallet/info?t=' + Date.now(), 6000).then(function (j) {
        if (!j || !j.ok || !j.user) throw new Error('err');
        state.user = j.user;
        syncAuthUI();
        var orders = j.orders || [];
        var matched = orders.filter(function (o) { return o.id === ord.id || o.code === ord.code; })[0];
        if (matched && matched.status === 'approved') {
          seenApprovedOrderIds[matched.id] = true;
          currentQrOrder = null;
          if (qrCountdownTimer) { clearInterval(qrCountdownTimer); qrCountdownTimer = null; }
          SoundFX.play('notify');
          showDepositSuccessModal({
            amount: matched.paidAmount || matched.amount,
            code: matched.code,
            balance: j.user.walletBalance
          });
          renderWalletTab();
          return;
        }
        if (matched && matched.status === 'expired') {
          ord.status = 'expired';
          tickQrTimer();
          toast('Mã ' + ord.code + ' đã hết hạn 5 phút. Vui lòng tạo mã mới!', 'warn');
          return;
        }
        toast('Chưa thấy giao dịch vào — Bot BDSD đang tự động theo dõi 24/7!', 'info');
      }).catch(function () {
        toast('Không thể kiểm tra lúc này, thử lại sau.', 'error');
      }).finally(function () {
        if ($('btnCheckOrder') && ord.status !== 'expired') {
          $('btnCheckOrder').disabled = false;
          $('btnCheckOrder').textContent = '↻ KIỂM TRA GIAO DỊCH';
        }
      });
    };
    if ($('btnCopyAcc')) $('btnCopyAcc').onclick = function () {
      if (navigator.clipboard && b.accountNo) navigator.clipboard.writeText(b.accountNo).then(function () { toast('Đã sao chép STK: ' + b.accountNo, 'success'); });
    };
    if (qrCountdownTimer) { clearInterval(qrCountdownTimer); qrCountdownTimer = null; }
    var expMs = Number(ord.expiresAt || (Number(ord.createdAt || Date.now()) + 300000));
    function tickQrTimer() {
      var badge = $('qrCountdown');
      if (!badge) { clearInterval(qrCountdownTimer); qrCountdownTimer = null; return; }
      var left = Math.max(0, Math.floor((expMs - Date.now()) / 1000));
      var mm = String(Math.floor(left / 60)).padStart(2, '0');
      var ss = String(left % 60).padStart(2, '0');
      if (left <= 0 || ord.status === 'expired') {
        badge.classList.add('expired');
        badge.innerHTML = '<i></i> ĐÃ HẾT HẠN';
        if ($('btnCheckOrder')) { $('btnCheckOrder').disabled = true; $('btnCheckOrder').textContent = 'MÃ ĐÃ HẾT HẠN · TẠO MÃ MỚI'; }
        clearInterval(qrCountdownTimer); qrCountdownTimer = null;
      } else {
        badge.innerHTML = '<i></i> HIỆU LỰC ' + mm + ':' + ss;
      }
    }
    tickQrTimer();
    qrCountdownTimer = setInterval(tickQrTimer, 1000);
  }

  /* ================= Auto Bet Pro (Tab 2) ================= */
  var AUTO_KEY = 'tt_lc79_autobet_v3';
  var autoBetStateCache = null;
  var autoBetPollTimer = null;

  function readAutoBetConfig() {
    var defaults = {
      stake: 10000, maxStake: 100000, takeProfit: 200000, stopLoss: 100000,
      minConfidence: 55, strategy: 'auto_pro', betDirection: 'ai', maxLossStreak: 0, warmupRequired: 0, tableMode: 'md5'
    };
    try { return Object.assign(defaults, JSON.parse(localStorage.getItem(AUTO_KEY) || '{}')); }
    catch (e) { return defaults; }
  }
  function autoBetHeaders() {
    return { 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() };
  }
  function autoBetPost(action, payload) {
    var headers = Object.assign({ 'Accept': 'application/json', 'Content-Type': 'application/json' }, autoBetHeaders());
    return fetch((CFG.apiBase || '/api') + '/autobet/' + action, {
      method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: headers,
      body: JSON.stringify(payload || {})
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j.ok) throw new Error(j.error || ('http-' + r.status));
        return j;
      });
    });
  }
  function autoBetRefresh() {
    if (!state.key && !state.user) return Promise.resolve(null);
    return fetchJSON((CFG.apiBase || '/api') + '/autobet/state?t=' + Date.now(), 6000, autoBetHeaders())
      .then(function (j) { autoBetStateCache = j; updateAutoBetDOM(); return j; })
      .catch(function () { updateAutoBetDOM(); return null; });
  }

  function updateAutoBetDOM() {
    var s = autoBetStateCache;
    if (!s || !$('autoBetPage')) return;
    var box = $('abStatusBox'), dot = $('abDot'), title = $('abStatusTitle'), note = $('abStatusNote');
    var map = {
      disconnected: ['CHƯA KẾT NỐI', 'Đăng nhập LC79 để bắt đầu.', ''],
      connecting: ['ĐANG KẾT NỐI', 'Đang mở kênh WebSocket với máy chủ LC79…', 'warn'],
      connected: ['ĐÃ KẾT NỐI', 'Tài khoản ' + (s.nickname || 'LC79') + ' sẵn sàng.', 'ok'],
      'awaiting-confirmation': ['ĐANG VÀO LỆNH', 'Đã gửi lệnh cược, đang chờ LC79 xác nhận.', 'ok'],
      'bet-confirmed': ['ĐÃ VÀO CƯỢC', 'LC79 đã nhận lệnh thành công, chờ kết quả phiên.', 'ok'],
      ready: ['ĐANG CHẠY AUTO', 'Tự động vào tiền theo thuật toán AI riêng.', 'ok'],
      'limit-reached': ['ĐẠT GIỚI HẠN', 'Đã chạm mục tiêu chốt lãi hoặc dừng lỗ.', 'warn'],
      running: ['ĐANG CHẠY AUTO', 'Tự động vào tiền theo thuật toán AI.', 'ok'],
      'login-error': ['LỖI ĐĂNG NHẬP', 'Kiểm tra lại tài khoản hoặc mật khẩu LC79.', 'bad'],
      stopped: ['ĐÃ DỪNG', 'Auto Cược đã tạm dừng an toàn.', 'warn']
    };
    var info = map[s.status] || ['TRẠNG THÁI', s.status || '—', ''];
    if (title) title.textContent = info[0];
    if (note) note.textContent = info[1];
    if (box) box.className = 'ab-status ' + info[2];
    if (dot) dot.className = 'ab-dot ' + info[2];

    if ($('abBal')) $('abBal').textContent = Number(s.balance || 0).toLocaleString('vi-VN') + 'đ';
    if ($('abTableBadges')) {
      var ts = s.tablesStatus || {};
      $('abTableBadges').innerHTML =
        '<span class="ab-tbadge ' + (ts.md5 ? 'on' : '') + '"><i></i>MD5 ' + (ts.md5 ? 'LIVE' : 'OFF') + '</span>' +
        '<span class="ab-tbadge ' + (ts.tx ? 'on' : '') + '"><i></i>BÀN HŨ ' + (ts.tx ? 'LIVE' : 'OFF') + '</span>';
    }
    var prof = Number(s.profit || 0);
    if ($('abProf')) {
      $('abProf').textContent = (prof >= 0 ? '+' : '') + prof.toLocaleString('vi-VN') + 'đ';
      $('abProf').style.color = prof >= 0 ? '#4ade80' : '#fb7185';
    }
    var wb = Number(s.winBets || 0), lb = Number(s.loseBets || 0), tot = wb + lb;
    var rate = tot ? Math.round(wb * 100 / tot) : 0;
    if ($('abWinLose')) $('abWinLose').textContent = wb + ' / ' + lb + ' (' + rate + '%)';
    if ($('abNextStake')) $('abNextStake').textContent = Number(s.nextStake || (s.settings && s.settings.stake) || ($('abStake') && $('abStake').value) || 0).toLocaleString('vi-VN') + 'đ';
    if ($('abTargetTxt')) $('abTargetTxt').textContent = 'Mục tiêu: +' + Number((s.settings && s.settings.takeProfit) || 0).toLocaleString('vi-VN') + 'đ';
    if (s.settings && s.settings.tableMode && $('abTableModes')) {
      $('abTableModes').querySelectorAll('.ab-tmode-btn').forEach(function (x) {
        x.classList.toggle('on', x.getAttribute('data-tmode') === s.settings.tableMode);
      });
    }

    if ($('abStart')) $('abStart').disabled = !(s.connected && !s.autoEnabled);
    if ($('abStop')) $('abStop').disabled = !s.autoEnabled;
    if ($('abLogout')) $('abLogout').disabled = !s.loggedIn;

    if ($('abTgToggleBtn') && s.tgNotify) {
      $('abTgToggleBtn').innerHTML = uiIcon('send') + (s.tgNotify.enabled
        ? '<span>ĐANG BẬT BÁO LOG &amp; SỐ DƯ QUA TELEGRAM</span>'
        : '<span>THÔNG BÁO LOG &amp; SỐ DƯ VỀ TELEGRAM</span>');
      if ($('abTgChatId') && !$('abTgChatId').value && s.tgNotify.chatId) $('abTgChatId').value = s.tgNotify.chatId;
    }

    // Update prediction accuracy + pills from lc79 md5 view
    var md5View = state.dualViews && state.dualViews.md5;
    if (md5View && md5View.stats && $('abPredStats')) {
      $('abPredStats').textContent = (md5View.stats.correct || 0) + ' Đúng / ' + (md5View.stats.wrong || 0) + ' Sai';
    }
    if ($('abPredPills') && md5View && Array.isArray(md5View.recentPredicted)) {
      var rp = md5View.recentPredicted.slice(-4);
      $('abPredPills').innerHTML = rp.length ? rp.map(function (r) {
        var mark = r.hit === true ? '✓' : (r.hit === false ? '×' : '·');
        var cls = r.hit === true ? 'hit' : (r.hit === false ? 'miss' : '');
        return '<span class="ab-pred-pill ' + cls + '">' + escapeHTML(r.session) + ': ' + (r.pick === 'T' ? 'TÀI' : 'XỈU') + ' ' + mark + '</span>';
      }).join('') : '<span class="muted-txt">Chờ phiên mới…</span>';
    }

    var log = $('abLog');
    if (log) {
      var rows = Array.isArray(s.log) ? s.log : [];
      function pickLogIcon(msg, lvl) {
        var m = String(msg || '');
        if (/Reload số dư|Số dư/i.test(m)) return '💰';
        if (/Thắng/i.test(m)) return '🟢';
        if (/Thua/i.test(m)) return '🔴';
        if (/Thử gửi lại/i.test(m)) return '🔄';
        if (/Gửi lệnh/i.test(m)) return '🎯';
        if (/Nhận cược thành công/i.test(m)) return '✅';
        if (/bão|nghỉ|chốt lãi|dừng lỗ/i.test(m)) return '🛡️';
        if (lvl === 'success') return '✅';
        if (lvl === 'warn') return '⚠️';
        if (lvl === 'error') return '❌';
        return '⚡';
      }
      log.innerHTML = rows.length ? rows.slice(0, 30).map(function (r) {
        var ic = pickLogIcon(r.message, r.level);
        var tm = new Date(r.at || Date.now()).toLocaleTimeString('vi-VN');
        var lblMap = { success: 'HOÀN TẤT', warn: 'CẢNH BÁO', error: 'LỖI', info: 'HỆ THỐNG' };
        var lbl = lblMap[r.level] || 'HỆ THỐNG';
        return '<div class="ab-log-row ' + escapeHTML(r.level || 'info') + '">' +
          '<span class="ab-log-ico" aria-hidden="true">' + ic + '</span>' +
          '<div class="ab-log-body"><div class="ab-log-meta"><time>' + tm + '</time><em class="ab-log-tag">' + lbl + '</em></div><span class="ab-log-msg">' + escapeHTML(r.message || '') + '</span></div>' +
        '</div>';
      }).join('') : '<p class="muted-txt">⚡ Chưa có nhật ký giao dịch.</p>';
    }
  }

  function autoBetRefresh() {
    fetchJSON((CFG.apiBase || '/api') + '/autobet/state?t=' + Date.now(), 6000, autoBetHeaders())
      .then(function (j) { autoBetStateCache = j; updateAutoBetDOM(); })
      .catch(function () {});
    if (state.user || state.key) {
      fetchJSON((CFG.apiBase || '/api') + '/state?game=lc79&mode=md5&t=' + Date.now(), 6000, { 'X-TT-Key': state.key && state.key.key || '', 'X-TT-Device': L.deviceId() })
        .then(function (v) { if (v && v.ok) { state.dualViews.md5 = v; updateAutoBetDOM(); } })
        .catch(function () {});
    }
  }

  function renderAutoBetPage() {
    var root = $('autoBetPage');
    if (!root) return;
    var c = readAutoBetConfig();
    root.innerHTML =
      '<div class="ab-lc-head">' +
        '<div class="ab-lc-brand">' +
          '<img src="bieu-tuong-lc79.webp" alt="LC79" width="46" height="46">' +
          '<div><span class="section-kicker">LC79 MD5 · AUTO CƯỢC</span><h3>Auto Cược LC79</h3></div>' +
        '</div>' +
        '<div class="ab-head-btns">' +
          '<button class="btn primary sm" id="abPipBtn" type="button">' + uiIcon('pip') + '<span>PIP LOG</span></button>' +
          '<button class="btn ghost sm" id="abOpenGameBtn" type="button">' + uiIcon('ext') + '<span>MỞ SẢNH</span></button>' +
        '</div>' +
      '</div>' +

      '<div class="ab-status" id="abStatusBox"><span class="ab-dot" id="abDot"></span><div><b id="abStatusTitle">ĐANG KIỂM TRA…</b><small id="abStatusNote">Đang kết nối trạng thái từ máy chủ.</small><div class="ab-tbl-badges" id="abTableBadges"></div></div><div class="ab-bal-inline"><small>SỐ DƯ</small><b id="abBal">0đ</b></div></div>' +

      '<div class="ab-metrics ab-metrics-compact">' +
        '<div class="ab-metric"><b id="abProf">0đ</b><span>LÃI / LỖ PHIÊN</span></div>' +
        '<div class="ab-metric"><b id="abWinLose">0 / 0 (0%)</b><span>CƯỢC THẮNG / THUA</span></div>' +
        '<div class="ab-metric"><b id="abNextStake">' + Number(c.stake).toLocaleString('vi-VN') + 'đ</b><span>TIỀN LỆNH TỚI</span></div>' +
        '<div class="ab-metric"><b id="abPredStats">0 Đúng / 0 Sai</b><span>DỰ ĐOÁN ĐÚNG / SAI</span></div>' +
      '</div>' +

      '<div class="ab-pred-strip">' +
        '<div class="ab-ps-top"><strong>Lịch Sử Dự Đoán</strong><span id="abTargetTxt">Mục tiêu: +' + Number(c.takeProfit || 0).toLocaleString('vi-VN') + 'đ</span></div>' +
        '<div class="ab-pred-pills" id="abPredPills"><span class="muted-txt">Chờ phiên mới…</span></div>' +
      '</div>' +

      '<div class="ab-card-group">' +
        '<div class="ab-section-title"><span>1. TÀI KHOẢN LC79</span><span>BẢO MẬT RAM SERVER</span></div>' +
        '<div class="ab-grid">' +
          '<label class="ab-field"><span>Tên đăng nhập</span><input id="abUser" type="text" maxlength="80" placeholder="Nhập tài khoản LC79"></label>' +
          '<label class="ab-field"><span>Mật khẩu</span><input id="abPass" type="password" maxlength="160" placeholder="Nhập mật khẩu LC79"></label>' +
        '</div>' +
        '<div class="ab-actions"><button class="btn primary sm" id="abLogin" type="button">' + uiIcon('bolt') + '<span>KẾT NỐI</span></button><button class="btn ghost sm" id="abLogout" type="button" disabled>' + uiIcon('plug') + '<span>NGẮT KẾT NỐI</span></button></div>' +
      '</div>' +

      '<div class="ab-card-group">' +
        '<div class="ab-section-title"><span>2. CHỌN BÀN &amp; CÀI ĐẶT CƯỢC</span><span>3 CHẾ ĐỘ BÀN</span></div>' +
        '<div class="ab-tmodes" id="abTableModes">' +
          '<button type="button" class="ab-tmode-btn' + ((c.tableMode || 'md5') === 'md5' ? ' on' : '') + '" data-tmode="md5">⚡ BÀN MD5</button>' +
          '<button type="button" class="ab-tmode-btn' + ((c.tableMode || 'md5') === 'tx' ? ' on' : '') + '" data-tmode="tx">🎰 BÀN HŨ (TX)</button>' +
          '<button type="button" class="ab-tmode-btn' + ((c.tableMode || 'md5') === 'both' ? ' on' : '') + '" data-tmode="both">🔥 CẢ 2 BÀN</button>' +
        '</div>' +
        '<div class="ab-presets">' +
          '<button type="button" class="ab-chip" data-stake="10000">10K</button>' +
          '<button type="button" class="ab-chip" data-stake="20000">20K</button>' +
          '<button type="button" class="ab-chip" data-stake="50000">50K</button>' +
          '<button type="button" class="ab-chip" data-stake="100000">100K</button>' +
          '<button type="button" class="ab-chip" data-stake="500000">500K</button>' +
        '</div>' +
        '<div class="ab-grid ab-grid-3">' +
          '<label class="ab-field"><span>Mức cược gốc (VNĐ)</span><input id="abStake" type="number" min="1000" step="1000" value="' + Number(c.stake) + '"></label>' +
          '<label class="ab-field"><span>Dừng lãi (VNĐ)</span><input id="abProfit" type="number" min="0" step="1000" value="' + Number(c.takeProfit) + '"></label>' +
          '<label class="ab-field"><span>Dừng lỗ (VNĐ)</span><input id="abLoss" type="number" min="0" step="1000" value="' + Number(c.stopLoss) + '"></label>' +
        '</div>' +
        '<div style="margin-top:10px">' +
          '<label class="ab-field">' +
            '<span>Chế độ quản lý vốn</span>' +
            '<select id="abStrategy">' +
              '<option value="auto_pro"' + ((c.strategy || 'auto_pro') === 'auto_pro' ? ' selected' : '') + '>🤖 Tự động hóa AI (Nâng vốn khi thắng, giảm khi thua liên tiếp)</option>' +
              '<option value="flat"' + (c.strategy === 'flat' ? ' selected' : '') + '>⚖️ Cược đều cố định (Flat)</option>' +
              '<option value="martingale_1_5"' + (c.strategy === 'martingale_1_5' ? ' selected' : '') + '>📈 Gấp thếp nhẹ x1.5 khi thua</option>' +
              '<option value="martingale_2"' + (c.strategy === 'martingale_2' ? ' selected' : '') + '>🔥 Gấp thếp x2 khi thua</option>' +
            '</select>' +
          '</label>' +
        '</div>' +
        '<div class="ab-actions">' +
          '<button class="btn primary" id="abStart" type="button" disabled>' + uiIcon('play') + '<span>BẬT AUTO CƯỢC</span></button>' +
          '<button class="btn danger" id="abStop" type="button" disabled>' + uiIcon('stop') + '<span>DỪNG AUTO</span></button>' +
        '</div>' +
      '</div>' +

      '<div class="ab-tg-bar">' +
        '<button type="button" class="btn ghost sm w100" id="abTgToggleBtn">' + uiIcon('send') + '<span>THÔNG BÁO LOG &amp; SỐ DƯ VỀ TELEGRAM</span></button>' +
        '<div class="ab-tg-box" id="abTgBox" hidden>' +
          '<small class="muted-txt">Chỉ gửi log cược &amp; số dư liên tục qua Bot Telegram của bạn (chỉ xem, điều khiển hoàn toàn trên Web).</small>' +
          '<div class="ab-grid">' +
            '<label class="ab-field"><span>Bot Token Telegram</span><input id="abTgToken" type="text" maxlength="120" placeholder="123456:ABC-DEF..."></label>' +
            '<label class="ab-field"><span>Chat ID nhận log</span><input id="abTgChatId" type="text" maxlength="40" placeholder="VD: 8064707600"></label>' +
          '</div>' +
          '<div class="ab-actions">' +
            '<button type="button" class="btn primary sm" id="abTgSaveBtn">' + uiIcon('save') + '<span>LƯU &amp; BẬT BÁO TELE</span></button>' +
            '<button type="button" class="btn danger sm" id="abTgOffBtn">' + uiIcon('close') + '<span>TẮT BÁO TELE</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="ab-section-title"><span>3. NHẬT KÝ REALTIME</span><span>LIVE LOG</span></div>' +
      '<div class="ab-log" id="abLog"><p class="muted-txt">› Đang tải nhật ký…</p></div>';

    var currentTableMode = c.tableMode || 'md5';
    root.querySelectorAll('.ab-tmode-btn').forEach(function (tb) {
      tb.onclick = function () {
        currentTableMode = tb.getAttribute('data-tmode') || 'md5';
        root.querySelectorAll('.ab-tmode-btn').forEach(function (x) {
          x.classList.toggle('on', x.getAttribute('data-tmode') === currentTableMode);
        });
        autoSaveSilent();
        toast('Đã chọn: ' + (currentTableMode === 'both' ? 'Cả 2 bàn (MD5 + Hũ)' : (currentTableMode === 'tx' ? 'Bàn Hũ (TX)' : 'Bàn MD5')), 'success');
      };
    });
    function collectValues() {
      var st = Number($('abStake').value || 10000);
      return {
        stake: st,
        maxStake: Math.max(st, 1000000),
        takeProfit: Number($('abProfit').value || 0),
        stopLoss: Number($('abLoss').value || 0),
        minConfidence: 55,
        strategy: ($('abStrategy') && $('abStrategy').value) || 'auto_pro',
        betDirection: 'ai',
        maxLossStreak: 0,
        warmupRequired: 0,
        tableMode: currentTableMode || 'md5'
      };
    }
    function autoSaveSilent() {
      var val = collectValues();
      writePref(AUTO_KEY, val);
      autoBetPost('settings', val).then(function (j) { autoBetStateCache = j; updateAutoBetDOM(); }).catch(function () {});
    }

    function syncStakeChips() {
      var cur = String($('abStake') ? $('abStake').value : '');
      root.querySelectorAll('.ab-chip').forEach(function (ch) {
        ch.classList.toggle('on', ch.getAttribute('data-stake') === cur);
      });
    }
    syncStakeChips();
    root.querySelectorAll('.ab-chip').forEach(function (ch) {
      ch.onclick = function () { $('abStake').value = ch.getAttribute('data-stake'); syncStakeChips(); autoSaveSilent(); };
    });
    ['abStake', 'abProfit', 'abLoss', 'abStrategy'].forEach(function (id) {
      if ($(id)) $(id).onchange = function () { syncStakeChips(); autoSaveSilent(); };
    });
    $('abOpenGameBtn').onclick = function () { state.game = 'lc79'; openGame(); };
    if ($('abPipBtn')) $('abPipBtn').onclick = openNativePip;

    if ($('abTgToggleBtn')) $('abTgToggleBtn').onclick = function () {
      if ($('abTgBox')) $('abTgBox').hidden = !$('abTgBox').hidden;
    };
    if ($('abTgSaveBtn')) $('abTgSaveBtn').onclick = function () {
      var token = ($('abTgToken').value || '').trim();
      var chatId = ($('abTgChatId').value || '').trim();
      autoBetPost('telegram', { enabled: true, token: token, chatId: chatId }).then(function (j) {
        autoBetStateCache = j; updateAutoBetDOM();
        toast('Đã bật thông báo Auto về Bot Telegram!', 'success');
      }).catch(function () {
        toast('Kiểm tra lại Bot Token hoặc Chat ID (nhớ bấm Start bot trước)', 'error');
      });
    };
    if ($('abTgOffBtn')) $('abTgOffBtn').onclick = function () {
      autoBetPost('telegram', { enabled: false }).then(function (j) {
        autoBetStateCache = j; updateAutoBetDOM();
      }).catch(function () {});
    };

    $('abLogin').onclick = function () {
      var u = $('abUser').value.trim(), p = $('abPass').value;
      if (!u || !p) { toast('Vui lòng nhập tài khoản và mật khẩu LC79'); return; }
      $('abLogin').disabled = true; $('abLogin').textContent = 'ĐANG KẾT NỐI…';
      autoBetPost('login', { username: u, password: p }).then(function (j) {
        $('abPass').value = '';
        toast('Đăng nhập LC79 thành công: ' + (j.nickname || u));
        return autoBetRefresh();
      }).catch(function (e) {
        $('abPass').value = '';
        toast(e.message === 'account-rejected' ? 'Sai tài khoản hoặc mật khẩu LC79' : 'Không thể kết nối LC79');
      }).finally(function () {
        if ($('abLogin')) { $('abLogin').disabled = false; $('abLogin').innerHTML = uiIcon('bolt') + '<span>KẾT NỐI</span>'; }
      });
    };

    $('abLogout').onclick = function () {
      autoBetPost('logout', {}).then(function (j) {
        autoBetStateCache = j || null;
        if ($('abUser')) $('abUser').value = '';
        if ($('abPass')) $('abPass').value = '';
        if ($('abLog')) $('abLog').innerHTML = '<p class="muted-txt">› Đã đăng xuất và xóa sạch dữ liệu phiên cũ.</p>';
        updateAutoBetDOM();
        toast('Đã đăng xuất & xóa sạch dữ liệu Auto Cược cũ!', 'info');
      }).catch(function () {});
    };

    $('abStart').onclick = function () {
      var val = collectValues();
      var tmName = val.tableMode === 'both' ? 'Cả 2 bàn (MD5 + Bàn Hũ)' : (val.tableMode === 'tx' ? 'Bàn Hũ (TX)' : 'Bàn MD5');
      showConfirmModal('Bật Auto Cược LC79', 'Xác nhận chạy ' + tmName + ' với mức cược ' + val.stake.toLocaleString('vi-VN') + 'đ/lệnh?', function () {
        autoBetPost('settings', val).then(function () { return autoBetPost('start', { confirmed: true }); })
          .then(function (j) { autoBetStateCache = j; updateAutoBetDOM(); toast('Auto Cược đã khởi động!', 'success'); })
          .catch(function (e) { toast(e.message === 'insufficient-balance' ? 'Số dư không đủ' : 'Hãy kết nối tài khoản LC79 trước', 'error'); });
      });
    };

    $('abStop').onclick = function () {
      autoBetPost('stop', {}).then(function (j) { autoBetStateCache = j; updateAutoBetDOM(); });
    };

    autoBetRefresh();
    if (autoBetPollTimer) clearInterval(autoBetPollTimer);
    autoBetPollTimer = setInterval(function () {
      if (state.tab === 'autobet') autoBetRefresh();
    }, 2000);
  }

  /* ================= Settings Tab ================= */

  function renderSettingsTab() {
    var box = $('settingsList');
    if (!box) return;
    var u = state.user;
    if (!u) { box.innerHTML = '<p class="muted-txt">Vui lòng đăng nhập để xem hồ sơ.</p>'; return; }
    var planColor = u.color || 'var(--mut)';
    var joinStr = fmtDate(new Date(u.createdAt || Date.now()));
    var expStr = u.exp ? fmtDate(new Date(u.exp)) : '—';
    var hist = Array.isArray(u.loginHistory) ? u.loginHistory : [];

    var heroHtml =
      '<div class="prof-hero">' +
        '<div class="prof-ava-ring"><img class="ava-img" src="anh-dai-dien-mac-dinh.webp" alt=""></div>' +
        '<h4 class="prof-uname">' + escapeHTML(String(u.displayName || u.username).toUpperCase()) + '</h4>' +
        '<div class="prof-uid">UID: ' + escapeHTML(u.uid6 || '000000') + '</div>' +
        '<span class="prof-vip-pill" style="color:' + escapeHTML(planColor) + '">★ ' + escapeHTML(u.plan || 'NONE') + '</span>' +
        '<div class="prof-4grid">' +
          '<div class="p4-box"><b style="color:var(--gold)">' + Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ</b><span>SỐ DƯ</span></div>' +
          '<div class="p4-box"><b style="color:' + escapeHTML(planColor) + '">' + escapeHTML(u.plan || 'NONE') + '</b><span>GÓI</span></div>' +
          '<div class="p4-box"><b style="color:var(--ok)">' + escapeHTML(expStr) + '</b><span>HẠN</span></div>' +
          '<div class="p4-box"><b>' + escapeHTML(joinStr) + '</b><span>THAM GIA</span></div>' +
        '</div>' +
        '<div class="prof-acts4 prof-acts3">' +
          '<button type="button" class="pa4-btn" id="paPass"><span>🔒</span><small>ĐỔI MẬT KHẨU</small></button>' +
          '<button type="button" class="pa4-btn" id="paUpgrade"><span>★</span><small>NÂNG CẤP</small></button>' +
          '<button type="button" class="pa4-btn" id="paLogout"><span>↪</span><small>ĐĂNG XUẤT</small></button>' +
        '</div>' +
      '</div>';

    var infoHtml =
      '<div class="prof-panel">' +
        '<div class="pp-head"><span>👤 THÔNG TIN TÀI KHOẢN TUNG METSI</span></div>' +
        '<div class="pp-row"><span>Tên đăng nhập</span><b>' + escapeHTML(u.username) + '</b></div>' +
        '<div class="pp-row"><span>Tên hiển thị</span><b>' + escapeHTML(u.displayName || u.username) + '</b></div>' +
        '<div class="pp-row"><span>ID hệ thống</span><b style="color:#60a5fa;font-family:var(--font-mono)">' + escapeHTML(u.uid6 || '000000') + '</b></div>' +
        '<div class="pp-row"><span>Số dư</span><b><span style="color:var(--gold)">' + Number(u.walletBalance || 0).toLocaleString('vi-VN') + 'đ</span> <button type="button" class="pp-mini-lnk" id="ppTopup">+ Nạp</button></b></div>' +
        '<div class="pp-row"><span>Ngày tham gia</span><b>' + escapeHTML(joinStr) + '</b></div>' +
        '<div class="pp-row"><span>IP đăng nhập</span><b style="color:var(--ok);font-family:var(--font-mono);font-size:11px">' + escapeHTML(u.currentIp || '—') + '</b></div>' +
        '<div class="pp-row"><span>Mã toàn vẹn (MD5 · HMAC)</span><b style="font-family:var(--font-mono);font-size:10.5px;color:var(--mut)">' + escapeHTML((u.integrityMd5 || '').slice(0, 12).toUpperCase()) + ' · ' + escapeHTML((u.integritySig || '').slice(0, 12)) + '</b></div>' +
        '<div class="pp-row"><span>Liên kết Telegram OTP</span><b>' + (u.telegramLinked ? '<span style="color:var(--ok)">✓ Đã liên kết</span>' : '<button type="button" class="pp-mini-lnk" id="ppLinkTg">✈ Liên kết ngay</button>') + '</b></div>' +
      '</div>';

    var pkgHtml =
      '<div class="prof-panel prof-pkg-box">' +
        '<div class="pkg-star">★</div>' +
        '<h4>' + (u.hasKey ? ('ĐANG DÙNG ' + escapeHTML(u.plan) + ' (' + u.daysLeft + ' NGÀY)') : 'CHƯA CÓ GÓI PREMIUM') + '</h4>' +
        '<p>Nâng cấp tài khoản TUNG METSI để mở khóa toàn bộ bảng cầu và Auto Cược tốc độ cao.</p>' +
        '<button type="button" class="btn primary sm" id="ppBuyPkg">★ ' + (u.hasKey ? 'GIA HẠN / NÂNG CẤP' : 'MUA GÓI PREMIUM') + '</button>' +
      '</div>';

    var histHtml =
      '<div class="prof-panel">' +
        '<div class="pp-head"><span>🕒 LỊCH SỬ ĐĂNG NHẬP</span></div>' +
        (hist.length ? hist.map(function (h, idx) {
          return '<div class="lh-row">' +
            '<div><strong>' + escapeHTML(h.device || 'Browser') + '</strong>' + (idx === 0 ? '<span class="lh-now">NOW</span>' : '') + '</div>' +
            '<small>' + escapeHTML(h.ip || '—') + ' · ' + new Date(h.at || Date.now()).toLocaleString('vi-VN') + '</small>' +
          '</div>';
        }).join('') : '<div class="pp-row"><span>Phiên hiện tại</span><b>Đang hoạt động</b></div>') +
      '</div>';

    var editHtml =
      '<div class="prof-panel" id="profEditBox">' +
        '<div class="pp-head"><span>🔒 ĐỔI MẬT KHẨU BẢO MẬT</span></div>' +
        '<div class="pe-row">' +
          '<input id="setOldPw" type="password" placeholder="Mật khẩu cũ">' +
          '<input id="setNewPw" type="password" placeholder="Mật khẩu mới (>=8)">' +
          '<button type="button" class="btn primary sm" id="setChgPwBtn">ĐỔI MK</button>' +
        '</div>' +
      '</div>';

    var prefsHtml =
      '<div class="prof-panel">' +
        '<div class="pp-head"><span>⚙ TÙY CHỈNH GIAO DIỆN</span></div>' +
        '<div class="row tap" id="setThemeRow"><span class="k">CHẾ ĐỘ HIỂN THỊ</span><span class="v" id="setThemeTxt">' + (currentTheme() === 'dark' ? 'TỐI · CHẠM ĐỔI SÁNG' : 'SÁNG · CHẠM ĐỔI TỐI') + '</span></div>' +
        '<div class="row tap" id="setPerfRow"><span class="k">CHẾ ĐỘ SIÊU MƯỢT</span><span class="v">' + (state.perfLow ? 'ĐANG BẬT' : 'TẮT · FULL 3D') + '</span></div>' +
        '<div class="row tap" id="setSfxRow"><span class="k">ÂM THANH TƯƠNG TÁC</span><span class="v">' + (state.sfxOn ? 'ĐANG BẬT' : 'ĐANG TẮT') + '</span></div>' +
        '<div class="row tap" id="setMusicRow"><span class="k">NHẠC NỀN (BGM)</span><span class="v" id="setMusicToggle">' + (state.musicOn ? 'ĐANG BẬT' : 'ĐANG TẮT') + '</span></div>' +
        '<div class="row"><span class="k">ÂM LƯỢNG NHẠC</span><input class="vol-range" id="setVolRange" type="range" min="0.05" max="1" step="0.05" value="' + Number(state.musicVol || 0.35) + '"></div>' +
        '<div class="row tap" id="setPipRow"><span class="k">CỬA SỔ NỔI PIP</span><span class="v">MỞ NGAY ▣</span></div>' +
        '<div class="row tap" id="setSupportRow"><span class="k">HỖ TRỢ 24/7</span><span class="v">' + escapeHTML(CFG.support || '@saiginh200') + ' ↗</span></div>' +
      '</div>';

    box.innerHTML = heroHtml + infoHtml + pkgHtml + histHtml + editHtml + prefsHtml;

    if ($('ppTopup')) $('ppTopup').onclick = function () { switchTab('wallet'); };
    if ($('ppLinkTg')) $('ppLinkTg').onclick = openTelegramLinkFlow;
    if ($('ppBuyPkg')) $('ppBuyPkg').onclick = function () { switchTab('wallet'); };
    if ($('paUpgrade')) $('paUpgrade').onclick = function () { switchTab('wallet'); };
    if ($('paAvatar')) $('paAvatar').onclick = function () { $('peDisplay') && $('peDisplay').focus(); };
    if ($('paPass')) $('paPass').onclick = function () { $('setOldPw') && $('setOldPw').focus(); };
    if ($('paLogout')) $('paLogout').onclick = function () {
      fetch((CFG.apiBase || '/api') + '/auth/logout', { method: 'POST', credentials: 'same-origin' }).finally(function () {
        L.drop(); state.key = null; state.user = null;
        try {
      if (sessionStorage.getItem('tm_visit_sent') !== '1') {
        sessionStorage.setItem('tm_visit_sent', '1');
        fetch((CFG.apiBase || '/api') + '/visit', { method: 'POST', credentials: 'same-origin' }).catch(function () {});
      }
    } catch (e) {}
    syncAuthUI(); stopLoop(); switchTab('games');
        
      });
    };
    if ($('peSaveBtn')) $('peSaveBtn').onclick = function () {
      var displayName = ($('peDisplay').value || '').trim();
      var avatar = $('peAvatar').value;
      fetch((CFG.apiBase || '/api') + '/auth/profile', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayName, avatar: avatar })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'err');
        state.user = j.user;
        syncAuthUI(); renderSettingsTab();
        toast('Đã cập nhật hồ sơ!', 'success');
      }).catch(function () { toast('Không thể cập nhật hồ sơ', 'error'); });
    };
    if ($('setChgPwBtn')) $('setChgPwBtn').onclick = function () {
      var oldPassword = $('setOldPw').value, newPassword = $('setNewPw').value;
      if (!oldPassword || newPassword.length < 8) { toast('Mật khẩu mới cần tối thiểu 8 ký tự', 'warn'); return; }
      fetch((CFG.apiBase || '/api') + '/auth/change-password', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPassword: oldPassword, newPassword: newPassword })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'err');
        $('setOldPw').value = ''; $('setNewPw').value = '';
        toast('Đã đổi mật khẩu & làm mới phiên bảo mật!', 'success');
      }).catch(function () { toast('Mật khẩu cũ không đúng', 'error'); });
    };
    $('setThemeRow').onclick = toggleTheme;
    $('setPerfRow').onclick = function () {
      state.perfLow = !state.perfLow; writePref('tm_perf_low', state.perfLow);
      applyPerfMode(); renderSettingsTab();
      
    };
    $('setSfxRow').onclick = function () {
      state.sfxOn = !state.sfxOn; writePref('tm_sfx_on', state.sfxOn);
      renderSettingsTab(); 
    };
    $('setMusicRow').onclick = toggleMusic;
    $('setVolRange').oninput = function () {
      state.musicVol = Number(this.value); writePref('tm_music_vol', state.musicVol);
      if ($('bgmAudio')) $('bgmAudio').volume = state.musicVol;
    };
    $('setPipRow').onclick = openNativePip;
    $('setSupportRow').onclick = openSupport;
  }

  function menuSheet() { openSideDrawer(); }

  /* ================= Account & Key Gate ================= */
  var currentCaptchaId = '';
  function loadRegCaptcha() {
    fetchJSON((CFG.apiBase || '/api') + '/auth/captcha?t=' + Date.now(), 5000).then(function (j) {
      if (j && j.ok) {
        currentCaptchaId = j.id || '';
        if ($('regCaptchaImg')) $('regCaptchaImg').src = j.image || '';
        if ($('regCaptchaInput')) $('regCaptchaInput').value = '';
      }
    }).catch(function () {});
  }

  function switchAuthTab(tab) {
    var isReg = tab === 'register', isFg = tab === 'forgot';
    if ($('authPane-login')) $('authPane-login').hidden = isReg || isFg;
    if ($('authPane-register')) $('authPane-register').hidden = !isReg;
    if ($('authPane-forgot')) $('authPane-forgot').hidden = !isFg;
    if ($('tabBtnLogin')) $('tabBtnLogin').classList.toggle('on', !isReg);
    if ($('tabBtnRegister')) $('tabBtnRegister').classList.toggle('on', isReg);
    if ($('keyTitle')) $('keyTitle').textContent = isFg ? 'Khôi phục mật khẩu OTP' : (isReg ? 'Tạo tài khoản mới' : 'Đăng nhập tài khoản');
    if (isReg) loadRegCaptcha();
  }
  function openTelegramLinkFlow() {
    if ($('tgLinkOv')) $('tgLinkOv').classList.add('on');
    fetch((CFG.apiBase || '/api') + '/auth/telegram-link-token', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}'
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok || !j.botLink) {
        if ($('tgLinkErr')) $('tgLinkErr').textContent = 'Admin chưa cấu hình Bot Telegram.';
        return;
      }
      if ($('tgLinkErr')) $('tgLinkErr').textContent = '';
      window.open(j.botLink, '_blank');
    }).catch(function () {
      if ($('tgLinkErr')) $('tgLinkErr').textContent = 'Không tạo được liên kết Telegram.';
    });
  }
  function showGate(tab, showPrompt) {
    var gate = $('keyOv');
    gate.classList.add('on');
    if ($('authPromptNote')) $('authPromptNote').hidden = !showPrompt;
    switchAuthTab(tab || 'login');
    SoundFX.play('popup_open');
  }
  function hideGate() {
    $('keyOv').classList.remove('on');
    SoundFX.play('popup_close');
  }
  function setGateLoading(on) {
    var btn = $('btnActivate');
    btn.disabled = !!on;
    btn.classList.toggle('is-loading', !!on);
    btn.querySelector('.btn-text').textContent = on ? 'ĐANG XÁC MINH…' : 'KÍCH HOẠT KEY';
  }
  function doActivate() {
    if ($('btnActivate').disabled) return;
    var input = $('keyInput');
    var v = (input.value || '').replace(/\s+/g, '').toUpperCase();
    input.value = v;
    if (!v) { $('keyErr').textContent = 'Bạn chưa nhập mã key.'; input.focus(); return; }
    $('keyErr').textContent = '';
    setGateLoading(true);
    L.activate(v).then(function (info) {
      state.key = info;
      setGateLoading(false);
      hideGate();
      toast('Kích hoạt TUNG METSI thành công!');
    }).catch(function (err) {
      setGateLoading(false);
      $('keyErr').textContent = err && err.message === 'blocked' ? 'Key này đã bị khóa.' : 'Key không hợp lệ hoặc đã hết hạn.';
      input.focus();
    });
  }
  function pasteKey() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      $('keyErr').textContent = 'Hãy dán trực tiếp bằng bàn phím.';
      return;
    }
    navigator.clipboard.readText().then(function (val) {
      if (!val) { $('keyErr').textContent = 'Clipboard đang trống.'; return; }
      $('keyInput').value = String(val).replace(/\s+/g, '').toUpperCase();
      $('keyErr').textContent = 'Đã dán key. Nhấn KÍCH HOẠT KEY.';
      $('keyErr').classList.add('ok');
    }).catch(function () { $('keyErr').textContent = 'Không đọc được clipboard.'; });
  }

  /* ================= Boot ================= */
  function boot() {
    // Silent client protection & frozen config
    try {
      if (window.TT_CONFIG) Object.freeze(window.TT_CONFIG);
      if (window.TTLicense) Object.freeze(window.TTLicense);
    } catch (e) {}
    document.addEventListener('contextmenu', function (e) {
      if (!e.target || !/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault();
    });
    document.addEventListener('keydown', function (e) {
      var k = String(e.key || '').toUpperCase();
      if (k === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 'I' || k === 'J' || k === 'C')) || ((e.ctrlKey || e.metaKey) && k === 'U')) {
        e.preventDefault();
        return false;
      }
    }, true);

    // Live GMT+7 clock
    function tickGmt7() {
      var el = $('gmt7Clock');
      if (!el) return;
      try {
        el.textContent = new Date().toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }) + ' GMT+7';
      } catch (e) {
        var d = new Date(Date.now() + 7 * 3600000);
        el.textContent = d.toISOString().slice(11, 19) + ' GMT+7';
      }
    }
    tickGmt7();
    setInterval(tickGmt7, 1000);

    // Lock accidental pinch/gesture zoom on iOS mobile
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });

    // Smooth entry intro (once per session, skipped in perfLow)
    var introEl = $('appIntro');
    if (introEl) {
      var seen = false;
      try { seen = sessionStorage.getItem('tm_intro_seen') === '1'; } catch (e) {}
      if (state.perfLow || seen) {
        introEl.remove();
      } else {
        try { sessionStorage.setItem('tm_intro_seen', '1'); } catch (e) {}
        setTimeout(function () {
          introEl.classList.add('out');
          setTimeout(function () { if (introEl.parentNode) introEl.parentNode.removeChild(introEl); }, 420);
        }, 900);
      }
    }

    applyTheme(currentTheme());
    applyPerfMode();
    init3DBackground();
    startFpsMeter();
    armMusicAutoplay();
    updateMusicUI();
    initHudDrag();

    var savedKey = L.current();
    setScreen('list');
    renderGames();
    syncPublicGames().then(function () { renderGames(); syncFeedLatencies(); });
    setTimeout(maybeShowWelcomeNotice, 950);
    fetchJSON((CFG.apiBase || '/api') + '/site-config?t=' + Date.now(), 5000).then(function (j) {
      if (j && j.ok && j.site) {
        if (j.site.support) CFG.support = j.site.support;
        if (j.site.supportUrl) CFG.supportUrl = j.site.supportUrl;
        if (j.site.tickerText && $('tickerText') && !state.notifs.length) $('tickerText').textContent = j.site.tickerText;
      }
    }).catch(function () {});

    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () { switchTab(b.getAttribute('data-tab')); };
    });
    document.querySelectorAll('[data-go-tab]').forEach(function (b) {
      b.onclick = function () {
        switchTab(b.getAttribute('data-go-tab'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    $('btnTheme').onclick = toggleTheme;
    $('btnMusic').onclick = toggleMusic;
    $('btnMenu').onclick = menuSheet;
    if ($('btnHdrVip')) $('btnHdrVip').onclick = function () { switchTab('wallet'); };
    $('btnChooseBack').onclick = showGameList;
    $('btnPipChoice').onclick = openNativePip;
    $('btnOpenChoice').onclick = openGame;
    $('btnBack').onclick = closeGame;
    $('gFallBack').onclick = closeGame;
    $('gFallOpenTab').onclick = function () { var g = gameObj(); if (g.play) window.open(g.play, '_blank'); };
    $('footSupport').onclick = openSupport;

    $('gpdToggle').onclick = function () {
      var dock = $('gamePredictDock');
      dock.classList.toggle('collapsed');
      this.textContent = dock.classList.contains('collapsed') ? '+' : '−';
    };
    $('gpdPipBtn').onclick = openNativePip;
    $('gpdSyncBtn').onclick = function () { refreshDual(true);  };

    if ($('lnkSupport')) $('lnkSupport').onclick = openSupport;
    if ($('goToRegister')) $('goToRegister').onclick = function () { SoundFX.play('click'); switchAuthTab('register'); };
    if ($('goToForgot')) $('goToForgot').onclick = function () { SoundFX.play('click'); switchAuthTab('forgot'); };
    if ($('goBackLogin')) $('goBackLogin').onclick = function () { SoundFX.play('click'); switchAuthTab('login'); };
    if ($('tgLinkGoBtn')) $('tgLinkGoBtn').onclick = openTelegramLinkFlow;
    if ($('tgLinkSkipBtn')) $('tgLinkSkipBtn').onclick = function () { if ($('tgLinkOv')) $('tgLinkOv').classList.remove('on'); };
    if ($('tgLinkVerifyBtn')) $('tgLinkVerifyBtn').onclick = function () {
      var otp = ($('tgLinkOtpInput') && $('tgLinkOtpInput').value || '').trim();
      if (!otp || otp.length < 4) { if ($('tgLinkErr')) $('tgLinkErr').textContent = 'Nhập mã OTP 6 số từ Bot Telegram.'; return; }
      if ($('tgLinkErr')) $('tgLinkErr').textContent = '';
      fetch((CFG.apiBase || '/api') + '/auth/verify-telegram-link', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-TT-Device': L.deviceId() },
        body: JSON.stringify({ otp: otp, deviceId: L.deviceId() })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'err');
        state.user = j.user;
        if ($('tgLinkOtpInput')) $('tgLinkOtpInput').value = '';
        if ($('tgLinkOv')) $('tgLinkOv').classList.remove('on');
        syncAuthUI();
        if (state.tab === 'settings') renderSettingsTab();
        toast(j.granted1h ? 'Liên kết thành công · Đã tặng 1 Giờ PRO MAX!' : 'Đã liên kết Telegram thành công!', 'success');
      }).catch(function () {
        if ($('tgLinkErr')) $('tgLinkErr').textContent = 'Mã OTP không đúng hoặc đã hết hạn (5 phút).';
      });
    };
    if ($('btnFgGetOtp')) $('btnFgGetOtp').onclick = function () {
      var u = ($('fgUser').value || '').trim().toLowerCase();
      if (!u) { $('fgErr').textContent = 'Nhập tên đăng nhập trước.'; return; }
      $('fgErr').textContent = '';
      fetch((CFG.apiBase || '/api') + '/auth/forgot-password', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'err');
        if (!j.botLink) { $('fgErr').textContent = 'Admin chưa cấu hình Bot Telegram.'; return; }
        window.open(j.botLink, '_blank');
        
      }).catch(function (e) {
        $('fgErr').textContent = e.message === 'user-not-found' ? 'Không tìm thấy tài khoản này.' : 'Không gửi được yêu cầu OTP.';
      });
    };
    if ($('btnFgSubmit')) $('btnFgSubmit').onclick = function () {
      var u = ($('fgUser').value || '').trim().toLowerCase(), otp = ($('fgOtp').value || '').trim(), pw = $('fgNewPass').value || '';
      if (!u || !otp || pw.length < 8) { $('fgErr').textContent = 'Nhập đủ tên, mã OTP 6 số và mật khẩu mới (>=8 ký tự).'; return; }
      $('fgErr').textContent = '';
      fetch((CFG.apiBase || '/api') + '/auth/reset-password-otp', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, otp: otp, newPassword: pw })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'err');
        state.user = j.user;
        syncAuthUI(); hideGate();
        toast('Đặt lại mật khẩu thành công!', 'success');
      }).catch(function () {
        $('fgErr').textContent = 'Mã OTP không đúng hoặc đã hết hạn (5 phút).';
      });
    };
    if ($('goToLogin')) $('goToLogin').onclick = function () { SoundFX.play('click'); switchAuthTab('login'); };

    // Auth tabs
    document.querySelectorAll('.auth-tab').forEach(function (b) {
      b.onclick = function () { SoundFX.play('click'); switchAuthTab(b.getAttribute('data-auth-tab')); };
    });

    $('btnAuthLogin').onclick = function () {
      var u = ($('loginUser').value || '').trim(), p = $('loginPass').value || '';
      if (!u || !p) { $('loginErr').textContent = 'Bạn hãy nhập tên đăng nhập và mật khẩu.'; return; }
      $('loginErr').textContent = '';
      $('btnAuthLogin').disabled = true; $('btnAuthLogin').classList.add('is-loading');
      fetch((CFG.apiBase || '/api') + '/auth/login', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: u,
          password: p,
          deviceInfo: {
            platform: (navigator.platform || '').slice(0, 32),
            screen: (window.screen ? (window.screen.width + 'x' + window.screen.height) : ''),
            tz: (typeof Intl !== 'undefined' && Intl.DateTimeFormat ? Intl.DateTimeFormat().resolvedOptions().timeZone : '')
          }
        })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'login-failed');
        state.user = j.user;
        syncAuthUI();
        hideGate();
        pushNotif('Đăng nhập thành công', 'Chào mừng @' + j.user.username + ' đã quay lại!', 'success', 'login-' + Date.now());
        toast('Xin chào @' + j.user.username + '!', 'success');
      }).catch(function (e) {
        $('loginErr').textContent = e.message === 'account-blocked' ? 'Tài khoản này đang bị tạm khóa.' : 'Tên đăng nhập hoặc mật khẩu chưa đúng.';
      }).finally(function () { $('btnAuthLogin').disabled = false; $('btnAuthLogin').classList.remove('is-loading'); });
    };
    $('loginPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnAuthLogin').click(); });


  function openLegalModal(kind) {
    var existing = document.getElementById('legalOv');
    if (existing) existing.remove();
    var titles = {
      terms: 'Điều Khoản Sử Dụng',
      privacy: 'Chính Sách Bảo Mật',
      license: 'Giấy Phép & Miễn Trừ Trách Nhiệm'
    };
    var bodies = {
      terms: '<p>1. Tài khoản đăng ký tại <b>TUNG METSI</b> là tài khoản cá nhân duy nhất, không chia sẻ hoặc mua bán qua trung gian.</p><p>2. Các công cụ phân tích cầu và Auto Cược chỉ hỗ trợ tổng hợp xác suất &amp; tự động hóa thao tác theo cấu hình do bạn tự thiết lập.</p><p>3. Người dùng tự chịu trách nhiệm quản lý vốn, chốt lãi và dừng lỗ an toàn.</p>',
      privacy: '<p>1. Mật khẩu được băm một chiều bằng thuật toán <b>scrypt</b>, phiên đăng nhập bảo vệ bằng cookie <code>HttpOnly</code> và kết nối mã hóa HTTPS.</p><p>2. Thông tin kết nối Auto Cược được mã hóa <b>AES-256-GCM</b> trên máy chủ riêng và tự động xóa khi bạn bấm Ngắt kết nối.</p><p>3. Hệ thống không chia sẻ dữ liệu tài khoản cho bên thứ ba.</p>',
      license: '<p><b>Đơn vị phát triển:</b> TUNG METSI Tech Lab</p><p><b>Mã giấy phép phần mềm:</b> GP-CNTT-2804/2026</p><p><b>Phạm vi:</b> Phần mềm phân tích dữ liệu thống kê thời gian thực &amp; hiển thị cửa sổ nổi (PiP).</p><p>Mọi giao dịch nạp tiền được xác thực tự động qua mã nội dung 6 ký tự có hiệu lực 5 phút.</p>'
    };
    var ov = document.createElement('div');
    ov.id = 'legalOv';
    ov.className = 'wel-ov';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="wel-card">' +
        '<div class="wel-top">' +
          '<span class="wel-badge"><i></i> TUNG METSI · PHÁP LÝ</span>' +
          '<button type="button" class="wel-x" id="legalCloseX" aria-label="Đóng">✕</button>' +
        '</div>' +
        '<h3 class="wel-title">' + escapeHTML(titles[kind] || titles.terms) + '</h3>' +
        '<div class="wel-box" style="margin-top:10px;font-size:12.5px;line-height:1.55;color:var(--txt);display:grid;gap:8px">' +
          (bodies[kind] || bodies.terms) +
        '</div>' +
        '<button type="button" class="wel-btn-close" id="legalCloseBtn" style="width:100%;margin-top:6px">✓ Đã hiểu · Đóng</button>' +
      '</div>';
    document.body.appendChild(ov);
    var close = function () { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); };
    ov.onclick = function (e) { if (e.target === ov) close(); };
    $('legalCloseX').onclick = close;
    $('legalCloseBtn').onclick = close;
  }

    document.querySelectorAll('[data-legal]').forEach(function (btn) {
      btn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        openLegalModal(btn.getAttribute('data-legal') || 'terms');
      };
    });
    if ($('btnReloadCaptcha')) $('btnReloadCaptcha').onclick = loadRegCaptcha;
    $('btnAuthRegister').onclick = function () {
      var u = ($('regUser').value || '').trim(), p = $('regPass').value || '', p2 = $('regPass2').value || '';
      if (!/^[a-zA-Z0-9_]{4,24}$/.test(u)) { $('regErr').textContent = 'Tên đăng nhập dài 4–24 ký tự (chữ, số hoặc dấu _).'; return; }
      if (p.length < 8) { $('regErr').textContent = 'Mật khẩu nên dài từ 8 ký tự trở lên.'; return; }
      if (p !== p2) { $('regErr').textContent = 'Hai lần nhập mật khẩu chưa khớp nhau.'; return; }
      if ($('regAgreeTerms') && !$('regAgreeTerms').checked) { $('regErr').textContent = 'Vui lòng đồng ý Điều khoản sử dụng & Chính sách bảo mật.'; return; }
      var capVal = ($('regCaptchaInput') && $('regCaptchaInput').value || '').trim().toUpperCase();
      if (!capVal || capVal.length < 4) { $('regErr').textContent = 'Vui lòng nhập mã xác nhận trong ảnh.'; return; }
      $('regErr').textContent = '';
      $('btnAuthRegister').disabled = true; $('btnAuthRegister').classList.add('is-loading');
      fetch((CFG.apiBase || '/api') + '/auth/register', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-TT-Device': L.deviceId() },
        body: JSON.stringify({ username: u, password: p, deviceId: L.deviceId(), captchaId: currentCaptchaId, captchaCode: capVal })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) throw new Error(j.error || 'reg-failed');
        state.user = j.user;
        syncAuthUI();
        hideGate();
        SoundFX.play('notify');
        pushNotif('Tạo tài khoản thành công', 'Chào mừng @' + j.user.username + ' đến với TUNG METSI!', 'success', 'reg-' + Date.now());
        showRegisterTrialModal(j);
      }).catch(function (e) {
        if (e.message === 'username-exists') $('regErr').textContent = 'Tên đăng nhập này đã tồn tại, vui lòng chọn tên khác!';
        else if (e.message === 'device-account-limit') $('regErr').textContent = 'Thiết bị này đã tạo tối đa 3 tài khoản. Liên hệ Admin để được mở khóa thêm!';
        else if (e.message === 'device-blocked') $('regErr').textContent = 'Thiết bị này đã bị tạm khóa đăng ký mới.';
        else if (e.message === 'invalid-captcha') $('regErr').textContent = 'Mã Captcha chưa đúng hoặc đã hết hạn. Vui lòng nhập lại!';
        else $('regErr').textContent = 'Không tạo được tài khoản, thử lại nhé.';
        loadRegCaptcha();
      }).finally(function () { $('btnAuthRegister').disabled = false; $('btnAuthRegister').classList.remove('is-loading'); });
    };
    $('regPass2').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnAuthRegister').click(); });

    // Notification Bell
    if ($('btnNotif')) {
      $('btnNotif').onclick = function (e) {
        e.stopPropagation();
        var dd = $('notifDropdown');
        dd.hidden = !dd.hidden;
        SoundFX.play(dd.hidden ? 'popup_close' : 'popup_open');
      };
      document.addEventListener('click', function (e) {
        var wrap = $('notifWrap'), dd = $('notifDropdown');
        if (dd && !dd.hidden && wrap && !wrap.contains(e.target)) dd.hidden = true;
      });
    }
    if ($('btnNotifReadAll')) $('btnNotifReadAll').onclick = function () {
      var readSet = readPref('tm_read_notifs', {});
      state.notifs.forEach(function (n) { n.read = true; readSet[n.id] = true; });
      writePref('tm_read_notifs', readSet);
      renderNotifs();
      SoundFX.play('click');
    };
    if ($('btnNotifClear')) $('btnNotifClear').onclick = function () {
      var clearedSet = readPref('tm_cleared_notifs', {});
      state.notifs.forEach(function (n) { if (n.id) clearedSet[n.id] = true; });
      writePref('tm_cleared_notifs', clearedSet);
      state.notifs = [];
      renderNotifs();
      SoundFX.play('click');
    };
    fetchServerNotifs();
    setInterval(fetchServerNotifs, 60000);

    // Check existing User Session first, then Saved Key
    if ($('tabBtnLogin')) $('tabBtnLogin').onclick = function () { SoundFX.play('click'); switchAuthTab('login'); };
    if ($('tabBtnRegister')) $('tabBtnRegister').onclick = function () { SoundFX.play('click'); switchAuthTab('register'); };
    if ($('btnGateClose')) $('btnGateClose').onclick = hideGate;
    if ($('vrBtnBuy')) $('vrBtnBuy').onclick = function () { if ($('vipReqOv')) $('vipReqOv').classList.remove('on'); switchTab('wallet'); };
    if ($('vrBtnBack')) $('vrBtnBack').onclick = function () { if ($('vipReqOv')) $('vipReqOv').classList.remove('on'); switchTab('games'); };
    if ($('vipReqOv')) $('vipReqOv').addEventListener('click', function (e) { if (e.target.id === 'vipReqOv') $('vipReqOv').classList.remove('on'); });
    if ($('keyOv')) $('keyOv').addEventListener('click', function (e) { if (e.target.id === 'keyOv') hideGate(); });
    document.querySelectorAll('[data-toggle-pw]').forEach(function (btn) {
      btn.onclick = function () {
        var inp = $(btn.getAttribute('data-toggle-pw'));
        if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
      };
    });
    if ($('btnHdrLogin')) $('btnHdrLogin').onclick = function () { showGate('login', false); };
    if ($('gdLogin')) $('gdLogin').onclick = function () { showGate('login', false); };
    if ($('gdRegister')) $('gdRegister').onclick = function () { showGate('register', false); };
    if ($('gdSupport')) $('gdSupport').onclick = openSupport;
    if ($('drawerBackdrop')) $('drawerBackdrop').onclick = closeSideDrawer;
    document.querySelectorAll('[data-sd-tab]').forEach(function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-sd-tab');
        closeSideDrawer();
        if (t) switchTab(t);
      };
    });
    if ($('sdOpenNotifs')) $('sdOpenNotifs').onclick = function () {
      closeSideDrawer();
      var dd = $('notifDropdown');
      if (dd) { dd.hidden = false; SoundFX.play('popup_open'); }
    };
    if ($('sdSupport')) $('sdSupport').onclick = function () { closeSideDrawer(); openSupport(); };
    if ($('sdLogout')) $('sdLogout').onclick = function () {
      closeSideDrawer();
      fetch((CFG.apiBase || '/api') + '/auth/logout', { method: 'POST', credentials: 'same-origin' }).finally(function () {
        L.drop(); state.key = null; state.user = null;
        syncAuthUI(); stopLoop(); switchTab('games');
        
      });
    };
    if ($('udDeposit')) $('udDeposit').onclick = function () { switchTab('wallet'); };
    if ($('udPlan')) $('udPlan').onclick = function () { switchTab('settings'); };
    if ($('udUpgrade')) $('udUpgrade').onclick = function () { switchTab('wallet'); };
    if ($('btnTickerDetail')) $('btnTickerDetail').onclick = function (e) {
      e.stopPropagation();
      var dd = $('notifDropdown');
      if (dd) { dd.hidden = false; SoundFX.play('popup_open'); }
    };

    syncAuthUI();
    fetchJSON((CFG.apiBase || '/api') + '/auth/me?t=' + Date.now(), 5000).then(function (j) {
      if (j && j.ok && j.user) {
        state.user = j.user;
        syncAuthUI();
        if (j.user.hasKey && j.user.daysLeft <= 3) {
          pushNotif('Gói VIP sắp hết hạn', 'Gói của bạn còn ' + j.user.daysLeft + ' ngày. Bạn có thể gia hạn ở mục Nạp & Gói.', 'warn', 'exp-warn');
        }
      }
    }).catch(function () {
      syncAuthUI();
    });

    var mKey = location.search.match(/[?&]key=([A-Z2-9]{12}|TT-[A-Za-z0-9-]+)/i);
    if (mKey && !savedKey) {
      L.activate(mKey[1]).then(function (info) {
        state.key = info;
        hideGate();
        toast('Kích hoạt key thành công!');
      }).catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.TTApp = { state: state, openPip: openNativePip, closePip: closeNativePip, switchTab: switchTab };
})();
