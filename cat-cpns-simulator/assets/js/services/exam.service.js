import { ATTEMPT_STATUS, CATEGORY_KEYS, SIMULATION_CONFIG, SUBMIT_REASON } from '../config.js';
import { fisherYatesShuffle, pickRandom } from '../utils/shuffle.js';
import { now } from '../utils/date.js';
import { QuestionBankError, checkQuota, describeQuotaShortage, loadQuestionBank } from './question.service.js';
import { calculateResult, evaluateEntry } from './scoring.service.js';
import {
  createAttemptWithQuestions,
  deleteAttempt,
  finalizeAttempt,
  getActiveAttempt,
  getAnswers,
  getAttempt,
  getAttemptQuestions,
  getResult,
  saveAnswer,
  updateAttemptIfInProgress,
} from './storage.service.js';

export class ExamError extends Error {
  constructor(message, { code = 'EXAM_ERROR', details = [] } = {}) {
    super(message);
    this.name = 'ExamError';
    this.code = code;
    this.details = details;
  }
}

function generateAttemptId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `attempt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ------------------------------------------------------------------ */
/* Pembuatan sesi (murni, dapat diuji)                                */
/* ------------------------------------------------------------------ */

/**
 * Membuat snapshot sesi ujian: memilih soal sesuai kuota, mengacak urutan soal dan pilihan.
 * Pengacakan HANYA terjadi di sini (saat sesi baru dibuat).
 *
 * ID pilihan asli dipertahankan. Label A–E di layar ditentukan dari posisi setelah diacak,
 * sehingga kunci jawaban (isCorrect / score) selalu melekat pada pilihan yang benar.
 *
 * @param {Record<string, object[]>} questionsByCategory
 * @param {{ config?: typeof SIMULATION_CONFIG, random?: () => number, attemptId?: string, startedAt?: number }} [options]
 */
export function createExamSnapshot(questionsByCategory, options = {}) {
  const {
    config = SIMULATION_CONFIG,
    random = Math.random,
    attemptId = generateAttemptId(),
    startedAt = now(),
  } = options;

  const quotaCheck = checkQuota(questionsByCategory, config.categories);
  if (!quotaCheck.sufficient) {
    throw new QuestionBankError('Jumlah soal pada bank soal tidak mencukupi untuk satu sesi ujian.', {
      code: 'INSUFFICIENT_QUESTIONS',
      details: describeQuotaShortage(quotaCheck),
    });
  }

  const selectedByCategory = Object.entries(config.categories).map(([category, quota]) => {
    const selected = pickRandom(questionsByCategory[category], quota, random);
    return config.shuffleQuestions && config.groupByCategory ? fisherYatesShuffle(selected, random) : selected;
  });

  let orderedQuestions = selectedByCategory.flat();
  if (config.shuffleQuestions && !config.groupByCategory) {
    orderedQuestions = fisherYatesShuffle(orderedQuestions, random);
  }

  const attemptQuestions = orderedQuestions.map((question, position) => {
    const snapshot = structuredClone(question);
    if (config.shuffleOptions) snapshot.options = fisherYatesShuffle(snapshot.options, random);
    return { id: `${attemptId}:${position}`, attemptId, position, question: snapshot };
  });

  const categoryCounts = Object.fromEntries(
    CATEGORY_KEYS.map((category) => [category, attemptQuestions.filter((item) => item.question.category === category).length]),
  );

  const attempt = {
    id: attemptId,
    status: ATTEMPT_STATUS.IN_PROGRESS,
    createdAt: startedAt,
    startedAt,
    deadlineAt: startedAt + config.duration * 1000,
    durationSeconds: config.duration,
    questionCount: attemptQuestions.length,
    categoryCounts,
    currentIndex: 0,
    submittedAt: null,
    submitReason: null,
    config: {
      year: config.year,
      duration: config.duration,
      categories: { ...config.categories },
      shuffleQuestions: config.shuffleQuestions,
      shuffleOptions: config.shuffleOptions,
    },
  };

  return { attempt, attemptQuestions };
}

/* ------------------------------------------------------------------ */
/* Siklus sesi                                                        */
/* ------------------------------------------------------------------ */

export function isAttemptExpired(attempt, currentTime = now()) {
  return currentTime >= attempt.deadlineAt;
}

/**
 * Memulai ujian baru: validasi bank soal, ambil soal acak, simpan snapshot ke IndexedDB.
 * @returns {Promise<object>} attempt baru
 */
export async function startExam() {
  const existing = await getActiveAttempt();
  if (existing) {
    throw new ExamError('Masih ada sesi ujian yang berlangsung. Lanjutkan atau batalkan sesi tersebut terlebih dahulu.', {
      code: 'ACTIVE_ATTEMPT_EXISTS',
    });
  }

  const bank = await loadQuestionBank();
  if (!bank.quota.sufficient) {
    throw new QuestionBankError('Jumlah soal valid tidak mencukupi untuk memulai ujian.', {
      code: 'INSUFFICIENT_QUESTIONS',
      details: [...describeQuotaShortage(bank.quota), ...bank.errors],
    });
  }

  const { attempt, attemptQuestions } = createExamSnapshot(bank.questionsByCategory);
  await createAttemptWithQuestions(attempt, attemptQuestions);
  return attempt;
}

/** Memeriksa integritas snapshot sesi. Mengembalikan daftar masalah. */
export function validateSessionIntegrity(attempt, attemptQuestions) {
  const problems = [];
  if (!attempt) return ['Data sesi tidak ditemukan.'];
  if (!Number.isFinite(attempt.deadlineAt) || !Number.isFinite(attempt.startedAt)) {
    problems.push('Waktu mulai/selesai sesi tidak valid.');
  }
  if (attemptQuestions.length !== attempt.questionCount) {
    problems.push(`Jumlah soal tersimpan (${attemptQuestions.length}) tidak sama dengan jumlah soal sesi (${attempt.questionCount}).`);
  }
  attemptQuestions.forEach((item, index) => {
    if (item.position !== index) problems.push(`Urutan soal ke-${index + 1} rusak.`);
    const question = item.question;
    if (!question || !Array.isArray(question.options) || question.options.length !== SIMULATION_CONFIG.optionsPerQuestion) {
      problems.push(`Data soal ke-${index + 1} rusak.`);
    } else if (!CATEGORY_KEYS.includes(question.category)) {
      problems.push(`Kategori soal ke-${index + 1} tidak dikenal.`);
    }
  });
  return problems;
}

/**
 * Memuat sesi untuk dikerjakan (tanpa pengacakan ulang).
 * @returns {Promise<{ attempt: object, attemptQuestions: object[], answersByQuestionId: Map<string, object> }>}
 */
export async function loadExamSession(attemptId) {
  const attempt = attemptId ? await getAttempt(attemptId) : await getActiveAttempt();
  if (!attempt) throw new ExamError('Tidak ada sesi ujian yang sedang berlangsung.', { code: 'NO_ACTIVE_ATTEMPT' });
  if (attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) {
    throw new ExamError('Sesi ujian ini sudah selesai.', { code: 'ATTEMPT_SUBMITTED', details: [attempt.id] });
  }

  const attemptQuestions = await getAttemptQuestions(attempt.id);
  const problems = validateSessionIntegrity(attempt, attemptQuestions);
  if (problems.length) {
    throw new ExamError('Sesi ujian rusak dan tidak dapat dilanjutkan.', {
      code: 'SESSION_CORRUPTED',
      details: [attempt.id, ...problems.slice(0, 5)],
    });
  }

  const answers = await getAnswers(attempt.id);
  return { attempt, attemptQuestions, answersByQuestionId: new Map(answers.map((answer) => [answer.questionId, answer])) };
}

/**
 * Menyimpan jawaban / penanda ragu-ragu. Ditolak bila waktu sudah habis.
 * @param {object} attempt
 * @param {string} questionId
 * @param {{ selectedOptionId: string|null, isDoubtful: boolean }} state
 */
export async function persistAnswer(attempt, questionId, { selectedOptionId, isDoubtful }) {
  if (attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) {
    throw new ExamError('Sesi sudah selesai, jawaban tidak dapat diubah.', { code: 'ATTEMPT_SUBMITTED' });
  }
  if (isAttemptExpired(attempt)) {
    throw new ExamError('Waktu ujian telah habis.', { code: 'EXPIRED' });
  }
  return saveAnswer({
    attemptId: attempt.id,
    questionId,
    selectedOptionId: selectedOptionId ?? null,
    isDoubtful: Boolean(isDoubtful),
    updatedAt: now(),
  });
}

/** Menyimpan posisi soal terakhir (untuk dilanjutkan setelah refresh). */
export async function persistCurrentIndex(attemptId, currentIndex) {
  return updateAttemptIfInProgress(attemptId, { currentIndex, lastActiveAt: now() });
}

/**
 * Menyelesaikan ujian. Aman terhadap submit ganda: transaksi menolak attempt yang
 * statusnya sudah bukan in_progress dan mengembalikan hasil yang sudah ada.
 * @returns {Promise<{ alreadySubmitted: boolean, attempt: object, result: object|null }>}
 */
export async function submitExam(attemptId, reason = SUBMIT_REASON.MANUAL) {
  return finalizeAttempt(attemptId, (context) => {
    const submittedAt = now();
    const effectiveReason = isAttemptExpired(context.attempt, submittedAt) ? SUBMIT_REASON.TIMEOUT : reason;
    const result = calculateResult(context, { submittedAt, submitReason: effectiveReason });
    const attempt = {
      ...context.attempt,
      status: ATTEMPT_STATUS.SUBMITTED,
      submittedAt,
      submitReason: effectiveReason,
    };
    return { attempt, result };
  });
}

/**
 * Menyelesaikan otomatis sesi aktif yang waktunya sudah habis
 * (misal browser ditutup lalu dibuka kembali setelah deadline).
 * @returns {Promise<object|null>} attempt yang diselesaikan otomatis, atau null.
 */
export async function recoverExpiredAttempt() {
  const active = await getActiveAttempt();
  if (!active || !isAttemptExpired(active)) return null;
  const outcome = await submitExam(active.id, SUBMIT_REASON.TIMEOUT);
  return outcome.attempt;
}

/** Membatalkan dan menghapus sesi beserta jawabannya. */
export async function cancelAttempt(attemptId) {
  await deleteAttempt(attemptId);
}

/**
 * Data review pasca-ujian: hasil + rincian setiap soal.
 * Hanya tersedia untuk sesi yang sudah submitted.
 */
export async function getAttemptReview(attemptId) {
  const attempt = await getAttempt(attemptId);
  if (!attempt) throw new ExamError('Data hasil ujian tidak ditemukan.', { code: 'ATTEMPT_NOT_FOUND' });
  if (attempt.status !== ATTEMPT_STATUS.SUBMITTED) {
    throw new ExamError('Ujian belum selesai. Pembahasan hanya tersedia setelah ujian diselesaikan.', {
      code: 'ATTEMPT_NOT_SUBMITTED',
    });
  }

  const [result, attemptQuestions, answers] = await Promise.all([
    getResult(attemptId),
    getAttemptQuestions(attemptId),
    getAnswers(attemptId),
  ]);
  if (!result) throw new ExamError('Hasil ujian tidak ditemukan atau rusak.', { code: 'RESULT_NOT_FOUND' });

  const answerByQuestionId = new Map(answers.map((answer) => [answer.questionId, answer]));
  const items = attemptQuestions.map((item) => {
    const answer = answerByQuestionId.get(item.question.id) ?? null;
    return {
      position: item.position,
      question: item.question,
      answer,
      evaluation: evaluateEntry({ question: item.question, selectedOptionId: answer?.selectedOptionId ?? null }),
    };
  });

  return { attempt, result, items };
}
