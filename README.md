# Spot-In — Campus Room & Study Buddy Finder

> **Find Your Space, Find Your People.**  
> Platform web *real-time* untuk memantau ketersediaan kursi ruang belajar & laboratorium kampus, menemukan teman belajar (**Radar Teman**), serta menjaga kejujuran okupansi melalui **Check-in QR Code + Verifikasi GPS**.

![Tampilan Utama Jelajah Ruang Kampus](./docs/screenshots/02-jelajah-ruang.png)

---

## Daftar Isi

1. [Tentang & Kegunaan Aplikasi](#tentang--kegunaan-aplikasi)
2. [Tampilan Antarmuka Web](#tampilan-antarmuka-web)
3. [Fitur Utama](#fitur-utama)
4. [Panduan Pemakaian Lengkap](#panduan-pemakaian-lengkap)
   - [A. Untuk Mahasiswa](#a-untuk-mahasiswa)
   - [B. Untuk Asisten Lab & Pengelola Ruangan](#b-untuk-asisten-lab--pengelola-ruangan)
5. [Tech Stack & Arsitektur](#tech-stack--arsitektur)
6. [Struktur Proyek](#struktur-proyek)
7. [Instalasi & Cara Menjalankan Lokal](#instalasi--cara-menjalankan-lokal)

---

## Tentang & Kegunaan Aplikasi

Di lingkungan kampus (khususnya **Departemen Teknik Komputer ITS**), mahasiswa sering kali harus berjalan berkeliling dari satu lantai atau gedung ke gedung lain hanya untuk mendapati laboratorium penuh, sedang dipakai kelas/praktikum, atau tidak memiliki fasilitas yang dibutuhkan. Selain itu, mencari teman yang sedang belajar di kampus sering mengharuskan tanya satu per satu melalui grup pesan.

**Spot-In** hadir untuk menjawab permasalahan tersebut dengan kegunaan utama bagi dua peran pengguna:

### 1. Kegunaan bagi Mahasiswa
- **Hemat Waktu Mencari Tempat Belajar:** Mengecek sisa kursi kosong di laboratorium, ruang baca, maupun sekretariat himpunan secara *real-time* sebelum berjalan ke lokasi.
- **Pilih Ruangan Sesuai Kebutuhan:** Menyaring ruangan berdasarkan fasilitas (`Wi-Fi Eduroam`, `AC Dingin`, `Stopkontak Meja`, `Proyektor`), sisa kapasitas paling lega, atau jarak GPS terdekat dari posisi saat ini.
- **Belajar Bareng Lebih Mudah (Radar Teman):** Mengetahui teman kampus mana yang sedang *check-in* dan di ruangan mana mereka berada tanpa harus bertanya manual.
- **Tetap Nyaman Saat Butuh Fokus Sendiri:** Menyediakan **Mode Fokus Privat**, sehingga mahasiswa yang sedang fokus mengerjakan skripsi atau persiapan ujian dapat menyembunyikan namanya dari daftar publik & Radar Teman, sementara kursi ruangan tetap terhitung terisi secara jujur.
- **Rekam Jejak Produktivitas Belajar:** Memantau timer durasi sesi belajar aktif, pengingat perpanjangan kehadiran, hingga akumulasi total jam belajar di kampus.

### 2. Kegunaan bagi Asisten Lab & Pengelola Ruangan
- **Kontrol Status Operasional Lab 1-Klik:** Menutup status ruangan pada aplikasi ketika lab dipakai kuliah, praktikum, atau rapat internal (otomatis mengakhiri sesi belajar mandiri yang masih aktif), lalu membukanya kembali saat selesai.
- **Cegah "Titip Absen" & Okupansi Palsu:** Sistem wajib memverifikasi **QR Code Fisik di Ruangan + Titik Koordinat GPS** serta dilengkapi **Auto-Timeout Sweeper** agar kursi tidak penuh palsu akibat mahasiswa yang lupa *check-out*.
- **Manajemen Poster QR & Kalibrasi GPS Mudah:** Mencetak poster QR pintu ruangan lengkap dengan kode cadangan 8-karakter (`SPOT-XXXXXXXX`), memperbarui token QR bila bocor, serta mengkalibrasi koordinat GPS ruangan langsung dari lokasi.

---

## Tampilan Antarmuka Web

### 1. Portal Login & Registrasi Mahasiswa (`/login`)
Halaman autentikasi interaktif untuk masuk atau mendaftarkan akun menggunakan email kampus.

![Portal Login Mahasiswa](./docs/screenshots/01-login-portal.png)

### 2. Jelajah Ruang Kampus (`/`) & Detail Ruangan (`/room/:id`)
Daftar seluruh ruang belajar beserta indikator status (`Lega`, `Hampir Penuh`, `Penuh`, atau `Ditutup / Kelas`), bar okupansi kursi, filter fasilitas, dan daftar mahasiswa yang sedang belajar di dalam ruangan.

| Jelajah Ruang Kampus | Detail Ruangan & Daftar Pengunjung Live |
| :---: | :---: |
| ![Jelajah Ruang](./docs/screenshots/02-jelajah-ruang.png) | ![Detail Ruangan](./docs/screenshots/03-detail-ruangan.png) |

### 3. Scan QR + Peta Verifikasi GPS (`/scan`) & Sesi Belajar (`/sesi`)
Halaman *check-in* dengan peta radius ruangan *live* (OpenStreetMap/Leaflet), pemindai kamera QR, tab input kode poster manual, serta halaman pemantauan durasi sesi belajar dan riwayat kunjungan.

| Scan QR & Peta Radius GPS | Timer & Manajemen Sesi Belajar |
| :---: | :---: |
| ![Scan QR dan GPS](./docs/screenshots/04-scan-qr-gps.png) | ![Sesi Belajar](./docs/screenshots/06-sesi-belajar.png) |

### 4. Radar Teman (`/radar`) & Profil Privasi (`/profil`)
Pantau lokasi belajar teman secara *real-time*, kelola permintaan pertemanan, atur **Mode Fokus Privat**, dan lihat statistik belajar.

| Radar Teman Live | Profil, Statistik & Mode Fokus Privat |
| :---: | :---: |
| ![Radar Teman](./docs/screenshots/05-radar-teman.png) | ![Profil dan Privasi](./docs/screenshots/07-profil-privasi.png) |

### 5. Panel Pengelola Lab & Cetak Poster QR (`/admin`)
Panel khusus Asisten Lab/Pengelola untuk membuka-tutup ruangan, mengedit kapasitas & radius GPS, mengakhiri sesi gantung, dan mencetak poster QR pintu ruangan.

| Panel Kelola Lab & Ruangan | Modal Cetak Poster QR Pintu Ruangan |
| :---: | :---: |
| ![Panel Pengelola Lab](./docs/screenshots/08-panel-pengelola-lab.png) | ![Modal Poster QR](./docs/screenshots/09-poster-qr-ruangan.png) |

---

## Fitur Utama

- **Jelajah Ruang Real-Time:** Pencarian instan, filter cepat (`Semua Ruang`, `Masih Lega`, `Ada Teman`, `Wi-Fi`, `AC`, `Stopkontak`), dan pengurutan (`Rekomendasi`, `Paling Lega`, `Ada Teman`, `Terdekat dari Saya`).
- **Check-in QR + Adaptive Indoor GPS:** Mendukung pemindaian kamera maupun kode poster 8-karakter (`SPOT-XXXXXXXX`) dengan perhitungan jarak Haversine GPS serta toleransi akurasi sinyal di dalam gedung bertingkat (*indoor buffer* terukur).
- **Anti Race-Condition Capacity Lock:** Menggunakan transaksi database PostgreSQL `SELECT ... FOR UPDATE` untuk memastikan kapasitas kursi tidak pernah melebihi batas meskipun banyak mahasiswa *check-in* bersamaan.
- **Auto-Timeout Anti Sesi Hantu:** *Background sweeper* otomatis mengakhiri sesi yang tidak dikonfirmasi melewati batas waktu (`default: 120 menit`), didahului banner peringatan & notifikasi lonceng **30 menit sebelum berakhir**.
- **Radar Teman & Koneksi Langsung di Ruangan:** Tambah teman lewat pencarian nama/email kampus atau langsung dari daftar mahasiswa yang sedang berada di ruangan yang sama.
- **Mode Fokus Privat (`is_visible`):** Sembunyikan identitas dari publik dan Radar Teman dengan satu klik tanpa memanipulasi jumlah kursi terisi.
- **Panel Asisten Lab & Generator Poster QR:** Kelola data ruangan, kalibrasi koordinat GPS 1-klik, putar ulang (*regenerate*) token QR, dan cetak poster siap tempel langsung dari browser.

---

## Panduan Pemakaian Lengkap

### A. Untuk Mahasiswa

#### 1. Membuat Akun & Masuk (`/login`)
1. Buka aplikasi Spot-In di browser HP atau laptop.
2. Klik **Sign Up di sini** apabila belum memiliki akun, lalu isi **Nama Lengkap**, **Email Kampus** (mis. `nrp@student.its.ac.id`), dan **Password** (minimal 6 karakter).
3. Setelah berhasil masuk, kamu akan langsung diarahkan ke beranda **Jelajah Ruang Kampus**.

#### 2. Mencari Ruangan yang Kosong & Sesuai Kebutuhan (`/`)
1. Perhatikan ringkasan total kursi kosong di bagian atas halaman dan label status pada tiap kartu ruangan:
   - **Lega** (Hijau): Masih banyak kursi tersedia.
   - **Hampir Penuh** (Oranye): Okupansi sudah mencapai ≥ 75%.
   - **Penuh** (Merah): Kapasitas kursi sudah penuh (100%).
   - **Ditutup / Kelas** (Abu-abu): Ruangan sedang dipakai perkuliahan/kegiatan dan tidak menerima *check-in*.
2. Gunakan *chip* filter (`Masih Lega`, `Ada Teman`, `Wi-Fi`, `AC`, `Stopkontak`) atau kolom pencarian untuk menyaring ruangan.
3. Pilih **Urutkan: Terdekat dari Saya** dan izinkan akses lokasi jika ingin mengurutkan ruangan berdasarkan jarak meter dari posisimu.
4. Klik **Lihat Detail & Orang** pada kartu ruangan untuk melihat detail fasilitas dan siapa saja yang sedang belajar di sana.

#### 3. Melakukan Check-in Setibanya di Ruangan (`/scan`)
1. Datang langsung ke ruangan tujuan dan pastikan **layanan lokasi (GPS)** pada perangkat (disarankan menggunakan HP) telah aktif.
2. Buka menu **Scan QR** (atau klik tombol **Check-in (Scan QR)** dari halaman Detail Ruangan).
3. Periksa kartu **Verifikasi Lokasi GPS Ruangan** — peta akan menampilkan titik posisimu terhadap lingkaran hijau area *check-in* ruangan.
4. Lakukan *check-in* dengan salah satu dari dua cara berikut:
   - **Tab Scan Kamera:** Klik **Mulai Scan Kamera**, izinkan akses kamera, lalu arahkan ke poster QR Code di pintu/dinding ruangan.
   - **Tab Kode Poster QR:** Jika kamera terkendala, ketik kode 8-karakter yang tertulis di bawah poster QR (contoh: `SPOT-1594D84A`) lalu klik **Verifikasi & Check-in**.
5. Apabila kode valid, ruangan berstatus buka, kursi masih tersedia, dan jarak GPS berada dalam radius ruangan, sesi belajarmu resmi dimulai!

> **Catatan:** Satu akun hanya dapat memiliki **1 sesi aktif** dalam satu waktu. Jika ingin berpindah ruangan, lakukan *check-out* terlebih dahulu dari ruangan sebelumnya.

#### 4. Memantau Sesi, Perpanjangan Waktu & Check-out (`/sesi`)
1. Selama sesi aktif, indikator hijau berisi nama ruangan akan tampil di bagian atas layar (*Topbar*).
2. Buka menu **Sesi Belajar** untuk melihat *stopwatch* durasi aktif dan sisa waktu menuju *auto-checkout*.
3. **Konfirmasi Kehadiran:** Jika kamu belajar lebih lama dari batas sesi (`default: 120 menit`), sistem akan memunculkan banner pengingat kuning **30 menit sebelum waktu habis**. Klik **Ya, Masih di Sini** / **Masih di Ruangan** untuk memperpanjang sesi 120 menit ke depan.
4. **Check-out:** Saat selesai belajar dan meninggalkan ruangan, tekan tombol merah **Check-out** (bisa dari halaman **Sesi Belajar**, **Detail Ruangan**, maupun **Scan QR**) agar kursi kembali tersedia bagi mahasiswa lain.

#### 5. Mencari & Memantau Teman Belajar (`/radar`)
1. Buka menu **Radar Teman**:
   - Tab **Teman**: Menampilkan daftar temanmu beserta status *live* ruangan tempat mereka sedang *check-in* dan jam mulai belajarnya. Klik **Lihat Ruang** untuk langsung menuju detail ruangan tersebut.
   - Tab **Permintaan**: Menerima atau menolak permintaan pertemanan masuk serta membatalkan permintaan terkirim.
   - Tab **Cari Teman**: Mencari mahasiswa lain berdasarkan nama atau NRP/email kampus lalu klik **Tambah Teman**.
2. Kamu juga bisa menambahkan teman baru secara langsung lewat tombol **Tambah Teman** di daftar pengunjung pada halaman **Detail Ruangan**.

#### 6. Mengaktifkan Mode Fokus Privat (`/profil`)
1. Buka menu **Profil Akun**.
2. Pada bagian pengaturan visibilitas kehadiran, klik **Aktifkan Mode Privat**.
3. Saat aktif, namamu tidak akan dimunculkan di daftar pengunjung ruangan maupun di Radar Teman milik temanmu (hanya tertulis sebagai `+1 mahasiswa mode fokus privat`), namun jumlah kursi terisi di ruangan tetap dihitung secara akurat.

---

### B. Untuk Asisten Lab & Pengelola Ruangan

1. **Aktivasi Akses Pengelola:**
   - Buka menu **Profil Akun** (`/profil`).
   - Pada kartu **Akses Asisten Lab & Pengelola Ruangan**, klik **Masukkan Kode Lab**.
   - Masukkan kode akses pengelola (`default: SPOTIN-ITS`, dapat diubah melalui variabel `ADMIN_ACCESS_CODE` di `backend/.env`), lalu klik **Aktifkan Mode Asisten Lab**.
2. **Membuka Panel Kelola Ruangan (`/admin`):**
   - Setelah aktif, menu **Kelola Ruangan** akan muncul di bilah navigasi samping (*Sidebar*) atau klik **Buka Panel Ruangan**.
3. **Tutup / Buka Ruangan Saat Jam Kelas atau Praktikum:**
   - Klik **Tutup (Dipakai Kelas)** untuk menonaktifkan *check-in* pada ruangan tersebut sekaligus mengakhiri seluruh sesi belajar mandiri yang masih aktif di dalamnya.
   - Klik **Buka untuk Belajar** ketika kelas selesai agar ruangan dapat digunakan kembali oleh mahasiswa.
4. **Tambah / Edit Ruangan & Kalibrasi GPS:**
   - Klik **Tambah Ruang** atau ikon pensil (**Edit**) pada kartu ruangan untuk mengatur nama ruangan, kapasitas kursi, radius toleransi GPS (meter), daftar fasilitas, dan foto ruangan.
   - Saat berada langsung di dalam ruangan, klik **Gunakan Posisi Saya Saat Ini** untuk mengisi koordinat *Latitude* & *Longitude* secara otomatis dan presisi.
5. **Cetak Poster QR & Kelola Sesi Gantung:**
   - Klik **Poster QR & Kode** pada kartu ruangan, lalu tekan **Cetak Poster** untuk mencetak lembar QR Code pintu ruangan beserta kode manual `SPOT-XXXXXXXX`.
   - Gunakan tombol **Ganti QR** jika ingin memutar ulang (*regenerate*) kode QR ruangan demi keamanan.
   - Jika terdapat mahasiswa yang sudah meninggalkan lab tanpa *check-out*, pengelola dapat menekan tombol **Akhiri** pada daftar **Sesi Aktif Saat Ini** di kartu ruangan terkait.

---

## Tech Stack & Arsitektur

| Lapisan | Teknologi yang Digunakan |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Framer Motion, Leaflet (OpenStreetMap), `html5-qrcode`, Lucide Icons |
| **Backend** | Node.js, Express 5, Stateless HMAC-SHA256 Bearer Token (`node:crypto`), `bcryptjs`, `cors`, `dotenv` |
| **Database** | PostgreSQL (Supabase) melalui `pg` Connection Pool dengan transaksi `FOR UPDATE` |

---

## Struktur Proyek

```text
Spot-In-Room-Finder/
├── backend/
│   ├── server.js               # REST API Express, Auth HMAC, GPS Check-in & Auto-Sweeper
│   ├── package.json
│   └── .env                    # Konfigurasi koneksi database & parameter sesi (tidak di-commit)
├── frontend/
│   ├── public/                 # Aset gambar ruangan & ikon publik
│   ├── src/
│   │   ├── components/         # MainLayout, Sidebar, Topbar (Notifikasi), BottomNav, LocationMap
│   │   ├── lib/
│   │   │   └── spotInHelpers.js# Helper fetch API, kalkulasi Haversine, format waktu & auth storage
│   │   ├── pages/
│   │   │   ├── SignInLogin.jsx # Halaman Login & Registrasi
│   │   │   ├── ExploreRooms.jsx# Beranda Jelajah Ruang, Filter & Sortir Jarak
│   │   │   ├── RoomDetail.jsx  # Detail Ruangan, Fasilitas & Daftar Pengunjung Live
│   │   │   ├── ScanQR.jsx      # Pemindai QR Kamera, Input Kode Poster & Peta GPS Live
│   │   │   ├── RadarTeman.jsx  # Radar Teman Aktif, Permintaan & Pencarian Pengguna
│   │   │   ├── StudySession.jsx# Timer Sesi Aktif, Perpanjangan Kehadiran & Riwayat
│   │   │   ├── Profile.jsx     # Profil, Statistik, Mode Fokus Privat & Aktivasi Pengelola
│   │   │   └── AdminRooms.jsx  # Panel Pengelola Lab & Modal Cetak Poster QR
│   │   ├── App.jsx             # Konfigurasi routing & ProtectedRoute
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── docs/
│   └── screenshots/            # Tangkapan layar antarmuka web Spot-In
└── README.md
```

---

## Instalasi & Cara Menjalankan Lokal

### Prasyarat
- **Node.js** v18 atau lebih baru beserta `npm`
- **Database PostgreSQL** (misalnya instance Supabase dengan tabel `profiles`, `rooms`, `room_sessions`, `session_logs`, dan `friendships`)

### 1. Konfigurasi & Jalankan Backend

Buat file `backend/.env` dengan konfigurasi berikut:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:PORT/DATABASE
PORT=5000
SESSION_TIMEOUT_MINUTES=120
ADMIN_ACCESS_CODE=SPOTIN-ITS
AUTH_SECRET=ganti-dengan-secret-acak-yang-kuat
```

Instal dependensi dan nyalakan server *backend*:

```bash
cd backend
npm install
npm run dev
```

Server *backend* akan berjalan di `http://localhost:5000` (uji koneksi melalui `http://localhost:5000/api/cek-db`).

### 2. Konfigurasi & Jalankan Frontend

Secara *default*, *frontend* otomatis mengarahkan pemanggilan API ke `http://<hostname>:5000` sehingga langsung bisa diuji baik dari laptop (`localhost`) maupun dari HP yang terhubung ke jaringan Wi-Fi yang sama. Jika *backend* di-*deploy* pada URL berbeda, buat file `frontend/.env`:

```env
VITE_API_URL=https://api-spotin-kamu.example.com
```

Instal dependensi dan nyalakan *dev server* *frontend*:

```bash
cd frontend
npm install
npm run dev -- --host
```

Buka URL yang ditampilkan terminal (umumnya `http://localhost:5173`) di browser untuk mulai menggunakan **Spot-In**.

---

**Spot-In — Departemen Teknik Komputer, Institut Teknologi Sepuluh Nopember (ITS)**
