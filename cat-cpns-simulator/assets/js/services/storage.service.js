import { ATTEMPT_STATUS, STORAGE_CONFIG } from '../config.js';

/**
 * Lapisan penyimpanan berbasis IndexedDB.
 *
 * Object store:
 *  - questions        : cache bank soal yang sudah tervalidasi (keyPath id)
 *  - attempts         : metadata sesi ujian (keyPath id)
 *  - attemptQuestions : snapshot soal + urutan pilihan per sesi (keyPath id = attemptId:posisi)
 *  - answers          : jawaban & penanda ragu-ragu (keyPath id = attemptId:questionId)
 *  - results          : hasil penilaian (keyPath attemptId)
 */

export const STORES = Object.freeze({
  QUESTIONS: 'questions',
  ATTEMPTS: 'attempts',
  ATTEMPT_QUESTIONS: 'attemptQuestions',
  ANSWERS: 'answers',
  RESULTS: 'results',
});

export class StorageError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string, cause?: unknown }} [options]
   */
  constructor(message, { code = 'STORAGE_ERROR', cause } = {}) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    this.cause = cause;
  }
}

let databasePromise = null;

export function isIndexedDBAvailable() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function upgradeSchema(database) {
  if (!database.objectStoreNames.contains(STORES.QUESTIONS)) {
    const store = database.createObjectStore(STORES.QUESTIONS, { keyPath: 'id' });
    store.createIndex('category', 'category', { unique: false });
  }
  if (!database.objectStoreNames.contains(STORES.ATTEMPTS)) {
    const store = database.createObjectStore(STORES.ATTEMPTS, { keyPath: 'id' });
    store.createIndex('status', 'status', { unique: false });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }
  if (!database.objectStoreNames.contains(STORES.ATTEMPT_QUESTIONS)) {
    const store = database.createObjectStore(STORES.ATTEMPT_QUESTIONS, { keyPath: 'id' });
    store.createIndex('attemptId', 'attemptId', { unique: false });
  }
  if (!database.objectStoreNames.contains(STORES.ANSWERS)) {
    const store = database.createObjectStore(STORES.ANSWERS, { keyPath: 'id' });
    store.createIndex('attemptId', 'attemptId', { unique: false });
  }
  if (!database.objectStoreNames.contains(STORES.RESULTS)) {
    database.createObjectStore(STORES.RESULTS, { keyPath: 'attemptId' });
  }
}

/**
 * Membuka (dan membuat bila belum ada) database. Aman dipanggil berkali-kali.
 * @returns {Promise<IDBDatabase>}
 */
export function initializeDB() {
  if (databasePromise) return databasePromise;

  if (!isIndexedDBAvailable()) {
    return Promise.reject(
      new StorageError(
        'IndexedDB tidak tersedia di browser ini. Gunakan browser modern dan pastikan tidak dalam mode yang memblokir penyimpanan situs.',
        { code: 'IDB_UNAVAILABLE' },
      ),
    );
  }

  databasePromise = new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(STORAGE_CONFIG.dbName, STORAGE_CONFIG.dbVersion);
    } catch (error) {
      reject(new StorageError('Gagal membuka IndexedDB.', { code: 'IDB_OPEN_FAILED', cause: error }));
      return;
    }
    request.onupgradeneeded = () => upgradeSchema(request.result);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = null;
      };
      resolve(database);
    };
    request.onerror = () =>
      reject(new StorageError('Gagal membuka IndexedDB.', { code: 'IDB_OPEN_FAILED', cause: request.error }));
    request.onblocked = () =>
      reject(
        new StorageError('Database sedang digunakan oleh tab lain dengan versi berbeda. Tutup tab lain lalu muat ulang.', {
          code: 'IDB_BLOCKED',
        }),
      );
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('Transaksi dibatalkan.'));
  });
}

async function withStore(storeName, mode, operation, errorMessage) {
  try {
    const database = await initializeDB();
    const transaction = database.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const resultPromise = requestToPromise(operation(store));
    const [result] = await Promise.all([resultPromise, transactionDone(transaction)]);
    return result;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(errorMessage, { cause: error });
  }
}

async function getAllByIndex(storeName, indexName, value, errorMessage) {
  return withStore(storeName, 'readonly', (store) => store.index(indexName).getAll(value), errorMessage);
}

/* ------------------------------------------------------------------ */
/* Bank soal                                                          */
/* ------------------------------------------------------------------ */

/** Menyimpan cache bank soal (menggantikan isi sebelumnya). */
export async function saveQuestionBank(questions) {
  try {
    const database = await initializeDB();
    const transaction = database.transaction(STORES.QUESTIONS, 'readwrite');
    const store = transaction.objectStore(STORES.QUESTIONS);
    store.clear();
    questions.forEach((question) => store.put(question));
    await transactionDone(transaction);
  } catch (error) {
    throw new StorageError('Gagal menyimpan cache bank soal.', { cause: error });
  }
}

export async function getCachedQuestionBank() {
  return withStore(STORES.QUESTIONS, 'readonly', (store) => store.getAll(), 'Gagal membaca cache bank soal.');
}

