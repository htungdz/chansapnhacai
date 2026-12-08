/* TUNG METSI — Cấu hình hệ thống v17.0 */
window.TT_CONFIG = {
  brand: 'TUNG METSI',
  version: '17.0',
  support: '@saiginh200',
  supportUrl: 'https://t.me/saiginh200',

  backend: 'node',
  apiBase: '/api',
  pbBase: '',
  historyLimit: 200,
  refreshMs: 5000,

  games: [
    /* --- TÀI XỈU --- */
    {
      id: 'sunwin', name: 'SUNWIN', short: 'SW', category: 'taixiu', accent: '#ffb020',
      play: 'https://web.sunwin.moscow/',
      feeds: { tx: true }
    },
    {
      id: 'lc79', name: 'LC79', short: 'LC', category: 'taixiu', accent: '#7c9cff',
      play: 'https://play.lc79.bet/',
      feeds: { md5: true, tx: true }
    },
    {
      id: 'max789', name: 'MAX789', short: 'MX', category: 'taixiu', accent: '#22d3a6',
      play: 'https://play.max789h.vin/',
      feeds: { md5: true, tx: true }
    },
    {
      id: 'betvip', name: 'BETVIP', short: 'BV', category: 'taixiu', accent: '#ff5f7e',
      play: 'https://play.betvip01.online/',
      feeds: { md5: true, tx: true }
    },
    {
      id: 'b52', name: 'B52', short: 'B52', category: 'taixiu', accent: '#34d399',
      play: 'https://play.b52.bid/',
      feeds: { md5: true, tx: true }
    },
    {
      id: 'sunhot', name: 'SUNHOT', short: 'SH', category: 'taixiu', accent: '#f59e0b',
      play: 'https://web.sunhot1.win/',
      feeds: { tx: true }
    },
    {
      id: 'tik88', name: 'TIK88', short: 'T88', category: 'taixiu', accent: '#38bdf8',
      play: 'https://play.tik88.cloud/',
      feeds: { md5: true, tx: true }
    },
    {
      id: 'hitclub', name: 'HITCLUB', short: 'HIT', category: 'taixiu', accent: '#f59e0b',
      play: 'https://web.hitclub.win/',
      feeds: { md5: true, tx: true }
    },
    {
      id: '68gb', name: '68GB', short: '68GB', category: 'taixiu', accent: '#3b82f6',
      play: 'https://web.68gb.win/',
      feeds: { tx: true, md5: true }
    },
    {
      id: 'e368', name: 'E368', short: 'E368', category: 'taixiu', accent: '#f59e0b',
      play: 'https://web.e368.win/',
      feeds: { tx: true, md5: true }
    },
    {
      id: '789club', name: '789CLUB', short: '789', category: 'taixiu', accent: '#ef4444',
      play: 'https://web.789club.sx/',
      feeds: { tx: true }
    },

    /* --- SICBO --- */
    {
      id: 'sicbo_789club', name: 'SICBO 789CLUB', short: '789', category: 'sicbo', accent: '#f97316',
      play: 'https://web.789club.sx/',
      feeds: { tx: true }
    },
    {
      id: 'sicbo_hitclub', name: 'SICBO HITCLUB', short: 'HIT', category: 'sicbo', accent: '#38bdf8',
      play: 'https://web.hitclub.win/',
      feeds: { tx: true }
    },
    {
      id: 'sicbo_sunwin', name: 'SICBO SUNWIN', short: 'SWS', category: 'sicbo', accent: '#fbbf24',
      play: 'https://web.sunwin.moscow/',
      feeds: { tx: true }
    },
    {
      id: 'sicbo_b52', name: 'SICBO B52', short: 'B5S', category: 'sicbo', accent: '#22c55e',
      play: 'https://play.b52.bid/',
      feeds: { tx: true }
    },

    /* --- KHÁC (BACCARAT & XỔ SỐ) --- */
    {
      id: 'baccarat', name: 'BACCARAT LIVE', short: 'BCR', category: 'khac', accent: '#fb7185',
      play: 'https://bcrsexy.onrender.com/',
      feeds: {}
    },

    {
      id: 'xoso', name: 'XỔ SỐ 3 MIỀN', short: 'XS', category: 'khac', accent: '#f59e0b',
      play: 'https://xosodaiphat.com/',
      feeds: {}
    }
  ]
};
