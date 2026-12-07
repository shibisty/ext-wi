// Helpers for modal layers (welcome screen, tour): make the page behind inert and trap focus.

const BACKGROUND = ['#tabs', 'main'];

export function setBackgroundInert(on: boolean): void {
  // Fixed layers do not size the popup window, so give the document full popup height meanwhile.
  document.documentElement.classList.toggle('modal-open', on);
  for (const sel of BACKGROUND) {
    const node = document.querySelector<HTMLElement>(sel);
    if (!node) continue;
    if (on) {
      node.setAttribute('inert', '');
      node.setAttribute('aria-hidden', 'true');
    } else {
      node.removeAttribute('inert');
      node.removeAttribute('aria-hidden');
    }
  }
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const focusables = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(e => !e.hidden && e.tabIndex >= 0);

/** Keeps Tab / Shift+Tab inside `root`. Returns a function that removes the trap. */
export function trapFocus(root: HTMLElement): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const list = focusables(root);
    if (!list.length) return;
    const first = list[0]!;
    const last = list.at(-1)!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !root.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !root.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
}
