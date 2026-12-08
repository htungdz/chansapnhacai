'use strict';

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function sideOfSum(sum) { return sum >= 11 ? 'T' : 'X'; }
function opp(s) { return s === 'T' ? 'X' : 'T'; }
function isBao(d) { return !!d && d.length === 3 && d[0] === d[1] && d[1] === d[2]; }

function buildContext(sessions) {
  var S = [], sums = [], bao = [];
  var plain = sessions && sessions.length && typeof sessions[0] === 'string';
  for (var i = 0; i < (sessions ? sessions.length : 0); i++) {
    var s = sessions[i];
    if (plain) {
      S.push(s === 'T' ? 'T' : 'X');
      sums.push(s === 'T' ? 12 : 9);
      bao.push(false);
      continue;
    }
    var dice = Array.isArray(s.dice) ? s.dice.map(Number) : (Array.isArray(s.dices) ? s.dices.map(Number) : []);
    var sum = typeof s.sum === 'number' ? s.sum : (typeof s.point === 'number' ? s.point : dice.reduce(function (a, b) { return a + (Number(b) || 0); }, 0));
    var side = s.side === 'T' || s.side === 'X' ? s.side
      : (s.resultTruyenThong === 'TAI' ? 'T' : (s.resultTruyenThong === 'XIU' ? 'X' : sideOfSum(sum)));
    S.push(side);
    sums.push(sum);
    bao.push(isBao(dice));
  }
  return { S: S, sums: sums, bao: bao, n: S.length };
}

function learnContinuous(S, decay) {
  var dRate = Number(decay || 0.008);
  var n = S.length;
  var sigMap = {};
  var streakMap = {};
  var curSide = S[0], curLen = 1;
  var lenAt = new Array(n);
  lenAt[0] = 1;
  for (var i = 1; i < n; i++) {
    if (S[i] === curSide) curLen++;
    else { curSide = S[i]; curLen = 1; }
    lenAt[i] = curLen;
  }

  var rHist = [1];
  var cSide = S[0], cLen = 1;
  for (var idx = 1; idx < n; idx++) {
    if (idx >= 25 && rHist.length >= 3) {
      var age = n - idx;
      var w = Math.exp(-dRate * age);
      var sig3 = rHist[rHist.length - 3] + ',' + rHist[rHist.length - 2] + ',' + rHist[rHist.length - 1];
      if (!sigMap[sig3]) sigMap[sig3] = { tiep: 0, nguoc: 0, count: 0 };
      if (S[idx] === S[idx - 1]) sigMap[sig3].tiep += w;
      else sigMap[sig3].nguoc += w;
      sigMap[sig3].count++;

      var kPrev = Math.min(6, lenAt[idx - 1]);
      if (!streakMap[kPrev]) streakMap[kPrev] = { brk: 0, cont: 0, count: 0 };
      if (S[idx] !== S[idx - 1]) streakMap[kPrev].brk += w;
      else streakMap[kPrev].cont += w;
      streakMap[kPrev].count++;
    }
    if (S[idx] === cSide) {
      cLen++;
      rHist[rHist.length - 1] = cLen;
    } else {
      cSide = S[idx];
      cLen = 1;
      rHist.push(1);
    }
  }

  var curSig3 = rHist.length >= 3 ? (rHist[rHist.length - 3] + ',' + rHist[rHist.length - 2] + ',' + rHist[rHist.length - 1]) : '';
  return {
    K: curLen,
    curSig3: curSig3,
    sigStats: curSig3 ? sigMap[curSig3] : null,
    streakStats: streakMap[Math.min(6, curLen)] || null
  };
}

module.exports = { clamp, sideOfSum, opp, isBao, buildContext, learnContinuous };
