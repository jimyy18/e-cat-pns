import { escapeHtml } from './formatter.js';

/**
 * Utilitas tampilan gambar soal.
 * - `figure`    : gambar berbasis teks (lama), ditampilkan di <pre>.
 * - `figureSvg` : gambar SVG soal figural, ditampilkan sebagai <img> data URI.
 * - `option.svg`: gambar SVG pada pilihan jawaban; `option.text` menjadi teks alternatifnya.
 *
 * SVG dimuat sebagai <img>, sehingga skrip di dalamnya tidak pernah dieksekusi browser.
 */

export function svgToDataUri(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** HTML gambar soal (teks atau SVG). Mengembalikan string kosong jika soal tidak bergambar. */
export function renderQuestionFigure(question) {
  const parts = [];
  if (question.figureSvg) {
    const alt = question.figureAlt || 'Gambar soal';
    parts.push(`
      <figure class="question-figure">
        <img class="question-figure__img" src="${escapeHtml(svgToDataUri(question.figureSvg))}" alt="${escapeHtml(alt)}" />
      </figure>`);
  }
  if (question.figure) {
    parts.push(`<pre class="question-card__figure" aria-label="Gambar soal">${escapeHtml(question.figure)}</pre>`);
  }
  return parts.join('');
}

/**
 * Isi sebuah pilihan jawaban. Pilihan bergambar menampilkan SVG, sedangkan teksnya
 * hanya dibacakan pembaca layar agar soal figural tidak berubah menjadi soal verbal.
 * Pada halaman pembahasan (`showCaption: true`) teks ditampilkan sebagai keterangan gambar.
 */
export function renderOptionContent(option, textClass, { showCaption = false } = {}) {
  if (option.svg) {
    const captionClass = showCaption ? 'option__figure-caption' : 'visually-hidden';
    return `
      <span class="${textClass} option__figure">
        <img class="option__figure-img" src="${escapeHtml(svgToDataUri(option.svg))}" alt="" aria-hidden="true" />
        <span class="${captionClass}">${escapeHtml(option.text)}</span>
      </span>`;
  }
  return `<span class="${textClass}">${escapeHtml(option.text)}</span>`;
}
