import {
  CARD_DEFS,
  GENERALS,
  ROLE_NAMES,
  SUIT_SYMBOL,
  WINNER_TEXT,
  attackRange,
  cannotPlayReason,
  distance,
  isRed,
  kindOf,
  validTargets,
  type Card,
  type PlayerView,
  type PublicPlayer,
} from '../shared/engine';
import type { GameClient } from './clients';
import { esc, toast } from './dom';
import { portraitHtml } from './portraits';

const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const KINGDOM_CLASS: Record<string, string> = { shu: 'k-shu', wei: 'k-wei', wu: 'k-wu', qun: 'k-qun' };
const PROMPT_NAME: Record<string, string> = { guard: 'ตั้งรับ', strike: 'โจมตี', elixir: 'ยาวิเศษ' };

export function mountBoard(root: HTMLElement, client: GameClient, onLeave: () => void) {
  let view: PlayerView | null = null;
  let selected: number | null = null;
  let discardSel = new Set<number>();
  let busy = false;
  // Online moves are confirmed before the new state arrives; ignore clicks until it does.
  let waitSeq: number | null = null;
  let lastPromptKey = '';

  const send = async (action: Parameters<GameClient['send']>[0]) => {
    if (busy || (waitSeq !== null && view?.seq === waitSeq)) return;
    busy = true;
    const before = view?.seq ?? null;
    try {
      await client.send(action);
      if (view && view.seq === before) waitSeq = before;
      selected = null;
      discardSel = new Set();
    } catch (e) {
      toast(errorText(e));
    } finally {
      busy = false;
      render();
    }
  };

  client.subscribe((v) => {
    view = v;
    if (waitSeq !== null && v.seq !== waitSeq) waitSeq = null;
    const key = `${v.seq}:${v.prompt?.player}:${v.prompt?.kind}`;
    if (key !== lastPromptKey) {
      lastPromptKey = key;
      selected = null;
      discardSel = new Set();
    }
    render();
  });

  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || !view) return;
    if (waitSeq !== null && view.seq === waitSeq && el.dataset.act !== 'leave') return;
    const act = el.dataset.act!;
    const v = view;
    const me = v.players.find((p) => p.id === v.you)!;
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !v.prompt && v.players[v.current]?.id === v.you && v.phase === 'play';

    if (act === 'leave') {
      if (v.phase === 'over' || confirm('ออกจากเกม?')) {
        client.close();
        onLeave();
      }
      return;
    }
    if (act === 'card') {
      const id = Number(el.dataset.id);
      const card = v.hand.find((c) => c.id === id)!;
      if (myPrompt) {
        if (myPrompt.kind === 'discard') {
          if (discardSel.has(id)) discardSel.delete(id);
          else if (discardSel.size < (myPrompt.count ?? 0)) discardSel.add(id);
          render();
        } else if (kindOf(card) === myPrompt.kind || (kindOf(card) === 'poison' && myPrompt.kind === 'elixir' && myPrompt.about === v.you)) {
          send({ type: 'respond', cardIds: [id] });
        } else {
          toast(`ต้องใช้การ์ด${PROMPT_NAME[myPrompt.kind]}`);
        }
        return;
      }
      if (!myTurn) return toast('ยังไม่ถึงตาของคุณ');
      const reason = cannotPlayReason(me, card);
      if (reason) return toast(reason);
      if (CARD_DEFS[card.def].needsTarget) {
        if (validTargets(v.players, v.you, card).length === 0) return toast('ไม่มีเป้าหมายที่เลือกได้');
        selected = selected === id ? null : id;
        render();
      } else {
        send({ type: 'play', cardId: id });
      }
      return;
    }
    if (act === 'target' && selected !== null) {
      send({ type: 'play', cardId: selected, target: el.dataset.id! });
      return;
    }
    if (act === 'pick') {
      send({ type: 'pick', general: el.dataset.general! });
      return;
    }
    if (act === 'pass') send({ type: 'respond', cardIds: [] });
    if (act === 'discard') send({ type: 'respond', cardIds: [...discardSel] });
    if (act === 'end') send({ type: 'endPlay' });
    if (act === 'cancel') {
      selected = null;
      render();
    }
  });

  function render() {
    if (!view) {
      root.innerHTML = `<div class="center-msg">กำลังโหลด…</div>`;
      return;
    }
    const v = view;
    if (v.phase === 'pick') {
      root.innerHTML = pickScreen(v);
      return;
    }
    const me = v.players.find((p) => p.id === v.you)!;
    const n = v.players.length;
    const others = Array.from({ length: n - 1 }, (_, i) => v.players[(me.seat + 1 + i) % n]);
    const selCard = selected !== null ? v.hand.find((c) => c.id === selected) : undefined;
    const targets = selCard ? validTargets(v.players, v.you, selCard) : [];
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !v.prompt && v.players[v.current]?.id === v.you && v.phase === 'play';

    root.innerHTML = `
      <header class="topbar">
        <div><b>เทิร์น ${v.turn}</b> · กองจั่ว ${v.deckCount} ใบ ${v.discardTop ? `· ทิ้งล่าสุด ${cardMini(v.discardTop)}` : ''}</div>
        <div class="role-badge role-${v.myRole}">บทบาทของคุณ: ${ROLE_NAMES[v.myRole]}</div>
        <button class="btn small ghost" data-act="leave">ออก</button>
      </header>
      <section class="opponents">
        ${others.map((p) => playerPanel(v, p, me, targets.includes(p.id))).join('')}
      </section>
      <section class="middle">
        <div class="status">${statusHtml(v, myPrompt, myTurn, selCard, discardSel.size)}</div>
        <ol class="log">${v.log
          .slice(-14)
          .reverse()
          .map((l) => `<li>${esc(l)}</li>`)
          .join('')}</ol>
      </section>
      <section class="mine">
        ${playerPanel(v, me, me, false)}
        <div class="hand">
          ${v.hand.length === 0 ? '<div class="empty">ไม่มีการ์ดในมือ</div>' : ''}
          ${v.hand.map((c) => handCard(c, me, myPrompt?.kind ?? null, myTurn, c.id === selected, discardSel.has(c.id), myPrompt?.about === v.you)).join('')}
        </div>
      </section>
      ${v.phase === 'over' ? overlay(v) : ''}
    `;
  }

  render();
}

