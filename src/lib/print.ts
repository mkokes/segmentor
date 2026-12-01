export type PrintableSection = 'story' | 'wedgie';

/**
 * Print only the 1:1 template section matching `section` (see the
 * `print-block--*` rules in styles.css). The attribute is removed right
 * after the blocking `window.print()` call (and defensively on
 * `afterprint`) so normal printing is unaffected afterwards.
 */
export function printIsolated(section: PrintableSection): void {
  document.body.dataset.printSection = section;
  const cleanup = () => {
    if (document.body.dataset.printSection === section) {
      delete document.body.dataset.printSection;
    }
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  try {
    if (typeof window.print === 'function') window.print();
  } finally {
    cleanup();
  }
}
