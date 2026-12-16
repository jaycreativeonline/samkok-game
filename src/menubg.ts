/**
 * The ink-wash background behind the menu and login screens:
 * the landscape painting, a red sun with a thin cloud across it, and two bands
 * of pale mist drifting slowly over the hills (CSS only, still for reduced motion).
 */
export function skyHtml(): string {
  return `
  <div class="ink-sky" aria-hidden="true">
    <span class="ink-sun"><i></i><i></i></span>
    <span class="ink-mist m1"></span>
    <span class="ink-mist m2"></span>
    <svg width="0" height="0" style="position:absolute">
      <filter id="ink-rough"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3"/></filter>
    </svg>
  </div>`;
}

/** Kept for the callers; the background needs no script. */
export function startSky(_root: HTMLElement): void {}