const KINGDOM_NAME: Record<string, string> = { shu: 'จ๊ก', wei: 'วุย', wu: 'ง่อ', qun: 'อิสระ' };

function pickScreen(v: PlayerView): string {
  const picker = v.prompt ? v.players.find((p) => p.id === v.prompt!.player) : undefined;
  const myTurn = v.prompt?.player === v.you;
  const rulerBonus = v.myRole === 'ruler' && v.players.length >= 5;
  return `
    <header class="topbar">
      <div><b>เลือกขุนพล</b></div>
      <div class="role-badge role-${v.myRole}">บทบาทของคุณ: ${ROLE_NAMES[v.myRole]}</div>
      <button class="btn small ghost" data-act="leave">ออก</button>
    </header>
    <div class="pick">
      <div class="status">${
        myTurn
          ? `<b class="alert">${esc(v.prompt!.reason)}</b>`
          : `รอ <b>${esc(picker?.name ?? '')}</b> เลือกขุนพล…`
      }</div>
      ${
        myTurn
          ? `<div class="pick-options">${v.pickOptions
              .map((key) => {
                const g = GENERALS[key];
                return `<button class="pick-card ${KINGDOM_CLASS[g.kingdom]}" data-act="pick" data-general="${esc(key)}">
                  ${portraitHtml(key)}
                  <div class="pick-info">
                    <div class="pick-name">${esc(g.name)} <small>${KINGDOM_NAME[g.kingdom]}</small></div>
                    <div>${'●'.repeat(g.hp)}${rulerBonus ? '<span class="bonus">●</span>' : ''} <small>${g.hp + (rulerBonus ? 1 : 0)} พลัง</small></div>
                    <div><span class="g-skill">${esc(g.skillName)}</span>: ${esc(g.skillText)}</div>
                  </div>
                </button>`;
              })
              .join('')}</div>`
          : ''
      }
      <ol class="pick-order">${v.players
        .map((p, i) => {
          const done = i < v.current;
          const now = i === v.current;
          const g = p.general ? GENERALS[p.general] : null;
          return `<li class="${now ? 'now' : ''}">
            <span>${esc(p.name)}${p.isBot ? ' 🤖' : ''}${p.id === v.you ? ' (คุณ)' : ''}</span>
            ${p.role ? `<span class="role-chip role-${p.role}">${ROLE_NAMES[p.role]}</span>` : ''}
            <span class="pick-state">${g ? esc(g.name) : done ? '✓ เลือกแล้ว' : now ? 'กำลังเลือก…' : 'รอ'}</span>
          </li>`;
        })
        .join('')}</ol>
    </div>`;
}

