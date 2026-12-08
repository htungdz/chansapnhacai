/* THANH TUNG TOOL — client license bridge v8.8
 * The signing secret exists only on the server. This file is not an authority for key validity.
 */
(function (root) {
  'use strict';
  var LS_KEY = 'tt_key_v84';
  var LS_DEV = 'tt_dev_v84';
  var CFG = root.TT_CONFIG || {};
  var PLANS = {
    '0': { name: 'DÙNG THỬ', color: '#8b93a7' },
    '1': { name: 'GÓI THÁNG', color: '#2edeb0' },
    '2': { name: 'GÓI QUÝ', color: '#7caeff' },
    '3': { name: 'GÓI NĂM', color: '#f3c66a' },
    '9': { name: 'NỘI BỘ', color: '#ff7f97' }
  };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function deviceId() {
    var d = lsGet(LS_DEV, null);
    if (!d) {
      d = 'D' + (root.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 24).toUpperCase() : String(Date.now()) + Math.random().toString(36).slice(2, 12)).toUpperCase();
      lsSet(LS_DEV, d);
    }
    return d;
  }
  function parseKey(key) {
    var raw = String(key || '').trim().toUpperCase().replace(/\s+/g, '');
    if (/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/.test(raw)) {
      return { key: raw, planCode: '1', plan: PLANS['1'].name, color: PLANS['1'].color, exp: null, daysLeft: null, valid: true, opaque: true };
    }
    var m = raw.match(/^TT-([0-9])(\d{6})-([A-Z0-9]{4})-([A-F0-9]{16})$/);
    if (!m) return null;
    var y = 2000 + Number(m[2].slice(0, 2)), mo = Number(m[2].slice(2, 4)), day = Number(m[2].slice(4, 6));
    var exp = new Date(y, mo - 1, day, 23, 59, 59);
    if (exp.getFullYear() !== y || exp.getMonth() !== mo - 1 || exp.getDate() !== day) return null;
    var plan = PLANS[m[1]] || PLANS['1'];
    return { key: raw, planCode: m[1], plan: plan.name, color: plan.color, exp: exp, daysLeft: Math.ceil((exp.getTime() - Date.now()) / 86400000), valid: exp.getTime() > Date.now() };
  }
  function activate(key) {
    key = String(key || '').trim().toUpperCase().replace(/\s+/g, '');
    var format = parseKey(key);
    if (!format || !format.valid) return Promise.reject(new Error('bad-key'));
    return fetch((CFG.apiBase || '/api') + '/key/check', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ key: key, device_id: deviceId() })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j || j.ok !== true) {
          var code = j && j.error === 'key-bi-khoa' ? 'blocked' : 'bad-key';
          throw new Error(code);
        }
        var info = {
          key: key, planCode: String(j.planCode || format.planCode),
          plan: j.plan || format.plan, color: j.color || format.color,
          exp: new Date(j.exp || format.exp), valid: true,
          daysLeft: Math.max(0, Math.ceil((new Date(j.exp || format.exp).getTime() - Date.now()) / 86400000))
        };
        lsSet(LS_KEY, { k: key, at: Date.now(), dev: deviceId(), exp: info.exp.toISOString(), planCode: info.planCode, plan: info.plan, color: info.color });
        return info;
      });
    });
  }
  function current() {
    var rec = lsGet(LS_KEY, null);
    if (!rec || !rec.k) return null;
    var info = parseKey(rec.k);
    if (!info) return null;
    if (info.opaque) {
      var exp = new Date(rec.exp || 0);
      if (!Number.isFinite(exp.getTime()) || exp.getTime() <= Date.now()) return null;
      var plan = PLANS[String(rec.planCode || '1')] || PLANS['1'];
      return { key: rec.k, planCode: String(rec.planCode || '1'), plan: rec.plan || plan.name, color: rec.color || plan.color,
        exp: exp, daysLeft: Math.max(0, Math.ceil((exp.getTime() - Date.now()) / 86400000)), valid: true, opaque: true };
    }
    return info.valid ? info : null;
  }
  function drop() { lsDel(LS_KEY); }
  Object.freeze(PLANS);
  var api = Object.freeze({ activate: activate, current: current, drop: drop, deviceId: deviceId, lsGet: lsGet, lsSet: lsSet, lsDel: lsDel, parseKey: parseKey, PLANS: PLANS });
  try {
    Object.defineProperty(root, 'TTLicense', { value: api, writable: false, configurable: false, enumerable: true });
  } catch (e) {
    root.TTLicense = api;
  }
})(typeof self !== 'undefined' ? self : this);
