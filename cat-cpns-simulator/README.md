# CAT CPNS Simulator

Aplikasi web untuk latihan pribadi Seleksi Kompetensi Dasar (SKD) CPNS: TWK, TIU, dan TKP. Cara kerjanya dibuat mirip Computer Assisted Test (CAT). Aplikasi berjalan sepenuhnya di browser, tanpa backend, login, atau database server.

> **Disclaimer:** Seluruh soal di folder `data/` disusun sendiri untuk latihan. Soal-soal ini **bukan soal resmi maupun bocoran BKN**.

---

## Fitur

| Area | Fitur |
|---|---|
| Sesi ujian | 110 soal (TWK 30, TIU 35, TKP 45) diambil acak dari bank soal. Urutan soal dan urutan pilihan diacak dengan Fisher-Yates **hanya saat sesi dibuat**. Snapshot sesi disimpan ke IndexedDB. |
| Timer | Durasi 100 menit dengan format HH:MM:SS. Sisa waktu selalu dihitung dari `deadlineAt`, sehingga tidak reset saat refresh dan tetap berjalan ketika browser ditutup. Warna berubah saat sisa ≤15 menit, dan berkedip merah saat ≤5 menit. |
| Navigasi | Tombol Sebelumnya/Selanjutnya, grid nomor soal, serta penanda dijawab (biru), ragu-ragu (kuning), belum dijawab (putih), dan soal aktif. Ada juga ringkasan progres per kategori, pintasan keyboard (← → dan A–E), serta pengaturan ukuran teks A−/A+. |
| Penyimpanan jawaban | Setiap klik jawaban atau ragu-ragu langsung disimpan ke IndexedDB, disertai indikator "Menyimpan… / Tersimpan / Gagal menyimpan". Jika gagal, tersedia tombol simpan ulang. |
| Melanjutkan sesi | Saat halaman di-refresh atau dibuka ulang, aplikasi mendeteksi sesi `in_progress` dan menawarkan **Lanjutkan** atau **Batalkan & Mulai Baru**. Sesi tidak pernah dihapus otomatis. |
| Submit | Dialog konfirmasi menampilkan jumlah terjawab, belum dijawab, ragu-ragu, dan sisa waktu. Saat waktu habis, ujian di-submit otomatis tanpa konfirmasi. Submit hanya bisa terjadi **sekali**: status diperiksa dan diubah dalam satu transaksi IndexedDB. |
| Sesi kedaluwarsa | Jika browser dibuka setelah deadline, sesi langsung diselesaikan dengan jawaban yang sudah tersimpan dan tidak dapat dilanjutkan. |
| Penilaian | TWK/TIU: benar 5, salah 0, kosong 0. TKP: memakai bobot pilihan 1–5, kosong 0. Nilai maksimal 550. |
| Hasil | Total dan nilai per kategori, status passing grade per kategori, persentase, grafik batang dengan garis ambang batas, kategori terkuat, kategori yang perlu ditingkatkan, dan ringkasan evaluasi. |
| Review | Seluruh 110 soal ditampilkan bersama jawaban Anda, kunci (TWK/TIU) atau bobot tiap pilihan (TKP), dan pembahasan. Tersedia filter Benar/Salah/Kosong/Ragu dan filter kategori. Pembahasan **hanya** muncul setelah ujian selesai. |
| Riwayat | Beranda menampilkan 5 hasil terakhir. Hasil bisa dihapus satu per satu atau sekaligus. |
| Responsive | Desktop menampilkan sidebar nomor soal. Di tablet dan smartphone, nomor soal muncul sebagai panel geser lewat tombol "Daftar Soal" di bar bawah. |

## Cara menjalankan

Modul ES dan `fetch()` untuk file JSON **tidak berjalan** jika `index.html` dibuka langsung (`file://`). Jalankan aplikasi melalui web server statis lokal:

```bash
cd cat-cpns-simulator
python3 -m http.server 8080
# buka http://localhost:8080
```

