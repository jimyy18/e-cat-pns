import { ATTEMPT_STATUS, CATEGORY_KEYS, CATEGORY_LABELS, REGULATION_CONFIG, SIMULATION_CONFIG, SUBMIT_REASON } from '../config.js';
import { cancelAttempt, isAttemptExpired } from '../services/exam.service.js';
import { loadQuestionBank } from '../services/question.service.js';
import { clearAllAttempts, getAllAttempts, getAnswers, getResult } from '../services/storage.service.js';
import { getRemainingSeconds } from '../components/timer.js';
import { renderAlert, showToast } from '../components/feedback.js';
import { showDialog } from '../components/modal.js';
import { escapeHtml, formatDuration } from '../utils/formatter.js';
import { formatDateTime } from '../utils/date.js';

const HISTORY_LIMIT = 5;

function renderActiveSession(attempt, answeredCount) {
  const remaining = getRemainingSeconds(attempt.deadlineAt);
  return `
    <section class="card card--highlight" aria-labelledby="active-title">
      <h2 id="active-title" class="card__title">Sesi ujian sedang berlangsung</h2>
      <p class="muted">Sesi dimulai ${escapeHtml(formatDateTime(attempt.startedAt))}. Waktu tetap berjalan meskipun aplikasi ditutup.</p>
      <dl class="inline-stats">
        <div><dt>Sisa waktu</dt><dd data-role="active-remaining">${formatDuration(remaining)}</dd></div>
        <div><dt>Terjawab</dt><dd>${answeredCount}/${attempt.questionCount}</dd></div>
      </dl>
      <div class="button-row">
        <button type="button" class="btn btn--primary" data-action="resume">Lanjutkan Ujian</button>
        <button type="button" class="btn btn--danger-outline" data-action="cancel-active">Batalkan Sesi &amp; Mulai Baru</button>
      </div>
    </section>`;
}

function renderHistory(attempts, resultsById) {
  const finished = attempts.filter((attempt) => attempt.status === ATTEMPT_STATUS.SUBMITTED).slice(0, HISTORY_LIMIT);
  if (!finished.length) {
    return '<div class="empty-state"><p><strong>Belum ada riwayat simulasi.</strong></p><p class="small">Hasil setiap simulasi yang Anda selesaikan akan muncul di sini.</p></div>';
  }
  const rows = finished
    .map((attempt) => {
      const result = resultsById.get(attempt.id);
      const passedLabel =
        result?.evaluation?.passed === true
          ? '<span class="badge badge--success">Memenuhi PG acuan</span>'
          : result?.evaluation?.passed === false
            ? '<span class="badge badge--danger">Belum memenuhi</span>'
            : '<span class="badge">-</span>';
      return `
        <tr>
          <td data-label="Tanggal">${escapeHtml(formatDateTime(attempt.submittedAt ?? attempt.createdAt))}${
            attempt.submitReason === SUBMIT_REASON.TIMEOUT ? ' <span class="badge badge--warning">waktu habis</span>' : ''
          }</td>
          <td data-label="TWK/TIU/TKP">${result ? `${result.twk.score} / ${result.tiu.score} / ${result.tkp.score}` : '-'}</td>
          <td data-label="Total"><strong>${result ? `${result.totalScore}` : '-'}</strong>${result ? `<span class="muted">/${result.maxScore}</span>` : ''}</td>
          <td data-label="Status">${passedLabel}</td>
          <td><a class="btn btn--small btn--secondary" href="#/result/${encodeURIComponent(attempt.id)}">Lihat hasil</a></td>
        </tr>`;
    })
    .join('');
  return `
    <div class="table-wrap">
      <table class="history-table">
        <thead><tr><th>Tanggal</th><th>TWK/TIU/TKP</th><th>Total</th><th>Status</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <button type="button" class="link-button link-button--danger" data-action="clear-history">Hapus semua riwayat</button>`;
}

