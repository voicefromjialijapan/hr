// 用法：node encrypt.js
// 把本目录下所有 *.wav 加密成同名的 .dat（如 1.wav -> 1.dat）。
// 只需把 .dat 上传到 GitHub，原始 .wav 不要上传。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// 口令：必须与 player.js 里的 PASSPHRASE 完全一致，请改成你自己的
const PASSPHRASE = 'change-this-passphrase';

const key = crypto.createHash('sha256').update(PASSPHRASE, 'utf8').digest();
let count = 0;

for (const file of fs.readdirSync(__dirname)) {
  if (!/\.wav$/i.test(file)) continue;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(fs.readFileSync(path.join(__dirname, file))), cipher.final()]);
  const tag = cipher.getAuthTag();
  const out = path.basename(file, path.extname(file)) + '.dat';
  // 文件格式：12 字节 IV + 密文 + 16 字节认证标签（浏览器 Web Crypto 的 AES-GCM 直接可解）
  fs.writeFileSync(path.join(__dirname, out), Buffer.concat([iv, enc, tag]));
  console.log(file + ' -> ' + out);
  count++;
}
if (!count) console.log('当前目录下没有找到 .wav 文件');