/* ------------------------------------------------------------------ */
/* Attempt                                                            */
/* ------------------------------------------------------------------ */

export async function saveAttempt(attempt) {
  return withStore(STORES.ATTEMPTS, 'readwrite', (store) => store.put(attempt), 'Gagal menyimpan sesi ujian.');
}

/**
 * Memperbarui sebagian field attempt HANYA jika status masih in_progress.
 * Mencegah penulisan terlambat (misal posisi soal) menimpa status submitted.
 * @returns {Promise<object|null>} attempt terbaru, atau null jika tidak diperbarui.
 */
export async function updateAttemptIfInProgress(attemptId, patch) {
  try {
    const database = await initializeDB();
    const transaction = database.transaction(STORES.ATTEMPTS, 'readwrite');
    const store = transaction.objectStore(STORES.ATTEMPTS);
    let updated = null;
    const request = store.get(attemptId);
    request.onsuccess = () => {
      const attempt = request.result;
      if (!attempt || attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) return;
      updated = { ...attempt, ...patch };
      store.put(updated);
    };
    await transactionDone(transaction);
    return updated;
  } catch (error) {
    throw new StorageError('Gagal memperbarui sesi ujian.', { cause: error });
  }
}

export async function getAttempt(attemptId) {
  const attempt = await withStore(
    STORES.ATTEMPTS,
    'readonly',
    (store) => store.get(attemptId),
    'Gagal membaca sesi ujian.',
  );
  return attempt ?? null;
}

export async function getAllAttempts() {
  const attempts = await withStore(STORES.ATTEMPTS, 'readonly', (store) => store.getAll(), 'Gagal membaca riwayat ujian.');
  return attempts.sort((first, second) => second.createdAt - first.createdAt);
}

/** Sesi terakhir berdasarkan waktu pembuatan (status apa pun). */
export async function getLastAttempt() {
  const attempts = await getAllAttempts();
  return attempts[0] ?? null;
}

/** Sesi yang masih berstatus in_progress (terbaru), atau null. */
export async function getActiveAttempt() {
  const attempts = await getAllByIndex(
    STORES.ATTEMPTS,
    'status',
    ATTEMPT_STATUS.IN_PROGRESS,
    'Gagal memeriksa sesi aktif.',
  );
  attempts.sort((first, second) => second.createdAt - first.createdAt);
  return attempts[0] ?? null;
}

/**
 * Menyimpan attempt baru beserta snapshot soal secara atomik.
 * @param {object} attempt
 * @param {object[]} attemptQuestions
 */
export async function createAttemptWithQuestions(attempt, attemptQuestions) {
  try {
    const database = await initializeDB();
    const transaction = database.transaction([STORES.ATTEMPTS, STORES.ATTEMPT_QUESTIONS], 'readwrite');
    transaction.objectStore(STORES.ATTEMPTS).put(attempt);
    const questionStore = transaction.objectStore(STORES.ATTEMPT_QUESTIONS);
    attemptQuestions.forEach((item) => questionStore.put(item));
    await transactionDone(transaction);
  } catch (error) {
    throw new StorageError('Gagal menyimpan snapshot sesi ujian.', { cause: error });
  }
}

export async function getAttemptQuestions(attemptId) {
  const items = await getAllByIndex(
    STORES.ATTEMPT_QUESTIONS,
    'attemptId',
    attemptId,
    'Gagal membaca soal sesi ujian.',
  );
  return items.sort((first, second) => first.position - second.position);
}

/** Menghapus attempt beserta seluruh data turunannya. */
export async function deleteAttempt(attemptId) {
  try {
    const database = await initializeDB();
    const storeNames = [STORES.ATTEMPTS, STORES.ATTEMPT_QUESTIONS, STORES.ANSWERS, STORES.RESULTS];
    const transaction = database.transaction(storeNames, 'readwrite');
    transaction.objectStore(STORES.ATTEMPTS).delete(attemptId);
    transaction.objectStore(STORES.RESULTS).delete(attemptId);
    [STORES.ATTEMPT_QUESTIONS, STORES.ANSWERS].forEach((storeName) => {
      const index = transaction.objectStore(storeName).index('attemptId');
      const cursorRequest = index.openKeyCursor(IDBKeyRange.only(attemptId));
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) return;
        transaction.objectStore(storeName).delete(cursor.primaryKey);
        cursor.continue();
      };
    });
    await transactionDone(transaction);
  } catch (error) {
    throw new StorageError('Gagal menghapus sesi ujian.', { cause: error });
  }
}

/** Menghapus seluruh riwayat sesi (cache bank soal tetap). */
export async function clearAllAttempts() {
  try {
    const database = await initializeDB();
    const storeNames = [STORES.ATTEMPTS, STORES.ATTEMPT_QUESTIONS, STORES.ANSWERS, STORES.RESULTS];
    const transaction = database.transaction(storeNames, 'readwrite');
    storeNames.forEach((storeName) => transaction.objectStore(storeName).clear());
    await transactionDone(transaction);
  } catch (error) {
    throw new StorageError('Gagal menghapus riwayat.', { cause: error });
  }
}

/* ------------------------------------------------------------------ */
/* Answer                                                             */
/* ------------------------------------------------------------------ */

