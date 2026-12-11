import {
  CARD_DEFS,
  GENERALS,
  ROLE_NAMES,
  SUIT_SYMBOL,
  WINNER_TEXT,
  activeSkills,
  answersPrompt,
  attackRange,
  cannotPlayReason,
  distance,
  isRed,
  matchFilter,
  skillTargets,
  validTargets,
  type Card,
  type CardFilter,
  type CardZone,
  type PlayerView,
  type PublicPlayer,
  type SkillSpec,
} from '../shared/engine';
import type { GameClient } from './clients';
import { esc, toast } from './dom';
import { portraitHtml } from './portraits';
import { SPEED_LABEL, getSpeed, paced, setSpeed, type Speed } from './speed';

const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const KINGDOM_CLASS: Record<string, string> = { shu: 'k-shu', wei: 'k-wei', wu: 'k-wu', qun: 'k-qun' };
const PROMPT_NAME: Record<string, string> = { guard: 'ตั้งรับ', strike: 'โจมตี', elixir: 'ยาวิเศษ', nullify: 'ยับยั้ง' };

/** A multi-card selection in progress: a discard / cards prompt, Zhang Fei's alternative guard, or an active skill's cost. */
interface Selection {
  count: number;
  pool: Card[];
  /** Show the pool in a tray (cards not in the hand row: equipment, plans-only, revealed or listed cards). */
  tray: boolean;
  optional: boolean;
  label: string;
}

const equipOf = (p: PublicPlayer) => Object.values(p.equip).filter(Boolean) as Card[];

function poolFor(v: PlayerView, me: PublicPlayer, zone: CardZone | undefined, list?: Card[]): Card[] {
  switch (zone) {
    case 'usable':
      return [...v.hand, ...v.plans];
    case 'equipAll':
      return [...v.hand, ...v.plans, ...equipOf(me)];
    case 'equipped':
      return equipOf(me);
    case 'plans':
      return v.plans;
    case 'reveal':
      return v.reveal;
    case 'list':
      return list ?? [];
    default:
      return v.hand;
  }
}

const filtered = (cards: Card[], f: CardFilter | undefined) => (f ? cards.filter((c) => matchFilter(c, f)) : cards);

