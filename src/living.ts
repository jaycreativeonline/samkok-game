import { VIDEO_GENERALS } from './portraits';

/**
 * Generals that have an idle clip move inside their frame: every portrait <img> of such a general gets a
 * looping, muted <video> laid over it. The board redraws often, so all copies of one general share one
 * clock: a fresh <video> starts where the loop would be now, and fades in only once it is playing, with
 * the still picture underneath until then.
 */
export function startLiving(root: HTMLElement) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now();
  const warmed = new Set<string>();
  const attach = (img: HTMLImageElement) => {
    const g = img.dataset.g;
    // fetch the special-attack clip early so it starts at once when this general strikes
    const atk = g ? VIDEO_GENERALS[g]?.attack : undefined;
    if (atk && !warmed.has(atk)) {
      warmed.add(atk);
      fetch(atk).catch(() => {});
    }
    const src = g ? VIDEO_GENERALS[g]?.idle : undefined;
    if (!src || img.dataset.living) return;
    const host = img.parentElement;
    if (!host) return;
    img.dataset.living = '1';
    const v = document.createElement('video');
    v.className = 'living-video';
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.setAttribute('aria-hidden', 'true');
    v.src = src;
    v.addEventListener('loadedmetadata', () => {
      if (v.duration) v.currentTime = ((performance.now() - t0) / 1000) % v.duration;
      v.play().catch(() => {});
    });
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    host.classList.add('living-host');
    img.after(v);
  };
  const scan = () => root.querySelectorAll<HTMLImageElement>('img.portrait[data-g]').forEach(attach);
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scan();
    });
  }).observe(root, { childList: true, subtree: true });
  scan();
}
