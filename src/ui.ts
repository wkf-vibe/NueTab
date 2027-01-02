export type ToastType = 'info' | 'success' | 'error';

function ensureToastContainer(): HTMLElement {
  let el = document.getElementById('toast-container');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast-container';
    el.className = 'toast-container';
    document.body.appendChild(el);
  }
  return el;
}

export function showToast(message: string, type: ToastType = 'info', durationMs = 2400): void {
  const container = ensureToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast-${type} theme-panel`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 260);
  }, durationMs);
}

export function showConfirm(
  message: string,
  options?: { title?: string; confirmText?: string; cancelText?: string; danger?: boolean }
): Promise<boolean> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal active confirm-modal';

    const panel = document.createElement('div');
    panel.className = 'panel theme-panel confirm-panel';

    const titleEl = document.createElement('h3');
    titleEl.className = 'confirm-title';
    titleEl.textContent = options?.title || '确认操作';

    const msgEl = document.createElement('p');
    msgEl.className = 'confirm-message';
    msgEl.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = options?.cancelText || '取消';

    const okBtn = document.createElement('button');
    okBtn.className = `btn ${options?.danger ? 'btn-danger' : 'btn-primary'}`;
    okBtn.textContent = options?.confirmText || '确定';

    actions.append(cancelBtn, okBtn);
    panel.append(titleEl, msgEl, actions);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    const cleanup = (result: boolean) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(result);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        cleanup(true);
      }
    };

    cancelBtn.onclick = () => cleanup(false);
    okBtn.onclick = () => cleanup(true);
    overlay.onclick = (e) => {
      if (e.target === overlay) cleanup(false);
    };
    document.addEventListener('keydown', onKey);
    okBtn.focus();
  });
}
