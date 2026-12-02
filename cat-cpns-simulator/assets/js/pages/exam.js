import { APP_INFO, SUBMIT_REASON } from '../config.js';
import {
  cancelAttempt,
  isAttemptExpired,
  loadExamSession,
  persistAnswer,
  persistCurrentIndex,
  submitExam,
} from '../services/exam.service.js';
import { getPreferences, savePreferences } from '../services/storage.service.js';
import { createTimer, getRemainingSeconds } from '../components/timer.js';
import { renderQuestionCard } from '../components/question-card.js';
import { renderQuestionNavigation } from '../components/question-navigation.js';
import { getProgressSummary, renderProgressSummary, renderSubmitConfirmation } from '../components/exam-summary.js';
import { closeAllDialogs, showDialog } from '../components/modal.js';
import { describeError, renderAlert, showToast } from '../components/feedback.js';
import { escapeHtml, formatDuration } from '../utils/formatter.js';
import { formatClock } from '../utils/date.js';

const FONT_SCALES = [0.9, 1, 1.15, 1.3];
const OPTION_KEYS = ['a', 'b', 'c', 'd', 'e'];

function renderShell() {
  return `
    <div class="exam-layout">
      <header class="exam-header">
        <div class="exam-header__brand">
          <span class="brand-mark" aria-hidden="true">CAT</span>
          <span class="exam-header__name">${escapeHtml(APP_INFO.name)}</span>
        </div>
        <div class="exam-header__status">
          <span class="save-indicator" data-role="save-indicator" data-state="idle" aria-live="polite">Siap</span>
          <div class="font-controls" role="group" aria-label="Ukuran teks soal">
            <button type="button" class="icon-button" data-action="font-down" aria-label="Perkecil teks">A−</button>
            <button type="button" class="icon-button" data-action="font-up" aria-label="Perbesar teks">A+</button>
          </div>
        </div>
        <div class="timer" role="timer">
          <span class="timer__label">Sisa waktu</span>
          <span class="timer__value" data-role="timer" data-level="normal">--:--:--</span>
        </div>
      </header>

      <div data-region="save-error"></div>

      <div class="exam-body">
        <main class="exam-main">
          <div data-region="question"></div>
          <div class="exam-actions">
            <button type="button" class="btn btn--secondary" data-action="prev">← Sebelumnya</button>
            <button type="button" class="btn btn--warning" data-action="toggle-doubtful" aria-pressed="false">Ragu-ragu</button>
            <button type="button" class="btn btn--primary" data-action="next">Selanjutnya →</button>
          </div>
        </main>

        <aside class="exam-sidebar" data-region="sidebar" aria-label="Navigasi soal">
          <div class="exam-sidebar__head">
            <h2>Nomor Soal</h2>
            <button type="button" class="icon-button exam-sidebar__close" data-action="close-nav" aria-label="Tutup navigasi">✕</button>
          </div>
          <div data-region="summary"></div>
          <div data-region="navigation"></div>
          <button type="button" class="btn btn--danger btn--block" data-action="finish">Selesai Ujian</button>
        </aside>
      </div>

      <nav class="exam-mobile-bar" aria-label="Aksi cepat">
        <button type="button" class="btn btn--secondary" data-action="open-nav">
          Daftar Soal <span class="badge" data-role="mobile-progress">0/0</span>
        </button>
        <button type="button" class="btn btn--danger" data-action="finish">Selesai</button>
      </nav>
      <div class="sidebar-backdrop" data-action="close-nav"></div>
    </div>`;
}

/**
 * @param {HTMLElement} root
 * @param {{ navigate: (hash: string) => void, setFlash: (flash: object) => void }} context
 */
