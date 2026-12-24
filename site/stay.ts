// The groups that are folded out and the tabs that are chosen stay that way through a reload, for as long as the
// browser tab is open. Nothing is kept beyond that.
const nameOf = (element: Element): string =>
  (element.localName === 'details' ? element.querySelector('summary') : element)?.textContent?.trim() ?? '';
const isChosen = (element: Element): boolean =>
  element.matches('[aria-selected=true], [aria-pressed=true]') || element.localName === 'details';

/** Call it once everything is on the page. `chosen` finds the buttons that choose something. */
export function stay(key: string, details: string, chosen: string): void {
  const place = `lg-sheet-demo:stay:${key}`;
  const all = <T extends Element>(selector: string) => [...document.querySelectorAll<T>(selector)];
  try {
    const was = JSON.parse(sessionStorage.getItem(place) ?? 'null');
    if (was) {
      for (const group of all<HTMLDetailsElement>(details)) group.open = was.open.includes(nameOf(group));
      for (const button of all<HTMLElement>(chosen))
        if (was.chosen.includes(nameOf(button)) && !isChosen(button)) button.click();
    }
  } catch {
    // Then it starts as it always does.
  }
  const keep = () => {
    try {
      const open = all<HTMLDetailsElement>(details).filter((group) => group.open);
      sessionStorage.setItem(
        place,
        JSON.stringify({ open: open.map(nameOf), chosen: all(chosen).filter(isChosen).map(nameOf) }),
      );
    } catch {
      // Not allowed here.
    }
  };
  addEventListener('pagehide', keep);
  // Phones may drop a page that is out of sight without another word.
  document.addEventListener('visibilitychange', () => document.hidden && keep());
}
