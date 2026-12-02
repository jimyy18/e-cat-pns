import { SIMULATION_CONFIG } from '../config.js';
import { formatDuration } from '../utils/formatter.js';

/**
 * Sisa waktu dalam detik, dihitung dari deadlineAt (sumber kebenaran waktu).
 * @param {number} deadlineAt timestamp ms
 * @param {number} [currentTime] timestamp ms
 */
export function getRemainingSeconds(deadlineAt, currentTime = Date.now()) {
  return Math.max(0, Math.floor((deadlineAt - currentTime) / 1000));
}

/**
 * Level visual timer.
 * @returns {'normal'|'warning'|'critical'|'expired'}
 */
export function getTimerLevel(remainingSeconds, thresholds = SIMULATION_CONFIG) {
  if (remainingSeconds <= 0) return 'expired';
  if (remainingSeconds <= thresholds.timerCriticalSeconds) return 'critical';
  if (remainingSeconds <= thresholds.timerWarningSeconds) return 'warning';
  return 'normal';
}

/**
 * Membuat timer tampilan. setInterval hanya memicu render ulang; nilai sisa waktu
 * selalu dihitung ulang dari deadlineAt sehingga tidak terpengaruh tab yang di-throttle,
 * refresh, maupun browser yang ditutup.
 *
 * @param {{ deadlineAt: number, element: HTMLElement, onExpire?: () => void, onTick?: (remaining: number) => void,
 *           clock?: () => number, tickMs?: number }} options
 */
export function createTimer({ deadlineAt, element, onExpire, onTick, clock = Date.now, tickMs = 250 }) {
  let intervalId = null;
  let expiredNotified = false;
  let lastRendered = null;

  function render() {
    const remaining = getRemainingSeconds(deadlineAt, clock());
    if (remaining !== lastRendered) {
      lastRendered = remaining;
      element.textContent = formatDuration(remaining);
      element.dataset.level = getTimerLevel(remaining);
      element.setAttribute('aria-label', `Sisa waktu ${formatDuration(remaining)}`);
      onTick?.(remaining);
    }
    if (remaining <= 0 && !expiredNotified) {
      expiredNotified = true;
      stop();
      onExpire?.();
    }
    return remaining;
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') render();
  }

  function start() {
    stop();
    render();
    if (expiredNotified) return;
    intervalId = setInterval(render, tickMs);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  function stop() {
    if (intervalId !== null) clearInterval(intervalId);
    intervalId = null;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }

  return { start, stop, render, getRemaining: () => getRemainingSeconds(deadlineAt, clock()) };
}