export function mountBoard(root: HTMLElement, client: GameClient, onLeave: () => void) {
  let view: PlayerView | null = null;
  let selected: number | null = null;
  let discardSel = new Set<number>();
  let skill: SkillSpec | null = null;
  let altMode = false;
  /** Player whose general card is open in the info window. */
  let infoFor: string | null = null;
  const reset = () => {
    selected = null;
    discardSel = new Set();
    skill = null;
    altMode = false;
  };

  const selection = (): Selection | null => {
    if (!view) return null;
    const v = view;
    const me = v.players.find((p) => p.id === v.you)!;
    const pr = v.prompt?.player === v.you ? v.prompt : null;
    if (pr && (pr.kind === 'discard' || pr.kind === 'cards')) {
      const zone = pr.zone ?? 'hand';
      return {
        count: pr.count ?? 0,
        pool: filtered(poolFor(v, me, zone, pr.list), pr.filter),
        tray: zone !== 'hand' && zone !== 'usable',
        optional: !!pr.optional,
        label: pr.kind === 'discard' ? 'ทิ้งการ์ด' : 'ยืนยัน',
      };
    }
    if (pr && altMode && pr.alt) {
      return { count: pr.alt.count, pool: [...v.hand, ...v.plans], tray: false, optional: false, label: 'ใช้แทนตั้งรับ' };
    }
    if (!pr && skill) {
      return {
        count: skill.count,
        pool: filtered(poolFor(v, me, skill.zone), skill.filter),
        tray: skill.zone === 'equipAll',
        optional: false,
        label: 'ใช้สกิล',
      };
    }
    return null;
  };
  let busy = false;
  // Online moves are confirmed before the new state arrives; ignore clicks until it does.
  let waitSeq: number | null = null;
  let lastPromptKey = '';
  // Action log played back one line at a time, so a burst of bot moves can be followed.
  let shown: string[] | null = null;
  const queue: string[] = [];
  let pump: ReturnType<typeof setTimeout> | null = null;
  let fresh = 0; // how many of the newest shown lines to highlight

  const newLines = (prev: string[], next: string[]): string[] => {
    if (prev.length === 0) return next;
    // find where the old log ends inside the new one (the log keeps only its last lines)
    for (let k = Math.min(prev.length, next.length); k > 0; k--) {
      let ok = true;
      for (let i = 0; i < k && ok; i++) ok = prev[prev.length - k + i] === next[i];
      if (ok) return next.slice(k);
    }
    return next;
  };
  const showNext = () => {
    pump = null;
    if (!shown || queue.length === 0) return;
    // fall behind too far and we catch up a few lines at a time
    const take = queue.length > 12 ? queue.length - 8 : 1;
    shown.push(...queue.splice(0, take));
    if (shown.length > 60) shown.splice(0, shown.length - 60);
    fresh = take;
    renderLog();
    if (queue.length) pump = setTimeout(showNext, paced(900));
  };
  const renderLog = () => {
    const el = root.querySelector('.log');
    if (!el || !shown) return;
    el.innerHTML = shown
      .slice(-14)
      .reverse()
      .map((l, i) => `<li class="${i < fresh ? 'fresh' : ''}">${esc(l)}</li>`)
      .join('');
  };
  let seenLog: string[] = [];

  const send = async (action: Parameters<GameClient['send']>[0]) => {
    if (busy || (waitSeq !== null && view?.seq === waitSeq)) return;
    busy = true;
    const before = view?.seq ?? null;
    try {
      await client.send(action);
      if (view && view.seq === before) waitSeq = before;
      reset();
    } catch (e) {
      toast(errorText(e));
    } finally {
      busy = false;
      render();
    }
  };

  client.subscribe((v) => {
    view = v;
    if (shown === null) shown = [...v.log];
    else {
      const add = newLines(seenLog, v.log);
      queue.push(...add);
      if (add.length && !pump) showNext();
    }
    seenLog = v.log;
    if (waitSeq !== null && v.seq !== waitSeq) waitSeq = null;
    const key = `${v.seq}:${v.prompt?.player}:${v.prompt?.kind}`;
    if (key !== lastPromptKey) {
      lastPromptKey = key;
      reset();
    }
    render();
  });

  root.addEventListener('change', (ev) => {
    const el = ev.target as HTMLSelectElement;
    if (el.matches('[data-speed]')) setSpeed(el.value as Speed);
  });

  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || !view) return;
    const act = el.dataset.act!;
    if (act === 'info') {
      infoFor = el.dataset.id!;
      render();
      return;
    }
    if (act === 'closeInfo') {
      infoFor = null;
      render();
      return;
    }
    if (act === 'noop') return;
    if (waitSeq !== null && view.seq === waitSeq && act !== 'leave') return;
    const v = view;
    const me = v.players.find((p) => p.id === v.you)!;
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !v.prompt && v.players[v.current]?.id === v.you && v.phase === 'play';

    if (act === 'leave') {
      if (v.phase === 'over' || confirm('ออกจากเกม?')) {
        if (pump) clearTimeout(pump);
        client.close();
        onLeave();
      }
      return;
    }
    const sel = selection();
    const toggle = (id: number) => {
      if (!sel) return;
      if (discardSel.has(id)) discardSel.delete(id);
      else if (!sel.pool.some((c) => c.id === id)) return toast('เลือกการ์ดใบนี้ไม่ได้');
      else if (discardSel.size < sel.count) discardSel.add(id);
      render();
    };
    const finishSkill = () => {
      if (!skill) return;
      const targets = skillTargets(v.players, v.you, skill);
      if (skill.target && targets.length === 0) return toast('ไม่มีเป้าหมายที่เลือกได้');
      if (!skill.target) send({ type: 'skill', key: skill.key as never, cardIds: [...discardSel] });
      else render();
    };

    if (act === 'card' || act === 'sel') {
      const id = Number(el.dataset.id);
      if (sel && (act === 'sel' || !sel.tray)) return toggle(id);
      const card = [...v.hand, ...v.plans].find((c) => c.id === id);
      if (!card) return;
      if (myPrompt) {
        if (myPrompt.kind === 'choose') return toast('เลือกจากปุ่มด้านบน');
        if (answersPrompt(me, myPrompt.kind, card, myPrompt.about)) send({ type: 'respond', cardIds: [id] });
        else toast(`ต้องใช้การ์ด${PROMPT_NAME[myPrompt.kind] ?? ''}`);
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
    if (act === 'target') {
      const target = el.dataset.id!;
      if (skill && discardSel.size === skill.count) send({ type: 'skill', key: skill.key as never, cardIds: [...discardSel], target });
      else if (selected !== null) send({ type: 'play', cardId: selected, target });
      return;
    }
    if (act === 'skill') {
      const spec = activeSkills(me).find((s) => s.key === el.dataset.key);
      if (!spec) return;
      reset();
      skill = spec;
      if (spec.count === 0) return finishSkill();
      render();
      return;
    }
    if (act === 'confirm' && sel) {
      if (discardSel.size !== sel.count) return;
      if (skill) return finishSkill();
      send({ type: 'respond', cardIds: [...discardSel] });
      return;
    }
    if (act === 'alt') {
      altMode = !altMode;
      discardSel = new Set();
      render();
      return;
    }
    if (act === 'choose') {
      send({ type: 'choose', id: el.dataset.id! });
      return;
    }
    if (act === 'pick') {
      send({ type: 'pick', general: el.dataset.general! });
      return;
    }
    if (act === 'pass') send({ type: 'respond', cardIds: [] });
    if (act === 'end') send({ type: 'endPlay' });
    if (act === 'cancel') {
      reset();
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
    const selCard = selected !== null ? [...v.hand, ...v.plans].find((c) => c.id === selected) : undefined;
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !v.prompt && v.players[v.current]?.id === v.you && v.phase === 'play';
    const sel = selection();
    const skillReady = !!skill && !!skill.target && discardSel.size === skill.count;
    const targets = selCard ? validTargets(v.players, v.you, selCard) : skillReady ? skillTargets(v.players, v.you, skill!) : [];
    const usableFor = (c: Card): boolean => {
      if (sel && !sel.tray) return sel.pool.some((x) => x.id === c.id);
      if (sel) return false;
      if (myPrompt) return myPrompt.kind !== 'choose' && answersPrompt(me, myPrompt.kind, c, myPrompt.about);
      return myTurn && !cannotPlayReason(me, c);
    };

    root.innerHTML = `
      <header class="topbar">
        <div><b>เทิร์น ${v.turn}</b> · กองจั่ว ${v.deckCount} ใบ ${v.discardTop ? `· ทิ้งล่าสุด ${cardMini(v.discardTop)}` : ''}</div>
        <div class="role-badge role-${v.myRole}">บทบาทของคุณ: ${ROLE_NAMES[v.myRole]}</div>
        <div class="top-right">
          <label class="speed">ความเร็ว <select data-speed>${(Object.keys(SPEED_LABEL) as Speed[])
            .map((k) => `<option value="${k}" ${k === getSpeed() ? 'selected' : ''}>${SPEED_LABEL[k]}</option>`)
            .join('')}</select></label>
          <button class="btn small ghost" data-act="leave">ออก</button>
        </div>
      </header>
      <section class="opponents">
        ${others.map((p) => playerPanel(v, p, me, targets.includes(p.id))).join('')}
      </section>
      <section class="middle">
        <div class="status">${statusHtml(v, me, myPrompt, myTurn, selCard, sel, skill, altMode, discardSel.size, skillReady)}</div>
        ${
          sel?.tray
            ? `<div class="tray">${sel.pool.length === 0 ? '<div class="empty">ไม่มีการ์ดให้เลือก</div>' : ''}${sel.pool
                .map((c) => handCard(c, true, false, discardSel.has(c.id), 'sel'))
                .join('')}</div>`
            : ''
        }
        <ol class="log"></ol>
      </section>
      <section class="mine">
        ${playerPanel(v, me, me, false)}
        <div class="hand">
          ${v.hand.length + v.plans.length === 0 ? '<div class="empty">ไม่มีการ์ดในมือ</div>' : ''}
          ${v.hand.map((c) => handCard(c, usableFor(c), c.id === selected, !sel?.tray && discardSel.has(c.id), 'card')).join('')}
          ${v.plans.map((c) => handCard(c, usableFor(c), c.id === selected, !sel?.tray && discardSel.has(c.id), 'card', true)).join('')}
        </div>
      </section>
      ${v.phase === 'over' ? overlay(v) : ''}
      ${infoFor ? generalInfo(v, infoFor) : ''}
    `;
    renderLog();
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
                    ${skillsHtml(key, v.myRole)}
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
      <div class="p-portrait" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`} title="แตะเพื่อดูสกิล">${portraitHtml(p.general)}</div>
      <div class="p-body">
      <div class="p-head">
        <span class="p-name">${esc(p.name)}${p.isBot ? ' 🤖' : ''}</span>
        ${role ? `<span class="role-chip role-${role}">${ROLE_NAMES[role]}</span>` : ''}
      </div>
      <div class="p-general" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`} title="แตะเพื่อดูสกิล">${esc(g.name)} <small>ⓘ</small></div>
      <div class="p-skills" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`}>${g.skills
        .map((s) => `<span class="sk ${s.type === 'ruler' && role !== 'ruler' ? 'off' : ''}" title="${esc(s.icon)} ${esc(s.name)}: ${esc(s.text)}">${esc(s.icon)} ${esc(s.name)}</span>`)
        .join('')}</div>
      <div class="p-hp">${hearts(p)}</div>
      <div class="p-meta">
        <span title="การ์ดในมือ">🂠 ${p.handCount}</span>
        ${dist !== null ? `<span class="${inRange ? 'in-range' : ''}" title="ระยะห่างจากคุณ">↔ ${dist}</span>` : ''}
        ${isCurrent ? '<span class="tag">กำลังเล่น</span>' : ''}
        ${p.poisoned ? '<span class="tag poison" title="การโจมตีครั้งถัดไป +1 ดาเมจ">🧪 ยาพิษ</span>' : ''}
        ${p.planCount ? `<span class="tag" title="การ์ดแผน (คว่ำไว้)">📜 ${p.planCount}</span>` : ''}
        ${p.gold ? `<span class="tag" title="ทองคำ">💰 ${p.gold}</span>` : ''}
        ${p.delayed.map((c) => `<span class="tag warn" title="${esc(CARD_DEFS[c.def].text)}">${esc(CARD_DEFS[c.def].name)}</span>`).join('')}
        ${isPrompted ? '<span class="tag warn">รอตอบสนอง</span>' : ''}
      </div>
      <div class="p-equip">${equip.map((c) => `<span class="eq" title="${esc(CARD_DEFS[c.def].text)}">${esc(CARD_DEFS[c.def].name)}</span>`).join('')}</div>
      </div>
      ${p.alive ? '' : '<div class="dead-mark">สิ้นชีพ</div>'}
    </div>`;
}

function handCard(c: Card, usable: boolean, selected: boolean, picked: boolean, act: 'card' | 'sel', plan = false) {
  const def = CARD_DEFS[c.def];
  return `
    <button class="card ${isRed(c) ? 'red' : ''} kind-${def.kind} ${usable ? 'usable' : 'dim'} ${selected ? 'selected' : ''} ${picked ? 'discarding' : ''} ${plan ? 'plan' : ''}"
      data-act="${act}" data-id="${c.id}" title="${esc(def.text)}">
      <span class="c-corner">${SUIT_SYMBOL[c.suit]}${RANK[c.rank]}</span>
      <span class="c-name">${esc(def.name)}</span>
      <span class="c-text">${plan ? '📜 การ์ดแผน · ' : ''}${esc(def.text)}</span>
    </button>`;
}

const SKILL_TYPE: Record<string, string> = {
  '🔵': 'อัตโนมัติ — ทำงานเองตลอดเวลา',
  '🟢': 'กดใช้ — กดปุ่มสกิลในเทิร์นของคุณ',
  '🟡': 'แปลง — ใช้การ์ดใบหนึ่งแทนการ์ดอีกชนิด',
  '🔴': 'ตอบโต้ — ทำงานเมื่อเกิดเหตุการณ์',
  '🟣': 'ตัดสิน — เกี่ยวกับการเปิดการ์ดตัดสิน',
  '⭐': 'สกิลพิเศษ — ทำงานเมื่อเงื่อนไขครบ',
  '👑': 'เจ้าผู้ครอง — ใช้ได้เฉพาะเมื่อเป็นเจ้าผู้ครอง',
  '💗': 'กดใช้ — กดปุ่มสกิลในเทิร์นของคุณ',
  '🛡️': 'ตอบโต้ — ทำงานเมื่อกำลังจะตาย',
  '🪙': 'อัตโนมัติ — ทองคำ (❌ มีข้อเสียด้วย)',
};
const RANK_NAME: Record<string, string> = { commander: 'แม่ทัพ', leader: 'ผู้นำ' };

function generalInfo(v: PlayerView, playerId: string): string {
  const p = v.players.find((x) => x.id === playerId);
  if (!p) return '';
  const g = GENERALS[p.general];
  const role = p.id === v.you ? v.myRole : p.role;
  const equip = equipOf(p);
  return `
    <div class="overlay" data-act="closeInfo">
      <div class="g-info ${KINGDOM_CLASS[g.kingdom]}" data-act="noop">
        <button class="g-info-close" data-act="closeInfo" aria-label="ปิด">✕</button>
        <div class="g-info-left">
          <div class="g-info-portrait">${portraitHtml(p.general)}</div>
          <div class="g-info-name">${esc(g.name)}</div>
          <div class="g-info-sub">ก๊ก${KINGDOM_NAME[g.kingdom]}${g.rank ? ` · ${RANK_NAME[g.rank]}` : ''} · ${g.gender === 'f' ? 'หญิง' : 'ชาย'}</div>
          <div class="p-hp">${hearts(p)} <small>${p.hp}/${p.maxHp}</small></div>
          <div class="g-info-sub">${esc(p.name)}${role ? ` · ${ROLE_NAMES[role]}` : ''}</div>
          ${equip.length ? `<div class="p-equip">${equip.map((c) => `<span class="eq">${esc(CARD_DEFS[c.def].name)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="g-info-right">
          <h3>สกิล</h3>
          ${g.skills
            .map(
              (s) => `<div class="g-info-skill ${s.type === 'ruler' && role !== 'ruler' ? 'sk-off' : ''}">
                <div class="g-info-skill-head">${esc(s.icon)} <b>${esc(s.name)}</b></div>
                <div class="g-info-skill-type">${esc(SKILL_TYPE[s.icon] ?? '')}</div>
                <div>${esc(s.text)}</div>
              </div>`,
            )
            .join('')}
          ${
            g.rank === 'leader'
              ? '<p class="g-info-note">⭐ ของผู้นำมีผลเฉพาะเมื่อมีขุนพลก๊กเดียวกันคนอื่นยังมีชีวิตอยู่</p>'
              : ''
          }
        </div>
      </div>
    </div>`;
}

function skillsHtml(general: string, role: string | null): string {
  return GENERALS[general].skills
    .map(
      (s) =>
        `<div class="${s.type === 'ruler' && role !== 'ruler' ? 'sk-off' : ''}">${esc(s.icon)} <span class="g-skill">${esc(s.name)}</span>: ${esc(s.text)}</div>`,
    )
    .join('');
}

function statusHtml(
  v: PlayerView,
  me: PublicPlayer,
  myPrompt: PlayerView['prompt'],
  myTurn: boolean,
  selCard: Card | undefined,
  sel: Selection | null,
  skill: SkillSpec | null,
  altMode: boolean,
  picked: number,
  skillReady: boolean,
) {
  if (v.phase === 'over') return `<b>${WINNER_TEXT[v.winner!]}</b>`;
  if (myPrompt) {
    if (myPrompt.kind === 'choose') {
      return `<b class="alert">${esc(myPrompt.reason)}</b>
        <div class="choices">${(myPrompt.options ?? [])
          .map((o) => `<button class="btn" data-act="choose" data-id="${esc(o.id)}">${esc(o.label)}</button>`)
          .join('')}</div>`;
    }
    if (sel) {
      return `<b class="alert">${esc(altMode && myPrompt.alt ? myPrompt.alt.label : myPrompt.reason)}</b> เลือกแล้ว ${picked}/${sel.count}
        <button class="btn" data-act="confirm" ${picked === sel.count ? '' : 'disabled'}>${sel.label}</button>
        ${sel.optional ? '<button class="btn ghost" data-act="pass">ไม่เลือก</button>' : ''}
        ${altMode ? '<button class="btn ghost" data-act="alt">กลับ</button>' : ''}`;
    }
    return `<b class="alert">${esc(myPrompt.reason)}</b> แตะการ์ด${PROMPT_NAME[myPrompt.kind] ?? ''}ในมือ
      ${myPrompt.alt ? `<button class="btn ghost" data-act="alt">${esc(myPrompt.alt.label)}</button>` : ''}
      หรือ <button class="btn ghost" data-act="pass">ไม่ใช้</button>`;
  }
  if (v.prompt) {
    const p = v.players.find((x) => x.id === v.prompt!.player)!;
    return `รอ <b>${esc(p.name)}</b> ตัดสินใจ…`;
  }
  if (myTurn) {
    if (skill) {
      if (skillReady) return `<b>${esc(skill.label)}</b> — เลือกเป้าหมาย (กรอบสีทอง) <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
      return `<b>${esc(skill.label)}</b> — เลือกการ์ด ${picked}/${skill.count}
        <button class="btn" data-act="confirm" ${sel && picked === sel.count ? '' : 'disabled'}>${skill.target ? 'ต่อไป' : 'ใช้สกิล'}</button>
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    if (selCard) {
      return `เลือกเป้าหมายสำหรับ <b>${esc(CARD_DEFS[selCard.def].name)}</b> (กรอบสีทอง)
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    const skills = activeSkills(me);
    return `<b>ตาของคุณ</b> แตะการ์ดเพื่อเล่น
      ${skills.map((s) => `<button class="btn skill" data-act="skill" data-key="${esc(s.key)}">${esc(s.label)}</button>`).join('')}
      <button class="btn" data-act="end">จบเทิร์น</button>`;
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
