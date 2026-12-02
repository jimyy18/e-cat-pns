import {
  CATEGORY_KEYS,
  QUESTION_BANK_CONFIG,
  QUESTION_BANK_FILES,
  REGULATION_CONFIG,
  SIMULATION_CONFIG,
} from '../config.js';
import { getCachedQuestionBank, saveQuestionBank } from './storage.service.js';

export class QuestionBankError extends Error {
  constructor(message, { code = 'QUESTION_BANK_ERROR', details = [] } = {}) {
    super(message);
    this.name = 'QuestionBankError';
    this.code = code;
    this.details = details;
  }
}

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** SVG dianggap aman bila berupa elemen <svg> tanpa script, event handler, atau tautan javascript:. */
export function isSafeSvg(value) {
  if (!isNonEmptyString(value)) return false;
  const svg = value.trim();
  if (!/^<svg[\s>]/i.test(svg) || !/<\/svg>$/i.test(svg)) return false;
  return !/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(svg);
}

/** Kunci keunikan soal: teks soal + gambar. Soal figural boleh memakai kalimat perintah yang sama. */
function duplicateKey(question) {
  if (!isNonEmptyString(question?.question)) return null;
  const text = question.question.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${text}|${question.figure ?? ''}|${question.figureSvg ?? ''}`;
}

/**
 * Memvalidasi satu soal. Mengembalikan daftar pesan kesalahan (kosong = valid).
 * @param {object} question
 * @param {string} [expectedCategory]
 * @returns {string[]}
 */
export function validateQuestion(question, expectedCategory) {
  const errors = [];
  const label = isNonEmptyString(question?.id) ? question.id : '(tanpa id)';

  if (!question || typeof question !== 'object') return [`${label}: data soal bukan objek.`];
  if (!isNonEmptyString(question.id)) errors.push(`${label}: id wajib diisi.`);
  if (!CATEGORY_KEYS.includes(question.category)) {
    errors.push(`${label}: kategori "${question.category}" tidak dikenal.`);
  }
  if (expectedCategory && question.category !== expectedCategory) {
    errors.push(`${label}: kategori "${question.category}" tidak sesuai dengan file bank soal ${expectedCategory}.`);
  }
  if (!isNonEmptyString(question.question)) errors.push(`${label}: teks pertanyaan kosong.`);
  if (!isNonEmptyString(question.explanation)) errors.push(`${label}: pembahasan wajib diisi.`);
  if (question.difficulty !== undefined && !VALID_DIFFICULTIES.has(question.difficulty)) {
    errors.push(`${label}: difficulty harus easy/medium/hard.`);
  }
  if (question.figure !== undefined && typeof question.figure !== 'string') {
    errors.push(`${label}: figure harus berupa teks.`);
  }
  if (question.figureSvg !== undefined && !isSafeSvg(question.figureSvg)) {
    errors.push(`${label}: figureSvg harus berupa SVG yang valid tanpa script.`);
  }
  if (question.figureAlt !== undefined && typeof question.figureAlt !== 'string') {
    errors.push(`${label}: figureAlt harus berupa teks.`);
  }
  // Field metadata bersifat opsional (kompatibel dengan cache bank soal versi lama), tetapi harus valid bila ada.
  if (question.source !== undefined && !isNonEmptyString(question.source)) {
    errors.push(`${label}: source tidak boleh kosong.`);
  }
  if (question.reviewStatus !== undefined && !QUESTION_BANK_CONFIG.reviewStatuses.includes(question.reviewStatus)) {
    errors.push(`${label}: reviewStatus harus ${QUESTION_BANK_CONFIG.reviewStatuses.join('/')}.`);
  }

  if (!Array.isArray(question.options)) {
    errors.push(`${label}: options harus berupa array.`);
    return errors;
  }

  const expectedOptionCount = SIMULATION_CONFIG.optionsPerQuestion;
  if (question.options.length !== expectedOptionCount) {
    errors.push(`${label}: harus memiliki ${expectedOptionCount} pilihan, ditemukan ${question.options.length}.`);
  }

  const optionIds = new Set();
  question.options.forEach((option, index) => {
    if (!isNonEmptyString(option?.id)) errors.push(`${label}: pilihan ke-${index + 1} tidak memiliki id.`);
    else if (optionIds.has(option.id)) errors.push(`${label}: id pilihan "${option.id}" duplikat.`);
    else optionIds.add(option.id);
    if (!isNonEmptyString(option?.text)) errors.push(`${label}: teks pilihan ke-${index + 1} kosong.`);
    if (option?.svg !== undefined && !isSafeSvg(option.svg)) {
      errors.push(`${label}: gambar pilihan ke-${index + 1} harus berupa SVG yang valid tanpa script.`);
    }
  });

  const rule = REGULATION_CONFIG.scoringRules[question.category];
  if (rule?.type === 'binary') {
    const correctCount = question.options.filter((option) => option?.isCorrect === true).length;
    if (correctCount !== 1) errors.push(`${label}: harus memiliki tepat satu jawaban benar, ditemukan ${correctCount}.`);
    question.options.forEach((option, index) => {
      if (typeof option?.isCorrect !== 'boolean') {
        errors.push(`${label}: pilihan ke-${index + 1} wajib memiliki isCorrect boolean.`);
      }
    });
  } else if (rule?.type === 'weighted') {
    question.options.forEach((option, index) => {
      const score = option?.score;
      if (!Number.isInteger(score) || score < rule.minWeight || score > rule.maxWeight) {
        errors.push(`${label}: bobot pilihan ke-${index + 1} harus bilangan bulat ${rule.minWeight}–${rule.maxWeight}.`);
      }
    });
  }

  return errors;
}

/**
 * Memvalidasi kumpulan soal: validasi per soal + keunikan id dan teks.
 * Soal yang tidak valid atau duplikat dikeluarkan dari hasil.
 * @param {object[]} questions
 * @param {string} [expectedCategory]
 * @returns {{ validQuestions: object[], errors: string[] }}
 */
export function validateQuestionBank(questions, expectedCategory) {
  if (!Array.isArray(questions)) {
    return { validQuestions: [], errors: [`Bank soal ${expectedCategory ?? ''} harus berupa array JSON.`.trim()] };
  }
  const errors = [];
  const validQuestions = [];
  const seenIds = new Set();
  const seenTexts = new Set();

  questions.forEach((question) => {
    const questionErrors = validateQuestion(question, expectedCategory);
    if (question && isNonEmptyString(question.id)) {
      if (seenIds.has(question.id)) questionErrors.push(`${question.id}: id soal duplikat.`);
      seenIds.add(question.id);
    }
    const normalizedText = duplicateKey(question);
    if (normalizedText) {
      if (seenTexts.has(normalizedText)) questionErrors.push(`${question.id}: teks soal duplikat dengan soal lain.`);
      seenTexts.add(normalizedText);
    }
    if (questionErrors.length) errors.push(...questionErrors);
    else validQuestions.push(question);
  });

  return { validQuestions, errors };
}

/**
 * Memeriksa kecukupan kuota per kategori.
 * @param {Record<string, object[]>} questionsByCategory
 * @param {Record<string, number>} [quota]
 */
export function checkQuota(questionsByCategory, quota = SIMULATION_CONFIG.categories) {
  const details = Object.entries(quota).map(([category, required]) => {
    const available = questionsByCategory[category]?.length ?? 0;
    return { category, required, available, sufficient: available >= required };
  });
  return { sufficient: details.every((detail) => detail.sufficient), details };
}

export function describeQuotaShortage(quotaCheck) {
  return quotaCheck.details
    .filter((detail) => !detail.sufficient)
    .map((detail) => `${detail.category}: tersedia ${detail.available} soal valid, dibutuhkan ${detail.required}.`);
}

async function fetchCategoryFile(category) {
  const response = await fetch(QUESTION_BANK_FILES[category], { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status} saat memuat ${QUESTION_BANK_FILES[category]}`);
  try {
    return await response.json();
  } catch {
    throw new Error(`Format JSON pada ${QUESTION_BANK_FILES[category]} tidak valid.`);
  }
}