function renderBankStatus(bank, error) {
  if (error) {
    return renderAlert({ title: 'Bank soal gagal dimuat', message: error.message, details: error.details ?? [] });
  }
  const rows = bank.quota.details
    .map(
      (detail) =>
        `<li class="bank-row${detail.sufficient ? '' : ' is-short'}"><span class="bank-row__icon" aria-hidden="true">${detail.sufficient ? '✓' : '!'}</span><span>${detail.category}: <strong>${detail.available}</strong> soal valid <span class="muted">(butuh ${detail.required})</span></span></li>`,
    )
    .join('');
  const sourceNote = bank.source === 'cache' ? '<p class="small text-warning">Memakai cache bank soal di perangkat.</p>' : '';
  const errorBlock = bank.errors.length
    ? renderAlert({
        type: bank.quota.sufficient ? 'warning' : 'error',
        title: `${bank.errors.length} masalah validasi bank soal`,
        message: 'Soal yang tidak valid tidak diikutkan dalam ujian.',
        details: bank.errors.slice(0, 10),
      })
    : '';
  return `<ul class="bank-list">${rows}</ul>${sourceNote}${errorBlock}`;
}

/**
 * @param {HTMLElement} root
 * @param {{ navigate: (hash: string) => void, consumeFlash: () => object|null }} context
 */
