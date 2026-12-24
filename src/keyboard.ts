// The on-screen keyboard covers the bottom of the layout viewport. While a sheet is open its content gets extra room at
// the bottom (--lg-sheet-keyboard) and the focused field is scrolled into view above the keyboard.

export function watchKeyboard(element: HTMLElement, active: () => boolean): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  let frame = 0;
  const measure = (): void => {
    frame = 0;
    if (!active()) {
      element.style.removeProperty('--lg-sheet-keyboard');
      return;
    }
    // Pinch zoom also shrinks the visual viewport; that isn't a keyboard.
    const keyboard = viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    const was = parseFloat(element.style.getPropertyValue('--lg-sheet-keyboard')) || 0;
    if (Math.abs(was - keyboard) < 1) return;
    if (keyboard) element.style.setProperty('--lg-sheet-keyboard', `${Math.round(keyboard)}px`);
    else element.style.removeProperty('--lg-sheet-keyboard');
    const focused = document.activeElement;
    if (keyboard && focused instanceof HTMLElement && element.contains(focused)) {
      focused.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  };
  const schedule = (): void => {
    if (!frame) frame = requestAnimationFrame(measure);
  };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  element.addEventListener('focusin', schedule);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', schedule);
    viewport.removeEventListener('scroll', schedule);
    element.removeEventListener('focusin', schedule);
  };
}
