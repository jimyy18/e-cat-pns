/** Waktu sekarang dalam milidetik. Dibungkus agar mudah diganti saat pengujian. */
export function now() {
  return Date.now();
}

/**
 * Format tanggal & jam dalam lokal Indonesia, contoh: "1 Des 2026, 21.30".
 * @param {number|string|Date} value
 */
export function formatDateTime(value) {
  if (value === null || value === undefined) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Format jam saja, contoh: "21.30.05". */
export function formatClock(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}