export async function renderExamPage(root, { navigate, setFlash }) {
  root.innerHTML = '<div class="page"><p class="muted">Memuat sesi ujian…</p></div>';

  let session;
  try {
    session = await loadExamSession();
  } catch (error) {
    if (error.code === 'NO_ACTIVE_ATTEMPT') {
      setFlash({ type: 'info', title: 'Tidak ada ujian aktif', message: 'Silakan mulai simulasi baru.' });
      navigate('#/');
      return undefined;
    }
    const { title, message, details } = describeError(error, 'Sesi ujian tidak dapat dibuka');
    const attemptId = error.details?.[0];
    root.innerHTML = `<div class="page">${renderAlert({
      title,
      message,
      details: error.code === 'SESSION_CORRUPTED' ? details.slice(1) : details,
      actionsHtml:
        error.code === 'SESSION_CORRUPTED' && attemptId
          ? `<a class="btn btn--secondary" href="#/">Ke Beranda</a>
             <button type="button" class="btn btn--danger" data-action="delete-corrupted">Hapus sesi rusak &amp; mulai baru</button>`
          : '<a class="btn btn--secondary" href="#/">Ke Beranda</a>',
    })}</div>`;
    root.querySelector('[data-action="delete-corrupted"]')?.addEventListener('click', async () => {
      try {
        await cancelAttempt(attemptId);
        navigate('#/instruction');
      } catch (deleteError) {
        showToast(deleteError.message, 'error');
      }
    });
    return undefined;
  }

  const state = {
    attempt: session.attempt,
    attemptQuestions: session.attemptQuestions,
    answers: session.answersByQuestionId,
    currentIndex: Math.min(Math.max(session.attempt.currentIndex ?? 0, 0), session.attemptQuestions.length - 1),
    isSubmitting: false,
    pendingSaves: new Set(),
    failedSaves: new Set(),
    fontScale: getPreferences().fontScale,
  };

  root.innerHTML = renderShell();
  document.body.classList.add('is-exam');

  const elements = {
    question: root.querySelector('[data-region="question"]'),
    summary: root.querySelector('[data-region="summary"]'),
    navigation: root.querySelector('[data-region="navigation"]'),
    sidebar: root.querySelector('[data-region="sidebar"]'),
    saveIndicator: root.querySelector('[data-role="save-indicator"]'),
    saveError: root.querySelector('[data-region="save-error"]'),
    timer: root.querySelector('[data-role="timer"]'),
    prev: root.querySelector('[data-action="prev"]'),
    next: root.querySelector('[data-action="next"]'),
    doubtful: root.querySelector('[data-action="toggle-doubtful"]'),
    mobileProgress: root.querySelector('[data-role="mobile-progress"]'),
    layout: root.querySelector('.exam-layout'),
  };

  /* ---------------------------- Render ---------------------------- */

  function applyFontScale() {
    elements.layout.style.setProperty('--question-font-scale', String(state.fontScale));
  }

  function currentItem() {
    return state.attemptQuestions[state.currentIndex];
  }

  function currentAnswer() {
    return state.answers.get(currentItem().question.id) ?? null;
  }

  function renderQuestion() {
    elements.question.innerHTML = renderQuestionCard({
      item: currentItem(),
      total: state.attemptQuestions.length,
      answer: currentAnswer(),
    });
    const isDoubtful = Boolean(currentAnswer()?.isDoubtful);
    elements.doubtful.setAttribute('aria-pressed', String(isDoubtful));
    elements.doubtful.classList.toggle('is-active', isDoubtful);
    elements.doubtful.textContent = isDoubtful ? 'Batal Ragu-ragu' : 'Ragu-ragu';
    elements.prev.disabled = state.currentIndex === 0;
    const isLast = state.currentIndex === state.attemptQuestions.length - 1;
    elements.next.disabled = isLast;
  }

  function renderProgress() {
    const summary = getProgressSummary(state.attemptQuestions, state.answers);
    elements.summary.innerHTML = renderProgressSummary(summary);
    elements.navigation.innerHTML = renderQuestionNavigation({
      attemptQuestions: state.attemptQuestions,
      answersByQuestionId: state.answers,
      currentIndex: state.currentIndex,
    });
    elements.mobileProgress.textContent = `${summary.answered}/${summary.total}`;
  }

  function renderAll() {
    renderQuestion();
    renderProgress();
  }

  function setSaveState(saveState, message) {
    elements.saveIndicator.dataset.state = saveState;
    elements.saveIndicator.textContent = message;
  }

  function renderSaveError() {
    if (!state.failedSaves.size) {
      elements.saveError.innerHTML = '';
      return;
    }
    elements.saveError.innerHTML = renderAlert({
      title: `${state.failedSaves.size} jawaban gagal disimpan`,
      message: 'Jawaban masih tampil di layar tetapi belum tersimpan di perangkat. Coba simpan ulang.',
      actionsHtml: '<button type="button" class="btn btn--small btn--danger" data-action="retry-save">Simpan ulang</button>',
    });
  }

  /* ---------------------------- Saving ---------------------------- */

  async function persistQuestionAnswer(questionId) {
    const answer = state.answers.get(questionId) ?? { selectedOptionId: null, isDoubtful: false };
    setSaveState('saving', 'Menyimpan…');
    const savePromise = persistAnswer(state.attempt, questionId, answer);
    state.pendingSaves.add(savePromise);
    try {
      await savePromise;
      state.failedSaves.delete(questionId);
      if (state.pendingSaves.size === 1) setSaveState('saved', `Tersimpan ${formatClock(Date.now())}`);
    } catch (error) {
      if (error.code === 'EXPIRED') {
        handleTimeUp();
        return;
      }
      if (error.code === 'ATTEMPT_SUBMITTED') return;
      state.failedSaves.add(questionId);
      setSaveState('error', 'Gagal menyimpan');
      showToast('Jawaban gagal disimpan. Periksa ruang penyimpanan browser lalu coba lagi.', 'error');
      console.error(error);
    } finally {
      state.pendingSaves.delete(savePromise);
      renderSaveError();
    }
  }

  function updateAnswer(patch) {
    if (state.isSubmitting) return;
    if (isAttemptExpired(state.attempt)) {
      handleTimeUp();
      return;
    }
    const questionId = currentItem().question.id;
    const previous = state.answers.get(questionId) ?? { questionId, selectedOptionId: null, isDoubtful: false };
    state.answers.set(questionId, { ...previous, ...patch, questionId });
    renderAll();
    persistQuestionAnswer(questionId);
  }

  async function retryFailedSaves() {
    const questionIds = [...state.failedSaves];
    await Promise.all(questionIds.map((questionId) => persistQuestionAnswer(questionId)));
  }

  async function waitForPendingSaves() {
    while (state.pendingSaves.size) {
      await Promise.allSettled([...state.pendingSaves]);
    }
  }

  /* --------------------------- Navigation -------------------------- */

  function goTo(index) {
    if (index < 0 || index >= state.attemptQuestions.length || index === state.currentIndex) return;
    state.currentIndex = index;
    renderAll();
    elements.question.scrollIntoView({ block: 'start', behavior: 'auto' });
    persistCurrentIndex(state.attempt.id, index).catch((error) => console.warn('Posisi soal gagal disimpan:', error));
  }

  function openNavigation(open) {
    elements.layout.classList.toggle('nav-open', open);
  }

  /* ----------------------------- Submit ---------------------------- */

  async function finalize(reason) {
    state.isSubmitting = true;
    timer.stop();
    elements.layout.classList.add('is-locked');
    setSaveState('saving', 'Menyelesaikan ujian…');
    await waitForPendingSaves();
    try {
      const outcome = await submitExam(state.attempt.id, reason);
      const finalReason = outcome.attempt.submitReason;
      setFlash(
        outcome.alreadySubmitted
          ? { type: 'info', title: 'Ujian sudah diselesaikan', message: 'Sesi ini sudah diselesaikan sebelumnya. Menampilkan hasil yang tersimpan.' }
          : finalReason === SUBMIT_REASON.TIMEOUT
            ? { type: 'warning', title: 'Waktu habis', message: 'Waktu ujian telah habis. Ujian diselesaikan otomatis dengan jawaban yang tersimpan.' }
            : { type: 'success', title: 'Ujian selesai', message: 'Jawaban Anda telah dinilai.' },
      );
      navigate(`#/result/${encodeURIComponent(state.attempt.id)}`);
    } catch (error) {
      console.error(error);
      setSaveState('error', 'Gagal menyelesaikan');
      const choice = await showDialog({
        title: 'Gagal menyelesaikan ujian',
        bodyHtml: `<p>${escapeHtml(error.message)}</p><p>Jawaban yang sudah tersimpan tidak hilang. Coba lagi.</p>`,
        actions: [{ label: 'Coba lagi', value: 'retry', variant: 'primary' }],
        dismissible: false,
      });
      if (choice === 'retry') await finalize(reason);
    }
  }

  let timeUpHandled = false;
  function handleTimeUp() {
    if (timeUpHandled || state.isSubmitting) return;
    timeUpHandled = true;
    closeAllDialogs();
    showToast('Waktu habis! Ujian diselesaikan otomatis.', 'warning', 6000);
    finalize(SUBMIT_REASON.TIMEOUT);
  }

  async function handleFinishRequest() {
    if (state.isSubmitting) return;
    if (state.failedSaves.size) await retryFailedSaves();

    const summary = getProgressSummary(state.attemptQuestions, state.answers);
    const remainingText = formatDuration(getRemainingSeconds(state.attempt.deadlineAt));
    const unsavedWarning = state.failedSaves.size
      ? `<p class="text-danger small"><strong>Perhatian:</strong> ${state.failedSaves.size} jawaban belum berhasil disimpan dan tidak akan dinilai.</p>`
      : '';

    const choice = await showDialog({
      title: 'Selesaikan ujian?',
      bodyHtml: renderSubmitConfirmation(summary, remainingText) + unsavedWarning,
      actions: [
        { label: 'Kembali ke Ujian', value: 'back' },
        { label: 'Ya, Selesaikan Ujian', value: 'submit', variant: 'danger' },
      ],
      dismissValue: 'back',
    });
    if (choice !== 'submit' || state.isSubmitting) return;
    await finalize(SUBMIT_REASON.MANUAL);
  }

  /* ----------------------------- Events ---------------------------- */

  function handleClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target || state.isSubmitting) return;
    const { action } = target.dataset;

    switch (action) {
      case 'select-option':
        updateAnswer({ selectedOptionId: target.dataset.optionId });
        break;
      case 'clear-answer':
        updateAnswer({ selectedOptionId: null });
        break;
      case 'toggle-doubtful':
        updateAnswer({ isDoubtful: !currentAnswer()?.isDoubtful });
        break;
      case 'prev':
        goTo(state.currentIndex - 1);
        break;
      case 'next':
        goTo(state.currentIndex + 1);
        break;
      case 'go-to':
        goTo(Number(target.dataset.index));
        openNavigation(false);
        break;
      case 'open-nav':
        openNavigation(true);
        break;
      case 'close-nav':
        openNavigation(false);
        break;
      case 'finish':
        openNavigation(false);
        handleFinishRequest();
        break;
      case 'retry-save':
        retryFailedSaves();
        break;
      case 'font-up':
      case 'font-down': {
        const currentPosition = FONT_SCALES.indexOf(state.fontScale);
        const base = currentPosition === -1 ? 1 : currentPosition;
        const nextPosition = Math.min(FONT_SCALES.length - 1, Math.max(0, base + (action === 'font-up' ? 1 : -1)));
        state.fontScale = FONT_SCALES[nextPosition];
        savePreferences({ fontScale: state.fontScale });
        applyFontScale();
        break;
      }
      default:
        break;
    }
  }

  function handleKeydown(event) {
    if (state.isSubmitting || document.body.classList.contains('has-modal')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(state.currentIndex - 1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(state.currentIndex + 1);
      return;
    }
    const optionIndex = OPTION_KEYS.indexOf(event.key.toLowerCase());
    if (optionIndex !== -1) {
      const option = currentItem().question.options[optionIndex];
      if (option) updateAnswer({ selectedOptionId: option.id });
    }
  }

  function handleBeforeUnload(event) {
    if (state.pendingSaves.size || state.failedSaves.size) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  root.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('beforeunload', handleBeforeUnload);

  /* ------------------------------ Start ---------------------------- */

  const timer = createTimer({
    deadlineAt: state.attempt.deadlineAt,
    element: elements.timer,
    onExpire: handleTimeUp,
  });

  applyFontScale();
  renderAll();
  timer.start();

  return () => {
    timer.stop();
    closeAllDialogs();
    document.body.classList.remove('is-exam');
    root.removeEventListener('click', handleClick);
    document.removeEventListener('keydown', handleKeydown);
    window.removeEventListener('beforeunload', handleBeforeUnload);
  };
}
