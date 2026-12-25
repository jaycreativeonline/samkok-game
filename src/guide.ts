import { CARD_DEFS, DECK_LIST, GENERALS, isDelayedKind, isEquipKind, TWO_SPIES_FROM, type CardKind } from '../shared/engine';
import { skillIcon } from './skillicons';
import { SKILL_TYPE, fitCards, generalCard, zoomCard } from './board';
import { esc } from './dom';
import { roleChips } from './rolepick';

type Tab = 'rules' | 'generals' | 'cards';
const TABS: [Tab, string][] = [
  ['rules', '📜 วิธีเล่น'],
  ['generals', '🛡️ ขุนพล'],
  ['cards', '🃏 การ์ดในกอง'],
];
const KINGDOMS: [string, string][] = [
  ['all', 'ทั้งหมด'],
  ['shu', 'จ๊ก'],
  ['wei', 'วุย'],
  ['wu', 'ง่อ'],
  ['qun', 'อิสระ'],
  ['god', '✨ เทพ'],
];

function rulesHtml(): string {
  return `
    <section class="gd-sec">
      <h3>🎯 เป้าหมาย</h3>
      <p>ทุกคนได้ <b>การ์ดบทบาท</b> ลับ 1 ใบ มีแค่จักรพรรดิที่เปิดให้ทุกคนเห็น</p>
      <div class="gd-roles">
        <div class="gd-role role-ruler"><b>👑 จักรพรรดิ</b><span>กำจัดกบฏและทรยศให้หมด (เล่น 5 คนขึ้นไปได้พลังชีวิตเพิ่ม 1 หน่วย)</span></div>
        <div class="gd-role role-loyal"><b>🛡️ ภักดี</b><span>ปกป้องจักรพรรดิ ชนะไปพร้อมกัน</span></div>
        <div class="gd-role role-rebel"><b>⚔️ กบฏ</b><span>สังหารจักรพรรดิ</span></div>
        <div class="gd-role role-spy"><b>🎭 ทรยศ</b><span>ต้องเป็นคนสุดท้ายที่รอด (จักรพรรดิต้องตายเป็นคนสุดท้าย)</span></div>
      </div>
      <h4>จำนวนบทบาทตามจำนวนผู้เล่น</h4>
      <ul class="gd-rolesets">${[4, 5, 6, 7, 8]
        .map((n) => `<li><b>${n} คน</b><span>${n >= TWO_SPIES_FROM ? `${roleChips(n, 1)}<em>หรือ</em>${roleChips(n, 2)}` : roleChips(n)}</span></li>`)
        .join('')}</ul>
      <p>ตั้งแต่ ${TWO_SPIES_FROM} คนขึ้นไป เลือกได้ว่าจะมีทรยศ 1 หรือ 2 คน ถ้ามีทรยศ 2 คน <b>ต่างคนต่างเล่น</b> ชนะเฉพาะคนที่รอดเป็นคนสุดท้าย</p>
    </section>

    <section class="gd-sec">
      <h3>🏁 เริ่มเกม</h3>
      <ol>
        <li>ทุกคนหยิบการ์ดบทบาทที่คว่ำอยู่คนละ 1 ใบ</li>
        <li>จักรพรรดิเลือกขุนพลก่อน แล้วคนอื่นเลือกตาม</li>
        <li>ทุกคนได้การ์ดในมือ <b>5 ใบ</b> จักรพรรดิเล่นก่อน แล้ววนตามลำดับที่นั่ง</li>
      </ol>
    </section>

    <section class="gd-sec">
      <h3>🔄 ขั้นตอนในเทิร์นของคุณ</h3>
      <div class="gd-steps">
        <div><i>1</i><b>เริ่มเทิร์น</b><span>สกิลที่ทำงานตอนเริ่มเทิร์นจะทำงาน</span></div>
        <div><i>2</i><b>ตัดสิน</b><span>ถ้ามีฟ้าผ่าหรือกักบริเวณวางอยู่ เปิดการ์ดตัดสินทีละใบ</span></div>
        <div><i>3</i><b>จั่ว</b><span>จั่วการ์ด 2 ใบ</span></div>
        <div><i>4</i><b>เล่นการ์ด</b><span>ใช้การ์ดและสกิลได้ตามต้องการ เล่นการ์ดโจมตีได้เทิร์นละ 1 ครั้ง และ<b>การโจมตีคือการกระทำสุดท้าย</b> พอโจมตีแล้วช่วงเล่นการ์ดจบทันที (ยกเว้นมีสกิลหรืออุปกรณ์ให้โจมตีเพิ่ม)</span></div>
        <div><i>5</i><b>ทิ้งการ์ด</b><span>ทิ้งจนการ์ดในมือเหลือไม่เกินพลังชีวิตที่มี</span></div>
        <div><i>6</i><b>จบเทิร์น</b><span>กดปุ่มจบเทิร์นสีแดง แล้วตาเดินไปที่คนถัดไป</span></div>
      </div>
    </section>

    <section class="gd-sec">
      <h3>📏 ระยะโจมตี</h3>
      <ul>
        <li>ระยะพื้นฐานคือ <b>1</b> หมายถึงโจมตีได้แค่คนที่นั่งติดกันทั้งสองข้าง</li>
        <li>อาวุธกำหนดระยะใหม่ ม้าเร็วทำให้ระยะโจมตีของคุณ <b>+1</b> ม้าศึกทำให้คนที่จะโจมตีคุณ ระยะโจมตี <b>−1</b></li>
        <li>ระยะนี้ใช้กับทุกอย่าง ทั้งการโจมตี สกิล และการ์ดกลยุทธ์ที่ต้องเลือกเป้าหมาย</li>
        <li>ระยะต่ำสุดคือ 0 ซึ่งทำอะไรกับใครไม่ได้เลย</li>
      </ul>
    </section>

    <section class="gd-sec">
      <h3>⚔️ โจมตี ตั้งรับ และยับยั้ง</h3>
      <ul>
        <li>ถูกโจมตี: ใช้การ์ด <b>ตั้งรับ</b> เพื่อป้องกัน ไม่งั้นเสียพลังชีวิต 1 หน่วย</li>
        <li>มีคนใช้การ์ดกลยุทธ์: ใครก็ได้ใช้ <b>ยับยั้ง</b> เพื่อยกเลิกผลของมัน และยับยั้งการยับยั้งได้อีกต่อ</li>
        <li>ทุกครั้งที่โดนโจมตีหรือมีกลยุทธ์ หน้าต่างถามจะขึ้นให้ทุกคนที่เกี่ยวข้องเสมอ แม้ไม่มีการ์ดก็ต้องกดข้าม คนอื่นจะได้ไม่รู้ว่าคุณมีการ์ดหรือไม่</li>
        <li>มีเวลาตัดสินใจ <b>10 วินาที</b> หมดเวลาแล้วถือว่าไม่ใช้</li>
      </ul>
    </section>

    <section class="gd-sec">
      <h3>💀 ใกล้ตายและการตาย</h3>
      <ul>
        <li>พลังชีวิตเหลือ 0 หน่วย = <b>กำลังจะตาย</b> ทุกคนใช้ยาวิเศษช่วยได้ หรือคนที่กำลังจะตายใช้ยาพิษ/ยาวิเศษช่วยตัวเอง</li>
        <li>ไม่มีใครช่วย = ตาย และเปิดเผยบทบาท การ์ดทั้งหมดถูกทิ้ง</li>
        <li>สังหารกบฏได้ จั่วการ์ด <b>3 ใบ</b> เป็นรางวัล</li>
        <li>จักรพรรดิสังหารภักดีของตัวเอง ต้องทิ้งการ์ดทั้งหมด</li>
      </ul>
    </section>

    <section class="gd-sec">
      <h3>🛡️ อุปกรณ์</h3>
      <p>มี 3 ช่อง: <b>อาวุธ</b> 1 · <b>เกราะ</b> 1 · <b>ม้า</b> 1 ถ้าสวมของชนิดเดียวกันซ้ำ ของเก่าจะถูกทิ้ง</p>
    </section>

    <section class="gd-sec">
      <h3>🔖 ชนิดของสกิลขุนพล</h3>
      <div class="gd-skilltypes">${Object.entries(SKILL_TYPE)
        .filter(([k]) => !['💗', '🛡️', '🪙'].includes(k))
        .map(([icon, text]) => {
          const [name, ...rest] = text.split(' — ');
          return `<div><span class="gd-ic">${skillIcon(icon)}</span><b>${esc(name)}</b><span>${esc(rest.join(' — '))}</span></div>`;
        })
        .join('')}</div>
    </section>`;
}