function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as Error).message);
  return 'เกิดข้อผิดพลาด';
}

function cardMini(c: Card) {
  return `<span class="mini ${isRed(c) ? 'red' : ''}">${esc(CARD_DEFS[c.def].name)} ${SUIT_SYMBOL[c.suit]}${RANK[c.rank]}</span>`;
}

function hearts(p: PublicPlayer) {
  let s = '';
  for (let i = 0; i < p.maxHp; i++) s += `<span class="${i < p.hp ? 'hp' : 'hp lost'}">●</span>`;
  return s;
}

function playerPanel(v: PlayerView, p: PublicPlayer, me: PublicPlayer, targetable: boolean) {
  const g = GENERALS[p.general];
  const isCurrent = v.players[v.current]?.id === p.id && v.phase !== 'over';
  const isPrompted = v.prompt?.player === p.id;
  const dist = p.id !== me.id && p.alive && me.alive ? distance(v.players, me.id, p.id) : null;
  const inRange = dist !== null && dist <= attackRange(me);
  const role = p.id === me.id ? v.myRole : p.role;
  const equip = Object.values(p.equip).filter(Boolean) as Card[];
  return `
    <div class="player ${KINGDOM_CLASS[g.kingdom]} ${p.alive ? '' : 'dead'} ${isCurrent ? 'current' : ''} ${isPrompted ? 'prompted' : ''} ${targetable ? 'targetable' : ''}"
      ${targetable ? `data-act="target" data-id="${esc(p.id)}"` : ''}>
      <div class="p-portrait" title="${esc(g.name)} — ${esc(g.skillName)}: ${esc(g.skillText)}">${portraitHtml(p.general)}</div>
      <div class="p-body">
      <div class="p-head">
        <span class="p-name">${esc(p.name)}${p.isBot ? ' 🤖' : ''}</span>
        ${role ? `<span class="role-chip role-${role}">${ROLE_NAMES[role]}</span>` : ''}
      </div>
      <div class="p-general" title="${esc(g.skillName)}: ${esc(g.skillText)}">${esc(g.name)} <small>· ${esc(g.skillName)}</small></div>
      <div class="p-hp">${hearts(p)}</div>
      <div class="p-meta">
        <span title="การ์ดในมือ">🂠 ${p.handCount}</span>
        ${dist !== null ? `<span class="${inRange ? 'in-range' : ''}" title="ระยะห่างจากคุณ">↔ ${dist}</span>` : ''}
        ${isCurrent ? '<span class="tag">กำลังเล่น</span>' : ''}
        ${p.poisoned ? '<span class="tag poison" title="การโจมตีครั้งถัดไป +1 ดาเมจ">🧪 ยาพิษ</span>' : ''}
        ${isPrompted ? '<span class="tag warn">รอตอบสนอง</span>' : ''}
      </div>
      <div class="p-equip">${equip.map((c) => `<span class="eq" title="${esc(CARD_DEFS[c.def].text)}">${esc(CARD_DEFS[c.def].name)}</span>`).join('')}</div>
      </div>
      ${p.alive ? '' : '<div class="dead-mark">สิ้นชีพ</div>'}
    </div>`;
}