Alternatif lain: `npx serve .`, atau ekstensi Live Server di VS Code. Tidak ada proses build dan tidak ada dependensi npm.

Browser yang didukung: Chrome, Edge, Firefox, dan Safari versi terbaru. Aplikasi membutuhkan IndexedDB, jadi jangan gunakan mode yang memblokir penyimpanan situs.

## Struktur proyek

```
cat-cpns-simulator/
├── index.html
├── assets/
│   ├── css/
│   │   ├── style.css            # dasar, komponen umum, beranda, hasil
│   │   ├── exam.css             # halaman ujian
│   │   └── responsive.css       # tablet & smartphone
│   └── js/
│       ├── app.js               # bootstrap, router hash, deteksi sesi aktif/kedaluwarsa
│       ├── config.js            # SEMUA konfigurasi (simulasi & regulasi)
│       ├── services/
│       │   ├── question.service.js  # memuat + memvalidasi bank soal, cek kuota
│       │   ├── exam.service.js      # snapshot sesi, simpan jawaban, submit, review
│       │   ├── scoring.service.js   # penilaian (fungsi murni)
│       │   └── storage.service.js   # IndexedDB + preferensi LocalStorage
│       ├── components/
│       │   ├── timer.js
│       │   ├── question-card.js
│       │   ├── question-navigation.js
│       │   ├── exam-summary.js
│       │   ├── modal.js             # dialog konfirmasi (tambahan)
│       │   └── feedback.js          # toast & kotak pesan (tambahan)
│       ├── pages/  home.js · instruction.js · exam.js · result.js
│       └── utils/  shuffle.js · date.js · formatter.js · figure.js (render gambar SVG)
├── data/  twk.json · tiu.json · tkp.json · question-metadata.json
├── tools/question-bank/     # sumber & generator bank soal (Python, tanpa dependensi)
├── tests/
│   ├── *.test.js            # unit test (node:test)
│   └── e2e/run-e2e.mjs      # uji end-to-end di Chrome headless
├── package.json             # hanya untuk menjalankan test (tanpa dependensi)
└── README.md
```

Di luar struktur awal, ada dua file tambahan, `modal.js` dan `feedback.js`. Keduanya dipisah supaya dialog dan pesan error tidak ditulis ulang di setiap halaman.

### IndexedDB (`cat-cpns-simulator`)

| Object store | Isi |
|---|---|
| `questions` | Cache bank soal yang sudah tervalidasi. Dipakai sebagai cadangan jika file JSON gagal dimuat. |
| `attempts` | Metadata sesi: `status`, `startedAt`, `deadlineAt`, `currentIndex`, `submitReason`, dan snapshot konfigurasi. |
| `attemptQuestions` | Snapshot soal per sesi beserta urutan pilihan yang sudah diacak. |
| `answers` | Jawaban per soal: `selectedOptionId` dan `isDoubtful`. |
| `results` | Hasil penilaian per sesi. |

Fungsi utama di `storage.service.js` adalah `initializeDB`, `saveAttempt`, `getAttempt`, `getLastAttempt`, `getActiveAttempt`, `saveAnswer`, `saveResult`, `deleteAttempt`, `finalizeAttempt` (submit atomik), dan `updateAttemptIfInProgress`.

## Konfigurasi

Semua angka ada di `assets/js/config.js` dan tidak tersebar di file lain:

- **`SIMULATION_CONFIG`** berisi parameter teknis: `year`, `duration` (detik), `categories` (kuota), `shuffleQuestions`, `shuffleOptions`, `groupByCategory` (`true` = blok TWK → TIU → TKP dengan soal diacak di dalam blok), `passingGradeReferenceYear`, dan ambang warna timer.
- **`REGULATION_CONFIG`** berisi ketentuan regulasi: bobot nilai per kategori dan `passingGrades` per tahun, masing-masing dengan `reference` dan `verified`.

### ⚠️ Passing grade perlu diverifikasi

