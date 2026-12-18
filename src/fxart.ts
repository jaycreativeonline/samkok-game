/**
 * Small painted shapes for the battle effects, drawn as SVG so they look the same on every device and stay
 * sharp at any size: an ink hand, a straight sword, a round shield, a sealing sigil, a chain, a lightning bolt.
 */

let n = 0;
const uid = (p: string) => `${p}${++n}`;

/**
 * The raider's hand: red with black war markings and a dark outline, fingers up.
 * `open` has the fingers spread, ready to grab; `grip` is a closed fist holding on.
 */
export function raidHandSvg(pose: 'open' | 'grip'): string {
  const red = '#c4252b';
  const ink = '#150707';
  if (pose === 'open') {
    const fingers = 'M30,80 L13,58 M41,62 L37,18 M52,60 L52,10 M63,62 L67,17 M73,68 L82,32';
    const palm = 'M30,70 Q28,104 44,112 L62,112 Q78,104 76,70 Z';
    return `<svg viewBox="0 0 100 125" aria-hidden="true">
      <g stroke-linecap="round" stroke-linejoin="round">
        <path d="${fingers}" stroke="${ink}" stroke-width="18" fill="none"/>
        <path d="${palm}" stroke="${ink}" stroke-width="5" fill="${ink}"/>
        <rect x="39" y="104" width="28" height="22" fill="${ink}"/>
        <path d="${fingers}" stroke="${red}" stroke-width="12.5" fill="none"/>
        <path d="${palm}" fill="${red}"/>
        <rect x="42" y="104" width="22" height="22" fill="${red}"/>
        <path d="M17,62 L22,58 M38,40 L44,38 M49,30 L55,30 M61,38 L68,37 M75,48 L81,47" stroke="${ink}" stroke-width="3.6" fill="none"/>
        <path d="M38,24 L42,26 M50,16 L55,17 M63,24 L68,24" stroke="${ink}" stroke-width="2.8" fill="none"/>
        <path d="M42,78 Q53,70 63,79 Q58,92 48,90 Q42,86 47,82 Q53,80 55,85" stroke="${ink}" stroke-width="3.8" fill="none"/>
        <path d="M36,96 Q41,101 36,106 M70,96 Q65,101 70,106" stroke="${ink}" stroke-width="3.4" fill="none"/>
        <path d="M45,116 L61,116 M45,121 L61,121" stroke="${ink}" stroke-width="2.8" fill="none"/>
      </g>
    </svg>`;
  }
  const palm = 'M24,62 Q22,106 44,114 L62,114 Q82,106 80,62 Z';
  const knuckles = [27, 40, 53, 66].map((x) => `<rect x="${x}" y="46" width="13" height="26" rx="6.5"/>`).join('');
  return `<svg viewBox="0 0 100 125" aria-hidden="true">
    <g stroke-linecap="round" stroke-linejoin="round">
      <g fill="${ink}" stroke="${ink}" stroke-width="5">${knuckles}<path d="${palm}"/><rect x="39" y="106" width="28" height="20"/></g>
      <g fill="${red}">${knuckles}<path d="${palm}"/><rect x="42" y="106" width="22" height="20"/></g>
      <path d="M33,50 L33,66 M46,50 L46,66 M59,50 L59,66 M72,50 L72,66" stroke="${ink}" stroke-width="1.6" opacity=".55" fill="none"/>
      <path d="M22,84 Q34,72 52,78 Q60,81 62,88" stroke="${ink}" stroke-width="13" fill="none"/>
      <path d="M22,84 Q34,72 52,78 Q60,81 62,88" stroke="${red}" stroke-width="8.5" fill="none"/>
      <path d="M30,54 L36,52 M43,52 L49,51 M56,52 L62,52 M69,54 L75,53" stroke="${ink}" stroke-width="3.4" fill="none"/>
      <path d="M44,94 Q54,88 63,96 Q58,106 50,104" stroke="${ink}" stroke-width="3.8" fill="none"/>
      <path d="M45,117 L61,117 M45,122 L61,122" stroke="${ink}" stroke-width="2.8" fill="none"/>
    </g>
  </svg>`;
}

const HAND_RED = '#c4252b';
const HAND_RED2 = '#a51c22';
const HAND_INK = '#150707';

const HAND_PALM = '#de4a50';

/**
 * A red hand seen from the side, reaching to the right ready to shake, thumb up. Both players hold out the
 * same hand, so one is seen from the back and the other from the palm: `back` shows knuckles and markings,
 * `palm` shows the lighter palm and finger pads with creases and the thumb's fleshy base.
 */
