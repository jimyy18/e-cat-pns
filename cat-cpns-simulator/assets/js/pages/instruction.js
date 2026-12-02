import { CATEGORY_KEYS, CATEGORY_LABELS, REGULATION_CONFIG, SIMULATION_CONFIG } from '../config.js';
import { startExam } from '../services/exam.service.js';
import { getPassingGrade } from '../services/scoring.service.js';
import { renderAlert, showToast } from '../components/feedback.js';
import { showDialog } from '../components/modal.js';
import { escapeHtml, formatDuration } from '../utils/formatter.js';

function describeScoringRule(category) {
  const rule = REGULATION_CONFIG.scoringRules[category];
  if (rule.type === 'binary') {
    return `Benar +${rule.correctPoints}, salah ${rule.wrongPoints}, kosong ${rule.unansweredPoints}`;
  }
  return `Setiap pilihan berbobot ${rule.minWeight}–${rule.maxWeight}, kosong ${rule.unansweredPoints}`;
}

function maxScoreFor(category) {
  const rule = REGULATION_CONFIG.scoringRules[category];
  const count = SIMULATION_CONFIG.categories[category];
  return count * (rule.type === 'binary' ? rule.correctPoints : rule.maxWeight);
}

/**
 * @param {HTMLElement} root
 * @param {{ navigate: (hash: string) => void }} context
 */
export async function renderInstructionPage(root, { navigate }) {
  const passingGrade = getPassingGrade();
  const totalMax = CATEGORY_KEYS.reduce((sum, category) => sum + maxScoreFor(category), 0);

  const scoringRows = CATEGORY_KEYS.map(
    (category) => `
      <tr>
        <td><strong>${category}</strong><br><span class="small muted">${CATEGORY_LABELS[category]}</span></td>
        <td>${SIMULATION_CONFIG.categories[category]}</td>
        <td>${describeScoringRule(category)}</td>
        <td>${maxScoreFor(category)}</td>
        <td>${passingGrade.thresholds ? passingGrade.thresholds[category] : '-'}</td>
      </tr>`,
  ).join('');

  root.innerHTML = `
    <div class="page page--instruction">
      <a href="#/" class="back-link">← Beranda</a>
      <h1>Petunjuk Pengerjaan</h1>

      <section class="card">
        <h2 class="card__title">Ringkasan ujian</h2>
        <dl class="inline-stats">
          <div><dt>Total soal</dt><dd>${SIMULATION_CONFIG.totalQuestions}</dd></div>
          ${CATEGORY_KEYS.map((category) => `<div><dt>${category}</dt><dd>${SIMULATION_CONFIG.categories[category]} soal</dd></div>`).join('')}
          <div><dt>Durasi</dt><dd>${Math.round(SIMULATION_CONFIG.duration / 60)} menit</dd></div>
        </dl>
      </section>

      <section class="card">
        <h2 class="card__title">Sistem penilaian</h2>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Kategori</th><th>Soal</th><th>Penilaian</th><th>Maks</th><th>PG acuan</th></tr></thead>
            <tbody>${scoringRows}</tbody>
            <tfoot><tr><td><strong>Total</strong></td><td>${SIMULATION_CONFIG.totalQuestions}</td><td></td><td><strong>${totalMax}</strong></td><td></td></tr></tfoot>
          </table>
        </div>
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
        <p class="small muted">Peserta dinyatakan memenuhi passing grade jika nilai TWK, TIU, dan TKP masing-masing mencapai ambang batas.</p>
      </section>

      <section class="card">
        <h2 class="card__title">Tata cara</h2>
        <ol class="instruction-list">
          <li>Waktu ujian ${Math.round(SIMULATION_CONFIG.duration / 60)} menit (${formatDuration(SIMULATION_CONFIG.duration)}) dan langsung berjalan setelah Anda menekan <strong>Mulai Ujian</strong>.</li>
          <li>Waktu tetap berjalan walaupun halaman dimuat ulang atau browser ditutup.</li>
          <li>Pilih satu jawaban A–E. Jawaban tersimpan otomatis setiap kali Anda memilih.</li>
          <li>Gunakan tombol <strong>Sebelumnya</strong>/<strong>Selanjutnya</strong> atau klik nomor soal untuk berpindah. Pintasan keyboard: ← → untuk berpindah, tombol A–E untuk memilih jawaban.</li>
          <li>Tandai <strong>Ragu-ragu</strong> untuk soal yang ingin ditinjau kembali. Penanda ini tidak memengaruhi nilai.</li>
          <li>Soal tidak dijawab bernilai 0, tidak ada pengurangan nilai untuk jawaban salah.</li>
          <li>Tekan <strong>Selesai Ujian</strong> untuk mengakhiri. Saat waktu habis, ujian diselesaikan otomatis.</li>
          <li>Kunci jawaban dan pembahasan hanya ditampilkan setelah ujian selesai.</li>
        </ol>
        <label class="checkbox">
          <input type="checkbox" data-role="agree">
          <span>Saya sudah membaca dan memahami petunjuk pengerjaan.</span>
        </label>
        <div data-region="error"></div>
        <div class="button-row">
          <button type="button" class="btn btn--primary btn--large" data-action="start" disabled>Mulai Ujian</button>
          <a href="#/" class="btn btn--secondary btn--large">Kembali</a>
        </div>
      </section>
    </div>`;

  const agreeCheckbox = root.querySelector('[data-role="agree"]');
  const startButton = root.querySelector('[data-action="start"]');
  const errorRegion = root.querySelector('[data-region="error"]');
  let isStarting = false;

  const handleAgreeChange = () => {
    startButton.disabled = !agreeCheckbox.checked || isStarting;
  };

  async function handleStart() {
    if (isStarting) return;
    isStarting = true;
    startButton.disabled = true;
    startButton.textContent = 'Menyiapkan soal…';
    errorRegion.innerHTML = '';
    try {
      await startExam();
      navigate('#/exam');
    } catch (error) {
      isStarting = false;
      startButton.textContent = 'Mulai Ujian';
      handleAgreeChange();
      if (error.code === 'ACTIVE_ATTEMPT_EXISTS') {
        const choice = await showDialog({
          title: 'Sesi sebelumnya masih berlangsung',
          bodyHtml: `<p>${escapeHtml(error.message)}</p>`,
          actions: [
            { label: 'Ke Beranda', value: 'home' },
            { label: 'Lanjutkan Ujian', value: 'resume', variant: 'primary' },
          ],
          dismissValue: 'home',
        });
        navigate(choice === 'resume' ? '#/exam' : '#/');
        return;
      }
      errorRegion.innerHTML = renderAlert({
        title: 'Ujian tidak dapat dimulai',
        message: error.message,
        details: error.details ?? [],
      });
      showToast('Ujian gagal dimulai.', 'error');
    }
  }

  agreeCheckbox.addEventListener('change', handleAgreeChange);
  startButton.addEventListener('click', handleStart);

  return () => {
    agreeCheckbox.removeEventListener('change', handleAgreeChange);
    startButton.removeEventListener('click', handleStart);
  };
}
