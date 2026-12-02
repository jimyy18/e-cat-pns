import { escapeHtml } from '../utils/formatter.js';

/**
 * Notifikasi singkat (toast).
 * @param {string} message
 * @param {'info'|'success'|'error'|'warning'} [type]
 */
export function showToast(message, type = 'info', durationMs = 4000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), durationMs);
}

/**
 * Kotak pesan kesalahan/peringatan.
 * @param {{ title: string, message: string, details?: string[], type?: 'error'|'warning'|'info', actionsHtml?: string }} props
 */
export function renderAlert({ title, message, details = [], type = 'error', actionsHtml = '' }) {
  return `
    <div class="alert alert--${type}" role="${type === 'error' ? 'alert' : 'status'}">
      <strong class="alert__title">${escapeHtml(title)}</strong>
      ${message ? `<p>${escapeHtml(message)}</p>` : ''}
      ${details.length ? `<ul class="alert__details">${details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join('')}</ul>` : ''}
      ${actionsHtml ? `<div class="alert__actions">${actionsHtml}</div>` : ''}
    </div>`;
}

/** Mengubah error apa pun menjadi { title, message, details } yang ramah pengguna. */
export function describeError(error, fallbackTitle = 'Terjadi kesalahan') {
  return {
    title: fallbackTitle,
    message: error?.message ?? String(error),
    details: Array.isArray(error?.details) ? error.details : [],
  };
}
