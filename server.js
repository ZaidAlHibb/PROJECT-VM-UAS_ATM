'use strict';
// Server ATM BRSK: Node.js + MySQL. Jalankan: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const mysql = require('mysql2/promise');

// Muat konfigurasi dari file .env (opsional, tidak ikut ke git)
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* tanpa .env: pakai nilai default */ }

const CFG = {
  host: process.env.DB_HOST || '127.0.0.1', port: +(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'brsk', password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'brsk_atm'
};
const PORT = +(process.env.PORT || 8080);
const MAX_TRX = 5e6, MAX_HARI = 10e6, SALDO_MIN = 5e4, SESI = 120e3;
const pool = mysql.createPool({ ...CFG, connectionLimit: 10, dateStrings: true, allowPublicKeyRetrieval: true });
const sess = new Map();
const USAGE = `Perintah admin:
  node server.js cek
  node server.js kartu-baru <16digit> "NAMA" <PIN4> <saldo>
  node server.js buka-blokir <16digit>
  node server.js isi-kas <100000|50000> <jumlah_lembar>`;

/* ---------- Helper ---------- */
const pad = (n, l = 2) => String(n).padStart(l, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const gagal = msg => ({ ok: false, msg });
const hpin = (pin, salt) => crypto.pbkdf2Sync(String(pin), salt, 100000, 32, 'sha256').toString('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const one = async (c, sql, p) => (await c.query(sql, p))[0][0];
const akun = (c, card, lock) => one(c, 'SELECT * FROM akun WHERE card=?' + (lock ? ' FOR UPDATE' : ''), [String(card)]);

async function tx(fn) {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const r = await fn(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}

async function buat(c, card, nama, pin, saldo) {
  const salt = crypto.randomBytes(16).toString('hex');
  await c.query('INSERT INTO akun(card,nama,salt,pin,saldo) VALUES(?,?,?,?,?)',
    [card, nama.toUpperCase(), salt, hpin(pin, salt), saldo]);
}

async function catat(c, card, jenis, jumlah, saldo, ket = '') {
  const w = new Date();
  const rf = fmt(w).replace(/\D/g, '').slice(2) + pad(Math.floor(Math.random() * 1000), 3);
  await c.query('INSERT INTO trx(card,waktu,jenis,jumlah,saldo,ref,ket) VALUES(?,?,?,?,?,?,?)',
    [card, fmt(w), jenis, jumlah, saldo, rf, ket]);
  return {
    ref: rf, jenis, jumlah: Math.abs(jumlah), saldo, ket,
    waktu: `${pad(w.getDate())}/${pad(w.getMonth() + 1)}/${w.getFullYear()} ${fmt(w).slice(11)}`
  };
}

function nominal(b, maks) {
  const n = Number(b.amount);
  if (!Number.isInteger(n)) return { e: 'Nominal tidak valid.' };
  if (n < 5e4 || n % 5e4) return { e: 'Nominal harus kelipatan Rp 50.000.' };
  if (n > maks) return { e: 'Nominal melebihi batas Rp ' + maks.toLocaleString('id-ID') + '.' };
  return { n };
}

/* ---------- Endpoint ---------- */
const ROUTES = {
  'GET cards': async c => ({ ok: true, cards: (await c.query('SELECT card,nama FROM akun ORDER BY id LIMIT 4'))[0] }),

  'POST card': async (c, b) => {
    const a = await akun(c, b.card);
    if (!a) return gagal('Kartu tidak dikenali.');
    if (a.blokir) return gagal('Kartu diblokir. Hubungi BRSK.');
    return { ok: true };
  },

  'POST pin': async (c, b) => {
    const a = await akun(c, b.card, 1);
    if (!a || a.blokir) return { ok: false, blocked: true, msg: 'Kartu diblokir. Hubungi BRSK.' };
    if (same(hpin(b.pin || '', a.salt), a.pin)) {
      await c.query('UPDATE akun SET salah=0 WHERE card=?', [a.card]);
      const t = crypto.randomBytes(16).toString('hex');
      sess.set(t, { card: a.card, exp: Date.now() + SESI });
      return { ok: true, token: t, nama: a.nama };
    }
    const salah = a.salah + 1;
    await c.query('UPDATE akun SET salah=?, blokir=? WHERE card=?', [salah, salah >= 3 ? 1 : 0, a.card]);
    if (salah >= 3) return { ok: false, blocked: true, msg: 'PIN salah 3 kali. Kartu diblokir. Hubungi BRSK.' };
    return gagal('PIN salah. Sisa percobaan: ' + (3 - salah));
  },

  'GET saldo': async (c, b, s) => ({ ok: true, saldo: Number((await akun(c, s.card)).saldo) }),

  'POST tarik': async (c, b, s) => {
    const { n, e } = nominal(b, MAX_TRX);
    if (e) return gagal(e);
    const a = await akun(c, s.card, 1);
    const hari = Number((await one(c,
      "SELECT COALESCE(-SUM(jumlah),0) AS t FROM trx WHERE card=? AND jenis='TARIK TUNAI' AND waktu>=?",
      [a.card, fmt(new Date()).slice(0, 10) + ' 00:00:00'])).t);
    if (hari + n > MAX_HARI) return gagal('Melebihi batas tarik tunai harian Rp 10.000.000.');
    if (Number(a.saldo) - n < SALDO_MIN) return gagal('Saldo tidak mencukupi. Saldo minimum Rp 50.000 harus mengendap.');
    const kas = {};
    (await c.query('SELECT * FROM kas FOR UPDATE'))[0].forEach(r => { kas[r.pecahan] = r.jumlah; });
    const p100 = Math.min(kas[100000] || 0, Math.floor(n / 100000));
    const p50 = (n - p100 * 100000) / 50000;
    if (p50 > (kas[50000] || 0)) return gagal('Uang tunai di mesin tidak cukup untuk nominal ini. Coba nominal lain.');
    await c.query('UPDATE kas SET jumlah=jumlah-? WHERE pecahan=100000', [p100]);
    await c.query('UPDATE kas SET jumlah=jumlah-? WHERE pecahan=50000', [p50]);
    const saldo = Number(a.saldo) - n;
    await c.query('UPDATE akun SET saldo=? WHERE card=?', [saldo, a.card]);
    return { ok: true, saldo, rc: await catat(c, a.card, 'TARIK TUNAI', -n, saldo) };
  },

  'POST setor': async (c, b, s) => {
    const { n, e } = nominal(b, 10e6);
    if (e) return gagal(e);
    const a = await akun(c, s.card, 1);
    const saldo = Number(a.saldo) + n;
    await c.query('UPDATE akun SET saldo=? WHERE card=?', [saldo, a.card]);
    return { ok: true, saldo, rc: await catat(c, a.card, 'SETOR TUNAI', n, saldo) };
  },

  'POST cari': async (c, b, s) => {
    const x = await akun(c, b.to);
    if (!x) return gagal('Nomor tujuan tidak ditemukan.');
    if (x.card === s.card) return gagal('Tidak bisa transfer ke kartu sendiri.');
    return { ok: true, nama: x.nama };
  },

  'POST transfer': async (c, b, s) => {
    const to = String(b.to || '');
    if (to === s.card) return gagal('Tidak bisa transfer ke kartu sendiri.');
    const { n, e } = nominal(b, 10e6);
    if (e) return gagal(e);
    const rows = (await c.query('SELECT * FROM akun WHERE card IN (?,?) ORDER BY card FOR UPDATE', [s.card, to]))[0];
    const a = rows.find(r => r.card === s.card), x = rows.find(r => r.card === to);
    if (!x) return gagal('Nomor tujuan tidak ditemukan.');
    const sa = Number(a.saldo) - n, sx = Number(x.saldo) + n;
    if (sa < SALDO_MIN) return gagal('Saldo tidak mencukupi. Saldo minimum Rp 50.000 harus mengendap.');
    await c.query('UPDATE akun SET saldo=? WHERE card=?', [sa, a.card]);
    await c.query('UPDATE akun SET saldo=? WHERE card=?', [sx, x.card]);
    await catat(c, x.card, 'TERIMA TRANSFER', n, sx, 'Dari ' + a.nama);
    return { ok: true, saldo: sa, rc: await catat(c, a.card, 'TRANSFER', -n, sa, 'Ke ' + x.nama) };
  },

  'GET mutasi': async (c, b, s) => {
    const rows = (await c.query('SELECT waktu,jenis,jumlah,ket FROM trx WHERE card=? ORDER BY id DESC LIMIT 5', [s.card]))[0];
    return { ok: true, data: rows.map(r => ({ ...r, jumlah: Number(r.jumlah) })) };
  },

  'POST ganti': async (c, b, s) => {
    const a = await akun(c, s.card, 1), lama = String(b.old || ''), baru = String(b.new || '');
    if (!same(hpin(lama, a.salt), a.pin)) return gagal('PIN lama salah.');
    if (!/^\d{4}$/.test(baru) || baru === lama) return gagal('PIN baru harus 4 digit dan berbeda dari PIN lama.');
    const salt = crypto.randomBytes(16).toString('hex');
    await c.query('UPDATE akun SET salt=?, pin=? WHERE card=?', [salt, hpin(baru, salt), a.card]);
    return { ok: true };
  },

  'POST keluar': async (c, b, s, t) => { sess.delete(t); return { ok: true }; }
};
const PUBLIC = new Set(['cards', 'card', 'pin']);

/* ---------- HTTP ---------- */
const server = http.createServer(async (req, res) => {
  const send = (code, data, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(typeof data === 'string' ? data : JSON.stringify(data));
  };
  try {
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && (url === '/' || url === '/index.html'))
      return send(200, fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'), 'text/html; charset=utf-8');
    const name = url.startsWith('/api/') ? url.slice(5) : '';
    const fn = ROUTES[req.method + ' ' + name];
    if (!fn) return send(404, gagal('Tidak ditemukan.'));
    let raw = '';
    for await (const ch of req) { raw += ch; if (raw.length > 1e5) return send(413, gagal('Permintaan terlalu besar.')); }
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, gagal('Permintaan tidak valid.')); }
    const tok = req.headers['x-token'];
    const s = sess.get(tok);
    if (!PUBLIC.has(name)) {
      if (!s || s.exp < Date.now()) { sess.delete(tok); return send(401, gagal('Sesi berakhir.')); }
      s.exp = Date.now() + SESI;
    }
    send(200, await tx(c => fn(c, body, s, tok)));
  } catch (e) {
    console.error('Error:', e.message);
    send(500, gagal('Terjadi kesalahan sistem.'));
  }
});

/* ---------- Inisialisasi dan admin ---------- */
async function init() {
  await pool.query(`CREATE TABLE IF NOT EXISTS akun(
    id INT AUTO_INCREMENT PRIMARY KEY, card VARCHAR(16) NOT NULL UNIQUE, nama VARCHAR(60) NOT NULL,
    salt CHAR(32) NOT NULL, pin CHAR(64) NOT NULL, saldo BIGINT NOT NULL,
    salah TINYINT NOT NULL DEFAULT 0, blokir TINYINT NOT NULL DEFAULT 0) ENGINE=InnoDB`);
  await pool.query(`CREATE TABLE IF NOT EXISTS trx(
    id BIGINT AUTO_INCREMENT PRIMARY KEY, card VARCHAR(16) NOT NULL, waktu DATETIME NOT NULL,
    jenis VARCHAR(30) NOT NULL, jumlah BIGINT NOT NULL, saldo BIGINT NOT NULL, ref VARCHAR(20), ket VARCHAR(100),
    INDEX(card, waktu)) ENGINE=InnoDB`);
  await pool.query('CREATE TABLE IF NOT EXISTS kas(pecahan INT PRIMARY KEY, jumlah INT NOT NULL) ENGINE=InnoDB');
  if (!(await one(pool, 'SELECT COUNT(*) AS n FROM akun')).n) {
    await buat(pool, '1234567890123456', 'Budi Santoso', '1234', 5000000);
    await buat(pool, '6543210987654321', 'Siti Aminah', '0000', 2500000);
  }
  await pool.query('INSERT IGNORE INTO kas VALUES (100000,200),(50000,200)');
}

async function admin(a) {
  try {
    if (a[0] === 'kartu-baru' && a.length === 5) { await buat(pool, a[1], a[2], a[3], +a[4]); console.log('Kartu dibuat.'); }
    else if (a[0] === 'buka-blokir' && a[1]) { await pool.query('UPDATE akun SET blokir=0, salah=0 WHERE card=?', [a[1]]); console.log('Blokir dibuka.'); }
    else if (a[0] === 'isi-kas' && a.length === 3) { await pool.query('UPDATE kas SET jumlah=jumlah+? WHERE pecahan=?', [+a[2], +a[1]]); console.log('Kas diisi.'); }
    else if (a[0] === 'cek') {
      (await pool.query('SELECT card,nama,saldo,blokir FROM akun'))[0]
        .forEach(r => console.log('Kartu', r.card, '|', r.nama, '| saldo', r.saldo, r.blokir ? '| BLOKIR' : ''));
      (await pool.query('SELECT * FROM kas'))[0].forEach(r => console.log('Kas pecahan', r.pecahan, ':', r.jumlah, 'lembar'));
    } else console.log(USAGE);
  } catch (e) { console.log('Gagal:', e.message); }
}

(async () => {
  for (let i = 1; ; i++) {
    try { await init(); break; }
    catch (e) {
      if (i >= 15 || ['ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR'].includes(e.code)) {
        console.error('Gagal terhubung ke MySQL:', e.message);
        console.error('Jalankan setup.bat atau periksa file .env');
        process.exit(1);
      }
      console.log('Menunggu MySQL... (' + e.code + ')');
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  const a = process.argv.slice(2);
  if (a.length) { await admin(a); return pool.end(); }
  server.listen(PORT, '127.0.0.1', () => console.log('ATM BRSK berjalan di http://localhost:' + PORT + '  (Ctrl+C untuk berhenti)'));
})();