export function shakeHandSvg(side: 'back' | 'palm' = 'back'): string {
  const R = HAND_RED;
  const K = HAND_INK;
  if (side === 'back') {
    return `<svg viewBox="0 0 120 90" aria-hidden="true">
      <g stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        <rect x="2" y="30" width="30" height="40" rx="4" fill="${K}"/>
        <path d="M28,30 Q50,24 70,28 L70,72 Q50,76 28,70 Z" fill="${R}"/>
        <rect x="62" y="34" width="44" height="10" rx="5" fill="${R}"/>
        <rect x="64" y="44" width="46" height="10" rx="5" fill="${R}"/>
        <rect x="62" y="54" width="42" height="10" rx="5" fill="${R}"/>
        <rect x="58" y="64" width="34" height="9" rx="4.5" fill="${R}"/>
        <path d="M44,30 Q58,8 78,12 Q84,16 78,22 Q66,22 60,32" fill="${R}"/>
      </g>
      <g stroke="${K}" stroke-width="2.4" fill="none" stroke-linecap="round">
        <path d="M38,44 Q48,38 56,46 Q50,56 42,52"/>
        <path d="M90,37 l3,5 M94,47 l3,5 M88,57 l3,5"/>
        <path d="M12,38 L22,38 M12,50 L22,50 M12,62 L22,62" stroke="${R}"/>
      </g>
    </svg>`;
  }
  const P = HAND_PALM;
  return `<svg viewBox="0 0 120 90" aria-hidden="true">
    <g stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <rect x="2" y="30" width="30" height="40" rx="4" fill="${K}"/>
      <rect x="58" y="64" width="34" height="9" rx="4.5" fill="${P}"/>
      <rect x="62" y="54" width="42" height="10" rx="5" fill="${P}"/>
      <rect x="64" y="44" width="46" height="10" rx="5" fill="${P}"/>
      <rect x="62" y="34" width="44" height="10" rx="5" fill="${P}"/>
      <path d="M28,30 Q50,24 70,30 L72,72 Q50,78 28,70 Z" fill="${P}"/>
      <path d="M30,32 Q40,22 56,26 Q64,34 60,44 Q48,50 36,44 Z" fill="${P}"/>
      <path d="M46,30 Q58,8 78,12 Q84,16 78,22 Q68,24 62,36" fill="${P}"/>
    </g>
    <g stroke="${K}" stroke-width="2" fill="none" stroke-linecap="round">
      <path d="M38,46 Q50,52 66,48"/>
      <path d="M34,58 Q50,62 68,58"/>
      <path d="M44,46 Q40,58 46,70"/>
      <path d="M80,36 l0,6 M94,36 l0,6 M82,46 l0,6 M96,46 l0,6 M80,56 l0,6 M92,56 l0,6 M76,65 l0,6"/>
      <path d="M68,16 l3,5"/>
      <path d="M12,38 L22,38 M12,50 L22,50 M12,62 L22,62" stroke="${R}"/>
    </g>
  </svg>`;
}

/**
 * Two red hands gripped in a handshake, seen from the side. The near hand (from the left) shows its back;
 * its fingers lie across the far hand's palm and curl down round its edge, and its thumb lies over the top.
 * The far hand (from the right, darker) wraps round from behind: its thumb shows above the near hand and
 * its fingertips curl round the bottom edge into view near the near hand's wrist.
 */
