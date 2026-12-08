'use strict';
/* THUẬT TOÁN RIÊNG CHO AUTO CƯỢC LC79 (BÀN MD5 & BÀN HŨ)
 * Muốn thay thuật toán Auto Cược, chỉ cần thay đổi file thuat-toan-auto-cuoc.js này.
 */
var U = require('./thuat-toan-tien-ich');
var VERSION = '13.0';
var MIN_HIST = 15;

function analyzeAutoBet(sessions, opts) {
  opts = opts || {};
  var ctx = U.buildContext(sessions || []);
  var S = ctx.S, sums = ctx.sums, bao = ctx.bao, n = ctx.n;
  var missStreak = Number(opts.missStreak || 0);

  if (n === 0) {
    return {
      version: VERSION, pick: null, side: '—', prob: 0.5, conf: 0,
      level: 'WAIT', n: 0, cau: 'CHỜ DỮ LIỆU', skip: true, pct: 50, agree: 0,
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
      missStreak: missStreak, cool: 0, cau: 'AUTO KHỞI ĐỘNG', agree: 60, n: n, why: 'autobet-short'
    };
  }

  var curRes = S[n - 1], oppRes = U.opp(curRes);
  if (bao[n - 1]) {
    return {
      version: VERSION, pick: oppRes, side: oppRes === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: 0.51, conf: 2, pct: 51.2,
      level: 'PLAY', skip: true, guard: 'LOCK', need: 50,
      missStreak: missStreak, cool: 0, cau: 'BÃO ĐỒNG CHẤT (NGHỈ 1 TAY)', agree: 50, n: n,
      why: 'autobet-triple-storm'
    };
  }

  var start10 = Math.max(0, n - 10), flips10 = 0, countTai10 = 0;
  for (var i10 = start10; i10 < n; i10++) {
    if (S[i10] === 'T') countTai10++;
    if (i10 > start10 && S[i10] !== S[i10 - 1]) flips10++;
  }

  var learned = U.learnContinuous(S, 0.014);
  var K = learned.K;

  if (flips10 >= 6) {
    var chopPct = U.clamp(65 + (flips10 - 6) * 3.8, 65, 80);
    return {
      version: VERSION, pick: curRes, side: curRes === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: chopPct / 100, conf: Math.round((chopPct - 50) * 2),
      pct: Math.round(chopPct * 10) / 10, level: 'STRONG', skip: false,
      guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
      cau: 'AUTO BĂM ' + flips10 + '/10 -> THEO', agree: 78, n: n, why: 'autobet-v13-chop'
    };
  }

  var sigS = learned.sigStats;
  if (n >= 45 && sigS && sigS.count >= 8) {
    var totW = sigS.tiep + sigS.nguoc;
    var pTiep = (sigS.tiep + 1.0) / (totW + 2.0);
    if (pTiep >= 0.63 || pTiep <= 0.37) {
      var isFollow = pTiep >= 0.63;
      var sigPick = isFollow ? curRes : oppRes;
      var sigProb = isFollow ? pTiep : (1 - pTiep);
      var sigPct = U.clamp(55 + 28 * sigProb, 63, 85);
      return {
        version: VERSION, pick: sigPick, side: sigPick === 'T' ? 'TÀI' : 'XỈU',
        inverted: false, prob: Math.round(sigProb * 1000) / 1000, conf: Math.round((sigPct - 50) * 2),
        pct: Math.round(sigPct * 10) / 10, level: 'STRONG', skip: false,
        guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
        cau: 'AUTO HỌC CẦU (' + learned.curSig3 + ') -> ' + (isFollow ? 'THEO' : 'BẺ'),
        agree: Math.round(sigProb * 100), n: n,
        why: isFollow ? 'autobet-v13-learned-follow' : 'autobet-v13-learned-break'
      };
    }
  }

  var stStats = learned.streakStats;
  var pBreakLearned = (stStats && stStats.count >= 8) ? (stStats.brk + 1.0) / (stStats.brk + stStats.cont + 2.0) : 0.60;
  if (K >= 4 || (K === 3 && pBreakLearned >= 0.59)) {
    var brkPct = U.clamp(62 + (K - 3) * 2.8 + (pBreakLearned - 0.55) * 20, 62, 82);
    return {
      version: VERSION, pick: oppRes, side: oppRes === 'T' ? 'TÀI' : 'XỈU',
      inverted: false, prob: Math.round(brkPct * 10) / 1000, conf: Math.round((brkPct - 50) * 2),
      pct: Math.round(brkPct * 10) / 10, level: 'STRONG', skip: false,
      guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
      cau: 'AUTO BẺ BỆT TAY ' + (K + 1), agree: Math.round(pBreakLearned * 100), n: n,
      why: 'autobet-v13-streak-break'
    };
  }

  var mrPick = null;
  if (n >= 12 && countTai10 >= 4 && countTai10 <= 6) {
    var r3 = ((sums[n - 1] || 10.5) + (sums[n - 2] || 10.5) + (sums[n - 3] || 10.5)) / 3;
    var z3 = (r3 - 10.5) / 1.71;
    if (z3 >= 1.15) mrPick = 'X';
    else if (z3 <= -1.15) mrPick = 'T';
  }
  if (!mrPick) {
    if (countTai10 > 5) mrPick = 'X';
    else if (countTai10 < 5) mrPick = 'T';
    else {
      var s20 = Math.max(0, n - 20), t20 = 0, c20 = n - s20;
      for (var i20 = s20; i20 < n; i20++) if (S[i20] === 'T') t20++;
      mrPick = t20 >= c20 / 2 ? 'X' : 'T';
    }
  }
  var mrEdge = Math.abs(countTai10 - 5);
  var mrPct = U.clamp(61 + mrEdge * 2.6, 61, 76);
  var inverted = false;
  if (missStreak >= 3 && mrPct < 64) {
    mrPick = U.opp(mrPick);
    inverted = true;
  }

  return {
    version: VERSION, pick: mrPick, side: mrPick === 'T' ? 'TÀI' : 'XỈU',
    inverted: inverted, prob: Math.round(mrPct * 10) / 1000, conf: Math.round((mrPct - 50) * 2),
    pct: Math.round(mrPct * 10) / 10, level: mrPct >= 66 ? 'STRONG' : 'PLAY', skip: false,
    guard: missStreak >= 3 ? 'WATCH' : 'SAFE', need: 50, missStreak: missStreak, cool: 0,
    cau: (inverted ? 'AUTO ĐẢO PHÒNG THỦ' : 'AUTO HỒI QUY ' + countTai10 + '/10 TÀI'),
    agree: Math.round(U.clamp(60 + mrEdge * 5, 60, 86)), n: n, why: 'autobet-v13-meanrev'
  };
}

module.exports = { VERSION: VERSION, analyzeAutoBet: analyzeAutoBet };