function generalsHtml(kingdom: string): string {
  const list = Object.keys(GENERALS).filter((k) => kingdom === 'all' || (kingdom === 'god' ? GENERALS[k].god : GENERALS[k].kingdom === kingdom));
  return `
    <div class="gd-chips">${KINGDOMS.map(([k, n]) => `<button class="gd-chip ${k === kingdom ? 'on' : ''} k-${k}" data-kingdom="${k}">${n}</button>`).join('')}</div>
    <p class="gd-hint">ทั้งหมด ${list.length} คน · แตะการ์ดเพื่อขยายอ่านสกิล</p>
    <div class="gd-generals">${list.map((k) => `<div class="gd-g">${generalCard(k, null)}</div>`).join('')}</div>`;
}

const GROUPS: [string, (k: CardKind) => boolean][] = [
  ['การ์ดพื้นฐาน', (k) => ['strike', 'guard', 'elixir', 'poison'].includes(k)],
  ['การ์ดกลยุทธ์', (k) => !['strike', 'guard', 'elixir', 'poison'].includes(k) && !isDelayedKind(k) && !isEquipKind(k)],
  ['กลยุทธ์หน่วงเวลา', (k) => isDelayedKind(k)],
  ['อุปกรณ์', (k) => isEquipKind(k)],
];