- Konfigurasi belum memuat ketentuan **2026**. Aplikasi **tidak** menganggap ketentuan tahun lalu otomatis berlaku.
- Simulasi memakai **tahun acuan 2024** (TWK 65, TIU 80, TKP 166), dan pilihan ini ditetapkan secara eksplisit lewat `passingGradeReferenceYear`. Nilai 2024 diisi dari pengetahuan umum dan diberi `verified: false`. Halaman petunjuk dan halaman hasil selalu menampilkan peringatan tentang hal ini.
- Setelah regulasi resmi terbit, tambahkan entri tahun tersebut di `REGULATION_CONFIG.passingGrades` dengan `verified: true`. Peringatan akan hilang dengan sendirinya.

```js
2026: { TWK: 0, TIU: 0, TKP: 0, reference: 'Nomor & judul regulasi resmi', verified: true, note: '' },
```

## Bank soal

Bank soal bawaan berisi **550 soal latihan buatan penyusun** (bukan soal resmi BKN). Setiap sesi tetap mengambil 30/35/45 soal secara acak.

| Kategori | Jumlah | Distribusi topik |
|---|---|---|
| TWK | 150 | Nasionalisme 30 · Integritas 30 · Bela Negara 30 · Pilar Negara 35 · Bahasa Negara 25 |
| TIU | 175 | Analogi verbal 25 · Silogisme 25 · Analitis 25 · Numerik 35 · Deret angka 25 · Perbandingan kuantitatif 20 · Figural 20 |
| TKP | 225 | Pelayanan Publik 40 · Jejaring Kerja 30 · Sosial Budaya 30 · Teknologi Informasi 30 · Profesionalisme 35 · Adaptasi 25 · Integritas 35 |

### Generator (`tools/question-bank/`)

File `data/*.json` dihasilkan dari sumber Python. Ubah sumbernya, lalu jalankan ulang build. Jangan mengedit JSON secara langsung jika ingin perubahan tetap ada setelah build ulang.

```bash
python3 tools/question-bank/build.py
```

- `base_bank.py` berisi 110 soal awal. `twk_extra.py`, `tiu_extra.py`, `figural.py`, `tkp_extra_a.py`, dan `tkp_extra_b.py` berisi soal tambahan.
- Jawaban numerik, deret, dan perbandingan kuantitatif **dihitung ulang dan dicocokkan (assert)**. Soal analitis diselesaikan dengan **brute force** untuk memastikan jawabannya tunggal. Jaring-jaring kubus diuji dengan simulasi lipatan, dan jumlah segitiga dihitung dengan enumerasi.
- Build gagal jika ada salah satu kondisi berikut: jumlah per topik tidak sesuai target, ID/teks duplikat, soal nyaris identik (kemiripan token ≥ 0,8), opsi duplikat, kunci tidak tepat satu, bobot TKP bukan permutasi 1–5, atau SVG tidak aman.
- Posisi kunci soal baru diseimbangkan (A–E). Pada TKP, posisi opsi terbaik juga bervariasi, dan opsi terbaik sengaja dibuat tidak selalu yang terpanjang.
- Build juga menulis `data/question-metadata.json` (jumlah per topik/tingkat kesulitan dan daftar `needs_review`). File ini hanya informasi dan tidak dibaca aplikasi.

### Field `source` dan `reviewStatus`

- `source`: rujukan yang dipakai penyusun, misalnya pasal UUD/UU, KBBI/EYD, atau "Penyusunan mandiri" untuk TIU/TKP. Bobot TKP adalah penilaian penyusun berdasarkan nilai dasar ASN, **bukan kunci resmi**.
- `reviewStatus`: `approved` atau `needs_review`. Soal `needs_review` belum dapat diverifikasi penyusun secara memadai terhadap sumber primer. Soal ini tetap ikut ujian secara default. Atur `QUESTION_BANK_CONFIG.includeNeedsReviewQuestions = false` di `config.js` untuk mengecualikannya. Status ini sebaiknya diubah menjadi `approved` hanya setelah dicek langsung ke teks peraturan.

