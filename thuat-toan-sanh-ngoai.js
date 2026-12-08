'use strict';
/* THUẬT TOÁN RIÊNG CHO CÁC SẢNH GAME NGOÀI (SUNWIN, SUNHOT, TIK88, B52, MAX789, HITCLUB, BETVIP, SICBO)
 * Muốn thay thuật toán game ngoài, chỉ cần thay đổi file thuat-toan-sanh-ngoai.js này.
 */
var U = require('./thuat-toan-tien-ich');
var VERSION = '12.5';
var MIN_HIST = 15;

var GAME_PROFILES = {
  'lc79:md5':       { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'LC79 MD5' },
  'lc79:tx':        { chopThresh: 6, streakBreak: 5, recencyDecay: 0.007, minSigSamples: 12, sigEdge: 0.64, useSumZ: false, tag: 'LC79 HŨ' },
  'sunwin:tx':      { chopThresh: 6, streakBreak: 5, recencyDecay: 0.007, minSigSamples: 12, sigEdge: 0.64, useSumZ: true,  tag: 'SUNWIN' },
  'sunhot:tx':      { chopThresh: 6, streakBreak: 5, recencyDecay: 0.007, minSigSamples: 12, sigEdge: 0.64, useSumZ: true,  tag: 'SUNHOT' },
  'b52:md5':        { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'B52 MD5' },
  'b52:tx':         { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 11, sigEdge: 0.64, useSumZ: true,  tag: 'B52 TX' },
  'tik88:md5':      { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'TIK88 MD5' },
  'tik88:tx':       { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 11, sigEdge: 0.64, useSumZ: true,  tag: 'TIK88 TX' },
  'max789:md5':     { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'MAX789 MD5' },
  'max789:tx':      { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 11, sigEdge: 0.64, useSumZ: true,  tag: 'MAX789 TX' },
  'hitclub:md5':    { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'HITCLUB MD5' },
  'hitclub:tx':     { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 11, sigEdge: 0.64, useSumZ: true,  tag: 'HITCLUB TX' },
  '68gb:tx':        { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: '68GB BÀN XANH' },
  '68gb:md5':       { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: '68GB BÀN ĐỎ' },
  'e368:tx':        { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: 'E368 TX' },
  'e368:md5':       { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'E368 MD5' },
  '789club:tx':     { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: '789CLUB TX' },
  'betvip:md5':     { chopThresh: 6, streakBreak: 4, recencyDecay: 0.010, minSigSamples: 10, sigEdge: 0.63, useSumZ: false, tag: 'BETVIP MD5' },
  'betvip:tx':      { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 11, sigEdge: 0.64, useSumZ: true,  tag: 'BETVIP TX' },
  'sicbo_789club':  { chopThresh: 6, streakBreak: 4, recencyDecay: 0.009, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: 'SICBO 789' },
  'sicbo_hitclub':  { chopThresh: 6, streakBreak: 4, recencyDecay: 0.009, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: 'SICBO HIT' },
  'sicbo_sunwin':   { chopThresh: 6, streakBreak: 4, recencyDecay: 0.009, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: 'SICBO SW' },
  'sicbo_b52':      { chopThresh: 6, streakBreak: 4, recencyDecay: 0.009, minSigSamples: 10, sigEdge: 0.63, useSumZ: true,  tag: 'SICBO B52' }
};
var DEFAULT_GAME_PROFILE = { chopThresh: 6, streakBreak: 4, recencyDecay: 0.008, minSigSamples: 10, sigEdge: 0.64, useSumZ: false, tag: 'AI' };

function getProfile(opts) {
  var g = String((opts && opts.game) || ''), m = String((opts && opts.mode) || '');
  return GAME_PROFILES[g + ':' + m] || GAME_PROFILES[g] || DEFAULT_GAME_PROFILE;
}

