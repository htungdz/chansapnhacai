/*
 * Native Picture-in-Picture for TUNG METSI v10.0
 * Crisp 960x540 canvas HUD with live FPS & PING telemetry,
 * zero text overflow, and predicted-only history.
 */
const W = 960;
const H = 540;

export function createPip({ getState, title = 'TUNG METSI', onOpen, onClose, onError } = {}) {
  if (typeof getState !== 'function') throw new TypeError('createPip cần getState()');

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const video = document.createElement('video');
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  video.setAttribute('disablepictureinpicture', 'false');
  video.style.cssText = 'position:fixed;width:16px;height:9px;right:0;bottom:0;opacity:0.05;pointer-events:none;z-index:-1;';
  document.body.appendChild(video);

  let stream = null;
  let canvasStream = null;
  let audioContext = null;
  let oscillator = null;
  let silentGain = null;
  let docWindow = null;
  let docCanvas = null;
  let docCtx = null;
  let rafId = 0;
  let intervalId = 0;
  let opened = false;
  let destroyed = false;
  const listeners = [];

  // Real FPS meter + 2s new-session transition tracker
  let frameCounter = 0;
  let lastFpsAt = performance.now();
  let currentFps = 60;
  const sessionTransitions = new Map(); // modeKey -> { sid, until }

  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const rounded = (c, x, y, w, h, r, fill, stroke, lw = 1) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  };

  function drawBrandBadge(c, x, y, size, accent) {
    c.save();
    c.translate(x, y);
    rounded(c, 0, 0, size, size, size * 0.26, '#12243b', accent + 'aa', 2);
    c.fillStyle = accent;
    c.font = `900 ${Math.round(size * 0.42)}px system-ui`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('TM', size / 2, size / 2 + 1);
    c.restore();
    c.textBaseline = 'alphabetic';
  }

  function drawPredictedHistory(c, history, x, y, maxW) {
    const rows = Array.isArray(history) ? history.filter((r) => r && ['T','X','B','P'].includes(String(r.side || r.pick || '').toUpperCase())).slice(-12) : [];
    if (!rows.length) return; // User requirement: only show predicted history; if none, show nothing.
    c.textAlign = 'left';
    c.fillStyle = '#8da4be';
    c.font = '800 11px system-ui';
    c.fillText('LỊCH SỬ ĐÃ DỰ ĐOÁN', x, y);

    const cell = 26;
    const gap = 6;
    const startY = y + 10;
    const maxCount = Math.min(rows.length, Math.floor((maxW + gap) / (cell + gap)));
    const visible = rows.slice(-maxCount);

    visible.forEach((item, i) => {
      const side = String(item.side || item.pick || '').toUpperCase();
      const isRed = side === 'T' || side === 'TAI' || side === 'B';
      const color = side === 'TIE' ? '#3be6ac' : (isRed ? '#ff7d8a' : '#73b3ff');
      const lbl = (side === 'B' || side === 'P') ? side : (isRed ? 'T' : 'X');
      const cx = x + i * (cell + gap);
      rounded(c, cx, startY, cell, cell, 7, color + '24', color + '99', 1.2);
      c.fillStyle = color;
      c.font = '900 14px system-ui';
      c.textAlign = 'center';
      c.fillText(lbl, cx + cell / 2, startY + 17.5);
      // Small hit/miss indicator dot at top-right of badge
      if (item.hit === true || item.hit === false) {
        c.fillStyle = item.hit ? '#3be6ac' : '#ff6b81';
        c.beginPath();
        c.arc(cx + cell - 4, startY + 4, 2.8, 0, Math.PI * 2);
        c.fill();
      }
    });
  }

  function drawGauge(c, x, y, radius, left, total, accent) {
    const ratio = total > 0 ? clamp(left / total, 0, 1) : 0;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.beginPath();
    c.arc(x, y, radius, -Math.PI / 2, Math.PI * 1.5);
    c.stroke();

    c.strokeStyle = accent;
    c.beginPath();
    c.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    c.stroke();

    c.fillStyle = '#f4f8ff';
    c.font = '900 19px system-ui';
    c.textAlign = 'center';
    c.fillText(String(Math.max(0, Math.ceil(left))), x, y + 6);
    c.fillStyle = '#8fa5bd';
    c.font = '800 9px system-ui';
    c.fillText('GIÂY', x, y + 19);
  }

  function paint(state) {
    const c = ctx;
    const gradient = c.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, '#070e1a');
    gradient.addColorStop(0.55, '#0d1a2d');
    gradient.addColorStop(1, '#08111f');
    c.fillStyle = gradient;
    c.fillRect(0, 0, W, H);

    const accent = /^#[0-9a-f]{6}$/i.test(state.accent || '') ? state.accent : '#4fdfbf';
    const glow = c.createRadialGradient(W * 0.82, H * 0.08, 12, W * 0.82, H * 0.08, 440);
    glow.addColorStop(0, accent + '36');
    glow.addColorStop(1, '#00000000');
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);

    const glow2 = c.createRadialGradient(W * 0.16, H * 0.88, 10, W * 0.16, H * 0.88, 380);
    glow2.addColorStop(0, '#38bdf822');
    glow2.addColorStop(1, '#00000000');
    c.fillStyle = glow2;
    c.fillRect(0, 0, W, H);

    // Header
    drawBrandBadge(c, 28, 22, 50, accent);
    c.textAlign = 'left';
    c.fillStyle = '#f3f7ff';
    c.font = '900 24px system-ui';
    c.fillText(title.toUpperCase(), 90, 45);
    c.fillStyle = '#8ba3bd';
    c.font = '800 13px system-ui';
    c.fillText(String(state.game || 'GAME').toUpperCase() + '  ·  AI ENGINE v12.5', 90, 66);

    // Bold FPS & PING telemetry pills in header
    const fpsText = `${currentFps} FPS`;
    const pingVal = state.pingMs != null ? `${state.pingMs}ms` : '--ms';
    const pingColor = state.pingMs != null && state.pingMs < 400 ? '#4fdfbf' : (state.pingMs != null && state.pingMs < 1200 ? '#f5c451' : '#ff7d8a');

    // FPS Pill
    rounded(c, 578, 26, 98, 34, 10, 'rgba(79,223,191,0.12)', 'rgba(79,223,191,0.45)', 1.5);
    c.fillStyle = '#62f0cf';
    c.font = '900 14px system-ui';
    c.textAlign = 'center';
    c.fillText(fpsText, 578 + 49, 48);

    // PING Pill
    rounded(c, 686, 26, 112, 34, 10, 'rgba(255,255,255,0.06)', pingColor + '77', 1.5);
    c.fillStyle = pingColor;
    c.font = '900 14px system-ui';
    c.textAlign = 'center';
    c.fillText('PING ' + pingVal, 686 + 56, 48);

    // Live Status Pill
    rounded(c, 808, 26, 124, 34, 17, 'rgba(255,255,255,0.06)', state.live ? 'rgba(79,223,191,0.4)' : 'rgba(245,196,81,0.4)', 1.2);
    c.fillStyle = state.live ? '#4fdfbf' : '#f5c451';
    c.beginPath();
    c.arc(824, 43, 4.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#e2ecf7';
    c.font = '900 12px system-ui';
    c.textAlign = 'left';
    c.fillText(state.live ? 'API TRỰC TIẾP' : 'ĐANG ĐỒNG BỘ', 835, 47);

    // Cards
    const modes = Array.isArray(state.modes) ? state.modes.slice(0, 2) : [];
    const gap = 18;
    const left = 28;
    const cardY = 98;
    const cardH = 368;
    const cardW = modes.length > 1 ? 443 : 904;

    const nowPerf = performance.now();
    const slowPulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(nowPerf / 520));

    modes.forEach((m, i) => {
      const x = left + i * (cardW + gap);
      const modeAccent = m.accent || accent;
      const tKey = `${i}:${m.label || ''}`;
      const curSid = String(m.sessionId || '');
      const prevTrans = sessionTransitions.get(tKey);
      if (curSid && curSid !== '—') {
        if (!prevTrans) {
          sessionTransitions.set(tKey, { sid: curSid, until: 0 });
        } else if (prevTrans.sid !== curSid) {
          sessionTransitions.set(tKey, { sid: curSid, until: Date.now() + 2000 });
        }
      }
      const trans = sessionTransitions.get(tKey);
      const waiting2s = !!(trans && trans.until > Date.now());

      const pRaw = String(m.prediction || '').toUpperCase();
      const isCardTai = pRaw === 'T' || pRaw === 'TÀI' || pRaw === 'TAI' || pRaw === 'B' || pRaw === 'BANKER';
      const isCardXiu = pRaw === 'X' || pRaw === 'XỈU' || pRaw === 'XIU' || pRaw === 'P' || pRaw === 'PLAYER';
      const cardFill = isCardTai ? 'rgba(251,86,111,0.08)' : isCardXiu ? 'rgba(56,189,248,0.08)' : 'rgba(255,255,255,0.055)';
      const cardBorder = waiting2s ? '#f7be38' : (isCardTai ? 'rgba(251,86,111,0.45)' : isCardXiu ? 'rgba(56,189,248,0.45)' : 'rgba(255,255,255,0.18)');
      rounded(c, x, cardY, cardW, cardH, 22, cardFill, cardBorder, waiting2s ? 2.4 : 1.6);
      rounded(c, x + 20, cardY, cardW - 40, 4, 2, isCardTai ? '#fb566f' : isCardXiu ? '#38bdf8' : modeAccent);

      if (m.isAutoLog) {
        // Dedicated Auto Bet Balance + Live Logs PiP Card
        c.textAlign = 'left';
        c.fillStyle = '#4ade80';
        c.font = '800 13px system-ui';
        c.fillText('AUTO CƯỢC LC79 · ' + String(m.status || 'LIVE'), x + 22, cardY + 30);

        c.fillStyle = '#fde047';
        c.font = '900 31px system-ui';
        c.fillText('SỐ DƯ: ' + String(m.balanceTxt || '0đ'), x + 22, cardY + 68);

        c.fillStyle = (m.profitNum || 0) >= 0 ? '#4ade80' : '#fb7185';
        c.font = '900 19px system-ui';
        c.fillText('LÃI/LỖ: ' + String(m.profitTxt || '0đ') + '   ·   PHIÊN #' + curSid, x + 22, cardY + 98);

        if (waiting2s) {
          c.save();
          c.globalAlpha = slowPulse;
          c.fillStyle = '#f7be38';
          c.font = '900 24px system-ui';
          c.fillText('CHUYỂN PHIÊN MỚI · CHỜ 2S…', x + 22, cardY + 142);
          c.restore();
        } else {
          const p = String(m.prediction || '').toUpperCase();
          const isT = p === 'T' || p === 'TÀI';
          const isX = p === 'X' || p === 'XỈU';
          c.save();
          c.globalAlpha = (isT || isX) ? slowPulse : 1;
          c.fillStyle = isT ? '#ff7d8a' : isX ? '#73b3ff' : '#9bb0c7';
          c.font = '900 34px system-ui';
          c.fillText('LỆNH: ' + (isT ? 'TÀI' : isX ? 'XỈU' : 'CHỜ NHỊP'), x + 22, cardY + 144);
          c.restore();
        }

        // Terminal Log Box inside PiP
        rounded(c, x + 20, cardY + 166, cardW - 40, 178, 12, '#040806', 'rgba(74,222,128,0.35)', 1.2);
        const logs = Array.isArray(m.autoLogs) ? m.autoLogs.slice(0, 5) : [];
        c.font = '800 14px monospace';
        logs.forEach((lg, li) => {
          const ly = cardY + 194 + li * 30;
          c.fillStyle = lg.level === 'error' ? '#fb7185' : lg.level === 'warn' ? '#fde047' : '#4ade80';
          c.fillText(String(lg.text || '').slice(0, 74), x + 32, ly, cardW - 64);
        });
        return;
      }

      // Mode label & Session
      c.textAlign = 'left';
      c.fillStyle = '#a8bed4';
      c.font = '900 14px system-ui';
      c.fillText(String(m.label || 'TÀI XỈU').toUpperCase(), x + 22, cardY + 32);

      c.fillStyle = '#f3f7ff';
      c.font = '900 21px system-ui';
      c.fillText('PHIÊN #' + String(m.sessionId || '—'), x + 22, cardY + 62);

      // Per-mode bold FPS / PING badge inside card
      const mPing = m.latencyMs != null ? `${m.latencyMs}ms` : pingVal;
      rounded(c, x + 22, cardY + 74, 152, 22, 6, 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.14)', 1);
      c.fillStyle = '#62f0cf';
      c.font = '900 11px system-ui';
      c.fillText(`${currentFps} FPS · PING ${mPing}`, x + 31, cardY + 89);

      // Countdown Gauge
      drawGauge(c, x + cardW - 52, cardY + 54, 24, m.timeLeft || 0, m.cycleSeconds || 60, modeAccent);

      // Prediction (ALWAYS TÀI or XỈU when available, cleanly sized so it NEVER overflows!)
      const p = String(m.prediction || '').toUpperCase();
      const isTai = p === 'T' || p === 'TÀI' || p === 'TAI' || p === 'B' || p === 'BANKER';
      const isXiu = p === 'X' || p === 'XỈU' || p === 'XIU' || p === 'P' || p === 'PLAYER';
      const pick = (p === 'B' || p === 'BANKER') ? 'BANKER' : (p === 'P' || p === 'PLAYER') ? 'PLAYER' : isTai ? 'TÀI' : isXiu ? 'XỈU' : 'ĐANG TẢI';

      c.textAlign = 'left';
      if (waiting2s) {
        c.save();
        c.globalAlpha = slowPulse;
        c.fillStyle = '#f7be38';
        c.font = '900 24px system-ui';
        c.fillText('PHIÊN MỚI · CHỜ 2S…', x + 22, cardY + 158, cardW - 44);
        c.restore();
      } else {
        c.save();
        c.globalAlpha = (isTai || isXiu) ? slowPulse : 1;
        c.shadowColor = isTai ? 'rgba(251,86,111,0.45)' : isXiu ? 'rgba(56,189,248,0.45)' : 'rgba(0,0,0,0.8)';
        c.shadowBlur = 16;
        c.fillStyle = isTai ? '#ff5c72' : isXiu ? '#4da6ff' : '#cbd5e1';
        c.font = (isTai || isXiu) ? '900 72px system-ui' : '900 34px system-ui';
        c.fillText(pick, x + 22, cardY + 168, cardW - 44);
        c.shadowBlur = 0;
        c.restore();
      }

      // Confidence & Cau tag
      c.fillStyle = '#97acc2';
      c.font = '900 13px system-ui';
      c.fillText('ĐỘ TIN CẬY', x + 22, cardY + 196);
      c.fillStyle = '#f5c451';
      c.font = '900 25px system-ui';
      c.fillText(m.confidence == null ? '—' : Math.round(m.confidence * 10) / 10 + '%', x + 114, cardY + 197);

      if (Array.isArray(m.topSums) && m.topSums.length) {
        c.textAlign = 'right';
        rounded(c, x + cardW - 210, cardY + 174, 188, 28, 8, 'rgba(247,190,56,0.14)', 'rgba(247,190,56,0.45)', 1.2);
        c.fillStyle = '#fde047';
        c.font = '900 12px system-ui';
        c.fillText('TOP TỔNG: ' + m.topSums.join(' · '), x + cardW - 32, cardY + 193, 172);
      } else if (m.cau) {
        c.textAlign = 'right';
        c.fillStyle = '#8ce4d1';
        c.font = '900 13px system-ui';
        c.fillText('CẦU: ' + String(m.cau).toUpperCase(), x + cardW - 22, cardY + 196, 160);
      }

      // Confidence Progress Bar
      rounded(c, x + 22, cardY + 212, cardW - 44, 8, 4, 'rgba(255,255,255,0.12)');
      const barRatio = clamp((Number(m.confidence) || 0) / 100, 0, 1);
      rounded(c, x + 22, cardY + 212, (cardW - 44) * barRatio, 8, 4, isTai ? '#ff5c72' : isXiu ? '#4da6ff' : modeAccent);

      // Predicted-only history (renders nothing if empty)
      drawPredictedHistory(c, m.history, x + 22, cardY + 248, cardW - 44);

      // Footer row inside card
      c.textAlign = 'left';
      c.fillStyle = '#a4b8cd';
      c.font = '900 13px system-ui';
      c.fillText('CHUỖI SAI: ' + String(m.wrongStreak || 0), x + 22, cardY + 344);
      c.textAlign = 'right';
      c.fillStyle = m.live ? '#4fdfbf' : '#f5c451';
      c.font = '800 11px system-ui';
      c.fillText(m.status || (m.live ? 'LIVE' : 'ĐANG ĐỒNG BỘ'), x + cardW - 22, cardY + 344);
    });

    // Global Footer
    c.textAlign = 'left';
    c.fillStyle = '#6f87a0';
    c.font = '700 11px system-ui';
    c.fillText('TUNG METSI  ·  DỮ LIỆU PHÂN TÍCH THAM KHẢO THEO THỜI GIAN THỰC', 28, 506);
    c.textAlign = 'right';
    c.fillStyle = '#88a1bc';
    c.font = '800 11px system-ui';
    c.fillText(new Date().toLocaleTimeString('vi-VN'), 932, 506);
  }

  function emitError(err) {
    try { onError?.(err instanceof Error ? err : new Error(String(err))); } catch {}
  }
  function setOpen(value) {
    if (opened === value) return;
    opened = value;
    try { (value ? onOpen : onClose)?.(); } catch {}
  }

  function renderFrame() {
    if (destroyed) return;
    frameCounter++;
    const perfNow = performance.now();
    if (perfNow - lastFpsAt >= 600) {
      currentFps = Math.max(1, Math.min(120, Math.round((frameCounter * 1000) / (perfNow - lastFpsAt))));
      frameCounter = 0;
      lastFpsAt = perfNow;
    }
    try {
      const snapshot = getState() || {};
      const now = Date.now();
      snapshot.modes = (snapshot.modes || []).map((m) => ({
        ...m,
        timeLeft: m.expiresAt ? Math.max(0, Math.ceil((m.expiresAt - now) / 1000)) : (m.timeLeft || 0)
      }));
      paint(snapshot);
      if (docCtx && docCanvas) docCtx.drawImage(canvas, 0, 0, docCanvas.width, docCanvas.height);
    } catch (err) { emitError(err); }
  }

  function stopDriver() {
    if (rafId) cancelAnimationFrame(rafId);
    if (intervalId) clearInterval(intervalId);
    rafId = 0; intervalId = 0;
  }
  function startDriver() {
    stopDriver();
    if (document.hidden) {
      intervalId = window.setInterval(renderFrame, 1000 / 15);
    } else {
      const loop = () => { if (destroyed) return; renderFrame(); rafId = requestAnimationFrame(loop); };
      rafId = requestAnimationFrame(loop);
    }
  }
  function onVisibility() { if (!destroyed) startDriver(); }

  function ensureSilentAudio() {
    if (stream) return stream;
    if (typeof canvas.captureStream !== 'function') throw new Error('Trình duyệt không hỗ trợ canvas.captureStream()');
    canvasStream = canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks()];
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioContext = new AudioCtx();
      oscillator = audioContext.createOscillator();
      silentGain = audioContext.createGain();
      const destination = audioContext.createMediaStreamDestination();
      silentGain.gain.value = 0;
      oscillator.frequency.value = 30;
      oscillator.connect(silentGain).connect(destination);
      oscillator.start();
      tracks.push(...destination.stream.getAudioTracks());
    }
    stream = new MediaStream(tracks);
    video.srcObject = stream;
    return stream;
  }

  function addListener(target, name, fn) {
    target.addEventListener(name, fn);
    listeners.push(() => target.removeEventListener(name, fn));
  }
  addListener(video, 'enterpictureinpicture', () => setOpen(true));
  addListener(video, 'leavepictureinpicture', () => setOpen(false));
  addListener(video, 'webkitpresentationmodechanged', () => {
    const mode = video.webkitPresentationMode;
    if (mode === 'picture-in-picture') setOpen(true);
    else if (mode === 'inline') setOpen(false);
  });
  addListener(document, 'visibilitychange', onVisibility);
  addListener(document, 'pagehide', () => { if (docWindow && !docWindow.closed) docWindow.close(); });

  try {
    renderFrame();
    ensureSilentAudio();
    video.play().catch(() => {});
  } catch (err) { emitError(err); }

  function warmUp() {
    if (destroyed) return;
    try {
      renderFrame();
      startDriver();
      ensureSilentAudio();
      if (audioContext && audioContext.state === 'suspended') audioContext.resume().catch(() => {});
      if (video.paused) video.play().catch(() => {});
    } catch {}
  }

  async function open() {
    if (destroyed) throw new Error('PiP module đã destroy');
    renderFrame(); startDriver();
    const canVideoPiP = document.pictureInPictureEnabled === true && typeof video.requestPictureInPicture === 'function';
    const canSafariPiP = typeof video.webkitSetPresentationMode === 'function';
    try {
      let nativeFailure = null;
      if (canVideoPiP || canSafariPiP) {
        try {
          ensureSilentAudio();
          if (audioContext && audioContext.state === 'suspended') audioContext.resume().catch(() => {});
          if (video.paused) video.play().catch(() => {});
          if (document.pictureInPictureElement && document.pictureInPictureElement !== video) {
            await document.exitPictureInPicture();
          }
          // Call Safari PiP synchronously inside user gesture when available
          if (canSafariPiP && !canVideoPiP) {
            video.webkitSetPresentationMode('picture-in-picture');
          } else if (canVideoPiP) {
            await video.requestPictureInPicture();
          } else if (canSafariPiP) {
            video.webkitSetPresentationMode('picture-in-picture');
          }
          setOpen(true);
          return { mode: 'video' };
        } catch (err) {
          nativeFailure = err;
          try { video.pause(); } catch {}
        }
      }
      if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function') {
        const win = await window.documentPictureInPicture.requestWindow({ width: 640, height: 360 });
        docWindow = win;
        win.document.title = title;
        win.document.body.style.cssText = 'margin:0;background:#070e1a;display:grid;place-items:center;overflow:hidden;';
        const style = win.document.createElement('style');
        style.textContent = 'html,body{width:100%;height:100%;}canvas{display:block;width:100%;height:100%;object-fit:contain;}';
        win.document.head.appendChild(style);
        docCanvas = win.document.createElement('canvas');
        docCanvas.width = W; docCanvas.height = H;
        win.document.body.appendChild(docCanvas);
        docCtx = docCanvas.getContext('2d');
        const onDocClose = () => { docWindow = null; docCanvas = null; docCtx = null; setOpen(false); };
        win.addEventListener('pagehide', onDocClose, { once: true });
        setOpen(true);
        return { mode: 'document', nativeFallback: !!nativeFailure };
      }
      throw nativeFailure || new Error('Thiết bị không hỗ trợ Video PiP, Safari PiP hoặc Document PiP.');
    } catch (err) {
      emitError(err);
      throw err;
    }
  }

  async function close() {
    try {
      if (document.pictureInPictureElement === video && document.exitPictureInPicture) await document.exitPictureInPicture();
      if (video.webkitPresentationMode === 'picture-in-picture') video.webkitSetPresentationMode('inline');
      if (docWindow && !docWindow.closed) docWindow.close();
    } catch (err) { emitError(err); }
    setOpen(false);
  }

  async function destroy() {
    if (destroyed) return;
    await close();
    destroyed = true;
    stopDriver();
    listeners.splice(0).forEach((fn) => { try { fn(); } catch {} });
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (canvasStream) canvasStream.getTracks().forEach((track) => track.stop());
    try { oscillator?.stop(); } catch {}
    try { await audioContext?.close(); } catch {}
    video.pause(); video.srcObject = null; video.remove();
    stream = null; canvasStream = null; audioContext = null; oscillator = null; silentGain = null;
  }

  return {
    open, close, warmUp,
    toggle: () => (opened ? close() : open()),
    isOpen: () => opened,
    isSupported: () => !!((typeof canvas.captureStream === 'function' && document.pictureInPictureEnabled === true && typeof video.requestPictureInPicture === 'function') || (typeof canvas.captureStream === 'function' && typeof video.webkitSetPresentationMode === 'function') || (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function')),
    destroy
  };
}