## Menambah bank soal

Cara yang dianjurkan adalah menambah soal ke file sumber di `tools/question-bank/` lalu menjalankan build. Soal juga dapat ditambahkan langsung ke `data/twk.json`, `data/tiu.json`, atau `data/tkp.json`. Setiap soal divalidasi saat dimuat. Soal yang tidak valid **tidak diikutkan** dalam ujian dan pesannya ditampilkan di Beranda pada bagian "Status bank soal".

**TWK / TIU** harus punya tepat satu `isCorrect: true`:

```json
{
  "id": "TWK-031",
  "category": "TWK",
  "topic": "Nasionalisme",
  "difficulty": "medium",
  "question": "Teks pertanyaan ...",
  "options": [
    { "id": "A", "text": "…", "isCorrect": false },
    { "id": "B", "text": "…", "isCorrect": true },
    { "id": "C", "text": "…", "isCorrect": false },
    { "id": "D", "text": "…", "isCorrect": false },
    { "id": "E", "text": "…", "isCorrect": false }
  ],
  "explanation": "Pembahasan ..."
}
```

**TKP** memakai `score` berupa bilangan bulat 1–5 untuk setiap pilihan:

```json
{ "id": "TKP-046", "category": "TKP", "topic": "Pelayanan Publik", "difficulty": "medium",
  "question": "…",
  "options": [ { "id": "A", "text": "…", "score": 3 }, "… total 5 pilihan …" ],
  "explanation": "…" }
```

Aturan validasi:

- `id` harus unik di semua kategori. Teks soal juga tidak boleh duplikat, kecuali soal figural yang gambarnya berbeda.
- Setiap soal punya tepat 5 pilihan dengan `id` pilihan yang unik.
- `category` harus sama dengan file tempat soal disimpan.
- `explanation` wajib diisi.
- `difficulty` opsional, dengan nilai `easy`, `medium`, atau `hard`.
- `source` dan `reviewStatus` opsional di aplikasi, tetapi jika diisi harus valid. Bank bawaan selalu mengisinya.
- Field opsional `figure` berisi teks atau diagram yang ditampilkan dalam blok monospace.
- Soal figural bergambar memakai `figureSvg` (SVG gambar soal) dan `figureAlt` (deskripsi untuk pembaca layar). Setiap pilihan memakai `svg`, sedangkan `text`-nya menjadi teks alternatif. Selama ujian, teks alternatif ini hanya dibacakan pembaca layar. Di halaman pembahasan, teks tersebut tampil sebagai keterangan. SVG harus diawali `<svg` dan tidak boleh berisi `<script>`, `<foreignObject>`, atribut `on…=`, atau `javascript:`. SVG dimuat sebagai `<img>` data URI sehingga tidak dapat menjalankan skrip.
- Jika jumlah soal valid kurang dari kuota, ujian **tidak dimulai** dan aplikasi menampilkan kategori yang kurang. Aplikasi tidak menduplikasi soal untuk memenuhi kuota.

Untuk memeriksa bank soal tanpa membuka browser, jalankan `npm test`. Test ini ikut memvalidasi file di `data/`.

## Menghapus dan memulai ulang sesi

- **Sesi yang sedang berjalan:** di Beranda, pilih **Batalkan Sesi & Mulai Baru**, atau pilih **Batalkan & Mulai Baru** pada dialog yang muncul setelah refresh. Ada konfirmasi kedua sebelum data dihapus.
- **Satu hasil:** buka hasil tersebut, lalu pilih **Hapus Hasil Ini**.
- **Semua riwayat:** di Beranda, pilih **Hapus semua riwayat**. Cache bank soal tetap disimpan.
- **Reset total (manual):** buka DevTools → Application → IndexedDB → hapus database `cat-cpns-simulator`. Preferensi ukuran teks disimpan di LocalStorage dengan kunci `cat-cpns-simulator:preferences`.

## Pengujian

