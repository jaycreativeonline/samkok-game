import { CARD_DEFS, GENERALS, MAX_PLAYERS, MIN_PLAYERS, ROLE_NAMES, roleSet, type Role, type SandboxSetup } from '../shared/engine';
import type { LocalClient } from './clients';
import { esc, toast } from './dom';
import { rolePicker } from './rolepick';

/**
 * Test mode (root only): choose every general, your role and your starting hand, then play against
 * bots with a tool box that hands you any card at any time.
 */

const KINGDOM_NAME: Record<string, string> = { shu: 'จ๊ก', wei: 'วุย', wu: 'ง่อ', qun: 'อิสระ' };
const SAVE_KEY = 'samkok.sandbox';

/** Card kinds grouped the way the guide lists them. */
function cardGroups(): [string, string[]][] {
  const keys = Object.keys(CARD_DEFS).filter((k) => !CARD_DEFS[k].hidden && k !== 'secretArmy');
  const by = (f: (k: string) => boolean) => keys.filter(f);
  const kind = (k: string) => CARD_DEFS[k].kind;
  const delayed = ['lightning', 'confine'];
  return [
    ['พื้นฐาน', by((k) => ['strike', 'guard', 'elixir', 'poison'].includes(kind(k)))],
    ['กลยุทธ์', by((k) => !CARD_DEFS[k].slot && !['strike', 'guard', 'elixir', 'poison'].includes(kind(k)) && !delayed.includes(kind(k)))],
    ['กลยุทธ์หน่วงเวลา', by((k) => delayed.includes(kind(k)))],
    ['อาวุธ', by((k) => CARD_DEFS[k].slot === 'weapon')],
    ['เกราะ', by((k) => CARD_DEFS[k].slot === 'armor')],
    ['ม้า', by((k) => CARD_DEFS[k].slot === 'horsePlus' || CARD_DEFS[k].slot === 'horseMinus')],
  ];
}

function generalOptions(selected: string, withRandom: boolean): string {
  const groups = ['shu', 'wei', 'wu', 'qun']
    .map((k) => {
      const list = Object.entries(GENERALS).filter(([, g]) => g.kingdom === k);
      if (!list.length) return '';
      return `<optgroup label="ก๊ก${KINGDOM_NAME[k]}">${list
        .map(([key, g]) => `<option value="${esc(key)}" ${key === selected ? 'selected' : ''}>${esc(g.name)} (พลังชีวิต ${g.hp})</option>`)
        .join('')}</optgroup>`;
    })
    .join('');
  return `${withRandom ? `<option value="" ${selected ? '' : 'selected'}>🎲 สุ่ม</option>` : ''}${groups}`;
}

interface Saved {
  count: number;
  spies: number;
  me: string;
  role: Role | '';
  bots: string[];
  hand: Record<string, number>;
  passive: boolean;
}

function load(): Saved {
  const first = Object.keys(GENERALS)[0];
  const base: Saved = { count: 4, spies: 1, me: first, role: '', bots: [], hand: {}, passive: true };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') };
  } catch {
    return base;
  }
}

