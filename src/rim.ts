// The lit rim of each piece of glass: one span per surface, drawn above the glass's tint and below the lens and the
// items, so the specular highlights stay bright however much tint the glass has. Its look is all CSS
// (.lg-sheet__rim); this only keeps one in each surface.

export interface Rims {
  sync(targets: readonly HTMLElement[]): void;
  destroy(): void;
}

export function createRims(): Rims {
  const rims = new Map<HTMLElement, HTMLElement>();
  return {
    sync(targets) {
      for (const [target, rim] of rims) {
        if (targets.includes(target)) continue;
        rim.remove();
        rims.delete(target);
      }
      for (const target of targets) {
        let rim = rims.get(target);
        if (!rim) {
          rim = document.createElement('span');
          rim.className = 'lg-sheet__rim';
          rim.setAttribute('aria-hidden', 'true');
          rims.set(target, rim);
        }
        // Keyed updates can replace a surface's children; put the rim back.
        if (rim.parentElement !== target) target.prepend(rim);
      }
    },
    destroy() {
      for (const rim of rims.values()) rim.remove();
      rims.clear();
    },
  };
}
