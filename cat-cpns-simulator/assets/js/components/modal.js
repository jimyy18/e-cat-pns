import { escapeHtml } from '../utils/formatter.js';

/**
 * Dialog modal sederhana berbasis Promise.
 * @param {{ title: string, bodyHtml: string,
 *           actions: { label: string, value: string, variant?: 'primary'|'secondary'|'danger' }[],
 *           dismissValue?: string|null, dismissible?: boolean }} options
 * @returns {Promise<string|null>} value tombol yang dipilih
 */
export function showDialog({ title, bodyHtml, actions, dismissValue = null, dismissible = true }) {
  return new Promise((resolve) => {
    const previouslyFocused = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title" class="modal__title">${escapeHtml(title)}</h2>
        <div class="modal__body">${bodyHtml}</div>
        <div class="modal__actions">
          ${actions
            .map(
              (action) =>
                `<button type="button" class="btn btn--${action.variant ?? 'secondary'}" data-value="${escapeHtml(action.value)}">${escapeHtml(action.label)}</button>`,
            )
            .join('')}
        </div>
      </div>`;

    function close(value) {
      document.removeEventListener('keydown', handleKeydown, true);
      overlay.remove();
      document.body.classList.remove('has-modal');
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
      resolve(value);
    }

    function handleKeydown(event) {
      if (event.key === 'Escape' && dismissible) {
        event.preventDefault();
        close(dismissValue);
      }
      if (event.key === 'Tab') {
        const focusable = [...overlay.querySelectorAll('button')];
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      event.stopPropagation();
    }

    overlay.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-value]');
      if (button) close(button.dataset.value);
      else if (event.target === overlay && dismissible) close(dismissValue);
    });
    document.addEventListener('keydown', handleKeydown, true);
    document.body.appendChild(overlay);
    document.body.classList.add('has-modal');
    overlay.querySelector('.btn--primary, .btn--danger, button')?.focus();
  });
}

/** Menutup seluruh dialog yang masih terbuka (dipakai saat waktu habis). */
export function closeAllDialogs() {
  document.querySelectorAll('.modal-overlay').forEach((overlay) => overlay.remove());
  document.body.classList.remove('has-modal');
}
