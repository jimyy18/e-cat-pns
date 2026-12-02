/**
 * Uji end-to-end di browser sungguhan (Chrome headless) via Chrome DevTools Protocol.
 * Tanpa dependensi npm: memakai WebSocket bawaan Node (>= 22).
 *
 * Menjalankan:
 *   node tests/e2e/run-e2e.mjs
 * Variabel opsional:
 *   CHROME_PATH     lokasi binary Chrome/Chromium
 *   E2E_PORT        port web server lokal (default 8765)
 *   SCREENSHOT_DIR  folder untuk menyimpan screenshot (opsional)
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.E2E_PORT ?? 8765);
const CDP_PORT = PORT + 1000;
const BASE = `http://127.0.0.1:${PORT}/`;
const CHROME_PATH = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? null;

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ----------------------------- CDP client ----------------------------- */
class CdpClient {
  constructor(url) {
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.socket = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true });
      this.socket.addEventListener('error', reject, { once: true });
    });
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message}`));
        else resolve(message.result);
      } else if (message.method) {
        (this.listeners.get(message.method) ?? []).forEach((handler) => handler(message.params));
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(handler);
  }
  close() {
    this.socket.close();
  }
}

let cdp;

async function evaluate(expression) {
  const response = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (response.exceptionDetails) {
    throw new Error(`Evaluate gagal: ${response.exceptionDetails.exception?.description ?? response.exceptionDetails.text}`);
  }
  return response.result.value;
}

async function waitFor(expression, { timeout = 15000, label = expression } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const value = await evaluate(expression);
      if (value) return value;
    } catch {
      // halaman mungkin sedang dimuat ulang
    }
    await delay(100);
  }
  throw new Error(`Timeout menunggu: ${label}`);
}

async function navigate(url) {
  await cdp.send('Page.navigate', { url });
  await delay(300);
  await waitFor('document.readyState === "complete"');
}

async function reload() {
  await cdp.send('Page.reload', { ignoreCache: true });
  await delay(300);
  await waitFor('document.readyState === "complete"');
}

async function screenshot(name) {
  if (!SCREENSHOT_DIR) return;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(SCREENSHOT_DIR, `${name}.png`), Buffer.from(data, 'base64'));
}

const click = (selector) =>
  evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('tidak ditemukan: ' + ${JSON.stringify(selector)}); el.click(); return true; })()`);

const clickModalButton = (value) =>
  waitFor(`(() => { const b = document.querySelector('.modal-overlay button[data-value="${value}"]'); if (b) { b.click(); return true; } return false; })()`, {
    label: `tombol dialog ${value}`,
  });