function handCard(c: Card, me: PublicPlayer, promptKind: string | null, myTurn: boolean, selected: boolean, discarding: boolean, selfDying: boolean) {
  const def = CARD_DEFS[c.def];
  let usable = false;
  if (promptKind === 'discard') usable = true;
  else if (promptKind) usable = def.kind === promptKind || (selfDying && promptKind === 'elixir' && def.kind === 'poison');
  else if (myTurn) usable = !cannotPlayReason(me, c);
  return `
    <button class="card ${isRed(c) ? 'red' : ''} kind-${def.kind} ${usable ? 'usable' : 'dim'} ${selected ? 'selected' : ''} ${discarding ? 'discarding' : ''}"
      data-act="card" data-id="${c.id}" title="${esc(def.text)}">
      <span class="c-corner">${SUIT_SYMBOL[c.suit]}${RANK[c.rank]}</span>
      <span class="c-name">${esc(def.name)}</span>
      <span class="c-text">${esc(def.text)}</span>
    </button>`;
}

function statusHtml(v: PlayerView, myPrompt: PlayerView['prompt'], myTurn: boolean, selCard: Card | undefined, discardCount: number) {
  if (v.phase === 'over') return `<b>${WINNER_TEXT[v.winner!]}</b>`;
  if (myPrompt) {
    if (myPrompt.kind === 'discard') {
      const need = myPrompt.count ?? 0;
      return `<b>${esc(myPrompt.reason)}</b> เลือกแล้ว ${discardCount}/${need}
        <button class="btn" data-act="discard" ${discardCount === need ? '' : 'disabled'}>ทิ้งการ์ด</button>`;
    }
    return `<b class="alert">${esc(myPrompt.reason)}</b> แตะการ์ด${PROMPT_NAME[myPrompt.kind]}ในมือ หรือ
      <button class="btn ghost" data-act="pass">ไม่ใช้</button>`;
  }
  if (v.prompt) {
    const p = v.players.find((x) => x.id === v.prompt!.player)!;
    return `รอ <b>${esc(p.name)}</b> ตัดสินใจ…`;
  }
  if (myTurn) {
    if (selCard) {
      return `เลือกเป้าหมายสำหรับ <b>${esc(CARD_DEFS[selCard.def].name)}</b> (กรอบสีทอง)
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    return `<b>ตาของคุณ</b> แตะการ์ดเพื่อเล่น <button class="btn" data-act="end">จบเทิร์น</button>`;
  }
  const cur = v.players[v.current];
  return `ตาของ <b>${esc(cur.name)}</b>…`;
}

function overlay(v: PlayerView) {
  const won =
    (v.winner === 'ruler' && (v.myRole === 'ruler' || v.myRole === 'loyal')) ||
    (v.winner === 'rebel' && v.myRole === 'rebel') ||
    (v.winner === 'spy' && v.myRole === 'spy');
  return `
    <div class="overlay">
      <div class="dialog">
        <h2>${won ? '🎉 คุณชนะ!' : 'คุณแพ้'}</h2>
        <p>${WINNER_TEXT[v.winner!]}</p>
        <ul class="final">${v.players
          .map((p) => `<li><span class="final-portrait">${portraitHtml(p.general)}</span>${esc(p.name)} — ${esc(GENERALS[p.general].name)} — <b>${p.role ? ROLE_NAMES[p.role] : ''}</b></li>`)
          .join('')}</ul>
        <button class="btn" data-act="leave">กลับหน้าแรก</button>
      </div>
    </div>`;
}
