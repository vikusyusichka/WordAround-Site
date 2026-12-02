/* Keyboard helpers shared by the study card, the full-screen card and Memorize. */

/** True when a key press belongs to a text field rather than to the card. */
export const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable === true;
};

/** Ctrl+Z, or Cmd+Z on a Mac — undo. */
export const isUndoKey = (e: KeyboardEvent): boolean =>
  (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z';
