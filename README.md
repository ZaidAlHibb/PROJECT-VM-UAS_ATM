# ATM BRSK

Simulasi mesin ATM berbasis web untuk belajar dan demo. Berjalan di `localhost` dengan **Node.js** dan **MySQL**, dan dirancang untuk dijalankan di mesin virtual Windows dalam **mode kiosk** (langsung tampil layar ATM saat VM menyala).

> **Hanya simulasi.** Tidak terhubung ke bank atau jaringan perbankan. Semua data kartu dan saldo fiktif. Jangan dipakai untuk menyimpan data kartu atau PIN asli.

## Fitur

- Alur seperti ATM sungguhan: masukkan kartu, PIN, menu transaksi, struk, kartu dikeluarkan.
- Tarik tunai, setor tunai, cek saldo, mutasi, transfer (nama penerima ditampilkan untuk konfirmasi), ganti PIN.
- PIN disimpan sebagai hash PBKDF2 dengan salt. Kartu diblokir setelah 3 kali salah PIN.
- Sesi berakhir otomatis (2 menit di server, 45 detik tanpa aktivitas di layar).
- Batas tarik tunai: Rp 5.000.000 per transaksi dan Rp 10.000.000 per hari. Saldo minimum Rp 50.000 harus mengendap.
- Kas mesin terbatas (pecahan Rp 100.000 dan Rp 50.000). Mesin bisa kehabisan uang.
- Setiap transaksi memakai transaksi database (InnoDB) dengan penguncian baris, jadi saldo, kas, dan riwayat konsisten.
- Struk dengan nomor referensi, mutasi dari database, dan perintah admin lewat terminal.

## Arsitektur

```
Edge (mode kiosk)  --HTTP-->  server.js (Node.js, 127.0.0.1:8080)  --SQL-->  MySQL (brsk_atm)
   index.html                  API JSON + sesi di memori                      akun, trx, kas
```

Server hanya menerima koneksi dari `localhost`, jadi tidak terbuka ke jaringan.

## Struktur proyek

| File | Fungsi |
|---|---|
| `server.js` | Web server, API, dan perintah admin |
| `index.html` | Tampilan ATM (satu file, tanpa library) |
| `package.json` | Dependensi Node.js (`mysql2`) |
| `setup.bat` | Membuat database, user MySQL, dan file `.env` |
| `start-atm.bat` | Menjalankan server, menunggu siap, lalu membuka Edge kiosk |
| `kiosk-on.bat` / `kiosk-off.bat` | Mengunci / membuka kunci akun `atm` ke layar ATM |
| `update.bat` | Mengambil pembaruan dari GitHub |
| `.env.example` | Contoh konfigurasi |

## Persyaratan

