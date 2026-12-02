import { CATEGORY_KEYS, CATEGORY_LABELS, SUBMIT_REASON } from '../config.js';
import { cancelAttempt, getAttemptReview } from '../services/exam.service.js';
import { describeError, renderAlert, showToast } from '../components/feedback.js';
import { showDialog } from '../components/modal.js';
import { renderOptionContent, renderQuestionFigure } from '../utils/figure.js';
import { escapeHtml, formatDuration, formatPercent, optionLabel } from '../utils/formatter.js';
import { formatDateTime } from '../utils/date.js';

const STATUS_TEXT = {
  correct: 'Benar',
  wrong: 'Salah',
  unanswered: 'Tidak dijawab',
  answered: 'Dijawab',
};

const REVIEW_FILTERS = [
  { value: 'all', label: 'Semua' },
  { value: 'correct', label: 'Benar' },
  { value: 'wrong', label: 'Salah' },
  { value: 'unanswered', label: 'Kosong' },
  { value: 'doubtful', label: 'Ragu-ragu' },
];

function categoryScore(result, category) {
  return result[category.toLowerCase()];
}

function renderScoreChart(result) {
  const rows = result.evaluation.categories
    .map((item) => {
      const scorePercent = item.maxScore ? (item.score / item.maxScore) * 100 : 0;
      const thresholdPercent = item.threshold !== null && item.maxScore ? (item.threshold / item.maxScore) * 100 : null;
      const statusClass = item.passed === null ? 'neutral' : item.passed ? 'pass' : 'fail';
      return `
        <div class="chart-row">
          <div class="chart-row__label"><strong>${item.category}</strong><span class="muted">${item.score}/${item.maxScore}</span></div>
          <div class="chart-bar" role="img" aria-label="${item.category}: ${item.score} dari ${item.maxScore}${
            item.threshold !== null ? `, ambang batas ${item.threshold}` : ''
          }">
            <span class="chart-bar__fill chart-bar__fill--${statusClass}" style="width:${scorePercent.toFixed(1)}%"></span>
            ${
              thresholdPercent !== null
                ? `<span class="chart-bar__threshold" style="left:${thresholdPercent.toFixed(1)}%" title="Ambang batas ${item.threshold}"></span>`
                : ''
            }
          </div>
          <div class="chart-row__percent">${formatPercent(item.percentage)}</div>
        </div>`;
    })
    .join('');
  return `<div class="score-chart">${rows}</div>
    <p class="small muted chart-legend"><span class="legend-line"></span> garis = nilai ambang batas acuan</p>`;
}

function renderCategoryCards(result) {
  return CATEGORY_KEYS.map((category) => {
    const score = categoryScore(result, category);
    const evaluation = result.evaluation.categories.find((item) => item.category === category);
    const stats =
      category === 'TKP'
        ? `<li>Dijawab <strong>${score.answered}</strong></li><li>Kosong <strong>${score.unanswered}</strong></li>`
        : `<li>Benar <strong>${score.correct}</strong></li><li>Salah <strong>${score.wrong}</strong></li><li>Kosong <strong>${score.unanswered}</strong></li>`;
    const badge =
      evaluation.passed === null
        ? '<span class="badge">PG belum ditetapkan</span>'
        : evaluation.passed
          ? `<span class="badge badge--success">Memenuhi (≥ ${evaluation.threshold})</span>`
          : `<span class="badge badge--danger">Kurang ${evaluation.gap} poin (PG ${evaluation.threshold})</span>`;
    return `
      <section class="score-card score-card--${category.toLowerCase()}">
        <header>
          <span class="chip chip--${category.toLowerCase()}">${category}</span>
          <span class="small muted">${CATEGORY_LABELS[category]}</span>
        </header>
        <p class="score-card__value">${score.score}<span>/${score.maxScore}</span></p>
        ${badge}
        <ul class="score-card__stats">${stats}</ul>
      </section>`;
  }).join('');
}