/** Ambil data sesi aktif langsung dari IndexedDB melalui modul aplikasi. */
const readSessionFromDb = () =>
  evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    const attempt = await storage.getActiveAttempt();
    if (!attempt) return null;
    const questions = await storage.getAttemptQuestions(attempt.id);
    const answers = await storage.getAnswers(attempt.id);
    return { attempt, questions, answers };
  })()`);

async function startExamThroughUi() {
  await evaluate('location.hash = "#/instruction"');
  await waitFor('!!document.querySelector(\'[data-role="agree"]\')');
  await click('[data-role="agree"]');
  await click('[data-action="start"]');
  await waitFor('!!document.querySelector(".exam-layout") && document.querySelector("[data-role=timer]").textContent.includes(":")', {
    label: 'halaman ujian',
  });
}

/* ----------------------------- Skenario ------------------------------ */
async function run() {
  // 1. Beranda & bank soal
  await navigate(BASE);
  await waitFor('document.querySelector("[data-region=bank]")?.textContent.includes("TKP: ")', { label: 'status bank soal' });
  const bankText = await evaluate('document.querySelector("[data-region=bank]").textContent');
  check('Beranda memuat 550 soal valid (150/175/225) untuk kuota 30/35/45',
    /TWK: 150 soal valid \(butuh 30\)/.test(bankText) && /TIU: 175 soal valid \(butuh 35\)/.test(bankText) && /TKP: 225 soal valid \(butuh 45\)/.test(bankText),
    bankText.replace(/\s+/g, ' ').trim());
  await screenshot('01-home-desktop');

  // 2. Mulai ujian
  await startExamThroughUi();
  await screenshot('02-exam-desktop');
  let session = await readSessionFromDb();
  check('Sesi dibuat dengan 110 soal', session?.questions.length === 110, `${session?.questions.length}`);
  const counts = session.questions.reduce((acc, item) => ({ ...acc, [item.question.category]: (acc[item.question.category] ?? 0) + 1 }), {});
  check('Komposisi 30/35/45', counts.TWK === 30 && counts.TIU === 35 && counts.TKP === 45, JSON.stringify(counts));
  check('Status in_progress & deadlineAt = startedAt + 6000 dtk', session.attempt.status === 'in_progress' && session.attempt.deadlineAt - session.attempt.startedAt === 6_000_000);
  const firstCategories = session.questions.slice(0, 30).map((item) => item.question.category);
  check('Urutan soal teracak (kategori bercampur)', new Set(firstCategories).size > 1);
  const shuffledOptions = session.questions.filter((item) => item.question.options.map((o) => o.id).join('') !== 'ABCDE').length;
  check('Urutan pilihan teracak', shuffledOptions > 80, `${shuffledOptions}/110 soal berubah urutan pilihannya`);

  // 3. Timer berjalan
  const timer1 = await evaluate('document.querySelector("[data-role=timer]").textContent');
  await delay(2200);
  const timer2 = await evaluate('document.querySelector("[data-role=timer]").textContent');
  check('Timer berformat HH:MM:SS dan berjalan mundur', /^\d{2}:\d{2}:\d{2}$/.test(timer1) && timer2 < timer1, `${timer1} -> ${timer2}`);

  // 4. Kunci/pembahasan tidak bocor selama ujian
  const leaks = await evaluate(`(() => {
    const html = document.getElementById('app').innerHTML;
    return { explanation: !!document.querySelector('.explanation'), keyTag: html.includes('Kunci'), weight: html.includes('Bobot') };
  })()`);
  check('Kunci jawaban, bobot & pembahasan tidak tampil selama ujian', !leaks.explanation && !leaks.keyTag && !leaks.weight, JSON.stringify(leaks));

  // 4b. Soal figural SVG tampil sebagai gambar (soal + 5 opsi), teks alternatif tidak terlihat
  const figuralIndex = session.questions.findIndex((item) => item.question.figureSvg);
  if (figuralIndex === -1) {
    console.log('  LEWATI  Render figural SVG (sesi acak ini kebetulan tidak memuat soal figural SVG)');
  } else {
    await click(`[data-action="go-to"][data-index="${figuralIndex}"]`);
    await waitFor('document.querySelector(".question-figure__img")?.complete', { label: 'gambar soal figural' });
    await delay(300);
    const figural = await evaluate(`(() => {
      const img = document.querySelector('.question-figure__img');
      const optionImgs = [...document.querySelectorAll('.option .option__figure-img')];
      const hidden = document.querySelector('.option .visually-hidden');
      return {
        figureLoaded: img.complete && img.naturalWidth > 0,
        alt: img.alt.length > 0,
        options: optionImgs.length,
        optionsLoaded: optionImgs.filter((el) => el.complete && el.naturalWidth > 0).length,
        altTextHidden: !!hidden && hidden.getBoundingClientRect().width <= 1,
      };
    })()`);
    check('Soal figural SVG tampil sebagai gambar (soal + 5 opsi, teks alternatif tersembunyi)',
      figural.figureLoaded && figural.alt && figural.options === 5 && figural.optionsLoaded === 5 && figural.altTextHidden, JSON.stringify(figural));
    await screenshot('02b-exam-figural');
    await click('[data-action="go-to"][data-index="0"]');
  }

  // 5. Menjawab, ragu-ragu, navigasi
  await click('[data-action="select-option"]:nth-of-type(1)'); // pilihan pertama soal 1
  await evaluate('document.querySelectorAll("[data-action=select-option]")[2].click()'); // ganti ke pilihan ke-3
  await click('[data-action="next"]');
  await evaluate('document.querySelectorAll("[data-action=select-option]")[1].click()');
  await click('[data-action="toggle-doubtful"]');
  await click('[data-action="go-to"][data-index="49"]');
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "d", bubbles: true }))'); // pintasan keyboard D
  await waitFor('document.querySelector("[data-role=save-indicator]").dataset.state === "saved"', { label: 'indikator tersimpan' });
  const saveIndicator = await evaluate('document.querySelector("[data-role=save-indicator]").textContent');
  check('Indikator penyimpanan tampil', saveIndicator.startsWith('Tersimpan'), saveIndicator);

  session = await readSessionFromDb();
  const optionAt = (position, index) => session.questions[position].question.options[index].id;
  const answerFor = (position) => session.answers.find((answer) => answer.questionId === session.questions[position].question.id);
  check('Perubahan jawaban tersimpan otomatis (jawaban terakhir dipakai)', answerFor(0)?.selectedOptionId === optionAt(0, 2));
  check('Penanda ragu-ragu tersimpan', answerFor(1)?.isDoubtful === true && answerFor(1)?.selectedOptionId === optionAt(1, 1));
  check('Pintasan keyboard & navigasi langsung ke nomor 50', answerFor(49)?.selectedOptionId === optionAt(49, 3));
  const navState = await evaluate(`(() => ({
    answered: document.querySelectorAll('.nav-grid .nav-number--answered').length,
    doubtful: document.querySelectorAll('.nav-grid .nav-number--doubtful').length,
    current: document.querySelector('.nav-number.is-current')?.textContent,
    progress: document.querySelector('.progress-summary__head strong').textContent,
  }))()`);
  check('Penanda navigasi (dijawab/ragu/aktif) dan jumlah terjawab', navState.answered === 2 && navState.doubtful === 1 && navState.current === '50' && navState.progress === '3/110', JSON.stringify(navState));
  const optionTextsBefore = session.questions[0].question.options.map((o) => o.text);

  // 6. Refresh -> tawaran lanjutkan -> state sama
  const remainingBeforeReload = await evaluate('document.querySelector("[data-role=timer]").textContent');
  await reload();
  await waitFor('!!document.querySelector(".modal-overlay")', { label: 'dialog sesi ditemukan' });
  const dialogText = await evaluate('document.querySelector(".modal").textContent');
  check('Refresh menampilkan pilihan Lanjutkan / Batalkan', dialogText.includes('Lanjutkan Ujian') && dialogText.includes('Batalkan'));
  await clickModalButton('resume');
  await waitFor('!!document.querySelector(".nav-number.is-current")');
  const afterReload = await evaluate(`(() => ({
    current: document.querySelector('.nav-number.is-current').textContent,
    answered: document.querySelectorAll('.nav-grid .nav-number--answered').length,
    doubtful: document.querySelectorAll('.nav-grid .nav-number--doubtful').length,
    timer: document.querySelector('[data-role=timer]').textContent,
  }))()`);
  check('Setelah refresh: posisi soal, jawaban & ragu-ragu tetap', afterReload.current === '50' && afterReload.answered === 2 && afterReload.doubtful === 1, JSON.stringify(afterReload));
  check('Setelah refresh: timer tidak kembali ke 01:40:00', afterReload.timer !== '01:40:00' && afterReload.timer <= remainingBeforeReload, `${remainingBeforeReload} -> ${afterReload.timer}`);
  const sessionAfterReload = await readSessionFromDb();
  check('Tidak ada pengacakan ulang setelah refresh',
    JSON.stringify(sessionAfterReload.questions.map((q) => q.question.id)) === JSON.stringify(session.questions.map((q) => q.question.id)) &&
      JSON.stringify(sessionAfterReload.questions[0].question.options.map((o) => o.text)) === JSON.stringify(optionTextsBefore));

  // 7. Mengisi semua soal melalui UI dengan pola campuran, lalu bandingkan skor
  const plan = [];
  const perCategoryCounter = { TWK: 0, TIU: 0, TKP: 0 };
  const expected = { TWK: 0, TIU: 0, TKP: 0, twkCorrect: 0, twkWrong: 0, twkEmpty: 0 };
  session.questions.forEach((item) => {
    const { question } = item;
    const k = perCategoryCounter[question.category]++;
    if (question.category === 'TKP') {
      if (k % 9 === 8) return plan.push({ position: item.position, optionId: null });
      const target = (k % 5) + 1;
      const option = question.options.find((o) => o.score === target);
      expected.TKP += target;
      return plan.push({ position: item.position, optionId: option.id });
    }
    if (k % 6 === 5) {
      if (question.category === 'TWK') expected.twkEmpty += 1;
      return plan.push({ position: item.position, optionId: null });
    }
    if (k % 6 === 4) {
      if (question.category === 'TWK') expected.twkWrong += 1;
      return plan.push({ position: item.position, optionId: question.options.find((o) => !o.isCorrect).id });
    }
    expected[question.category] += 5;
    if (question.category === 'TWK') expected.twkCorrect += 1;
    return plan.push({ position: item.position, optionId: question.options.find((o) => o.isCorrect).id });
  });
  const expectedTotal = expected.TWK + expected.TIU + expected.TKP;

  await evaluate(`(() => {
    const plan = ${JSON.stringify(plan)};
    for (const step of plan) {
      document.querySelector('[data-action="go-to"][data-index="' + step.position + '"]').click();
      const clear = document.querySelector('[data-action="clear-answer"]');
      if (step.optionId === null) { if (clear) clear.click(); continue; }
      document.querySelector('[data-action="select-option"][data-option-id="' + step.optionId + '"]').click();
    }
    return true;
  })()`);
  const answeredExpected = plan.filter((step) => step.optionId !== null).length;
  await waitFor(`(async () => {
    const s = await (await import('/assets/js/services/storage.service.js')).getActiveAttempt();
    const answers = await (await import('/assets/js/services/storage.service.js')).getAnswers(s.id);
    return answers.filter((a) => a.selectedOptionId).length === ${answeredExpected} && document.querySelector('[data-role=save-indicator]').dataset.state === 'saved';
  })()`, { label: 'semua jawaban tersimpan' });

  // 8. Dialog konfirmasi selesai
  await click('.exam-sidebar [data-action="finish"]');
  await waitFor('!!document.querySelector(".confirm-stats")');
  const confirmText = await evaluate('document.querySelector(".confirm-stats").textContent');
  check('Dialog selesai menampilkan jumlah terjawab & belum dijawab', confirmText.includes(String(answeredExpected)) && confirmText.includes(String(110 - answeredExpected)), confirmText.replace(/\s+/g, ' ').trim());
  await screenshot('03-submit-dialog');
  await clickModalButton('back');
  check('Tombol "Kembali ke Ujian" menutup dialog tanpa submit', (await evaluate('!document.querySelector(".modal-overlay") && !!document.querySelector(".exam-layout")')) === true);
  const attemptId = (await readSessionFromDb()).attempt.id;

  await click('.exam-sidebar [data-action="finish"]');
  await clickModalButton('submit');
  await waitFor('!!document.querySelector("[data-testid=total-score]")', { label: 'halaman hasil' });
  await delay(300);
  await screenshot('04-result-desktop');
  const shownTotal = Number(await evaluate('document.querySelector("[data-testid=total-score]").textContent'));
  check('Total nilai di halaman hasil sesuai perhitungan independen', shownTotal === expectedTotal, `tampil ${shownTotal}, harapan ${expectedTotal}`);
  const stored = await evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    return { attempt: await storage.getAttempt(${JSON.stringify(attemptId)}), result: await storage.getResult(${JSON.stringify(attemptId)}) };
  })()`);
  check('Skor TWK benar (benar×5)', stored.result.twk.score === expected.TWK && stored.result.twk.correct === expected.twkCorrect && stored.result.twk.wrong === expected.twkWrong && stored.result.twk.unanswered === expected.twkEmpty, JSON.stringify(stored.result.twk));
  check('Skor TIU benar (benar×5)', stored.result.tiu.score === expected.TIU, JSON.stringify(stored.result.tiu));
  check('Skor TKP sesuai bobot', stored.result.tkp.score === expected.TKP, JSON.stringify(stored.result.tkp));
  check('Nilai maksimal 550', stored.result.maxScore === 550);
  check('Status submitted & hasil tersimpan di IndexedDB', stored.attempt.status === 'submitted' && stored.attempt.submitReason === 'manual');

  // 9. Submit ganda
  const doubleSubmit = await evaluate(`(async () => {
    const exam = await import('/assets/js/services/exam.service.js');
    const outcome = await exam.submitExam(${JSON.stringify(attemptId)});
    return { alreadySubmitted: outcome.alreadySubmitted, total: outcome.result.totalScore, submittedAt: outcome.attempt.submittedAt };
  })()`);
  check('Submit ulang ditolak & hasil tidak berubah', doubleSubmit.alreadySubmitted === true && doubleSubmit.total === expectedTotal && doubleSubmit.submittedAt === stored.attempt.submittedAt);

  // 10. Review & pembahasan
  const review = await evaluate(`(() => {
    const items = [...document.querySelectorAll('.review-item')];
    const wrong = document.querySelector('.review-item--wrong');
    const tkp = [...items].find((el) => el.textContent.includes('TKP'));
    return {
      count: items.length,
      withExplanation: items.filter((el) => el.querySelector('.explanation p')?.textContent.trim().length > 10).length,
      wrongHasKeyAndSelected: !!wrong && !!wrong.querySelector('.review-option.is-key .tag--key') && !!wrong.querySelector('.review-option.is-selected-wrong .tag--selected'),
      tkpShowsWeights: !!tkp && tkp.querySelectorAll('.tag--weight').length === 5,
    };
  })()`);
  check('Review menampilkan 110 soal beserta pembahasan', review.count === 110 && review.withExplanation === 110, JSON.stringify(review));
  check('Review menandai jawaban peserta & kunci; TKP menampilkan bobot', review.wrongHasKeyAndSelected && review.tkpShowsWeights);
  await evaluate('document.querySelector("[data-filter-status=wrong]").click()');
  const wrongFiltered = await evaluate('document.querySelectorAll(".review-item").length');
  const expectedWrongish = stored.result.twk.wrong + stored.result.tiu.wrong + plan.filter((p, i) => p.optionId && session.questions[p.position].question.category === 'TKP' && session.questions[p.position].question.options.find((o) => o.id === p.optionId).score < 5).length;
  check('Filter review "Salah" bekerja', wrongFiltered === expectedWrongish, `${wrongFiltered} vs ${expectedWrongish}`);
  await evaluate('document.querySelector("[data-filter-status=all]").click(); document.querySelector("[data-action=expand-all]").click()');
  await screenshot('05-result-review');

  // 11. Auto-submit ketika waktu habis (halaman terbuka)
  await click('[data-action="retry"]');
  await startExamThroughUi();
  const timeoutSession = await readSessionFromDb();
  await evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    const attempt = await storage.getAttempt(${JSON.stringify(timeoutSession.attempt.id)});
    await storage.saveAttempt({ ...attempt, deadlineAt: Date.now() + 3000 });
    return true;
  })()`);
  await reload();
  await clickModalButton('resume');
  await waitFor('!!document.querySelector("[data-role=timer]")');
  await evaluate('document.querySelectorAll("[data-action=select-option]")[0].click()');
  await waitFor('location.hash.startsWith("#/result/")', { timeout: 10000, label: 'auto-submit saat waktu habis' });
  await waitFor('!!document.querySelector("[data-testid=total-score]")');
  const timeoutInfo = await evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    const attempt = await storage.getAttempt(${JSON.stringify(timeoutSession.attempt.id)});
    return { status: attempt.status, reason: attempt.submitReason, flash: document.querySelector('.alert')?.textContent ?? '' };
  })()`);
  check('Auto-submit saat waktu habis tanpa konfirmasi', timeoutInfo.status === 'submitted' && timeoutInfo.reason === 'timeout' && timeoutInfo.flash.includes('Waktu habis'), JSON.stringify(timeoutInfo));

  // 12. Sesi kedaluwarsa saat browser ditutup
  await startExamThroughUi();
  const expiredSession = await readSessionFromDb();
  await evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    const attempt = await storage.getAttempt(${JSON.stringify(expiredSession.attempt.id)});
    await storage.saveAttempt({ ...attempt, deadlineAt: Date.now() - 60000 });
    return true;
  })()`);
  await reload(); // setara membuka kembali browser setelah deadline lewat
  await waitFor('location.hash.startsWith("#/result/") && !!document.querySelector("[data-testid=total-score]")', { label: 'pemulihan sesi kedaluwarsa' });
  const expiredFlash = await evaluate('document.querySelector(".alert")?.textContent ?? ""');
  check('Sesi yang kedaluwarsa saat ditutup diselesaikan otomatis & tidak dapat dilanjutkan', expiredFlash.includes('Waktu ujian telah habis') && (await readSessionFromDb()) === null);

  // 13. Batalkan sesi dan mulai baru
  await startExamThroughUi();
  const cancelSession = await readSessionFromDb();
  await reload();
  await clickModalButton('cancel');
  await clickModalButton('confirm');
  await waitFor('location.hash === "#/instruction" && !!document.querySelector("[data-role=agree]")', { label: 'kembali ke petunjuk setelah batal' });
  const cancelled = await evaluate(`(async () => {
    const storage = await import('/assets/js/services/storage.service.js');
    return { attempt: await storage.getAttempt(${JSON.stringify(cancelSession.attempt.id)}), answers: (await storage.getAnswers(${JSON.stringify(cancelSession.attempt.id)})).length, questions: (await storage.getAttemptQuestions(${JSON.stringify(cancelSession.attempt.id)})).length };
  })()`);
  check('Batalkan sesi menghapus attempt beserta data turunannya', cancelled.attempt === null && cancelled.answers === 0 && cancelled.questions === 0);

  // 14. Submit paralel (race) hanya menghasilkan satu submit
  await startExamThroughUi();
  const raceSession = await readSessionFromDb();
  const race = await evaluate(`(async () => {
    const exam = await import('/assets/js/services/exam.service.js');
    const outcomes = await Promise.all([exam.submitExam(${JSON.stringify(raceSession.attempt.id)}), exam.submitExam(${JSON.stringify(raceSession.attempt.id)}), exam.submitExam(${JSON.stringify(raceSession.attempt.id)})]);
    return outcomes.map((o) => o.alreadySubmitted);
  })()`);
  check('Tiga submit bersamaan -> tepat satu yang diproses', race.filter((value) => value === false).length === 1, JSON.stringify(race));
  await navigate(BASE);

  // 15. Tampilan smartphone
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await navigate(BASE);
  await waitFor('!!document.querySelector(".hero")');
  await screenshot('06-home-mobile');
  await startExamThroughUi();
  const mobile = await evaluate(`(() => {
    const bar = getComputedStyle(document.querySelector('.exam-mobile-bar')).display;
    const sidebarVisibleBefore = getComputedStyle(document.querySelector('.exam-sidebar')).visibility;
    return { bar, sidebarVisibleBefore, overflow: document.documentElement.scrollWidth > window.innerWidth };
  })()`);
  await screenshot('07-exam-mobile');
  await click('.exam-mobile-bar [data-action="open-nav"]');
  await delay(400);
  const drawerVisible = await evaluate('getComputedStyle(document.querySelector(".exam-sidebar")).visibility');
  await screenshot('08-exam-mobile-nav');
  await click('[data-action="go-to"][data-index="9"]');
  await delay(300);
  const mobileNav = await evaluate('({ current: document.querySelector(".question-card__number strong").textContent, drawerClosed: !document.querySelector(".exam-layout").classList.contains("nav-open") })');
  check('Smartphone: bar bawah tampil, panel nomor soal tersembunyi lalu bisa dibuka', mobile.bar === 'flex' && mobile.sidebarVisibleBefore === 'hidden' && drawerVisible === 'visible', JSON.stringify({ ...mobile, drawerVisible }));
  check('Smartphone: memilih nomor soal dari panel berpindah soal & menutup panel', mobileNav.current === '10' && mobileNav.drawerClosed);
  check('Smartphone: tidak ada scroll horizontal', mobile.overflow === false);
  // bersihkan sesi
  const mobileSession = await readSessionFromDb();
  await evaluate(`(async () => { const exam = await import('/assets/js/services/exam.service.js'); await exam.cancelAttempt(${JSON.stringify(mobileSession.attempt.id)}); return true; })()`);
  await cdp.send('Emulation.clearDeviceMetricsOverride');

  // 16. Bank soal tidak mencukupi (respons dimodifikasi lewat intersepsi jaringan)
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*data/tiu.json*' }] });
  const tiu = JSON.parse(readFileSync(join(projectRoot, 'data', 'tiu.json'), 'utf8')).slice(0, 20);
  const fetchHandler = async (params) => {
    await cdp.send('Fetch.fulfillRequest', {
      requestId: params.requestId,
      responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(tiu)).toString('base64'),
    });
  };
  cdp.on('Fetch.requestPaused', fetchHandler);
  await navigate(`${BASE}#/instruction`);
  await waitFor('!!document.querySelector("[data-role=agree]")');
  await click('[data-role="agree"]');
  await click('[data-action="start"]');
  await waitFor('!!document.querySelector("[data-region=error] .alert")', { label: 'pesan soal tidak mencukupi' });
  const shortageText = await evaluate('document.querySelector("[data-region=error]").textContent');
  check('Bank soal kurang -> pesan validasi jelas, ujian tidak dimulai', shortageText.includes('TIU: tersedia 20') && (await readSessionFromDb()) === null, shortageText.replace(/\s+/g, ' ').trim().slice(0, 120));
  await cdp.send('Fetch.disable');

  // 17. IndexedDB tidak tersedia
  const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });',
  });
  await navigate(BASE);
  await waitFor('!!document.querySelector(".alert--error")', { label: 'pesan IndexedDB tidak tersedia' });
  const idbText = await evaluate('document.querySelector(".alert--error").textContent');
  check('IndexedDB tidak tersedia -> pesan kesalahan ditampilkan', idbText.includes('IndexedDB tidak tersedia'));
  await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });

  // 18. Tidak ada error JavaScript tak tertangani selama skenario
  check('Tidak ada exception JavaScript tak tertangani', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
}

/* ----------------------------- Bootstrap ----------------------------- */
const pageErrors = [];
const profileDir = mkdtempSync(join(tmpdir(), 'cat-e2e-'));
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: projectRoot, stdio: 'ignore' });
const chrome = spawn(
  CHROME_PATH,
  [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1366,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let exitCode = 0;
try {
  let target;
  for (let attempt = 0; attempt < 50 && !target; attempt += 1) {
    await delay(200);
    try {
      const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      target = targets.find((item) => item.type === 'page');
    } catch {
      // Chrome belum siap
    }
  }
  if (!target) throw new Error('Chrome DevTools tidak dapat dihubungi.');
  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', (params) => pageErrors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text));
  await run();
} catch (error) {
  console.error('E2E berhenti karena error:', error);
  exitCode = 1;
} finally {
  cdp?.close();
  chrome.kill('SIGTERM');
  server.kill('SIGTERM');
  await delay(300);
  rmSync(profileDir, { recursive: true, force: true });
}

const failed = results.filter((item) => !item.pass);
console.log(`\n${results.length - failed.length}/${results.length} pemeriksaan lulus.`);
process.exit(exitCode || (failed.length ? 1 : 0));
