/**
 * The sound settings window: sound on or off, overall volume, and a volume for each group of sounds,
 * each with a button to hear it. Opened from the menu and from the 🔊 button in a game.
 */
import { GROUPS, resetSoundLevels, setSoundLevel, setSoundOn, sfx, soundSettings, testGroup, type SoundGroup } from './sound';

const pct = (v: number) => `${Math.round(v * 100)}%`;

function rowHtml(key: 'master' | SoundGroup, name: string, hint: string, value: number, off: boolean) {
  return `
    <div class="snd-row ${key === 'master' ? 'master' : ''}">
      <div class="snd-label"><b>${name}</b>${hint ? `<small>${hint}</small>` : ''}</div>
      <div class="snd-ctl">
        <input type="range" min="0" max="100" step="5" value="${Math.round(value * 100)}" data-level="${key}" ${off ? 'disabled' : ''} aria-label="ความดัง ${name}" style="--v:${Math.round(value * 100)}%">
        <span class="snd-val" data-val="${key}">${pct(value)}</span>
        ${key === 'master' ? '<span class="snd-test-gap"></span>' : `<button class="snd-test" data-test="${key}" ${off ? 'disabled' : ''} title="ลองฟัง" aria-label="ลองฟังเสียง${name}">▶</button>`}
      </div>
    </div>`;
}

/** Opens the window; `onClose` runs when it closes (the board redraws its 🔊 button). */
export function openSoundSettings(onClose?: () => void) {
  document.querySelector('.snd-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'snd-wrap';
  const draw = () => {
    const s = soundSettings();
    const off = !s.on;
    wrap.innerHTML = `
      <div class="snd-box" role="dialog" aria-label="ตั้งค่าเสียง">
        <header class="snd-head">
          <h2>ตั้งค่าเสียง</h2>
          <button class="gd-close snd-close" aria-label="ปิด">✕</button>
        </header>
        <label class="snd-switch">
          <span>เปิดเสียงเอฟเฟต</span>
          <input type="checkbox" data-on ${s.on ? 'checked' : ''}><i></i>
        </label>
        ${rowHtml('master', 'ความดังรวม', '', s.master, off)}
        <div class="snd-groups">${GROUPS.map((g) => rowHtml(g.key, g.name, g.hint, s[g.key], off)).join('')}</div>
        <footer class="snd-foot">
          <button class="ink-btn line snd-reset" data-reset ${off ? 'disabled' : ''}>คืนค่าเริ่มต้น</button>
          <button class="ink-btn snd-done">เสร็จ</button>
        </footer>
      </div>`;
  };
  const close = () => {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  wrap.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el === wrap || el.closest('.snd-close, .snd-done')) return close();
    const t = el.closest<HTMLElement>('[data-test]');
    if (t) return testGroup(t.dataset.test as SoundGroup);
    if (el.closest('[data-reset]')) {
      resetSoundLevels();
      draw();
      sfx('click', true);
    }
  });
  wrap.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const key = el.dataset.level as 'master' | SoundGroup | undefined;
    if (!key) return;
    const v = Number(el.value) / 100;
    setSoundLevel(key, v);
    el.style.setProperty('--v', `${el.value}%`);
    wrap.querySelector(`[data-val="${key}"]`)!.textContent = pct(v);
  });
  wrap.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.matches('[data-on]')) {
      setSoundOn(el.checked);
      draw();
      if (el.checked) sfx('click', true);
      return;
    }
    // let the player hear the level they let go on
    const key = el.dataset.level as 'master' | SoundGroup | undefined;
    if (key) testGroup(key === 'master' ? 'battle' : key);
  });
  document.addEventListener('keydown', onKey);
  draw();
  document.body.appendChild(wrap);
}