| Komponen | Keterangan |
|---|---|
| OS | Windows 10 (VM), versi lain bisa dengan penyesuaian |
| [Git](https://git-scm.com/download/win) | Untuk `clone` dan `pull` |
| [Node.js](https://nodejs.org) | Versi LTS (18 atau lebih baru) |
| [MySQL](https://dev.mysql.com/downloads/installer/) | MySQL 8.0 (atau MariaDB) |
| Microsoft Edge | Bawaan Windows 10 |

Spesifikasi VM yang disarankan: 2 vCPU, 6 GB RAM, disk 50 GB (SSD). Minimum 2 vCPU, 4 GB RAM, 40 GB. Aplikasinya sendiri ringan, sebagian besar RAM dipakai Windows dan MySQL.

## Instalasi di VM

### 1. Install Git, Node.js, dan MySQL

**MySQL** (MySQL Installer 8.0):
1. Unduh dari <https://dev.mysql.com/downloads/installer/> (klik "No thanks, just start my download").
2. Pilih setup type **Server only**, lalu klik Execute.
3. Type and Networking: Config Type **Development Computer**, port **3306**, **hilangkan centang** "Open Windows Firewall port".
4. Authentication: **Use Strong Password Encryption**.
5. Isi **password root** (catat).
6. Windows Service: nama `MySQL80`, centang **Start at System Startup**, lalu selesaikan wizard.

Cek servicenya:

```bat
sc query MySQL80
```

### 2. Ambil kode dari GitHub

```bat
git clone https://github.com/USERNAME/brsk-atm.git C:\BRSK-ATM
cd C:\BRSK-ATM
npm install --omit=dev
```

### 3. Siapkan database

```bat
setup.bat
```

Skrip ini akan meminta password baru untuk user database `brsk` (huruf dan angka saja) dan password root MySQL. Hasilnya database `brsk_atm`, user `brsk`, dan file `.env` (tidak ikut ke GitHub).

Cara manual (tanpa `setup.bat`):

```sql
CREATE DATABASE brsk_atm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'brsk'@'localhost' IDENTIFIED BY 'PASSWORD_KAMU';
CREATE USER 'brsk'@'127.0.0.1' IDENTIFIED BY 'PASSWORD_KAMU';
GRANT ALL PRIVILEGES ON brsk_atm.* TO 'brsk'@'localhost';
GRANT ALL PRIVILEGES ON brsk_atm.* TO 'brsk'@'127.0.0.1';
```

Lalu salin `.env.example` menjadi `.env` dan isi `DB_PASS`.

### 4. Tes

```bat
npm start
```

Tabel dan data demo dibuat otomatis. Buka <http://localhost:8080> di Edge.

## Kartu demo

| Kartu | PIN | Saldo awal |
|---|---|---|
| 1234 5678 9012 3456 (Budi Santoso) | 1234 | Rp 5.000.000 |
| 6543 2109 8765 4321 (Siti Aminah) | 0000 | Rp 2.500.000 |

## Mode kiosk terkunci (jalan otomatis saat VM menyala)

1. Buat akun Windows **standar** (bukan administrator) bernama `atm`, login sekali supaya profilnya terbentuk. Akun admin kamu jangan dihapus.
2. Pasang **Autologon** (Microsoft Sysinternals), isi akun `atm` dan passwordnya, klik **Enable**.
3. Login sebagai `atm`, buka folder `C:\BRSK-ATM`, lalu jalankan `kiosk-on.bat`.
4. Power Options: layar dan sleep ke **Never**. Pause Windows Update.
5. Restart VM. Urutannya: boot, login otomatis, server jalan, Edge kiosk terkunci tampil.

Yang dilakukan `kiosk-on.bat` (hanya untuk akun yang menjalankannya):

| Pengaturan | Efek |
|---|---|
| Shell diganti `start-atm.bat` | Tidak ada desktop, taskbar, atau Start menu |
| Task Manager dimatikan | `Ctrl+Shift+Esc` dan Task Manager di menu `Ctrl+Alt+Del` tidak bisa dibuka |
| Lock dan ganti password dimatikan | `Win+L` dan opsi di layar `Ctrl+Alt+Del` hilang |
| Sticky/Filter/Toggle Keys dimatikan | Tidak ada dialog muncul saat Shift ditekan 5 kali |
| Screensaver dan notifikasi dimatikan | Layar ATM tidak terganggu |
| Edge dibuka berulang | Kalau Edge ditutup (`Alt+F4`), otomatis terbuka lagi |

Keluar atau mengelola VM: `Ctrl+Alt+Del`, Sign out, lalu login sebagai admin (opsi Sign out sengaja dibiarkan tersedia untuk pemilik).

Membuka kunci: sebagai admin (dan akun `atm` sudah sign out) jalankan `kiosk-off.bat` (atau `kiosk-off.bat namaakun`).

## Update dari GitHub

Setiap kali ada perubahan di GitHub, di VM (login sebagai admin) jalankan:

```bat
cd C:\BRSK-ATM
update.bat
```

Lalu restart VM. `.env`, `node_modules`, dan data MySQL tidak tertimpa.

## Perintah admin

```bat
node server.js cek
node server.js kartu-baru 1111222233334444 "Andi Wijaya" 5678 3000000
node server.js buka-blokir 1234567890123456
node server.js isi-kas 100000 100
```

| Perintah | Fungsi |
|---|---|
| `cek` | Daftar akun, saldo, status blokir, dan sisa kas |
| `kartu-baru` | Buat kartu: nomor 16 digit, nama, PIN 4 digit, saldo awal |
| `buka-blokir` | Buka blokir kartu |
| `isi-kas` | Tambah lembar uang di mesin (pecahan 100000 atau 50000) |

Layar awal menampilkan 4 kartu pertama.

## Konfigurasi (`.env`)

| Variabel | Default | Keterangan |
|---|---|---|
| `DB_HOST` | `127.0.0.1` | Host MySQL |
| `DB_PORT` | `3306` | Port MySQL |
| `DB_USER` | `brsk` | User database |
| `DB_PASS` | (kosong) | Password user database |
| `DB_NAME` | `brsk_atm` | Nama database |
| `PORT` | `8080` | Port web server (sesuaikan juga di `start-atm.bat`) |

## API

Semua endpoint di bawah `/api/`. Selain `cards`, `card`, dan `pin`, wajib header `X-Token` dari hasil login PIN.

| Metode | Endpoint | Fungsi |
|---|---|---|
| GET | `cards` | Daftar kartu demo |
| POST | `card` | Validasi kartu |
| POST | `pin` | Verifikasi PIN, mengembalikan token sesi |
| GET | `saldo` | Saldo |
| POST | `tarik` | Tarik tunai (`amount`) |
| POST | `setor` | Setor tunai (`amount`) |
| POST | `cari` | Cari nama penerima (`to`) |
| POST | `transfer` | Transfer (`to`, `amount`) |
| GET | `mutasi` | 5 transaksi terakhir |
| POST | `ganti` | Ganti PIN (`old`, `new`) |
| POST | `keluar` | Akhiri sesi |

## Troubleshooting

| Gejala | Solusi |
|---|---|
| Layar "Tidak dapat terhubung ke server ATM" | Jalankan `npm start` manual dan baca pesannya |
| `ECONNREFUSED` | Service MySQL belum jalan: `net start MySQL80` |
| `ER_ACCESS_DENIED_ERROR` | Password di `.env` tidak cocok. Jalankan ulang `setup.bat` |
| `ER_BAD_DB_ERROR` | Database belum dibuat. Jalankan `setup.bat` |
| `Cannot find module 'mysql2'` | Jalankan `npm install --omit=dev` |
| `git pull` error "dubious ownership" | `git config --global --add safe.directory C:/BRSK-ATM` |
| Port 8080 dipakai | Ubah `PORT` di `.env` dan alamat di `start-atm.bat` |
| Repo private, `git clone` minta login | Pakai Git Credential Manager (login lewat browser) atau Personal Access Token |

## Backup dan reset

```bat
mysqldump -u brsk -p brsk_atm > backup.sql
mysql -u root -p -e "DROP DATABASE brsk_atm"
```

Setelah `DROP DATABASE`, jalankan `setup.bat` dan server lagi untuk data demo baru.

## Catatan keamanan

- Jangan commit file `.env` (sudah ada di `.gitignore`).
- Pakai password database yang unik, bukan password demo.
- Server hanya mendengarkan `127.0.0.1`. Jangan ubah ke `0.0.0.0` kecuali paham risikonya.
