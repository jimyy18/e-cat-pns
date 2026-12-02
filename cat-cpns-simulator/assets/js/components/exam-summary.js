import { CATEGORY_KEYS } from '../config.js';

/**
 * Ringkasan progres pengerjaan.
 * @param {object[]} attemptQuestions
 * @param {Map<string, object>} answersByQuestionId
 */
export function getProgressSummary(attemptQuestions, answersByQuestionId) {
  const byCategory = Object.fromEntries(CATEGORY_KEYS.map((category) => [category, { answered: 0, total: 0 }]));
  let answered = 0;
  let doubtful = 0;

  attemptQuestions.forEach((item) => {
    const answer = answersByQuestionId.get(item.question.id);
    const isAnswered = Boolean(answer?.selectedOptionId);
    byCategory[item.question.category].total += 1;
    if (isAnswered) {
      answered += 1;
      byCategory[item.question.category].answered += 1;
    }
    if (answer?.isDoubtful) doubtful += 1;
  });

  const total = attemptQuestions.length;
  return { total, answered, unanswered: total - answered, doubtful, byCategory };
}

export function renderProgressSummary(summary) {
  const percent = summary.total ? Math.round((summary.answered / summary.total) * 100) : 0;
  const categoryRows = CATEGORY_KEYS.map((category) => {
    const { answered, total } = summary.byCategory[category];
    return `<li><span>${category}</span><span>${answered}/${total}</span></li>`;
  }).join('');

  return `
    <div class="progress-summary">
      <div class="progress-summary__head">
        <span>Terjawab</span>
        <strong>${summary.answered}/${summary.total}</strong>
      </div>
      <div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${summary.total}" aria-valuenow="${summary.answered}">
        <span style="width:${percent}%"></span>
      </div>
      <ul class="progress-summary__stats">
        <li><span class="dot dot--answered"></span>Dijawab <strong>${summary.answered}</strong></li>
        <li><span class="dot dot--doubtful"></span>Ragu <strong>${summary.doubtful}</strong></li>
        <li><span class="dot dot--unanswered"></span>Kosong <strong>${summary.unanswered}</strong></li>
      </ul>
      <ul class="progress-summary__categories">${categoryRows}</ul>
    </div>`;
}

/** Isi dialog konfirmasi selesai ujian. */
export function renderSubmitConfirmation(summary, remainingText) {
  return `
    <p>Pastikan seluruh jawaban sudah sesuai. Setelah ujian diselesaikan, jawaban tidak dapat diubah.</p>
    <dl class="confirm-stats">
      <div><dt>Soal terjawab</dt><dd>${summary.answered}</dd></div>
      <div><dt>Belum dijawab</dt><dd class="${summary.unanswered ? 'text-danger' : ''}">${summary.unanswered}</dd></div>
      <div><dt>Ragu-ragu</dt><dd class="${summary.doubtful ? 'text-warning' : ''}">${summary.doubtful}</dd></div>
      <div><dt>Sisa waktu</dt><dd>${remainingText}</dd></div>
    </dl>
    ${
      summary.unanswered
        ? `<p class="text-danger small">Masih ada ${summary.unanswered} soal yang belum dijawab dan akan bernilai 0.</p>`
        : ''
    }`;
}