export function handshakeSvg(): string {
  const R = '#cc2a30';
  const R2 = HAND_RED2;
  const K = HAND_INK;
  const o = (d: string, f: string) => `<path d="${d}" fill="${f}" stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
  const finger = (d: string, f: string, w = 12) =>
    `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w + 5}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 240 140" aria-hidden="true">
    ${o('M240,44 L240,104 L178,104 L172,50 Z', K)}
    ${o('M176,48 Q146,38 112,44 L108,96 Q144,108 178,102 Z', HAND_PALM)}
    <path d="M170,62 Q160,70 166,84 M172,92 Q160,96 150,92" fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round"/>
    ${finger('M150,48 Q122,30 92,40', HAND_PALM, 13)}
    ${o('M0,46 L0,106 L60,106 L64,52 Z', K)}
    ${o('M60,50 Q94,38 130,48 Q138,72 130,98 Q94,110 58,104 Z', R)}
    ${finger('M96,50 Q124,34 156,42', R, 13)}
    ${finger('M124,56 Q154,52 162,70', R)}
    ${finger('M128,68 Q158,66 164,84', R)}
    ${finger('M128,80 Q156,80 160,96', R)}
    ${finger('M124,92 Q148,94 150,106', R, 11)}
    ${finger('M80,112 Q72,104 78,96', R2, 10)}
    ${finger('M92,114 Q84,106 90,98', R2, 10)}
    ${finger('M104,114 Q96,106 102,98', R2, 10)}
    ${finger('M115,111 Q109,104 114,98', R2, 9)}
    <g fill="none" stroke="${K}" stroke-width="2.6" stroke-linecap="round">
      <path d="M74,66 Q88,58 100,68 Q94,82 82,78"/>
      <path d="M14,64 L50,64 M14,78 L50,78 M14,92 L50,92" stroke="${R}"/>
      <path d="M190,62 L228,62 M190,76 L228,76 M190,90 L228,90" stroke="${R2}"/>
      <path d="M140,54 l3,4 M144,66 l3,4 M144,78 l3,4"/>
    </g>
  </svg>`;
}

/**
 * A slender white jian (straight double-edged sword), point up, with a small gold guard and a red tassel
 * hanging from the pommel. The tassel (class `jian-tassel`) is its own group so it can swing.
 */
export function jianSvg(): string {
  const g = uid('jian');
  return `<svg viewBox="0 0 20 200" class="fx-jian-svg" aria-hidden="true" overflow="visible">
    <defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#d9e2ec"/><stop offset=".45" stop-color="#ffffff"/><stop offset=".55" stop-color="#eef3f8"/><stop offset="1" stop-color="#b9c4cf"/></linearGradient></defs>
    <path d="M10,0 L12.6,9 L12.6,138 L7.4,138 L7.4,9 Z" fill="url(#${g})" stroke="#9aa6b2" stroke-width=".5"/>
    <path d="M10,5 L10,136" stroke="#c8d2dc" stroke-width=".6"/>
    <path d="M3,140 Q10,135 17,140 Q10,144 3,140 Z" fill="#d6ad4b" stroke="#7a5a1c" stroke-width=".6"/>
    <rect x="8" y="143" width="4" height="34" rx="1.6" fill="#5a1a14"/>
    <path d="M8,147 L12,150 M8,153 L12,156 M8,159 L12,162 M8,165 L12,168 M8,171 L12,174" stroke="#a8322a" stroke-width=".9"/>
    <circle cx="10" cy="180" r="2.8" fill="#d6ad4b" stroke="#7a5a1c" stroke-width=".5"/>
    <g class="jian-tassel">
      <path d="M10,182 Q10.6,190 10,196" stroke="#b81d24" stroke-width="1.2" fill="none"/>
      <circle cx="10" cy="197" r="1.9" fill="#d6ad4b"/>
      <path d="M10,198 Q7,210 5.5,224 M10,198 Q9,211 8.6,226 M10,198 Q11,211 11.6,226 M10,198 Q13,210 14.6,223" stroke="#d3262c" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    </g>
  </svg>`;
}

/** A round bronze shield with a gold rim and studs. */
export function shieldSvg(): string {
  const g = uid('sh');
  const studs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return `<circle cx="${50 + Math.cos(a) * 33}" cy="${50 + Math.sin(a) * 33}" r="2.6" fill="#f3d585"/>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" class="fx-shield-svg" aria-hidden="true">
    <defs><radialGradient id="${g}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#b07a3a"/><stop offset=".6" stop-color="#6e4220"/><stop offset="1" stop-color="#3b2212"/></radialGradient></defs>
    <circle cx="50" cy="50" r="45" fill="url(#${g})" stroke="#e2bb5e" stroke-width="5"/>
    <circle cx="50" cy="50" r="26" fill="none" stroke="#c99b3c" stroke-width="2.5"/>
    ${studs}
    <circle cx="50" cy="50" r="11" fill="#e2bb5e" stroke="#7a5a1c" stroke-width="2"/>
    <circle cx="46" cy="46" r="3.5" fill="rgba(255,255,255,.6)"/>
  </svg>`;
}

/** A gold sealing sigil: two rings, eight trigram bars and a character in the middle. */
export function sigilSvg(char = '禁'): string {
  const bars = Array.from({ length: 8 }, (_, i) => {
    const deg = i * 45;
    return `<g transform="rotate(${deg} 50 50)"><rect x="41" y="7" width="18" height="3" rx="1"/><rect x="41" y="12" width="${i % 2 ? 7.5 : 18}" height="3" rx="1"/>${i % 2 ? '<rect x="51.5" y="12" width="7.5" height="3" rx="1"/>' : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" class="fx-sigil-svg" aria-hidden="true">
    <g class="ring" fill="#f0cf72">${bars}</g>
    <circle cx="50" cy="50" r="36" fill="rgba(40,20,6,.55)" stroke="#f0cf72" stroke-width="2.5"/>
    <circle cx="50" cy="50" r="30" fill="none" stroke="#f0cf72" stroke-width="1" stroke-dasharray="3 3"/>
    <text x="50" y="51" text-anchor="middle" dominant-baseline="central" font-size="34" font-weight="900" fill="#ffe7a3"
      font-family="'Noto Serif TC','Noto Serif CJK TC','Noto Serif CJK SC','Songti TC',serif">${char}</text>
  </svg>`;
}

/** A length of gold chain, links alternating face-on and edge-on. */
export function chainSvg(links = 12): string {
  const parts: string[] = [];
  for (let i = 0; i < links; i++) {
    const x = 10 + i * 15;
    parts.push(
      i % 2
        ? `<rect x="${x - 9}" y="8" width="18" height="4" rx="2" fill="#d9b25a" stroke="#6b4e18" stroke-width="1"/>`
        : `<ellipse cx="${x}" cy="10" rx="10" ry="6.5" fill="none" stroke="#6b4e18" stroke-width="4.6"/><ellipse cx="${x}" cy="10" rx="10" ry="6.5" fill="none" stroke="#e6c06a" stroke-width="2.6"/>`,
    );
  }
  return `<svg viewBox="0 0 ${links * 15 + 6} 20" class="fx-chain-svg" preserveAspectRatio="none" aria-hidden="true">${parts.join('')}</svg>`;
}

/** A jagged lightning bolt, as a small inline icon. */
export function boltSvg(cls = 'fx-bolt-ic'): string {
  return `<svg viewBox="0 0 60 120" class="${cls}" aria-hidden="true"><polygon points="36,0 8,62 28,62 16,120 54,46 32,46 46,0" fill="#ffe36b" stroke="#a87a10" stroke-width="3" stroke-linejoin="round"/></svg>`;
}

/** A bandit battle axe, head up: a broad bearded iron blade with a bright bevelled edge on a wrapped haft. */
export function axeSvg(): string {
  const steel = uid('ax');
  const wood = uid('wd');
  return `<svg viewBox="0 0 90 170" class="fx-axe-svg" aria-hidden="true">
    <defs>
      <linearGradient id="${steel}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5d6670"/><stop offset=".45" stop-color="#8c96a1"/><stop offset=".8" stop-color="#3d444c"/><stop offset="1" stop-color="#2a2f35"/></linearGradient>
      <linearGradient id="${wood}" x1="0" x2="1"><stop offset="0" stop-color="#4a2c16"/><stop offset=".45" stop-color="#8a5a32"/><stop offset="1" stop-color="#3a2210"/></linearGradient>
    </defs>
    <rect x="39" y="10" width="11" height="156" rx="4" fill="url(#${wood})" stroke="#24140a" stroke-width="1.5"/>
    <path d="M40,36 L49,36 M40,40 L49,40" stroke="#24140a" stroke-width="1" opacity=".6"/>
    <g fill="#3b2a1c" stroke="#160c05" stroke-width=".8">
      <rect x="37.5" y="112" width="14" height="5" rx="1.5"/><rect x="37.5" y="120" width="14" height="5" rx="1.5"/>
      <rect x="37.5" y="128" width="14" height="5" rx="1.5"/><rect x="37.5" y="136" width="14" height="5" rx="1.5"/>
    </g>
    <path d="M38,114 Q22,120 18,138 Q26,128 38,124 Z" fill="#b3261c"/><path d="M38,118 Q26,130 26,150 Q32,134 38,128 Z" fill="#d63a2a"/>
    <path d="M49,14 Q86,14 86,54 Q86,92 50,96 L50,78 Q64,74 66,58 Q68,34 49,32 Z" fill="url(#${steel})" stroke="#1d2126" stroke-width="2" stroke-linejoin="round"/>
    <path d="M78,22 Q89,54 78,88" stroke="#e8eef4" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M74,26 Q83,54 74,84" stroke="#b9c3cd" stroke-width="2" fill="none" opacity=".8"/>
    <path d="M84,40 l-3,2 M85,64 l-3,1" stroke="#1d2126" stroke-width="1.6"/>
    <path d="M40,20 Q18,24 14,44 Q12,62 40,66 Z" fill="#59626c" stroke="#1d2126" stroke-width="1.8"/>
    <path d="M17,32 Q14,46 20,58" stroke="#c9d2db" stroke-width="1.6" fill="none" opacity=".7"/>
    <rect x="36" y="16" width="17" height="54" rx="3" fill="#3f474f" stroke="#1d2126" stroke-width="1.5"/>
    <g fill="#e0b860" stroke="#5b4210" stroke-width=".8"><circle cx="44.5" cy="26" r="2.6"/><circle cx="44.5" cy="43" r="2.6"/><circle cx="44.5" cy="60" r="2.6"/></g>
  </svg>`;
}

/** A heavy single-edged broadsword (dao), point up, with a curved blade, a round guard and a red tassel. */
export function daoSvg(): string {
  const steel = uid('dao');
  return `<svg viewBox="0 0 44 170" class="fx-dao-svg" aria-hidden="true">
    <defs><linearGradient id="${steel}" x1="0" x2="1"><stop offset="0" stop-color="#f2f6fa"/><stop offset=".18" stop-color="#c6cfd8"/><stop offset=".6" stop-color="#8b95a0"/><stop offset="1" stop-color="#5a636d"/></linearGradient></defs>
    <path d="M16,112 L16,26 Q16,6 30,2 Q34,22 33,48 Q32,82 28,112 Z" fill="url(#${steel})" stroke="#2f353c" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M18,108 L18,28 Q18,12 28,6" stroke="#fff" stroke-width="1.6" fill="none" opacity=".9"/>
    <path d="M22,104 L22,40" stroke="#6d7782" stroke-width="1.2" opacity=".7"/>
    <path d="M31,40 l-2,2 M30,70 l-2,1" stroke="#2f353c" stroke-width="1.4"/>
    <ellipse cx="22" cy="115" rx="15" ry="5" fill="#a87b2c" stroke="#4d3610" stroke-width="1.5"/>
    <ellipse cx="22" cy="114" rx="10" ry="2.4" fill="#e3bd62"/>
    <rect x="17" y="119" width="10" height="34" rx="3" fill="#2e1d12" stroke="#120a05" stroke-width="1"/>
    <path d="M17,123 L27,128 M17,129 L27,134 M17,135 L27,140 M17,141 L27,146 M17,147 L27,152" stroke="#9c6b30" stroke-width="1.6"/>
    <circle cx="22" cy="156" r="4.5" fill="#d4a845" stroke="#5b4210" stroke-width="1"/>
    <path d="M22,160 Q17,166 13,170 M22,160 Q22,166 21,170 M22,160 Q27,166 30,169" stroke="#c4271c" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  </svg>`;
}

/** A short throwing spear, point up: a leaf-shaped head over a tuft of red. */
export function spearSvg(): string {
  const steel = uid('sp');
  return `<svg viewBox="0 0 30 180" class="fx-spear-svg" aria-hidden="true">
    <defs><linearGradient id="${steel}" x1="0" x2="1"><stop offset="0" stop-color="#7e8893"/><stop offset=".5" stop-color="#f1f5f9"/><stop offset=".55" stop-color="#aeb8c2"/><stop offset="1" stop-color="#6a737d"/></linearGradient></defs>
    <rect x="13" y="40" width="4.5" height="138" rx="2" fill="#7a5230" stroke="#3a2414" stroke-width="1"/>
    <path d="M15,0 Q25,16 22,34 L15,42 L8,34 Q5,16 15,0 Z" fill="url(#${steel})" stroke="#353b42" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M15,4 L15,38" stroke="#fff" stroke-width=".9" opacity=".8"/>
    <rect x="11.5" y="40" width="7.5" height="7" rx="1.5" fill="#a87b2c" stroke="#4d3610" stroke-width=".8"/>
    <path d="M15,47 Q6,56 4,66 M15,47 Q10,58 10,70 M15,47 Q15,58 15,71 M15,47 Q20,58 20,70 M15,47 Q24,56 26,66" stroke="#c4271c" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  </svg>`;
}

/** Cracks splitting out from the point where a blade bit in. */
export function crackSvg(): string {
  return `<svg viewBox="0 0 80 80" class="fx-crack-svg" aria-hidden="true"><g stroke="rgba(20,12,8,.85)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M40,40 L52,30 L58,32 L70,18"/><path d="M40,40 L30,28 L32,20 L22,10"/><path d="M40,40 L28,48 L18,46 L8,56"/><path d="M40,40 L48,54 L46,64 L56,74"/><path d="M52,30 L60,40"/>
  </g></svg>`;
}