/** The set-up page. `start` gets the player count, the set-up and whether bots stay idle. */
export function sandboxScreen(el: HTMLElement, start: (count: number, spies: number, setup: SandboxSetup, passive: boolean) => void, back: () => void) {
  const st = load();
  if (!GENERALS[st.me]) st.me = Object.keys(GENERALS)[0];
  const draw = () => {
    const roles = [...new Set(roleSet(st.count, st.spies))];
    if (st.role && !roles.includes(st.role)) st.role = '';
    const total = Object.values(st.hand).reduce((a, b) => a + b, 0);
    el.innerHTML = `
      <div class="home admin sandbox">
        <div class="admin-head"><button class="btn small ghost" id="back">← กลับ</button><h2>🧪 โหมดทดสอบ</h2></div>
        <p class="muted">เลือกขุนพลและการ์ดเองเพื่อทดสอบสกิล เล่นกับบอทในเครื่องนี้ ไม่บันทึกสถิติ ระหว่างเล่นกดปุ่ม 🧪 มุมจอเพื่อรับการ์ดเพิ่มได้ตลอด</p>
        <section class="sb-sec">
          <h3>ผู้เล่น</h3>
          <div class="sb-row">
            <label class="ink-field">จำนวนผู้เล่น
              <select id="sb-count">${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS)
                .map((n) => `<option ${n === st.count ? 'selected' : ''}>${n}</option>`)
                .join('')}</select>
            </label>
            <label class="ink-field">บทบาทของคุณ
              <select id="sb-role"><option value="">🎲 สุ่ม</option>${roles.map((r) => `<option value="${r}" ${r === st.role ? 'selected' : ''}>${ROLE_NAMES[r]}</option>`).join('')}</select>
            </label>
            <label class="ink-check"><input type="checkbox" id="sb-passive" ${st.passive ? 'checked' : ''}> บอทอยู่เฉย ๆ (ตอบคำถามแต่ไม่เล่นการ์ดในตาตัวเอง)</label>
          </div>
          ${rolePicker(st.count, st.spies)}
          <label class="ink-field sb-me">ขุนพลของคุณ <select id="sb-me">${generalOptions(st.me, false)}</select></label>
          <div class="sb-bots">${Array.from({ length: st.count - 1 }, (_, i) => `
            <label class="ink-field">บอท ${i + 1} <select data-bot="${i}">${generalOptions(st.bots[i] ?? '', true)}</select></label>`).join('')}
          </div>
        </section>
        <section class="sb-sec">
          <h3>การ์ดในมือตอนเริ่ม <small>${total ? `${total} ใบ` : 'ไม่เลือก = สุ่ม 5 ใบตามปกติ'}</small> ${total ? '<button class="btn small ghost" id="sb-clear">ล้าง</button>' : ''}</h3>
          ${cardGroups()
            .map(
              ([title, keys]) => `<div class="sb-group"><b>${title}</b><div class="sb-cards">${keys
                .map((k) => {
                  const n = st.hand[k] ?? 0;
                  return `<span class="sb-card ${n ? 'on' : ''}"><button data-add="${k}" title="${esc(CARD_DEFS[k].text)}">${esc(CARD_DEFS[k].name)}${n ? ` ×${n}` : ''}</button>${n ? `<button class="sb-minus" data-sub="${k}" aria-label="เอาออก 1 ใบ">−</button>` : ''}</span>`;
                })
                .join('')}</div></div>`,
            )
            .join('')}
        </section>
        <button class="ink-btn wide" id="sb-go">เริ่มทดสอบ</button>
      </div>`;
  };
  const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(st));
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement & HTMLInputElement;
    if (t.id === 'sb-count') st.count = Number(t.value);
    else if (t.id === 'sb-role') st.role = t.value as Role | '';
    else if (t.id === 'sb-me') st.me = t.value;
    else if (t.id === 'sb-passive') st.passive = t.checked;
    else if (t.dataset.bot) st.bots[Number(t.dataset.bot)] = t.value;
    save();
    draw();
  });
  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!t) return;
    if (t.id === 'back') return back();
    if (t.dataset.spies) st.spies = Number(t.dataset.spies);
    else if (t.dataset.add) st.hand[t.dataset.add] = (st.hand[t.dataset.add] ?? 0) + 1;
    else if (t.dataset.sub) {
      st.hand[t.dataset.sub] = Math.max(0, (st.hand[t.dataset.sub] ?? 0) - 1);
      if (!st.hand[t.dataset.sub]) delete st.hand[t.dataset.sub];
    } else if (t.id === 'sb-clear') st.hand = {};
    else if (t.id === 'sb-go') {
      const bots = st.bots.slice(0, st.count - 1);
      const chosen = [st.me, ...bots.filter(Boolean)];
      if (new Set(chosen).size !== chosen.length) return toast('เลือกขุนพลซ้ำกันไม่ได้');
      const generals: Record<string, string> = { you: st.me };
      bots.forEach((g, i) => g && (generals[`bot${i + 1}`] = g));
      const hand = Object.entries(st.hand).flatMap(([k, n]) => Array(n).fill(k) as string[]);
      return start(st.count, st.spies, { generals, roles: st.role ? { you: st.role } : undefined, hands: hand.length ? { you: hand } : undefined }, st.passive);
    } else return;
    save();
    draw();
  });
  draw();
}

/** The 🧪 button and tool box over a test game. Returns a function that takes them away. */
export function mountSandboxTools(client: LocalClient): () => void {
  const tools = client.sandbox;
  if (!tools) return () => {};
  const wrap = document.createElement('div');
  wrap.className = 'sb-tools';
  let open = false;
  const draw = () => {
    wrap.innerHTML = `
      <button class="sb-fab" data-t="toggle" title="เครื่องมือทดสอบ" aria-label="เครื่องมือทดสอบ">🧪</button>
      ${
        open
          ? `<div class="sb-panel" role="dialog" aria-label="เครื่องมือทดสอบ">
        <header><b>🧪 เครื่องมือทดสอบ</b><button data-t="toggle" aria-label="ปิด">✕</button></header>
        <div class="sb-actions">
          <button class="btn small" data-t="heal">ฟื้นพลังชีวิตเต็ม</button>
          <label class="ink-check"><input type="checkbox" data-t="passive" ${tools.passive ? 'checked' : ''}> บอทอยู่เฉย ๆ</label>
        </div>
        <p class="muted">แตะการ์ดเพื่อเพิ่มเข้ามือ 1 ใบ</p>
        ${cardGroups()
          .map(([title, keys]) => `<div class="sb-group"><b>${title}</b><div class="sb-cards">${keys.map((k) => `<span class="sb-card"><button data-give="${k}" title="${esc(CARD_DEFS[k].text)}">${esc(CARD_DEFS[k].name)}</button></span>`).join('')}</div></div>`)
          .join('')}
      </div>`
          : ''
      }`;
  };
  wrap.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-t], [data-give]');
    if (!t || t.dataset.t === 'passive') return;
    try {
      if (t.dataset.t === 'toggle') {
        open = !open;
        draw();
      } else if (t.dataset.t === 'heal') tools.heal();
      else if (t.dataset.give) tools.give(t.dataset.give);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err));
    }
  });
  wrap.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset.t === 'passive') tools.passive = t.checked;
  });
  draw();
  document.body.appendChild(wrap);
  return () => wrap.remove();
}