function renderEvaluation(result) {
  const { evaluation } = result;
  return `
    <div class="evaluation-grid">
      <div class="evaluation-item">
        <span class="small muted">Kategori terkuat</span>
        <strong>${evaluation.strongestCategory}</strong>
      </div>
      <div class="evaluation-item">
        <span class="small muted">Perlu ditingkatkan</span>
        <strong>${evaluation.needsImprovement.join(', ')}</strong>
      </div>
      <div class="evaluation-item">
        <span class="small muted">Pencapaian</span>
        <strong>${formatPercent(evaluation.percentage)}</strong>
      </div>
    </div>
    <ul class="evaluation-summary">${evaluation.summary.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
}

function renderReviewItem(item) {
  const { question, answer, evaluation, position } = item;
  const isTkp = question.category === 'TKP';
  const statusClass = evaluation.status;
  const pointsText = `${evaluation.points}/${evaluation.maxPoints} poin`;

  const options = question.options
    .map((option, index) => {
      const isSelected = option.id === answer?.selectedOptionId;
      const isKey = isTkp ? option.id === evaluation.bestOption?.id : option.isCorrect === true;
      const classes = ['review-option'];
      if (isKey) classes.push('is-key');
      if (isSelected) classes.push(isTkp || isKey ? 'is-selected-good' : 'is-selected-wrong');
      const tags = [];
      if (isSelected) tags.push('<span class="tag tag--selected">Jawaban Anda</span>');
      if (!isTkp && isKey) tags.push('<span class="tag tag--key">Kunci</span>');
      if (isTkp) tags.push(`<span class="tag tag--weight">Bobot ${option.score}</span>`);
      return `
        <li class="${classes.join(' ')}">
          <span class="option__label">${optionLabel(index)}</span>
          ${renderOptionContent(option, 'review-option__text', { showCaption: true })}
          <span class="review-option__tags">${tags.join('')}</span>
        </li>`;
    })
    .join('');

  return `
    <details class="review-item review-item--${statusClass}">
      <summary>
        <span class="review-item__number">No. ${position + 1}</span>
        <span class="chip chip--${question.category.toLowerCase()}">${question.category}</span>
        <span class="review-item__topic">${escapeHtml(question.topic ?? '')}</span>
        ${answer?.isDoubtful ? '<span class="badge badge--warning">Ragu</span>' : ''}
        <span class="review-item__status status--${statusClass}">${STATUS_TEXT[evaluation.status]} · ${pointsText}</span>
      </summary>
      <div class="review-item__body">
        <p class="question-card__text">${escapeHtml(question.question)}</p>
        ${renderQuestionFigure(question)}
        <ul class="review-options">${options}</ul>
        <div class="explanation">
          <strong>Pembahasan</strong>
          <p>${escapeHtml(question.explanation)}</p>
        </div>
      </div>
    </details>`;
}

function matchesFilter(item, statusFilter, categoryFilter) {
  if (categoryFilter !== 'all' && item.question.category !== categoryFilter) return false;
  switch (statusFilter) {
    case 'correct':
      return item.evaluation.status === 'correct' || (item.question.category === 'TKP' && item.evaluation.points === item.evaluation.maxPoints);
    case 'wrong':
      return item.evaluation.status === 'wrong' || (item.question.category === 'TKP' && item.evaluation.status === 'answered' && item.evaluation.points < item.evaluation.maxPoints);
    case 'unanswered':
      return item.evaluation.status === 'unanswered';
    case 'doubtful':
      return Boolean(item.answer?.isDoubtful);
    default:
      return true;
  }
}

/**
 * @param {HTMLElement} root
 * @param {{ params: { attemptId: string }, navigate: (hash: string) => void, consumeFlash: () => object|null }} context
 */
export async function renderResultPage(root, { params, navigate, consumeFlash }) {
  root.innerHTML = '<div class="page"><p class="muted">Memuat hasil…</p></div>';
  const flash = consumeFlash();

  let review;
  try {
    review = await getAttemptReview(params.attemptId);
  } catch (error) {
    const { title, message, details } = describeError(error, 'Hasil tidak dapat ditampilkan');
    const actions =
      error.code === 'ATTEMPT_NOT_SUBMITTED'
        ? '<a class="btn btn--primary" href="#/exam">Kembali ke Ujian</a>'
        : '<a class="btn btn--secondary" href="#/">Ke Beranda</a>';
    root.innerHTML = `<div class="page">${renderAlert({ title, message, details, actionsHtml: actions })}</div>`;
    return undefined;
  }

  const { attempt, result, items } = review;
  const { passingGrade, evaluation } = result;
  const durationUsed = Math.min(
    attempt.durationSeconds,
    Math.max(0, Math.round(((attempt.submittedAt ?? attempt.deadlineAt) - attempt.startedAt) / 1000)),
  );
  const overallBadge =
    evaluation.passed === null
      ? '<span class="badge badge--large">Status PG tidak dapat ditentukan</span>'
      : evaluation.passed
        ? '<span class="badge badge--large badge--success">Memenuhi passing grade acuan</span>'
        : '<span class="badge badge--large badge--danger">Belum memenuhi passing grade acuan</span>';

  root.innerHTML = `
    <div class="page page--result">
      ${flash ? renderAlert({ type: flash.type ?? 'info', title: flash.title ?? 'Informasi', message: flash.message }) : ''}
      <a href="#/" class="back-link">← Beranda</a>

      <section class="result-hero">
        <div>
          <p class="eyebrow">Hasil Simulasi SKD · ${escapeHtml(formatDateTime(attempt.submittedAt))}</p>
          <p class="result-hero__score"><span data-testid="total-score">${result.totalScore}</span><small>/${result.maxScore}</small></p>
          ${overallBadge}
        </div>
        <dl class="inline-stats">
          <div><dt>Pencapaian</dt><dd>${formatPercent(result.percentage)}</dd></div>
          <div><dt>Waktu digunakan</dt><dd>${formatDuration(durationUsed)}</dd></div>
          <div><dt>Cara selesai</dt><dd>${attempt.submitReason === SUBMIT_REASON.TIMEOUT ? 'Waktu habis (otomatis)' : 'Diselesaikan peserta'}</dd></div>
        </dl>
      </section>

      ${
        passingGrade.warning
          ? renderAlert({
              type: 'warning',
              title: 'Catatan passing grade',
              message: passingGrade.warning,
              details: passingGrade.reference ? [`Acuan: ${passingGrade.reference}`] : [],
            })
          : ''
      }

      <div class="score-cards">${renderCategoryCards(result)}</div>

      <div class="two-col">
        <section class="card">
          <h2 class="card__title">Grafik nilai per kategori</h2>
          ${renderScoreChart(result)}
        </section>
        <section class="card">
          <h2 class="card__title">Evaluasi</h2>
          ${renderEvaluation(result)}
        </section>
      </div>

      <section class="card">
        <div class="review-header">
          <h2 class="card__title">Review jawaban &amp; pembahasan</h2>
          <div class="button-row button-row--compact">
            <button type="button" class="btn btn--small btn--secondary" data-action="expand-all">Buka semua</button>
            <button type="button" class="btn btn--small btn--secondary" data-action="collapse-all">Tutup semua</button>
          </div>
        </div>
        <div class="filter-bar" role="group" aria-label="Filter status">
          ${REVIEW_FILTERS.map(
            (filter) =>
              `<button type="button" class="filter-chip${filter.value === 'all' ? ' is-active' : ''}" data-filter-status="${filter.value}">${filter.label}</button>`,
          ).join('')}
        </div>
        <div class="filter-bar" role="group" aria-label="Filter kategori">
          ${['all', ...CATEGORY_KEYS]
            .map(
              (category) =>
                `<button type="button" class="filter-chip${category === 'all' ? ' is-active' : ''}" data-filter-category="${category}">${
                  category === 'all' ? 'Semua kategori' : category
                }</button>`,
            )
            .join('')}
        </div>
        <p class="small muted">Untuk TKP, filter "Benar" menampilkan jawaban berbobot maksimal, "Salah" menampilkan jawaban berbobot di bawah maksimal.</p>
        <div data-region="review" class="review-list"></div>
      </section>

      <div class="button-row button-row--center">
        <button type="button" class="btn btn--primary btn--large" data-action="retry">Ulangi Simulasi</button>
        <a href="#/" class="btn btn--secondary btn--large">Ke Beranda</a>
        <button type="button" class="btn btn--danger-outline btn--large" data-action="delete-result">Hapus Hasil Ini</button>
      </div>
    </div>`;

  const reviewRegion = root.querySelector('[data-region="review"]');
  const filters = { status: 'all', category: 'all' };

  function renderReview() {
    const filtered = items.filter((item) => matchesFilter(item, filters.status, filters.category));
    reviewRegion.innerHTML = filtered.length
      ? filtered.map(renderReviewItem).join('')
      : '<p class="muted">Tidak ada soal untuk filter ini.</p>';
  }

  async function handleClick(event) {
    const statusButton = event.target.closest('[data-filter-status]');
    const categoryButton = event.target.closest('[data-filter-category]');
    if (statusButton || categoryButton) {
      const attribute = statusButton ? 'data-filter-status' : 'data-filter-category';
      const button = statusButton ?? categoryButton;
      root.querySelectorAll(`[${attribute}]`).forEach((chip) => chip.classList.toggle('is-active', chip === button));
      if (statusButton) filters.status = statusButton.dataset.filterStatus;
      else filters.category = categoryButton.dataset.filterCategory;
      renderReview();
      return;
    }

    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;
    const { action } = actionButton.dataset;
    if (action === 'expand-all' || action === 'collapse-all') {
      reviewRegion.querySelectorAll('details').forEach((details) => {
        details.open = action === 'expand-all';
      });
    }
    if (action === 'retry') navigate('#/instruction');
    if (action === 'delete-result') {
      const choice = await showDialog({
        title: 'Hapus hasil ini?',
        bodyHtml: '<p>Hasil, jawaban, dan pembahasan sesi ini akan dihapus permanen.</p>',
        actions: [
          { label: 'Batal', value: 'back' },
          { label: 'Hapus', value: 'confirm', variant: 'danger' },
        ],
        dismissValue: 'back',
      });
      if (choice !== 'confirm') return;
      try {
        await cancelAttempt(attempt.id);
        showToast('Hasil dihapus.', 'success');
        navigate('#/');
      } catch (error) {
        showToast(error.message, 'error');
      }
    }
  }

  root.addEventListener('click', handleClick);
  renderReview();

  return () => root.removeEventListener('click', handleClick);
}
