/**
 * Konfigurasi terpusat aplikasi CAT CPNS Simulator.
 *
 * Konfigurasi dipisah menjadi dua bagian:
 *  1. SIMULATION_CONFIG  -> parameter teknis simulasi (durasi, kuota soal, pengacakan, UI).
 *  2. REGULATION_CONFIG  -> ketentuan yang bersumber dari regulasi seleksi (bobot nilai,
 *                           nilai ambang batas / passing grade) beserta status verifikasinya.
 *
 * PENTING: Ketentuan tahun sebelumnya TIDAK otomatis berlaku untuk tahun berikutnya.
 * Jika regulasi untuk tahun simulasi belum tersedia di sini, aplikasi akan memakai
 * tahun acuan yang dipilih secara eksplisit (passingGradeReferenceYear) dan menampilkan
 * peringatan bahwa nilai tersebut perlu diverifikasi.
 */

export const APP_INFO = Object.freeze({
  name: 'CAT CPNS Simulator',
  shortName: 'CAT Simulator',
  version: '1.0.0',
  disclaimer:
    'Aplikasi latihan pribadi. Soal disusun mandiri untuk latihan dan bukan soal resmi maupun bocoran BKN.',
});

export const SIMULATION_CONFIG = Object.freeze({
  year: 2026,
  /** Durasi ujian dalam detik (6000 detik = 100 menit). */
  duration: 6000,
  totalQuestions: 110,
  /** Urutan kunci menentukan urutan kategori pada tampilan. */
  categories: Object.freeze({
    TWK: 30,
    TIU: 35,
    TKP: 45,
  }),
  shuffleQuestions: true,
  shuffleOptions: true,
  /**
   * false -> seluruh 110 soal diacak bercampur.
   * true  -> soal dikelompokkan TWK → TIU → TKP, diacak di dalam masing-masing kelompok.
   */
  groupByCategory: false,
  /** Jumlah pilihan jawaban per soal. */
  optionsPerQuestion: 5,
  /**
   * Tahun regulasi passing grade yang dipakai sebagai acuan simulasi.
   * Ubah nilai ini setelah ketentuan resmi tahun berjalan terbit dan sudah ditambahkan
   * ke REGULATION_CONFIG.passingGrades.
   */
  passingGradeReferenceYear: 2024,
  /** Ambang indikator visual timer (detik). */
  timerWarningSeconds: 15 * 60,
  timerCriticalSeconds: 5 * 60,
});

export const REGULATION_CONFIG = Object.freeze({
  /**
   * Aturan penilaian per kategori.
   * type "binary"   -> benar/salah, poin tetap.
   * type "weighted" -> setiap pilihan memiliki bobot (TKP).
   */
  scoringRules: Object.freeze({
    TWK: Object.freeze({ type: 'binary', correctPoints: 5, wrongPoints: 0, unansweredPoints: 0 }),
    TIU: Object.freeze({ type: 'binary', correctPoints: 5, wrongPoints: 0, unansweredPoints: 0 }),
    TKP: Object.freeze({ type: 'weighted', minWeight: 1, maxWeight: 5, unansweredPoints: 0 }),
  }),

  /**
   * Nilai ambang batas (passing grade) per tahun seleksi.
   * - verified: true hanya jika sudah dicocokkan langsung dengan dokumen resmi.
   * - Tahun yang belum memiliki ketentuan dibiarkan kosong (tidak dikarang).
   */
  passingGrades: Object.freeze({
    2024: Object.freeze({
      TWK: 65,
      TIU: 80,
      TKP: 166,
      reference: 'Keputusan Menteri PANRB Nomor 321 Tahun 2024 (nilai ambang batas SKD CPNS 2024)',
      verified: false,
      note: 'Diisi dari pengetahuan umum tentang seleksi 2024. Cocokkan dengan dokumen resmi sebelum dijadikan patokan.',
    }),
    // 2026: belum ditetapkan dalam konfigurasi. Tambahkan setelah regulasi resmi terbit, contoh:
    // 2026: { TWK: 0, TIU: 0, TKP: 0, reference: 'Nomor & judul regulasi', verified: true, note: '' },
  }),
});

/** Daftar kategori sesuai urutan tampilan. */
export const CATEGORY_KEYS = Object.freeze(Object.keys(SIMULATION_CONFIG.categories));

export const CATEGORY_LABELS = Object.freeze({
  TWK: 'Tes Wawasan Kebangsaan',
  TIU: 'Tes Intelegensia Umum',
  TKP: 'Tes Karakteristik Pribadi',
});

/** Lokasi file bank soal per kategori (relatif terhadap index.html). */
export const QUESTION_BANK_FILES = Object.freeze({
  TWK: 'data/twk.json',
  TIU: 'data/tiu.json',
  TKP: 'data/tkp.json',
});

/**
 * Pengaturan bank soal (bukan ketentuan resmi).
 * - reviewStatus "needs_review": soal yang rujukannya perlu dicek ulang oleh penyusun.
 *   Set includeNeedsReviewQuestions ke false untuk mengecualikannya dari pengacakan ujian.
 * - topics: daftar topik yang dipakai bank soal bawaan (divalidasi oleh unit test & skrip build).
 */
export const QUESTION_BANK_CONFIG = Object.freeze({
  includeNeedsReviewQuestions: true,
  reviewStatuses: Object.freeze(['approved', 'needs_review']),
  topics: Object.freeze({
    TWK: Object.freeze(['Nasionalisme', 'Integritas', 'Bela Negara', 'Pilar Negara', 'Bahasa Negara']),
    TIU: Object.freeze(['Analogi verbal', 'Silogisme', 'Analitis', 'Numerik', 'Deret angka', 'Perbandingan kuantitatif', 'Figural']),
    TKP: Object.freeze(['Pelayanan Publik', 'Jejaring Kerja', 'Sosial Budaya', 'Teknologi Informasi', 'Profesionalisme', 'Adaptasi', 'Integritas']),
  }),
});

export const STORAGE_CONFIG = Object.freeze({
  dbName: 'cat-cpns-simulator',
  dbVersion: 1,
  preferencesKey: 'cat-cpns-simulator:preferences',
});

export const ATTEMPT_STATUS = Object.freeze({
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
});

export const SUBMIT_REASON = Object.freeze({
  MANUAL: 'manual',
  TIMEOUT: 'timeout',
});