export async function renderHomePage(root, { navigate, consumeFlash }) {
  const flash = consumeFlash();
  const maxScore = CATEGORY_KEYS.reduce((sum, category) => {
    const rule = REGULATION_CONFIG.scoringRules[category];
    return sum + SIMULATION_CONFIG.categories[category] * (rule.type === 'binary' ? rule.correctPoints : rule.maxWeight);
  }, 0);
  const composition = CATEGORY_KEYS.map(
    (category) => `
      <li>
        <span class="chip chip--${category.toLowerCase()}">${category}</span>
        <span>${CATEGORY_LABELS[category]}</span>
        <strong>${SIMULATION_CONFIG.categories[category]} <small>soal</small></strong>
      </li>`,
  ).join('');

  root.innerHTML = `
    <div class="page page--home">
      ${flash ? renderAlert({ type: flash.type ?? 'info', title: flash.title ?? 'Informasi', message: flash.message }) : ''}
      <section class="hero">
        <div class="hero__content">
          <p class="eyebrow">Simulasi SKD CPNS ${SIMULATION_CONFIG.year}</p>
          <h1>Latihan Seleksi Kompetensi Dasar dengan sistem CAT</h1>
          <p class="hero__lead">Kerjakan TWK, TIU, dan TKP dalam satu sesi berwaktu, lalu pelajari pembahasan setiap soal untuk mengukur kesiapan Anda.</p>
          <ul class="hero__features">
            <li>Timer berjalan seperti ujian sebenarnya</li>
            <li>Soal dan pilihan jawaban diacak</li>
            <li>Jawaban tersimpan otomatis</li>
            <li>Nilai &amp; pembahasan langsung tersedia</li>
          </ul>
          <div data-region="primary-action" class="button-row"></div>
        </div>
        <aside class="hero__panel" aria-labelledby="composition-title">
          <h2 id="composition-title" class="hero__panel-title">Komposisi ujian</h2>
          <ul class="composition">${composition}</ul>
          <dl class="hero__totals">
            <div><dt>Total soal</dt><dd>${SIMULATION_CONFIG.totalQuestions}</dd></div>
            <div><dt>Durasi</dt><dd>${Math.round(SIMULATION_CONFIG.duration / 60)} mnt</dd></div>
            <div><dt>Nilai maks</dt><dd>${maxScore}</dd></div>
          </dl>
        </aside>
      </section>

      <div data-region="active-session"></div>

      <div class="two-col two-col--wide-left">
        <section class="card" aria-labelledby="history-title">
          <h2 id="history-title" class="card__title">Riwayat simulasi</h2>
          <div data-region="history"><p class="muted">Memuat riwayat…</p></div>
        </section>
        <section class="card" aria-labelledby="bank-title">
          <h2 id="bank-title" class="card__title">Status bank soal</h2>
          <div data-region="bank"><p class="muted">Memeriksa bank soal…</p></div>
        </section>
      </div>
    </div>`;

  const primaryAction = root.querySelector('[data-region="primary-action"]');
  const activeRegion = root.querySelector('[data-region="active-session"]');
  const historyRegion = root.querySelector('[data-region="history"]');
  const bankRegion = root.querySelector('[data-region="bank"]');

  let activeAttempt = null;
  let countdownId = null;

  async function refreshAttempts() {
    try {
      const attempts = await getAllAttempts();
      activeAttempt = attempts.find((attempt) => attempt.status === ATTEMPT_STATUS.IN_PROGRESS) ?? null;

      if (activeAttempt && !isAttemptExpired(activeAttempt)) {
        const answers = await getAnswers(activeAttempt.id);
        const answeredCount = answers.filter((answer) => answer.selectedOptionId).length;
        activeRegion.innerHTML = renderActiveSession(activeAttempt, answeredCount);
        primaryAction.innerHTML = '';
        clearInterval(countdownId);
        countdownId = setInterval(() => {
          const element = activeRegion.querySelector('[data-role="active-remaining"]');
          if (!element) return;
          const remaining = getRemainingSeconds(activeAttempt.deadlineAt);
          element.textContent = formatDuration(remaining);
          if (remaining <= 0) {
            clearInterval(countdownId);
            navigate('#/exam'); // halaman ujian akan menangani submit otomatis
          }
        }, 1000);
      } else {
        activeRegion.innerHTML = '';
        primaryAction.innerHTML = `<a class="btn btn--primary btn--large" href="#/instruction">Mulai Simulasi</a>`;
      }

      const submitted = attempts.filter((attempt) => attempt.status === ATTEMPT_STATUS.SUBMITTED).slice(0, HISTORY_LIMIT);
      const results = await Promise.all(submitted.map((attempt) => getResult(attempt.id).catch(() => null)));
      const resultsById = new Map(submitted.map((attempt, index) => [attempt.id, results[index]]));
      historyRegion.innerHTML = renderHistory(attempts, resultsById);
    } catch (error) {
      historyRegion.innerHTML = renderAlert({ title: 'Riwayat tidak dapat dibaca', message: error.message });
      primaryAction.innerHTML = `<a class="btn btn--primary btn--large" href="#/instruction">Mulai Simulasi</a>`;
    }
  }

  async function handleClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;

    if (action === 'resume') navigate('#/exam');

    if (action === 'cancel-active' && activeAttempt) {
      const choice = await showDialog({
        title: 'Batalkan sesi ujian?',
        bodyHtml: '<p>Seluruh jawaban pada sesi ini akan dihapus permanen dan tidak dapat dikembalikan.</p>',
        actions: [
          { label: 'Kembali', value: 'back' },
          { label: 'Ya, batalkan sesi', value: 'confirm', variant: 'danger' },
        ],
        dismissValue: 'back',
      });
      if (choice !== 'confirm') return;
      try {
        await cancelAttempt(activeAttempt.id);
        showToast('Sesi ujian dibatalkan.', 'success');
        navigate('#/instruction');
      } catch (error) {
        showToast(error.message, 'error');
      }
    }

    if (action === 'clear-history') {
      const choice = await showDialog({
        title: 'Hapus semua riwayat?',
        bodyHtml: `<p>Seluruh riwayat dan hasil simulasi akan dihapus${
          activeAttempt ? ', <strong>termasuk sesi yang sedang berlangsung</strong>' : ''
        }.</p>`,
        actions: [
          { label: 'Batal', value: 'back' },
          { label: 'Hapus semua', value: 'confirm', variant: 'danger' },
        ],
        dismissValue: 'back',
      });
      if (choice !== 'confirm') return;
      try {
        await clearAllAttempts();
        showToast('Riwayat dihapus.', 'success');
        await refreshAttempts();
      } catch (error) {
        showToast(error.message, 'error');
      }
    }
  }

  root.addEventListener('click', handleClick);
  await refreshAttempts();

  loadQuestionBank()
    .then((bank) => {
      bankRegion.innerHTML = renderBankStatus(bank, null);
    })
    .catch((error) => {
      bankRegion.innerHTML = renderBankStatus(null, error);
    });

  return () => {
    clearInterval(countdownId);
    root.removeEventListener('click', handleClick);
  };
}