function cardsHtml(): string {
  const total = DECK_LIST.reduce((n, [, c]) => n + c, 0);
  return `
    <p class="gd-hint">กองจั่วมีการ์ดทั้งหมด <b>${total}</b> ใบ ตัวเลข ×N คือจำนวนใบในกอง</p>
    ${GROUPS.map(([title, test]) => {
      const items = DECK_LIST.filter(([d]) => test(CARD_DEFS[d].kind));
      const n = items.reduce((s, [, c]) => s + c, 0);
      return `<section class="gd-sec"><h3>${title} <small>${n} ใบ</small></h3><div class="gd-cards">${items
        .map(([d, c]) => {
          const def = CARD_DEFS[d];
          return `<div class="card gd-card kind-${def.kind}"><span class="c-art" style="background-image:url('${import.meta.env.BASE_URL}art/cards-shadow/${d}.jpg')"></span><span class="gd-count">×${c}</span><span class="c-name">${esc(def.name)}</span><span class="c-text">${esc(def.text)}</span></div>`;
        })
        .join('')}</div></section>`;
    }).join('')}`;
}

/** Full-screen how-to-play guide with three tabs. */
export function openGuide(start: Tab = 'rules') {
  document.querySelector('.guide')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'guide';
  let tab = start;
  let kingdom = 'all';
  const draw = () => {
    const body = tab === 'rules' ? rulesHtml() : tab === 'generals' ? generalsHtml(kingdom) : cardsHtml();
    wrap.innerHTML = `
      <div class="gd-box" role="dialog" aria-label="คู่มือการเล่น">
        <header class="gd-head">
          <h2>📖 คู่มือการเล่น</h2>
          <button class="gd-close" aria-label="ปิด">✕</button>
        </header>
        <nav class="gd-tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" class="gd-tab ${k === tab ? 'on' : ''}" aria-selected="${k === tab}" data-tab="${k}">${n}</button>`).join('')}</nav>
        <div class="gd-body">${body}</div>
      </div>`;
    if (tab === 'generals') fitCards(wrap);
  };
  wrap.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el === wrap || el.closest('.gd-close')) return wrap.remove();
    const t = el.closest<HTMLElement>('[data-tab]');
    if (t) {
      tab = t.dataset.tab as Tab;
      draw();
      wrap.querySelector('.gd-body')!.scrollTop = 0;
      return;
    }
    const k = el.closest<HTMLElement>('[data-kingdom]');
    if (k) {
      kingdom = k.dataset.kingdom!;
      draw();
      return;
    }
    const card = el.closest<HTMLElement>('.gcard');
    if (card) zoomCard(card);
  });
  document.addEventListener('keydown', function esc(e) {
    if (e.key !== 'Escape') return;
    if (document.querySelector('.gzoom')) return;
    wrap.remove();
    document.removeEventListener('keydown', esc);
  });
  document.body.appendChild(wrap);
  draw();
}
