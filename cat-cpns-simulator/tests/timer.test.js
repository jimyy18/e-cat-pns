import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRemainingSeconds, getTimerLevel } from '../assets/js/components/timer.js';
import { formatDuration } from '../assets/js/utils/formatter.js';
import { SIMULATION_CONFIG } from '../assets/js/config.js';

test('getRemainingSeconds dihitung dari deadlineAt', () => {
  const startedAt = 1_700_000_000_000;
  const deadlineAt = startedAt + SIMULATION_CONFIG.duration * 1000;
  assert.equal(getRemainingSeconds(deadlineAt, startedAt), 6000);
  assert.equal(getRemainingSeconds(deadlineAt, startedAt + 1), 5999, 'dibulatkan ke bawah');
  assert.equal(getRemainingSeconds(deadlineAt, startedAt + 61_500), 5938);
});

test('getRemainingSeconds tidak kembali ke durasi awal setelah "refresh" (waktu tetap berjalan)', () => {
  const startedAt = 1_700_000_000_000;
  const deadlineAt = startedAt + 6000 * 1000;
  // Simulasi: halaman ditutup 30 menit lalu dibuka kembali.
  const reopenedAt = startedAt + 30 * 60 * 1000;
  assert.equal(getRemainingSeconds(deadlineAt, reopenedAt), 70 * 60);
});

test('getRemainingSeconds tidak pernah negatif setelah deadline', () => {
  const deadlineAt = 1_000_000;
  assert.equal(getRemainingSeconds(deadlineAt, deadlineAt), 0);
  assert.equal(getRemainingSeconds(deadlineAt, deadlineAt + 999_999), 0);
});

test('getTimerLevel memberikan indikator visual sesuai ambang', () => {
  assert.equal(getTimerLevel(6000), 'normal');
  assert.equal(getTimerLevel(SIMULATION_CONFIG.timerWarningSeconds), 'warning');
  assert.equal(getTimerLevel(SIMULATION_CONFIG.timerCriticalSeconds), 'critical');
  assert.equal(getTimerLevel(1), 'critical');
  assert.equal(getTimerLevel(0), 'expired');
});

test('formatDuration menghasilkan HH:MM:SS', () => {
  assert.equal(formatDuration(6000), '01:40:00');
  assert.equal(formatDuration(3599), '00:59:59');
  assert.equal(formatDuration(61), '00:01:01');
  assert.equal(formatDuration(0), '00:00:00');
  assert.equal(formatDuration(-5), '00:00:00');
});