```bash
npm test                      # atau: node --test tests/
node tests/e2e/run-e2e.mjs    # butuh python3 + Google Chrome (atur CHROME_PATH jika lokasinya berbeda)
```

- **Unit test (51 test)** mencakup:
  - Fisher-Yates: elemen tetap lengkap, array asli tidak diubah, dan distribusi seragam.
  - Timer: sisa waktu dihitung dari `deadlineAt`, tidak negatif, dan format HH:MM:SS.
  - Penilaian: TWK/TIU/TKP, maksimum 550, passing grade, dan evaluasi.
  - Validasi bank soal: `source`, `reviewStatus`, keamanan SVG, duplikat figural, dan filter `needs_review`.
  - Kualitas bank soal (`question-bank-quality.test.js`): jumlah 150/175/225 dan distribusi topik, field wajib, aturan TKP (permutasi 1–5, posisi bervariasi, opsi terbaik tidak selalu terpanjang), dan deteksi soal nyaris identik.
  - Integrasi: menjawab semua soal dengan kunci/bobot terbaik menghasilkan 550.
  - Snapshot sesi: komposisi 30/35/45, pengacakan, kunci tetap melekat setelah pilihan diacak, dan pesan saat soal kurang.
- **E2E (40 pemeriksaan)** berjalan di Chrome headless sungguhan:
  - Beranda memuat 550 soal valid.
  - Memulai sesi, timer berjalan, dan kunci tidak bocor selama ujian.
  - Soal figural SVG tampil sebagai gambar pada soal dan kelima opsi. Pemeriksaan ini dilewati, dan dilaporkan sebagai "LEWATI", jika sesi acak kebetulan tidak memuat soal figural SVG.
  - Jawaban dan ragu-ragu tersimpan otomatis, serta tetap sama setelah refresh dan resume.
  - Skor yang tampil di UI sama dengan perhitungan independen.
  - Submit ganda dan submit paralel ditolak.
  - Review dan filter berfungsi.
  - Auto-submit saat waktu habis, dan sesi kedaluwarsa saat browser ditutup.
  - Batalkan sesi.
  - Tata letak smartphone.
  - Pesan saat bank soal kurang dan saat IndexedDB tidak tersedia.

## Keterbatasan & pekerjaan lanjutan

- **PWA** (service worker dan manifest untuk mode offline) belum dibuat. Fitur ini opsional dan direncanakan setelah MVP.
- Tiga soal TWK berstatus `needs_review` (lihat `data/question-metadata.json`). Ketiganya perlu dicek langsung ke teks Peraturan KPK Nomor 2 Tahun 2019, PP Nomor 94 Tahun 2021, dan UU Nomor 23 Tahun 2019.
- Soal faktual TWK disusun berdasarkan pengetahuan penyusun tentang peraturan yang berlaku. Penyusun tidak membandingkannya baris per baris dengan teks resmi saat penyusunan. Periksa kembali jika ada perubahan peraturan.
- 4 soal figural awal masih berupa gambar teks/Unicode (`figure`). 16 soal figural baru memakai SVG.
- Pada 45 soal TKP awal, opsi terbaik umumnya masih merupakan opsi terpanjang. Pada soal TKP baru hal ini sudah dikurangi. Secara keseluruhan, opsi terbaik merupakan opsi terpanjang pada 83/225 soal.
- Passing grade 2026 belum dikonfigurasi, dan nilai acuan 2024 belum diverifikasi terhadap dokumen resmi (lihat bagian Konfigurasi).
- Pada 110 soal awal, kunci jawaban TWK/TIU paling sering berada di posisi B/C. ID opsinya sengaja tidak diubah agar sesi yang sudah tersimpan tetap konsisten. Hal ini tidak berpengaruh selama `shuffleOptions: true`.
- Jika ujian yang sama dibuka di dua tab, submit tetap terlindungi dari duplikasi. Namun tampilan jawaban antar-tab tidak disinkronkan secara langsung.
