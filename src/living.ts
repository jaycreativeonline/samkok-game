import { VIDEO_GENERALS } from './portraits';

/**
 * Generals that have an idle clip move inside their frame: every portrait <img> of such a general gets a
 * looping, muted <video> laid over it. The board redraws its whole HTML on every move, so the video
 * elements are kept and moved into the new portraits (in the same task, before the screen paints) instead
 * of starting new ones: the clip keeps playing where it was, with no flash and no restart.
 */
export function startLiving(root: HTMLElement) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now();
  const warmed = new Set<string>();
  /** Every clip element made so far, by source; one that left the page is free to be moved back in. */
  const pool = new Map<string, HTMLVideoElement[]>();
  const fresh = (src: string) => {
    const v = document.createElement('video');
    v.className = 'living-video';
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    // never let a phone take the clip full screen (iOS does that to a video without these)
    for (const a of ['playsinline', 'webkit-playsinline', 'muted', 'disablepictureinpicture', 'disableremoteplayback']) v.setAttribute(a, '');
    v.setAttribute('controlslist', 'nofullscreen nodownload noremoteplayback');
    v.preload = 'auto';
    v.setAttribute('aria-hidden', 'true');
    v.src = src;
    v.addEventListener('loadedmetadata', () => {
      // copies of one general that start later join the same loop position
      if (v.duration) v.currentTime = ((performance.now() - t0) / 1000) % v.duration;
      v.play().catch(() => {});
    });
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    const list = pool.get(src) ?? [];
    list.push(v);
    pool.set(src, list);
    return v;
  };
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
    host.classList.add('living-host');
    const v = (pool.get(src) ?? []).find((x) => !x.isConnected) ?? fresh(src);
    img.after(v);
    if (v.paused && v.readyState > 0) v.play().catch(() => {});
  };
  const scan = () => root.querySelectorAll<HTMLImageElement>('img.portrait[data-g]').forEach(attach);
  // runs right after each redraw, before the browser paints it, so a moved clip never stops
  new MutationObserver(scan).observe(root, { childList: true, subtree: true });
  scan();
}