function analyzeLobby(sessions, opts) {
  opts = opts || {};
  var ctx = U.buildContext(sessions || []);
  var S = ctx.S, sums = ctx.sums, bao = ctx.bao, n = ctx.n;
  var missStreak = Number(opts.missStreak || 0);
  var prof = getProfile(opts);

  if (n === 0) {
    return {
      version: VERSION, pick: null, side: '—', prob: 0.5, conf: 0,
      level: 'WAIT', n: 0, cau: 'CHỜ DỮ LIỆU', skip: false, pct: 50, agree: 0,
      guard: 'SAFE', need: 50, missStreak: 0, cool: 0, why: 'no-sessions'
    };
  }

  if (n < MIN_HIST) {
    var last = S[n - 1], tSmall = 0;
    for (var si = 0; si < n; si++) if (S[si] === 'T') tSmall++;
    var shortPick = tSmall > n / 2 ? 'X' : (tSmall < n / 2 ? 'T' : U.opp(last));
    return {
      version: VERSION, pick: shortPick, side: shortPick === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: 0.55, conf: 10, pct: 55.0,
      level: 'PLAY', skip: false, guard: 'SAFE', need: 50,
      missStreak: missStreak, cool: 0, cau: 'KHỞI ĐỘNG', agree: 60, n: n, why: 'short-hist'
    };
  }

  var curRes = S[n - 1], oppRes = U.opp(curRes);
  if (bao[n - 1]) {
    var fallbackMR = 0;
    for (var bi = Math.max(0, n - 10); bi < n; bi++) if (S[bi] === 'T') fallbackMR++;
    var stormPick = fallbackMR >= 5 ? 'X' : 'T';
    return {
      version: VERSION, pick: stormPick, side: stormPick === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: 0.51, conf: 2, pct: 51.2,
      level: 'PLAY', skip: false, guard: 'WATCH', need: 50,
      missStreak: missStreak, cool: 0, cau: 'BÃO ĐỒNG CHẤT (CẨN TRỌNG)', agree: 50, n: n, why: 'triple-storm'
    };
  }

  var start10 = Math.max(0, n - 10), flips10 = 0, countTai10 = 0;
  for (var i10 = start10; i10 < n; i10++) {
    if (S[i10] === 'T') countTai10++;
    if (i10 > start10 && S[i10] !== S[i10 - 1]) flips10++;
  }

  if (flips10 >= prof.chopThresh) {
    var chopPct = U.clamp(64 + (flips10 - prof.chopThresh) * 3.5, 64, 78);
    return {
      version: VERSION, pick: curRes, side: curRes === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: chopPct / 100, conf: Math.round((chopPct - 50) * 2),
      pct: Math.round(chopPct * 10) / 10, level: 'STRONG', skip: false,
      guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
      cau: 'CẦU BĂM ' + flips10 + '/10 -> THEO', agree: 76, n: n, why: 'chop-follow'
    };
  }

  var learned = U.learnContinuous(S, prof.recencyDecay);
  var K = learned.K, sigS = learned.sigStats;
  if (n >= 50 && sigS && sigS.count >= prof.minSigSamples) {
    var totW = sigS.tiep + sigS.nguoc;
    var pTiep = (sigS.tiep + 1.2) / (totW + 2.4);
    if (pTiep >= prof.sigEdge) {
      var sigPctT = U.clamp(54 + 26 * pTiep, 62, 82);
      return {
        version: VERSION, pick: curRes, side: curRes === 'T' ? 'TÀI' : 'XỈU',
        inverted: false, prob: Math.round(pTiep * 1000) / 1000, conf: Math.round((sigPctT - 50) * 2),
        pct: Math.round(sigPctT * 10) / 10, level: 'STRONG', skip: false,
        guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
        cau: 'HỌC CẦU (' + learned.curSig3 + ') -> THEO', agree: Math.round(pTiep * 100), n: n, why: 'learned-follow'
      };
    }
    if (pTiep <= (1 - prof.sigEdge)) {
      var pBe = 1 - pTiep;
      var sigPctB = U.clamp(54 + 26 * pBe, 62, 82);
      return {
        version: VERSION, pick: oppRes, side: oppRes === 'T' ? 'TÀI' : 'XỈU',
        inverted: false, prob: Math.round(pBe * 1000) / 1000, conf: Math.round((sigPctB - 50) * 2),
        pct: Math.round(sigPctB * 10) / 10, level: 'STRONG', skip: false,
        guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
        cau: 'HỌC CẦU (' + learned.curSig3 + ') -> BẺ', agree: Math.round(pBe * 100), n: n, why: 'learned-break'
      };
    }
  }

  var stStats = learned.streakStats;
  var pBreakLearned = (stStats && stStats.count >= 10) ? (stStats.brk + 1.2) / (stStats.brk + stStats.cont + 2.4) : 0.58;
  if (K >= prof.streakBreak || (K === Math.max(3, prof.streakBreak - 1) && pBreakLearned >= 0.60)) {
    var brkPct = U.clamp(61 + (K - 3) * 2.5 + (pBreakLearned - 0.55) * 18, 61, 79);
    return {
      version: VERSION, pick: oppRes, side: oppRes === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: Math.round(brkPct * 10) / 1000, conf: Math.round((brkPct - 50) * 2),
      pct: Math.round(brkPct * 10) / 10, level: brkPct >= 66 ? 'STRONG' : 'PLAY', skip: false,
      guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
      cau: 'BẺ BỆT TAY ' + (K + 1), agree: Math.round(pBreakLearned * 100), n: n, why: 'streak-break'
    };
  }

  var mrPick = null;
  if (prof.useSumZ && n >= 12 && countTai10 >= 4 && countTai10 <= 6) {
    var recent3Sum = ((sums[n - 1] || 10.5) + (sums[n - 2] || 10.5) + (sums[n - 3] || 10.5)) / 3;
    var z3 = (recent3Sum - 10.5) / 1.71;
    if (z3 >= 1.25) mrPick = 'X';
    else if (z3 <= -1.25) mrPick = 'T';
  }
  if (!mrPick && countTai10 > 5) mrPick = 'X';
  else if (!mrPick && countTai10 < 5) mrPick = 'T';
  else if (!mrPick) {
    var start20 = Math.max(0, n - 20), t20 = 0, sumAvg = 0, cnt20 = n - start20;
    for (var i20 = start20; i20 < n; i20++) { if (S[i20] === 'T') t20++; sumAvg += (sums[i20] || 10.5); }
    if (t20 > cnt20 / 2) mrPick = 'X';
    else if (t20 < cnt20 / 2) mrPick = 'T';
    else mrPick = (sumAvg / cnt20) >= 10.5 ? 'X' : 'T';
  }

  var mrEdge = Math.abs(countTai10 - 5);
  var mrPct = U.clamp(60 + mrEdge * 2.4, 60, 74);
  return {
    version: VERSION, pick: mrPick, side: mrPick === 'T' ? 'TÀI' : 'XỈU',
    inverted: false, prob: Math.round(mrPct * 10) / 1000, conf: Math.round((mrPct - 50) * 2),
    pct: Math.round(mrPct * 10) / 10, level: mrPct >= 66 ? 'STRONG' : 'PLAY', skip: false,
    guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
    cau: 'HỒI QUY ' + countTai10 + '/10 TÀI -> ' + (mrPick === 'T' ? 'TÀI' : 'XỈU'),
    agree: Math.round(U.clamp(58 + mrEdge * 5, 58, 84)), n: n, why: 'meanrev'
  };
}

module.exports = { VERSION: VERSION, GAME_PROFILES: GAME_PROFILES, analyze: analyzeLobby };