export function buildAnswerId(attemptId, questionId) {
  return `${attemptId}:${questionId}`;
}

/**
 * @param {{ attemptId: string, questionId: string, selectedOptionId: string|null, isDoubtful: boolean, updatedAt: number }} answer
 */
export async function saveAnswer(answer) {
  const record = { ...answer, id: buildAnswerId(answer.attemptId, answer.questionId) };
  await withStore(STORES.ANSWERS, 'readwrite', (store) => store.put(record), 'Gagal menyimpan jawaban.');
  return record;
}

export async function getAnswers(attemptId) {
  return getAllByIndex(STORES.ANSWERS, 'attemptId', attemptId, 'Gagal membaca jawaban.');
}

/* ------------------------------------------------------------------ */
/* Result                                                             */
/* ------------------------------------------------------------------ */

export async function saveResult(result) {
  return withStore(STORES.RESULTS, 'readwrite', (store) => store.put(result), 'Gagal menyimpan hasil ujian.');
}

export async function getResult(attemptId) {
  const result = await withStore(STORES.RESULTS, 'readonly', (store) => store.get(attemptId), 'Gagal membaca hasil ujian.');
  return result ?? null;
}

/**
 * Menyelesaikan attempt secara atomik dalam SATU transaksi:
 * membaca attempt, snapshot soal, dan jawaban; menghitung hasil; lalu menulis
 * status submitted + hasil. Jika attempt sudah tidak in_progress (misal submit ganda
 * dari tab lain), tidak ada data yang diubah dan hasil yang sudah ada dikembalikan.
 *
 * @param {string} attemptId
 * @param {(context: { attempt: object, attemptQuestions: object[], answers: object[] }) => { attempt: object, result: object }} finalize
 * @returns {Promise<{ alreadySubmitted: boolean, attempt: object, result: object|null }>}
 */
export async function finalizeAttempt(attemptId, finalize) {
  let database;
  try {
    database = await initializeDB();
  } catch (error) {
    throw error instanceof StorageError ? error : new StorageError('Gagal membuka database.', { cause: error });
  }

  return new Promise((resolve, reject) => {
    const storeNames = [STORES.ATTEMPTS, STORES.ATTEMPT_QUESTIONS, STORES.ANSWERS, STORES.RESULTS];
    const transaction = database.transaction(storeNames, 'readwrite');
    let outcome = null;
    let finalizeError = null;

    transaction.oncomplete = () => {
      if (finalizeError) reject(finalizeError);
      else resolve(outcome);
    };
    transaction.onerror = () =>
      reject(finalizeError ?? new StorageError('Gagal menyimpan hasil ujian.', { cause: transaction.error }));
    transaction.onabort = () =>
      reject(finalizeError ?? new StorageError('Penyimpanan hasil ujian dibatalkan.', { cause: transaction.error }));

    const attemptRequest = transaction.objectStore(STORES.ATTEMPTS).get(attemptId);
    attemptRequest.onsuccess = () => {
      const attempt = attemptRequest.result;
      if (!attempt) {
        finalizeError = new StorageError('Sesi ujian tidak ditemukan.', { code: 'ATTEMPT_NOT_FOUND' });
        transaction.abort();
        return;
      }

      if (attempt.status !== ATTEMPT_STATUS.IN_PROGRESS) {
        const resultRequest = transaction.objectStore(STORES.RESULTS).get(attemptId);
        resultRequest.onsuccess = () => {
          outcome = { alreadySubmitted: true, attempt, result: resultRequest.result ?? null };
        };
        return;
      }

      const questionsRequest = transaction
        .objectStore(STORES.ATTEMPT_QUESTIONS)
        .index('attemptId')
        .getAll(attemptId);
      questionsRequest.onsuccess = () => {
        const answersRequest = transaction.objectStore(STORES.ANSWERS).index('attemptId').getAll(attemptId);
        answersRequest.onsuccess = () => {
          try {
            const attemptQuestions = questionsRequest.result.sort((first, second) => first.position - second.position);
            const finalized = finalize({ attempt, attemptQuestions, answers: answersRequest.result });
            transaction.objectStore(STORES.ATTEMPTS).put(finalized.attempt);
            transaction.objectStore(STORES.RESULTS).put(finalized.result);
            outcome = { alreadySubmitted: false, attempt: finalized.attempt, result: finalized.result };
          } catch (error) {
            finalizeError = error;
            transaction.abort();
          }
        };
      };
    };
  });
}

/* ------------------------------------------------------------------ */
/* Preferensi sederhana (LocalStorage)                                */
/* ------------------------------------------------------------------ */

const DEFAULT_PREFERENCES = Object.freeze({ fontScale: 1 });

export function getPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG.preferencesKey);
    return { ...DEFAULT_PREFERENCES, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(partialPreferences) {
  const merged = { ...getPreferences(), ...partialPreferences };
  try {
    localStorage.setItem(STORAGE_CONFIG.preferencesKey, JSON.stringify(merged));
  } catch {
    // Preferensi bersifat opsional; kegagalan tidak memengaruhi ujian.
  }
  return merged;
}
