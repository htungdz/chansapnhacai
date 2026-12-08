#!/usr/bin/env node
/* Tạo chuỗi TG_USER_SESSION chuẩn GramJS (chạy 1 lần trên máy tính để dán vào Render)
 * Cách dùng:
 *   npm install
 *   node dang-nhap-telegram.js
 */
'use strict';
const readline = require('readline');
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, (ans) => res(ans.trim())));

(async () => {
  try {
    const apiId = parseInt(process.env.TG_API_ID || await ask('Nhập TG_API_ID (my.telegram.org): '), 10);
    const apiHash = process.env.TG_API_HASH || await ask('Nhập TG_API_HASH (my.telegram.org): ');
    const client = new TelegramClient(new StringSession(''), apiId, apiHash, { connectionRetries: 5 });
    await client.start({
      phoneNumber: async () => await ask('Nhập SĐT Telegram (VD: +84987654321): '),
      password: async () => await ask('Mật khẩu 2FA (bỏ trống Enter nếu không có): '),
      phoneCode: async () => await ask('Nhập mã OTP Telegram vừa gửi: '),
      onError: (err) => console.error('Lỗi:', err.message)
    });
    console.log('\n✅ ĐĂNG NHẬP THÀNH CÔNG!');
    console.log('Copy chuỗi bên dưới dán vào biến TG_USER_SESSION trên Render:\n');
    console.log(client.session.save());
    console.log('\n');
    await client.disconnect();
  } catch (e) {
    console.error('❌ Lỗi:', e.message);
  } finally {
    rl.close();
  }
})();
