/**
 * Format detik menjadi HH:MM:SS.
 * @param {number} totalSeconds
 */
export function formatDuration(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Format menit dari detik, contoh 6000 -> "100 menit". */
export function formatMinutes(totalSeconds) {
  return `${Math.round(totalSeconds / 60)} menit`;
}

/** Persentase dengan satu angka desimal (koma sebagai pemisah desimal). */
export function formatPercent(value) {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`;
}

/** Label pilihan berdasarkan posisi: 0 -> "A", 1 -> "B", dst. */
export function optionLabel(index) {
  return String.fromCharCode(65 + index);
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape teks sebelum disisipkan ke HTML. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}
