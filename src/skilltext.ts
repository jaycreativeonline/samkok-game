import { esc } from './dom';

/** A skill's text in one line, for tooltips. */
export const skillPlain = (text: string) =>
  text
    .split('\n')
    .map((l) => l.replace(/^# /, '').replace(/^\[([^\]]+)\] /, '$1 = '))
    .join(' · ')
    .replace(/: · /g, ': ');

/** A skill's text as HTML: a plain sentence, or a list with one line for each separate use. */
export function skillLines(text: string): string {
  const lines = text.split('\n');
  if (lines.length === 1) return esc(text);
  let n = 0;
  return lines
    .map((l, i) => {
      if (l.startsWith('# ')) {
        n = 0;
        return `<div class="skl-head">${esc(l.slice(2))}</div>`;
      }
      if (l.endsWith(':') || (i === 0 && lines[1].startsWith('# '))) return `<div class="skl-lead">${esc(l)}</div>`;
      const m = l.match(/^\[([^\]]+)\] (.*)$/);
      const tag = m ? m[1] : `${++n}.`;
      const suit = tag === '♥' || tag === '♦' || tag === 'แดง' ? ' red' : '';
      return `<div class="skl"><b class="${m ? 'skl-tag' : 'skl-n'}${suit}">${esc(tag)}</b><span>${esc(m ? m[2] : l)}</span></div>`;
    })
    .join('');
}