/**
 * Mengelompokkan soal per kategori. Soal berstatus needs_review dikecualikan bila
 * QUESTION_BANK_CONFIG.includeNeedsReviewQuestions bernilai false.
 */
export function groupByCategory(questions, { includeNeedsReview = QUESTION_BANK_CONFIG.includeNeedsReviewQuestions } = {}) {
  const grouped = Object.fromEntries(CATEGORY_KEYS.map((category) => [category, []]));
  questions
    .filter((question) => includeNeedsReview || question.reviewStatus !== 'needs_review')
    .forEach((question) => grouped[question.category]?.push(question));
  return grouped;
}

/**
 * Memuat bank soal dari file JSON, memvalidasi, lalu menyimpan cache ke IndexedDB.
 * Jika file gagal dimuat, cache IndexedDB dipakai sebagai cadangan.
 *
 * @returns {Promise<{ questionsByCategory: Record<string, object[]>, errors: string[], source: 'network'|'cache', quota: ReturnType<typeof checkQuota> }>}
 */
export async function loadQuestionBank() {
  const errors = [];
  const loadFailures = [];
  const allValid = [];

  const fileResults = await Promise.allSettled(CATEGORY_KEYS.map((category) => fetchCategoryFile(category)));

  fileResults.forEach((fileResult, index) => {
    const category = CATEGORY_KEYS[index];
    if (fileResult.status === 'rejected') {
      loadFailures.push(`${category}: ${fileResult.reason?.message ?? 'gagal dimuat'}`);
      return;
    }
    const { validQuestions, errors: categoryErrors } = validateQuestionBank(fileResult.value, category);
    errors.push(...categoryErrors);
    allValid.push(...validQuestions);
  });

  // Keunikan id lintas kategori.
  const { validQuestions: uniqueQuestions, errors: crossErrors } = validateQuestionBank(allValid);
  errors.push(...crossErrors);

  if (loadFailures.length === 0) {
    try {
      await saveQuestionBank(uniqueQuestions);
    } catch (error) {
      console.warn('Cache bank soal gagal disimpan:', error);
    }
    const questionsByCategory = groupByCategory(uniqueQuestions);
    return { questionsByCategory, errors, source: 'network', quota: checkQuota(questionsByCategory) };
  }

  // Cadangan: gunakan cache IndexedDB jika tersedia.
  let cached = [];
  try {
    cached = await getCachedQuestionBank();
  } catch (error) {
    console.warn('Cache bank soal tidak dapat dibaca:', error);
  }
  if (cached.length) {
    const { validQuestions } = validateQuestionBank(cached);
    const questionsByCategory = groupByCategory(validQuestions);
    return {
      questionsByCategory,
      errors: [...loadFailures.map((message) => `Gagal memuat file (memakai cache): ${message}`), ...errors],
      source: 'cache',
      quota: checkQuota(questionsByCategory),
    };
  }

  throw new QuestionBankError(
    'Bank soal gagal dimuat. Pastikan aplikasi dijalankan melalui web server lokal (bukan file://) dan file pada folder data/ tersedia.',
    { code: 'LOAD_FAILED', details: loadFailures },
  );
}
