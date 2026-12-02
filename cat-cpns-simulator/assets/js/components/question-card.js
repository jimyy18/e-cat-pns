import { CATEGORY_LABELS } from '../config.js';
import { renderOptionContent, renderQuestionFigure } from '../utils/figure.js';
import { escapeHtml, optionLabel } from '../utils/formatter.js';

/**
 * Kartu soal selama ujian. TIDAK menampilkan kunci jawaban, bobot, maupun pembahasan.
 * Event ditangani oleh halaman ujian melalui atribut data-action (event delegation).
 *
 * @param {{ item: { position: number, question: object }, total: number,
 *           answer: { selectedOptionId: string|null, isDoubtful: boolean }|null }} props
 */
export function renderQuestionCard({ item, total, answer }) {
  const { question } = item;
  const number = item.position + 1;
  const selectedOptionId = answer?.selectedOptionId ?? null;

  const options = question.options
    .map((option, index) => {
      const isSelected = option.id === selectedOptionId;
      return `
        <li>
          <button type="button" class="option${isSelected ? ' is-selected' : ''}"
            data-action="select-option" data-option-id="${escapeHtml(option.id)}"
            role="radio" aria-checked="${isSelected}">
            <span class="option__label">${optionLabel(index)}</span>
            ${renderOptionContent(option, 'option__text')}
          </button>
        </li>`;
    })
    .join('');

  return `
    <article class="question-card" aria-labelledby="question-text">
      <header class="question-card__header">
        <div class="question-card__number">Soal No. <strong>${number}</strong> <span class="muted">dari ${total}</span></div>
        <div class="question-card__meta">
          <span class="chip chip--${question.category.toLowerCase()}" title="${escapeHtml(CATEGORY_LABELS[question.category])}">${escapeHtml(question.category)}</span>
          ${answer?.isDoubtful ? '<span class="chip chip--doubtful">Ragu-ragu</span>' : ''}
        </div>
      </header>
      <p id="question-text" class="question-card__text">${escapeHtml(question.question)}</p>
      ${renderQuestionFigure(question)}
      <ul class="option-list" role="radiogroup" aria-labelledby="question-text">${options}</ul>
      ${
        selectedOptionId
          ? '<button type="button" class="link-button" data-action="clear-answer">Kosongkan jawaban</button>'
          : ''
      }
    </article>`;
}
