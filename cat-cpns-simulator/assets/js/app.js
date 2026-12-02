import { APP_INFO, ATTEMPT_STATUS } from './config.js';
import { initializeDB, getActiveAttempt } from './services/storage.service.js';
import { cancelAttempt, isAttemptExpired, recoverExpiredAttempt } from './services/exam.service.js';
import { renderHomePage } from './pages/home.js';
import { renderInstructionPage } from './pages/instruction.js';
import { renderExamPage } from './pages/exam.js';
import { renderResultPage } from './pages/result.js';
import { renderAlert, showToast } from './components/feedback.js';
import { showDialog } from './components/modal.js';
import { formatDuration } from './utils/formatter.js';
import { getRemainingSeconds } from './components/timer.js';

const ROUTES = [
  { name: 'home', pattern: /^\/?$/, render: renderHomePage, title: 'Beranda' },
  { name: 'instruction', pattern: /^\/instruction$/, render: renderInstructionPage, title: 'Petunjuk' },
  { name: 'exam', pattern: /^\/exam$/, render: renderExamPage, title: 'Ujian' },
  { name: 'result', pattern: /^\/result\/([^/]+)$/, render: renderResultPage, title: 'Hasil', params: ['attemptId'] },
];

const appRoot = document.getElementById('app');
let currentCleanup = null;
let flashMessage = null;
let routeToken = 0;

const context = {
  navigate(hash) {
    if (window.location.hash === hash) handleRoute();
    else window.location.hash = hash;
  },
  setFlash(flash) {
    flashMessage = flash;
  },
  consumeFlash() {
    const flash = flashMessage;
    flashMessage = null;
    return flash;
  },
};

function resolveRoute() {
  const path = window.location.hash.replace(/^#/, '') || '/';
  for (const route of ROUTES) {
    const match = path.match(route.pattern);
    if (match) {
      const params = Object.fromEntries((route.params ?? []).map((name, index) => [name, decodeURIComponent(match[index + 1])]));
      return { route, params };
    }
  }
  return { route: ROUTES[0], params: {} };
}

async function handleRoute() {
  const token = ++routeToken;
  if (typeof currentCleanup === 'function') {
    try {
      currentCleanup();
    } catch (error) {
      console.warn(error);
    }
  }
  currentCleanup = null;

  const { route, params } = resolveRoute();
  document.title = `${route.title} · ${APP_INFO.name}`;
  document.body.dataset.route = route.name;
  window.scrollTo(0, 0);

  try {
    const cleanup = await route.render(appRoot, { ...context, params });
    if (token === routeToken) currentCleanup = cleanup ?? null;
    else if (typeof cleanup === 'function') cleanup();
  } catch (error) {
    console.error(error);
    appRoot.innerHTML = `<div class="page">${renderAlert({
      title: 'Halaman gagal dimuat',
      message: error.message ?? String(error),
      actionsHtml: '<a class="btn btn--secondary" href="#/">Ke Beranda</a>',
    })}</div>`;
  }
}

function renderFatalError(title, message) {
  appRoot.innerHTML = `<div class="page">${renderAlert({
    title,
    message,
    details: [
      'Gunakan browser modern (Chrome, Edge, Firefox, Safari versi terbaru).',
      'Jangan gunakan mode yang memblokir penyimpanan situs.',
      'Jalankan aplikasi melalui web server lokal, bukan membuka file langsung.',
    ],
  })}</div>`;
}

/**
 * Saat aplikasi dibuka/di-refresh dan ada sesi in_progress, tawarkan lanjutkan atau batalkan.
 * Sesi TIDAK pernah dihapus otomatis.
 */
async function offerResumeIfNeeded() {
  const { route } = resolveRoute();
  if (route.name === 'home') return; // Beranda sudah menampilkan kartu sesi aktif.

  const active = await getActiveAttempt();
  if (!active || active.status !== ATTEMPT_STATUS.IN_PROGRESS || isAttemptExpired(active)) return;

  const remaining = formatDuration(getRemainingSeconds(active.deadlineAt));
  const choice = await showDialog({
    title: 'Sesi ujian ditemukan',
    bodyHtml: `<p>Ada sesi ujian yang masih berlangsung. Waktu tetap berjalan, sisa waktu <strong>${remaining}</strong>.</p>`,
    actions: [
      { label: 'Batalkan & Mulai Baru', value: 'cancel', variant: 'danger' },
      { label: 'Lanjutkan Ujian', value: 'resume', variant: 'primary' },
    ],
    dismissible: false,
  });

  if (choice === 'cancel') {
    const confirmation = await showDialog({
      title: 'Yakin membatalkan sesi?',
      bodyHtml: '<p>Seluruh jawaban pada sesi ini akan dihapus permanen.</p>',
      actions: [
        { label: 'Tidak, lanjutkan ujian', value: 'resume', variant: 'primary' },
        { label: 'Ya, batalkan sesi', value: 'confirm', variant: 'danger' },
      ],
      dismissible: false,
    });
    if (confirmation === 'confirm') {
      try {
        await cancelAttempt(active.id);
        showToast('Sesi sebelumnya dibatalkan.', 'success');
        window.location.hash = '#/instruction';
        return;
      } catch (error) {
        showToast(error.message, 'error');
      }
    }
  }
  if (route.name !== 'exam') window.location.hash = '#/exam';
}

async function boot() {
  document.getElementById('boot-fallback')?.remove();
  const disclaimer = document.querySelector('[data-role="disclaimer"]');
  if (disclaimer) disclaimer.textContent = APP_INFO.disclaimer;

  try {
    await initializeDB();
  } catch (error) {
    renderFatalError('Penyimpanan tidak tersedia', error.message);
    return;
  }

  try {
    const expiredAttempt = await recoverExpiredAttempt();
    if (expiredAttempt) {
      flashMessage = {
        type: 'warning',
        title: 'Waktu ujian telah habis',
        message: 'Sesi sebelumnya melewati batas waktu saat aplikasi tidak dibuka. Ujian diselesaikan otomatis dengan jawaban yang sudah tersimpan.',
      };
      window.location.hash = `#/result/${encodeURIComponent(expiredAttempt.id)}`;
    }
  } catch (error) {
    console.error(error);
    showToast(`Gagal memeriksa sesi kedaluwarsa: ${error.message}`, 'error', 8000);
  }

  try {
    await offerResumeIfNeeded();
  } catch (error) {
    console.error(error);
  }

  window.addEventListener('hashchange', handleRoute);
  await handleRoute();
}

window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  showToast(`Terjadi kesalahan: ${event.reason?.message ?? event.reason}`, 'error', 6000);
});

boot();
