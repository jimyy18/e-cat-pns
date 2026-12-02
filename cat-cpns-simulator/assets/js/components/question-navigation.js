/**
 * Status tampilan sebuah nomor soal.
 * @returns {'doubtful'|'answered'|'unanswered'}
 */
export function getQuestionStatus(answer) {
  if (answer?.isDoubtful) return 'doubtful';
  if (answer?.selectedOptionId) return 'answered';
  return 'unanswered';
}

const STATUS_LABELS = {
  answered: 'sudah dijawab',
  unanswered: 'belum dijawab',
  doubtful: 'ragu-ragu',
};

/**
 * Grid navigasi nomor soal.
 * @param {{ attemptQuestions: object[], answersByQuestionId: Map<string, object>, currentIndex: number }} props
 */
export function renderQuestionNavigation({ attemptQuestions, answersByQuestionId, currentIndex }) {
  const buttons = attemptQuestions
    .map((item) => {
      const status = getQuestionStatus(answersByQuestionId.get(item.question.id));
      const isCurrent = item.position === currentIndex;
      const hasAnswer = Boolean(answersByQuestionId.get(item.question.id)?.selectedOptionId);
      return `<button type="button" class="nav-number nav-number--${status}${isCurrent ? ' is-current' : ''}${
        status === 'doubtful' && hasAnswer ? ' has-answer' : ''
      }"
        data-action="go-to" data-index="${item.position}"
        aria-label="Soal ${item.position + 1}, ${STATUS_LABELS[status]}${isCurrent ? ', sedang dibuka' : ''}"
        ${isCurrent ? 'aria-current="true"' : ''}>${item.position + 1}</button>`;
    })
    .join('');

  return `
    <div class="nav-grid" role="group" aria-label="Navigasi nomor soal">${buttons}</div>
    <ul class="nav-legend" aria-label="Keterangan warna">
      <li><span class="legend-box nav-number--answered"></span>Sudah dijawab</li>
      <li><span class="legend-box nav-number--doubtful"></span>Ragu-ragu</li>
      <li><span class="legend-box nav-number--unanswered"></span>Belum dijawab</li>
      <li><span class="legend-box legend-box--current"></span>Soal aktif</li>
    </ul>`;
}
