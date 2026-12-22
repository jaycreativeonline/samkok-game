/**
 * Skill-type badges: small round seals drawn in SVG, in place of the emoji markers
 * (🔵 🟢 🟡 🔴 🟣 ⭐ 👑 💗 🛡️ 🪙 ⚖️) that the general data uses.
 */
const W = '#fff6e2';

type Badge = { bg: string; glyph: (bg: string) => string };

const BADGES: Record<string, Badge> = {
  // auto: always on — two arrows chasing round
  '🔵': {
    bg: '#2d5b8a',
    glyph: () =>
      `<path d="M6.9 11.2A5.2 5.2 0 0 1 15.6 8" fill="none" stroke="${W}" stroke-width="1.7" stroke-linecap="round"/><path d="M17.6 6.3 17.4 10.3 13.6 9Z" fill="${W}"/>` +
      `<path d="M17.1 12.8A5.2 5.2 0 0 1 8.4 16" fill="none" stroke="${W}" stroke-width="1.7" stroke-linecap="round"/><path d="M6.4 17.7 6.6 13.7 10.4 15Z" fill="${W}"/>`,
  },
  // active: press to use
  '🟢': { bg: '#2e7552', glyph: () => `<path d="M9.6 7.4 17.2 12 9.6 16.6Z" fill="${W}" stroke="${W}" stroke-width="1" stroke-linejoin="round"/>` },
  '💗': { bg: '#a8456a', glyph: () => `<path d="M9.6 7.4 17.2 12 9.6 16.6Z" fill="${W}" stroke="${W}" stroke-width="1" stroke-linejoin="round"/>` },
  // convert: one card for another
  '🟡': {
    bg: '#a57a17',
    glyph: () =>
      `<path d="M6.6 9.6H14.6M17.4 14.4H9.4" stroke="${W}" stroke-width="1.7" stroke-linecap="round"/><path d="M14.2 7 17.8 9.6 14.2 12.2Z M9.8 11.8 6.2 14.4 9.8 17Z" fill="${W}"/>`,
  },
  // react: strikes back when something happens
  '🔴': { bg: '#a3302a', glyph: () => `<path d="M13.4 4.6 7.4 13.2H11.3L10.3 19.4 16.6 10.5H12.6Z" fill="${W}" stroke="${W}" stroke-width=".6" stroke-linejoin="round"/>` },
  // judgment: yin and yang
  '🟣': {
    bg: '#663c8c',
    glyph: (bg) =>
      `<circle cx="12" cy="12" r="6.2" fill="${W}"/><path d="M12 5.8a6.2 6.2 0 0 1 0 12.4a3.1 3.1 0 0 1 0-6.2a3.1 3.1 0 0 0 0-6.2Z" fill="${bg}"/><circle cx="12" cy="8.9" r="1.05" fill="${bg}"/><circle cx="12" cy="15.1" r="1.05" fill="${W}"/>`,
  },
  // special
  '⭐': { bg: '#b8641c', glyph: () => `<polygon points="12.00,5.80 13.65,10.13 18.28,10.36 14.66,13.27 15.88,17.74 12.00,15.20 8.12,17.74 9.34,13.27 5.72,10.36 10.35,10.13" fill="#ffe08a" stroke="${W}" stroke-width=".7" stroke-linejoin="round"/>` },
  // ruler: crown
  '👑': {
    bg: '#7d1717',
    glyph: () =>
      `<path d="M6.3 15.6 5.8 8.8 9.4 11.6 12 6.6 14.6 11.6 18.2 8.8 17.7 15.6Z" fill="#f2cd66" stroke="#fff1c4" stroke-width=".6" stroke-linejoin="round"/><rect x="6.3" y="16.4" width="11.4" height="1.9" rx=".5" fill="#f2cd66"/><circle cx="12" cy="13" r="1" fill="#7d1717"/>`,
  },
  // react when dying: shield
  '🛡️': {
    bg: '#4f5a66',
    glyph: (bg) =>
      `<path d="M12 5.4 17.6 7.4V11.4C17.6 15 15.2 17.5 12 18.6 8.8 17.5 6.4 15 6.4 11.4V7.4Z" fill="${W}"/><path d="M12 8.6V15.4M9 11.6H15" stroke="${bg}" stroke-width="1.6" stroke-linecap="round"/>`,
  },
  // double-edged: a balance scale
  '⚖️': {
    bg: '#5a4a6e',
    glyph: () =>
      `<path d="M12 6V17.4M8.6 18.2H15.4M6.4 8.4H17.6" stroke="${W}" stroke-width="1.5" stroke-linecap="round"/>` +
      `<path d="M6.4 8.4 4.6 12.6H8.2Z M17.6 8.4 15.8 12.6H19.4Z" fill="none" stroke="${W}" stroke-width="1.1" stroke-linejoin="round"/>` +
      `<path d="M4.6 12.6A1.8 1.4 0 0 0 8.2 12.6Z M15.8 12.6A1.8 1.4 0 0 0 19.4 12.6Z" fill="${W}"/>`,
  },
  // drawback: a warning triangle
  '⚠️': {
    bg: '#8a3d1c',
    glyph: (bg) => `<path d="M12 5.6 18.6 17.6H5.4Z" fill="#ffd36b" stroke="${W}" stroke-width=".7" stroke-linejoin="round"/><path d="M12 9.6V13.6" stroke="${bg}" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="15.6" r="1" fill="${bg}"/>`,
  },
  // gold: an old square-holed coin
  '🪙': {
    bg: '#85631a',
    glyph: (bg) =>
      `<circle cx="12" cy="12" r="6.2" fill="#f2cd66"/><circle cx="12" cy="12" r="5" fill="none" stroke="${bg}" stroke-width=".6"/><rect x="10.2" y="10.2" width="3.6" height="3.6" fill="${bg}"/>`,
  },
};

/** The badge for a skill marker, or the marker itself if it has none. */
export function skillIcon(icon: string, cls = ''): string {
  const b = BADGES[icon];
  if (!b) return icon;
  return `<svg class="sk-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">` +
    `<circle cx="12" cy="12" r="11.2" fill="${b.bg}" stroke="#d9b45c" stroke-width="1.3"/>` +
    `<circle cx="12" cy="12" r="9.1" fill="none" stroke="rgba(255,240,205,.38)" stroke-width=".6"/>` +
    `<path d="M4.6 9.2A8 8 0 0 1 16.4 4.8" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1.6" stroke-linecap="round"/>` +
    b.glyph(b.bg) +
    `</svg>`;
}
