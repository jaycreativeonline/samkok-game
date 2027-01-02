import { createChat } from './chat';
import {
  CARD_DEFS,
  GENERALS,
  GOD_TOKENS,
  MAX_STARS,
  ROLE_GOAL,
  ROLE_NAMES,
  SUIT_SYMBOL,
  WINNER_TEXT,
  activeSkills,
  answersPrompt,
  attackRange,
  cannotPlayReason,
  chainOf,
  distance,
  isRed,
  kindOf,
  matchFilter,
  redBlackLeft,
  sideWon,
  skillTargets,
  strikeLimit,
  validTargets,
  type Card,
  type Prompt,
  type CardFilter,
  type CardZone,
  type PlayerView,
  type PublicPlayer,
  type Role,
  type SkillDef,
  type SkillSpec,
} from '../shared/engine';
import type { GameClient } from './clients';
import { esc, toast } from './dom';
import { arriving, createDrawPlayer, setDrawOrigin } from './draw';
import { cardFace } from './cardface';
import { skillLines, skillPlain } from './skilltext';
import { drawChains, watchChains } from './chains';
import { bindsHtml, deathHtml } from './binds';
import { createFxPlayer } from './fx';
import { openGuide } from './guide';
import { portraitHtml, roleArt } from './portraits';
import { skillIcon } from './skillicons';
import { sfx, soundOn, unlock } from './sound';
import { openSoundSettings } from './soundpanel';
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
  /** Every card to lay out in the tray, including ones that can't be picked (a whole revealed hand). */
  shown?: Card[];
  /** A heading over the tray. */
  title?: string;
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
    case 'stars':
      return v.stars;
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
  // The board is redrawn whenever anything happens; keep every scrolled row where the player left it,
  // and hold the redraw while a finger is still swiping one (it would cut the swipe short).
  const SCROLLERS = ['.hand', '.pick-options', '.tray', '.opponents', '.log', '.turn-order', '.gd-body', '.stars-view'];
  let swipingUntil = 0;
  let heldRender: ReturnType<typeof setTimeout> | null = null;
  let quietScrollUntil = 0; // our own scroll restore fires scroll events too: those are not the player
  const markSwipe = (ev: Event) => {
    if (ev.type === 'scroll' && Date.now() < quietScrollUntil) return;
    const t = ev.target as HTMLElement | null;
    if (t?.closest?.(SCROLLERS.join(','))) swipingUntil = Date.now() + 450;
  };
  root.addEventListener('touchstart', markSwipe, { passive: true });
  root.addEventListener('touchmove', markSwipe, { passive: true });
  root.addEventListener('scroll', markSwipe, { passive: true, capture: true });
  root.addEventListener('wheel', markSwipe, { passive: true });
  let heldSince = 0;
  /** Where the role card you tapped lay: your role turns over from there and comes to the middle. */
  let roleFrom: DOMRect | null = null;
  /**
   * Your role card lives in a layer of its own above the board, so the board redrawing
   * (bots drawing their roles) never cuts its turn short.
   */
  let revealHost: HTMLElement | null = null;
  const syncReveal = (html: string) => {
    if (!html) {
      revealHost?.remove();
      revealHost = null;
      return;
    }
    if (revealHost) return; // already showing: keep it still
    const host = document.createElement('div');
    host.className = 'reveal-host';
    host.innerHTML = html;
    host.addEventListener('click', (ev) => {
      if (!(ev.target as HTMLElement).closest('[data-act="roleOk"]')) return;
      sfx('click');
      roleRevealed = true;
      syncReveal('');
      render();
    });
    document.body.appendChild(host);
    revealHost = host;
    flipRoleCard();
  };
  const flipRoleCard = () => {
    const card = revealHost?.querySelector<HTMLElement>('.role-card3d.anim');
    if (!card) return;
    sfx('flip');
    card.classList.remove('anim');
    const end = card.getBoundingClientRect();
    const from = roleFrom;
    roleFrom = null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || end.width < 4) return;
    let start = 'translate(0, 40px) scale(0.6) rotateY(180deg)';
    let lift = 'translate(0, 20px) scale(0.7) rotateY(180deg)';
    if (from && from.width > 4) {
      const dx = from.left + from.width / 2 - (end.left + end.width / 2);
      const dy = from.top + from.height / 2 - (end.top + end.height / 2);
      const s = from.width / end.width;
      start = `translate(${dx}px, ${dy}px) scale(${s}) rotateY(180deg)`;
      lift = `translate(${dx}px, ${dy - 40}px) scale(${s * 1.12}) rotateY(180deg)`;
    }
    card.animate(
      [
        { transform: `perspective(1200px) ${start}`, offset: 0 },
        { transform: `perspective(1200px) ${lift}`, offset: 0.25 },
        { transform: 'perspective(1200px) translate(0, -10px) scale(1.04) rotateY(-10deg)', offset: 0.82 },
        { transform: 'perspective(1200px) none', offset: 1 },
      ],
      { duration: 1150, easing: 'cubic-bezier(.3,.7,.3,1)' },
    );
    sfx('draw');
  };
  let view: PlayerView | null = null;
  /** While a judgment is on show, the table as it was stays up and what came of it waits here: nobody plays on yet. */
  let held: PlayerView | null = null;
  let selected: number | null = null;
  let discardSel = new Set<number>();
  let starsOpen = false; // จูกัดเหลียงเทพ: his stars laid open
  let starSel = new Set<number>(); // ...and the cards marked to trade
  let formSwap: string[] = []; // จอเจ๋า: forms marked to throw away for as many fresh ones
  let formPickHold = 0; // ...and the picker waits while the old forms burn and the new one is dealt
  let skill: SkillSpec | null = null;
  let altMode = false;
  /** Player whose general card is open in the info window. */
  let infoFor: string | null = null;
  let gearFor: { pid: string; slot: string } | null = null;
  let chatCleanup = () => {};
  const chat = client.chat
    ? createChat(client.chat, (uid) => {
        const p = view?.players.find((x) => x.id === uid);
        return p ? { name: p.id === view!.you ? 'คุณ' : p.name, color: seatColor(p) } : null;
      })
    : null;
  if (chat) chatCleanup = () => chat.destroy();
  const reset = () => {
    selected = null;
    discardSel = new Set();
    skill = null;
    altMode = false;
  };

  const selection = (): Selection | null => {
    if (!view || held) return null;
    const v = view;
    const me = v.players.find((p) => p.id === (v.puppetOf ?? v.you))!;
    const pr = v.prompt?.player === v.you ? v.prompt : null;
    if (pr && (pr.kind === 'discard' || pr.kind === 'cards')) {
      const zone = pr.zone ?? 'hand';
      const all = poolFor(v, me, zone, pr.list);
      return {
        count: pr.count ?? 0,
        pool: filtered(all, pr.filter),
        tray: zone !== 'hand' && zone !== 'usable',
        optional: !!pr.optional,
        label: pr.kind === 'discard' ? 'ทิ้งการ์ด' : 'ยืนยัน',
        // a revealed hand is shown in full; only the cards that fit the filter can be picked
        shown: zone === 'reveal' ? all : undefined,
        title: zone === 'reveal' ? `การ์ดในมือที่คุณเห็น (${all.length} ใบ) — เลือกได้เฉพาะใบที่ไม่จาง` : zone === 'stars' ? 'ดวงดาวของคุณ (คนอื่นไม่เห็น) — เลือกใบที่จะใช้' : undefined,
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
  // when the current question appeared: a click in the first moment was meant for the one before
  let promptAt = 0;
  let overSounded = false;
  // A short clock on guard and nullify questions: when it runs out, the answer is "no".
  let askTimer: ReturnType<typeof setTimeout> | null = null;
  let askTick: ReturnType<typeof setInterval> | null = null;
  const stopAskTimer = () => {
    if (askTimer) clearTimeout(askTimer);
    if (askTick) clearInterval(askTick);
    askTimer = askTick = null;
    askDeadline = null;
    autoSkip = false;
  };
  const startAskTimer = (v: PlayerView, key: string) => {
    stopAskTimer();
    const p = v.prompt;
    if (p && p.player === v.you && p.kind === 'choose' && p.tap) {
      // the floating deck draws by itself if you don't tap it in time
      askDeadline = Date.now() + v.timers.tap * 1000;
      askTimer = setTimeout(() => {
        if (lastPromptKey !== key || view?.prompt?.player !== view?.you || !view?.prompt?.tap) return;
        const btn = root.querySelector<HTMLElement>('.tap-deck:not(.tapped)');
        if (btn) btn.click();
        else send({ type: 'choose', id: 'go' });
      }, v.timers.tap * 1000);
      askTick = setInterval(() => {
        const el = root.querySelector<HTMLElement>('.td-clock b');
        if (!el || askDeadline === null) return;
        el.textContent = String(Math.max(0, Math.ceil((askDeadline - Date.now()) / 1000)));
      }, 200);
      return;
    }
    autoSkip = false;
    if (!p || p.player !== v.you) return;
    // Against bots there is nobody to hide your hand from: a question you cannot answer is skipped at once.
    // (Online it stays up, so the others cannot tell who holds the card.)
    if (client.solo && p.kind in PROMPT_NAME && !canAnswer(v)) {
      autoSkip = true;
      setTimeout(() => {
        if (lastPromptKey === key && view?.prompt?.player === view?.you) send({ type: 'respond', cardIds: [], ask: view?.prompt?.ask });
      }, 0);
      return;
    }
    if (!TIMED_ASKS.has(p.kind) && !p.group) return; // questions put to several people at once always have a clock
    askDeadline = Date.now() + v.timers.ask * 1000;
    sfx('ask');
    askTimer = setTimeout(() => {
      if (lastPromptKey === key && view?.prompt?.player === view?.you) timeUp(view!.prompt!);
    }, v.timers.ask * 1000);
    askTick = setInterval(() => {
      const el = root.querySelector<HTMLElement>('.ask-clock b');
      if (!el || askDeadline === null) return;
      el.textContent = String(Math.max(0, Math.ceil((askDeadline - Date.now()) / 1000)));
    }, 200);
  };
  /** Out of time: "no" where that is allowed, otherwise the first thing that will do (starting with what was picked). */
  const timeUp = (p: Prompt) => {
    if (p.kind === 'choose') {
      const o = p.options?.find((x) => x.id === 'no') ?? p.options?.find((x) => x.id === 'recast') ?? p.options?.[0];
      if (o) send({ type: 'choose', id: o.id, ask: p.ask });
      return;
    }
    let cardIds: number[] = [];
    if ((p.kind === 'cards' || p.kind === 'discard') && !p.optional) {
      const pool = (selection()?.pool ?? []).map((c) => c.id);
      cardIds = [...new Set([...pool.filter((id) => discardSel.has(id)), ...pool])].slice(0, p.count ?? 1);
    }
    send({ type: 'respond', cardIds, ask: p.ask });
  };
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
    // group by turn: newest turn on top, its heading first, then its events newest first
    const lines = shown.slice(-40);
    const groups: { head: string | null; items: string[] }[] = [{ head: null, items: [] }];
    for (const l of lines) {
      if (l.startsWith('— เทิร์นที่ ')) groups.push({ head: l, items: [] });
      else groups[groups.length - 1].items.push(l);
    }
    let n = 0;
    el.innerHTML = groups
      .filter((g) => g.head || g.items.length)
      .reverse()
      .map((g, gi) => {
        const items = [...g.items].reverse().map((l) => logLine(l, view, n++ < fresh && gi === 0)).join('');
        return `${g.head ? logLine(g.head, view, false) : ''}${items}`;
      })
      .join('');
  };
  let seenLog: string[] = [];
  const effects = createFxPlayer(root, () => {
    const v = held;
    held = null;
    if (v && root.isConnected) present(v);
  });
  const draws = createDrawPlayer(root, () => render());
  // tick the game clock once a second without re-rendering the board
  const clockTick = setInterval(() => {
    if (!root.isConnected) return clearInterval(clockTick);
    const el = root.querySelector<HTMLElement>('.game-clock b');
    if (el && view?.startedAt && !view.endedAt) el.textContent = shortDuration(Date.now() - view.startedAt);
  }, 1000);

  const send = async (action: Parameters<GameClient['send']>[0]) => {
    if (busy || held || (waitSeq !== null && view?.seq === waitSeq)) return;
    busy = true;
    const before = view?.seq ?? null;
    try {
      await client.send(action);
      if (view && view.seq === before) waitSeq = before;
      reset();
    } catch (e) {
      // someone else already answered that question first: nothing to report
      if (errorText(e) !== 'คำถามนี้ผ่านไปแล้ว') toast(errorText(e));
    } finally {
      busy = false;
      render();
    }
  };

  let lastTurnKey: string | null = null;
  let sawRolePhase = false;
  let roleRevealed = false;
  let revealAnimated = false;
  let confirmLeave = false;
  client.subscribe((v) => {
    effects.update(v);
    // a judgment is watched to the end before anything goes on (whoever may change its result is asked right after)
    if (view?.phase === 'play' && effects.judging()) {
      if (!held) {
        stopAskTimer();
        lastPromptKey = '';
        reset();
        document.body.classList.remove('has-ask');
      }
      held = v;
      render();
      return;
    }
    held = null;
    present(v);
  });

  function present(v: PlayerView) {
    const firstView = view === null;
    view = v;
    if (firstView) chat?.refresh();
    if (shown === null) shown = [...v.log];
    else {
      const add = newLines(seenLog, v.log);
      queue.push(...add);
      if (add.length && !pump) showNext();
    }
    seenLog = v.log;
    if (waitSeq !== null && v.seq !== waitSeq) waitSeq = null;
    const key = `${v.prompt?.ask ? `ask${v.prompt.ask}` : v.seq}:${v.prompt?.player}:${v.prompt?.kind}`;
    if (key !== lastPromptKey) {
      lastPromptKey = key;
      promptAt = Date.now();
      startAskTimer(v, key);
      reset();
      askFresh = true;
      // any question for you sounds, not only the timed ones
      if (v.prompt?.player === v.you && v.prompt.kind === 'choose' && !v.prompt.tap && !v.prompt.group) sfx('ask');
    }
    document.body.classList.toggle('has-ask', v.prompt?.player === v.you || !!v.prompt?.group?.includes(v.you));
    render();
    askFresh = false;
    draws.update(v);
    const turnKey = v.phase === 'play' ? `${v.turn}:${v.current}` : null;
    if (turnKey && lastTurnKey !== null && turnKey !== lastTurnKey) {
      sfx(v.players[v.current]?.id === v.you ? 'myTurn' : 'turn');
      turnBanner(v);
    }
    if (v.phase === 'over' && !overSounded) {
      overSounded = true;
      sfx(iWon(v) ? 'win' : 'lose');
    }
    if (turnKey) lastTurnKey = turnKey;
  }

  root.addEventListener('change', (ev) => {
    const el = ev.target as HTMLSelectElement;
    if (el.matches('[data-speed]')) setSpeed(el.value as Speed);
  });

  // sound may only start after a tap: wake it on the first one
  root.addEventListener('pointerdown', () => unlock());
  root.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || !view) return;
    const act = el.dataset.act!;
    if (Date.now() - promptAt < GUARD_MS && ANSWER_ACTS.has(act)) return;
    if (act === 'readCard') {
      const id = Number(el.dataset.id);
      const sel = selection();
      const c = [...view.hand, ...view.plans, ...view.stars, ...(sel?.shown ?? []), ...(sel?.pool ?? [])].find((x) => x.id === id);
      if (c) readCard(c);
      return;
    }
    if (act === 'zoomCard') {
      zoomCard(el, view);
      return;
    }
    if (act === 'myForms') {
      myFormsView(view);
      return;
    }
    if (act === 'myStars' || act === 'closeStars') {
      starsOpen = act === 'myStars';
      starSel = new Set();
      render();
      return;
    }
    if (act === 'star') {
      const id = Number(el.dataset.id);
      if (!starSel.delete(id)) starSel.add(id);
      render();
      return;
    }
    if (act === 'starSwap') {
      const cardIds = [...starSel];
      starSel = new Set();
      send({ type: 'skill', key: 'starSwap', cardIds });
      return;
    }
    if (act === 'formSwap') {
      const g = el.dataset.general!;
      formSwap = formSwap.includes(g) ? formSwap.filter((x) => x !== g) : [...formSwap, g];
      render();
      return;
    }
    if (act === 'formSkill') {
      formSkillCard(el.dataset.general!, el.dataset.key!, view, el.closest<HTMLElement>('.player')?.dataset.pid);
      return;
    }
    if (el.matches('button') && act !== 'sound') sfx('click');
    if (act === 'roleOk') {
      roleRevealed = true;
      render();
      return;
    }
    if (act === 'drawRole') {
      roleFrom = el.getBoundingClientRect();
      el.classList.add('taken');
      send({ type: 'drawRole', index: Number(el.dataset.index) });
      return;
    }
    if (act === 'gear') {
      gearFor = { pid: el.dataset.pid!, slot: el.dataset.slot! };
      infoFor = null;
      render();
      return;
    }
    if (act === 'closeGear') {
      gearFor = null;
      render();
      return;
    }
    if (act === 'info') {
      infoFor = el.dataset.id!;
      render();
      return;
    }
    if (act === 'guide') {
      openGuide();
      return;
    }
    if (act === 'sound') {
      openSoundSettings(render);
      return;
    }
    if (act === 'log') {
      root.classList.toggle('log-open');
      return;
    }
    if (act === 'closeInfo') {
      infoFor = null;
      render();
      return;
    }
    if (act === 'noop') return;
    if (waitSeq !== null && view.seq === waitSeq && act !== 'leave' && act !== 'stay') return;
    const v = view;
    if (held && act !== 'leave' && act !== 'stay') return; // everyone waits for the judgment
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !v.prompt && v.players[v.current]?.id === (v.puppetOf ?? v.you) && v.phase === 'play';
    // นางเจ๋าสี's สะกดใจ: on a bewitched player's turn you act with their cards
    const me = v.players.find((p) => p.id === (myTurn && v.puppetOf ? v.puppetOf : v.you))!;

    if (act === 'leave') {
      // the in-page dialog, not confirm(): some embeds (like the preview) block browser dialogs
      if (v.phase === 'over' || confirmLeave) {
        if (pump) clearTimeout(pump);
        effects.stop();
        syncReveal('');
        chatCleanup();
        document.body.classList.remove('has-ask');
        client.close();
        onLeave();
      } else {
        confirmLeave = true;
        render();
      }
      return;
    }
    if (act === 'stay') {
      confirmLeave = false;
      render();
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
      const targets = skillTargets(v.players, me.id, skill);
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
        if (!myPrompt.taken?.includes(card.id) && answersPrompt(me, myPrompt.kind, card, myPrompt.about, myPrompt.guardAlso, myPrompt.heartOnly)) send({ type: 'respond', cardIds: [id], ask: myPrompt.ask });
        else toast(`ต้องใช้การ์ด${PROMPT_NAME[myPrompt.kind] ?? ''}`);
        return;
      }
      if (!myTurn) return toast('ยังไม่ถึงตาของคุณ');
      const reason = cannotPlayReason(me, card);
      if (reason) return toast(reason);
      if (CARD_DEFS[card.def].needsTarget) {
        if (validTargets(v.players, me.id, card).length === 0) return toast(kindOf(card) === 'elixir' ? 'ทุกคนพลังชีวิตเต็มอยู่แล้ว' : 'ไม่มีเป้าหมายที่เลือกได้');
        selected = selected === id ? null : id;
        render();
      } else if (selected === id) {
        send({ type: 'play', cardId: id });
      } else {
        // first tap only picks the card; a second tap or the confirm button plays it
        selected = id;
        render();
      }
      return;
    }
    if (act === 'play-sel') {
      if (selected !== null) send({ type: 'play', cardId: selected });
      return;
    }
    if (act === 'target') {
      const target = el.dataset.id!;
      if (skill && discardSel.size === skill.count) send({ type: 'skill', key: skill.key as never, cardIds: [...discardSel], target });
      else if (selected !== null) send({ type: 'play', cardId: selected, target });
      return;
    }
    if (act === 'skill') {
      const spec = activeSkills(me, v.players).find((s) => s.key === el.dataset.key);
      if (!spec) return;
      reset();
      if (spec.key === 'starSwap') {
        starsOpen = true;
        starSel = new Set();
        return render();
      }
      skill = spec;
      if (spec.count === 0) return finishSkill();
      render();
      return;
    }
    if (act === 'confirm' && sel) {
      if (discardSel.size !== sel.count) return;
      if (skill) return finishSkill();
      send({ type: 'respond', cardIds: [...discardSel], ask: view?.prompt?.ask });
      return;
    }
    if (act === 'alt') {
      altMode = !altMode;
      discardSel = new Set();
      render();
      return;
    }
    if (act === 'choose') {
      if (el.dataset.id?.startsWith('swap:')) {
        const hold = 3200 + 220 * (formSwap.length - 1); // the more cards, the longer they take to be dealt
        formSwap = [];
        formPickHold = Date.now() + hold;
        setTimeout(() => render(), hold + 100);
      }
      if (el.classList.contains('tap-deck')) {
        if (el.classList.contains('tapped')) return;
        el.classList.add('tapped');
        const top = el.querySelector('.td-cards .cb:last-child');
        if (top) setDrawOrigin(top.getBoundingClientRect());
      }
      send({ type: 'choose', id: el.dataset.id!, ask: view?.prompt?.ask });
      return;
    }
    if (act === 'pick') {
      send({ type: 'pick', general: el.dataset.general! });
      return;
    }
    if (act === 'pay') send({ type: 'respond', cardIds: [], pay: true, ask: view?.prompt?.ask });
    if (act === 'pass') send({ type: 'respond', cardIds: [], ask: view?.prompt?.ask });
    if (act === 'end') send({ type: 'endPlay' });
    if (act === 'cancel') {
      reset();
      render();
    }
  });

  function render() {
    const wait = swipingUntil - Date.now();
    if (wait > 0 && (!heldSince || Date.now() - heldSince < 1500)) {
      heldSince ||= Date.now();
      if (heldRender) clearTimeout(heldRender);
      heldRender = setTimeout(render, wait + 30);
      return;
    }
    if (heldRender) clearTimeout(heldRender);
    heldRender = null;
    heldSince = 0;
    const kept = SCROLLERS.map((s) => {
      const el = root.querySelector<HTMLElement>(s);
      return el ? [el.scrollLeft, el.scrollTop] : null;
    });
    renderInner();
    fitCards(root);
    quietScrollUntil = Date.now() + 120;
    SCROLLERS.forEach((s, i) => {
      const k = kept[i];
      const el = k && root.querySelector<HTMLElement>(s);
      if (!el || !k) return;
      el.style.scrollBehavior = 'auto';
      el.scrollLeft = k[0];
      el.scrollTop = k[1];
      el.style.scrollBehavior = '';
    });
  }
  function renderInner() {
    if (!view) {
      root.innerHTML = `<div class="center-msg">กำลังโหลด…</div>`;
      return;
    }
    // while a judgment is on show: the table as it was, less the cards already played, and no questions
    const kept = held && new Set([...held.hand, ...held.plans].map((c) => c.id));
    const v: PlayerView = kept ? { ...view, prompt: null, hand: view.hand.filter((c) => kept.has(c.id)), plans: view.plans.filter((c) => kept.has(c.id)) } : view;
    if (v.phase === 'role' || (v.phase === 'pick' && v.rolesGiven)) sawRolePhase = true;
    // the card flips once; later re-renders (bots drawing) keep it still
    const reveal = sawRolePhase && !roleRevealed && v.roleDrawn && v.phase !== 'over' ? roleReveal(v, !revealAnimated) : '';
    if (reveal) revealAnimated = true;
    const leaveBox = confirmLeave && v.phase !== 'over' ? leaveDialog() : '';
    root.classList.remove('in-game');
    if (v.phase === 'role') {
      root.innerHTML = roleScreen(v) + leaveBox;
      syncReveal(reveal);
      return;
    }
    if (v.phase === 'pick') {
      root.innerHTML = pickScreen(v) + leaveBox;
      syncReveal(reveal);
      return;
    }
    root.classList.add('in-game');
    const me = v.players.find((p) => p.id === v.you)!;
    const n = v.players.length;
    const others = Array.from({ length: n - 1 }, (_, i) => v.players[(me.seat + 1 + i) % n]);
    const selCard = selected !== null ? [...v.hand, ...v.plans].find((c) => c.id === selected) : undefined;
    const myPrompt = v.prompt?.player === v.you ? v.prompt : null;
    const myTurn = !held && !v.prompt && v.players[v.current]?.id === (v.puppetOf ?? v.you) && v.phase === 'play';
    const actor = myTurn && v.puppetOf ? v.players.find((p) => p.id === v.puppetOf)! : { ...me, sealed: v.sealed === null ? undefined : { card: v.sealed, by: '' } };
    const sel = selection();
    const skillReady = !!skill && !!skill.target && discardSel.size === skill.count;
    const targets = selCard ? validTargets(v.players, actor.id, selCard) : skillReady ? skillTargets(v.players, actor.id, skill!) : [];
    const usableFor = (c: Card): boolean => {
      if (sel && !sel.tray) return sel.pool.some((x) => x.id === c.id);
      if (sel) return false;
      if (myPrompt) return myPrompt.kind !== 'choose' && !myPrompt.taken?.includes(c.id) && answersPrompt(me, myPrompt.kind, c, myPrompt.about, myPrompt.guardAlso, myPrompt.heartOnly);
      return myTurn && !cannotPlayReason(actor, c);
    };

    root.innerHTML = `
      <header class="topbar">
        <div class="top-info"><b>เทิร์น ${v.turn}</b> · ${clockHtml(v)}<span class="wide-only"> · กองจั่ว ${v.deckCount} ใบ </span></div>
        <div class="role-badge role-${v.myRole}"><span class="lbl">บทบาทของคุณ: </span>${ROLE_NAMES[v.myRole]}</div>
        <div class="top-right">
          <button class="btn small ghost guide-toggle" data-act="guide" title="คู่มือการเล่น">📖</button>
          <button class="btn small ghost sound-toggle" data-act="sound" title="ตั้งค่าเสียง">${soundOn() ? '🔊' : '🔇'}</button>
          <button class="btn small ghost log-toggle" data-act="log" title="บันทึกศึก">📜<span class="lbl"> บันทึก</span></button>
          <label class="speed"><span class="lbl">ความเร็ว </span><select data-speed>${(Object.keys(SPEED_LABEL) as Speed[])
            .map((k) => `<option value="${k}" ${k === getSpeed() ? 'selected' : ''}>${SPEED_LABEL[k]}</option>`)
            .join('')}</select></label>
          <button class="btn small ghost" data-act="leave">ออก</button>
        </div>
      </header>
      ${turnOrder(v)}
      ${(() => {
        const q = `${myPrompt?.reason ?? ''} ${sel?.label ?? ''} ${skill?.label ?? ''}`;
        pickBadge = /ทิ้ง/.test(q) ? '🗑 ทิ้ง' : /มอบ|ให้/.test(q) ? '🎁 มอบให้' : '✓ เลือก';
        return '';
      })()}
      <section class="opponents ring-${others.length}" style="--cols:${wideLayout(others.length).cols}">
        ${others
          .map((p, i) => {
            const [r, c] = RING[others.length]?.[i] ?? [1 + Math.floor(i / 3), 1 + (i % 3)];
            const [dr, dc] = wideLayout(others.length).seats[i];
            return playerPanel(v, p, me, targets.includes(p.id), `--r:${r};--c:${c};--dr:${dr};--dc:${dc}`);
          })
          .join('')}
        ${(() => {
          const hub = RING_HUB[others.length];
          return hub ? `<div class="ring-hub" style="--r1:${hub[0]};--r2:${hub[1] + 1}"><b>↻</b><small>เล่นวนตามลูกศร<br>คนถัดจากคุณอยู่ซ้ายล่าง</small></div>` : '';
        })()}
      </section>
      <section class="middle">
        <div class="table-row">
          <div class="deck-pile" title="กองจั่ว"><span class="cb"></span><span class="cb"></span><span class="cb"></span><b>${v.deckCount}</b></div>
          ${v.generalDeck !== undefined ? `<div class="gdeck-pile" title="กองขุนพล (ร่างแปลงของจอเจ๋าจั่วจากกองนี้)"><span class="gb"></span><span class="gb"></span><span class="gb"></span><b>${v.generalDeck}</b><small>กองขุนพล</small></div>` : ''}
          <!-- questions and messages float up over the table from here; the row itself never changes height -->
          <div class="status-slot"><div class="ask-float">
      ${v.table.length ? `<div class="lecture-table" title="บรรยายคัมภีร์: แต่ละคนเลือกเก็บ 1 ใบ">📖 บรรยายคัมภีร์ ${v.table.map((c) => cardMini(c)).join(' ')}</div>` : ''}
      ${myTurn && v.puppetOf ? `<div class="lecture-table puppet-note">💋 สะกดใจ: คุณกำลังเล่นช่วงเล่นการ์ดแทน ${pname(v.players.find((p) => p.id === v.puppetOf)!)} — การ์ดด้านล่างเป็นของเขา</div>` : ''}
          <div class="status ${myPrompt ? 'asking' : myTurn ? 'my-turn' : ''}">${held ? '<b class="alert">🎴 เปิดการ์ดตัดสิน — ทุกคนรอดูผลก่อน…</b>' : statusHtml(v, me, myPrompt, myTurn, selCard, sel, skill, altMode, discardSel.size, skillReady)}</div>
        ${
          sel?.tray
            ? `${sel.title ? `<div class="tray-title">${esc(sel.title)}</div>` : ''}<div class="tray">${(sel.shown ?? sel.pool).length === 0 ? '<div class="empty">ไม่มีการ์ดให้เลือก</div>' : ''}${(sel.shown ?? sel.pool)
                .map((c) => handCard(c, sel.pool.some((x) => x.id === c.id), false, discardSel.has(c.id), 'sel'))
                .join('')}</div>`
            : ''
        }
          </div></div>
          <div class="discard-pile" title="การ์ดที่ถูกทิ้งล่าสุด">${v.discardTop ? cardMini(v.discardTop) : '<span class="muted">กองทิ้ง</span>'}</div>
        </div>
        <div class="log-wrap"><div class="log-title">บันทึกศึก <button class="btn small ghost log-close" data-act="log">✕ ปิด</button></div><ol class="log"></ol></div>
      </section>
      <section class="mine ${v.players[v.current]?.id === (v.puppetOf ?? v.you) && v.phase === 'play' ? 'my-turn' : ''}">
        ${myTurn && !myPrompt && !v.prompt && !skill && !selCard ? '<button class="btn end-turn" data-act="end">จบเทิร์น</button>' : ''}
        ${playerPanel(v, me, me, targets.includes(me.id))}
        <div class="hand" style="--n:${Math.max(1, v.hand.length + v.plans.length)}">
          ${v.hand.length + v.plans.length === 0 ? '<div class="empty">ไม่มีการ์ดในมือ</div>' : ''}
          ${v.hand.map((c) => handCard(c, usableFor(c), c.id === selected, !sel?.tray && discardSel.has(c.id), 'card')).join('')}
          ${v.plans.map((c) => handCard(c, usableFor(c), c.id === selected, !sel?.tray && discardSel.has(c.id), 'card', true)).join('')}
        </div>
      </section>
      ${v.phase === 'over' ? overlay(v) : ''}
      ${infoFor ? generalInfo(v, infoFor) : ''}
      ${gearFor ? gearInfo(v, gearFor.pid, gearFor.slot) : ''}
      ${Date.now() < formPickHold ? '' : formPick(myPrompt, (formSwap = formSwap.filter((g) => formGroups(myPrompt)?.some(([x]) => x === g))), GENERALS[me.borrowed?.general ?? '']?.skills.find((x) => x.key === me.borrowed!.key)?.name)}
      ${starsOpen && !myPrompt && v.stars.length && v.phase !== 'over' ? starsBox(v, myTurn, starSel) : ''}
      ${myPrompt?.kind === 'choose' && myPrompt.tap ? tapDeck(myPrompt, v, askDeadline === null ? v.timers.tap * 1000 : Math.max(0, askDeadline - Date.now())) : ''}
      ${leaveBox}
    `;
    renderLog();
    chat?.refresh();
    holdOwnArea(root);
    drawChains(root, v.links);
  }

  watchChains(root);
  window.addEventListener('resize', () => holdOwnArea(root));
  render();
}

const KINGDOM_NAME: Record<string, string> = { shu: 'จ๊ก', wei: 'วุย', wu: 'ง่อ', qun: 'อิสระ' };


/** The height kept for your own area, per window size and general. */
let ownRoom = { key: '', height: 0 };

/**
 * Your own area keeps the room it first had. When a mark or a wider skill button makes it taller, it grows
 * up over the pile row instead of pushing the table and the message box.
 */
function holdOwnArea(root: HTMLElement) {
  const mine = root.querySelector<HTMLElement>('section.mine');
  if (!mine) return;
  mine.style.marginTop = mine.style.minHeight = '';
  // a phone's height changes by itself as its address bar comes and goes
  const size = `${window.innerWidth}${window.innerWidth > 640 ? `x${window.innerHeight}` : ''}`;
  const key = `${size} ${mine.querySelector<HTMLElement>('.player')?.dataset.g}`;
  const now = mine.getBoundingClientRect().height;
  if (key !== ownRoom.key) {
    if (!now || document.fonts.status !== 'loaded') return; // not its real height yet
    ownRoom = { key, height: now };
  }
  const rise = Math.max(0, now - ownRoom.height);
  root.style.setProperty('--own-rise', `${rise}px`); // the message box floats clear of it
  if (rise) mine.style.marginTop = `${-rise}px`;
  else mine.style.minHeight = `${ownRoom.height}px`;
}

/** The seq a floating deck was first shown at, so re-renders don't replay its entrance. */
let tapShownAt = -1;

/** In your own draw phase or judgment, the deck floats to the middle and waits for your tap. */
function tapDeck(p: Prompt, v: PlayerView, left: number): string {
  const fresh = tapShownAt !== v.seq;
  tapShownAt = v.seq;
  const judge = p.tap === 'judge';
  const title = judge ? 'แตะเพื่อเปิดการ์ดตัดสิน' : `แตะเพื่อจั่วการ์ด ${p.count ?? 2} ใบ`;
  const sub = judge ? esc(p.reason.split(':')[0]) : 'ช่วงจั่วของคุณ';
  return `<div class="tap-deck-wrap ${fresh ? 'fresh' : ''}">
    <button class="tap-deck ${judge ? 'judge' : 'draw'}" data-act="choose" data-id="go" aria-label="${esc(title)}">
      <span class="td-cards"><span class="cb"></span><span class="cb"></span><span class="cb"></span><span class="cb"></span></span>
      <span class="td-title">${title}</span>
      <span class="td-sub">${sub} · เหลือในกอง ${v.deckCount} ใบ</span>
      <span class="td-clock"><span>ถ้าไม่แตะ ระบบจะ${judge ? 'เปิด' : 'จั่ว'}ให้ใน <b>${Math.ceil(left / 1000)}</b> วินาที</span><i class="td-bar"><i style="animation-duration:${v.timers.tap * 1000}ms;animation-delay:-${v.timers.tap * 1000 - left}ms"></i></i></span>
    </button>
  </div>`;
}

/**
 * Players in a mixed-up order that stays the same for the whole game, so a list never starts with the
 * emperor and never follows the seating.
 */
function mixed<T extends { id: string }>(players: T[]): T[] {
  // the seating is random each game, so it makes a fresh mix each game
  const salt = players.map((p) => p.id).join('|');
  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  return [...players].sort((a, b) => hash(salt + a.id) - hash(salt + b.id));
}

function pickScreen(v: PlayerView): string {
  // Everyone chooses at the same time from their own options; nobody shares one.
  const myTurn = v.pickOptions.length > 0;
  const waiting = v.picking ?? [];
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
          ? `<b class="alert">เลือกขุนพลของคุณ 1 คน — ทุกคนเลือกพร้อมกัน ตัวเลือกของคุณไม่ซ้ำกับใคร</b>`
          : `<span class="ready-msg">✓ คุณพร้อมแล้ว</span> รออีก <b>${waiting.length}</b> คนเลือกขุนพล…`
      }</div>
      ${
        myTurn
          ? `<div class="pick-options">${v.pickOptions
              .map((key) => {
                const g = GENERALS[key];
                return `<button class="pick-card gpick ${KINGDOM_CLASS[g.kingdom]}" data-act="pick" data-general="${esc(key)}" aria-label="เลือก ${esc(g.name)}">
                  ${generalCard(key, v.myRole, { bonus: rulerBonus })}
                  <span class="gpick-go">เลือก ${esc(g.name)}</span>
                </button>`;
              })
              .join('')}</div>`
          : ''
      }
      <ol class="pick-order">${mixed(v.players)
        .map((p) => {
          const done = !waiting.includes(p.id);
          const g = p.id === v.you && p.general ? GENERALS[p.general] : null;
          return `<li class="${done ? 'ready' : 'now'}">
            <span>${pname(p)}${p.id === v.you ? ' (คุณ)' : ''}</span>
            ${p.role ? `<span class="role-chip role-${p.role}">${ROLE_NAMES[p.role]}</span>` : ''}
            <span class="pick-state">${done ? `<span class="ready-msg">✓ พร้อมแล้ว</span>${g ? ` · ${esc(g.name)}` : ''}` : 'กำลังเลือก…'}</span>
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
  for (let i = 0; i < p.maxHp; i++) s += `<span class="${i < p.hp ? 'hp' : 'hp lost'}"></span>`;
  return s;
}

/** Delayed tactics sitting in front of a player: what they look like on the plaque. */
const DELAY_HINT: Record<string, string> = { lightning: '♠ = เสียหายไฟฟ้า 2 หน่วย · ไม่งั้นส่งต่อ', confine: 'ไม่ใช่ ♥ = ไม่ได้จั่วและไม่ได้เล่นการ์ด' };

function playerPanel(v: PlayerView, p: PublicPlayer, me: PublicPlayer, targetable: boolean, place = '') {
  const g = GENERALS[p.general];
  const isCurrent = v.players[v.current]?.id === p.id && v.phase !== 'over';
  const isPrompted = v.prompt?.player === p.id || !!v.prompt?.group?.includes(p.id);
  const dist = p.id !== me.id && p.alive && me.alive ? distance(v.players, me.id, p.id) : null;
  const inRange = dist !== null && dist <= attackRange(me);
  const role = p.id === me.id ? v.myRole : p.role;
  // on your own box, a skill you can use right now is a button too (not only in the bar above)
  const usable = p.id === me.id && isCurrent && v.phase === 'play' && !v.prompt && p.alive ? activeSkills(me, v.players) : [];
  /** The buttons for one skill: one, or one for each of its uses (เตียวหยุน's ♥ / ♦), named by what is in the brackets. */
  const useBtns = (s: SkillDef, mark = '') => {
    const btn = (key: string, label: string) =>
      `<button class="sk sk-use" style="--skd:-${Date.now() % 1100}ms;--sks:-${Date.now() % 2200}ms" data-act="skill" data-key="${esc(key)}" title="กดเพื่อใช้ ${esc(s.name)}: ${esc(skillPlain(s.text))}">${mark}${skillIcon(s.icon)} ${esc(label)}<b>ใช้</b></button>`;
    if (usable.some((u) => u.key === s.key)) return btn(s.key, s.name);
    return usable
      .filter((u) => u.owner === s.key)
      .map((u) => btn(u.key, u.label.match(/\((.*)\)/)?.[1] ?? u.label))
      .join('');
  };
  // จอเจ๋า: a skill borrowed from a form is pressed here like his own (its 🎭 tag below only shows the card)
  const borrowed = p.borrowed && GENERALS[p.borrowed.general]?.skills.find((s) => s.key === p.borrowed!.key);
  return `
    <div data-pid="${esc(p.id)}" data-g="${esc(p.general)}" style="--pc:${seatColor(p)};${place}" class="player ${KINGDOM_CLASS[g.kingdom]} ${g.god ? 'god' : ''} ${p.chained ? 'chained' : ''} ${p.fireChain ? 'fire-chained' : ''} ${!isCurrent && v.phase === 'play' ? 'waiting' : ''} ${p.alive ? '' : 'dead'} ${isCurrent ? 'current' : ''} ${isPrompted ? 'prompted' : ''} ${targetable ? 'targetable' : ''}"
      ${targetable ? `data-act="target" data-id="${esc(p.id)}"` : ''}>
      <span class="seat-no" title="ลำดับการเล่น">${p.seat + 1}</span>
      ${isCurrent ? `<span class="turn-flag">▶ ${p.id === me.id ? 'ตาของคุณ' : 'กำลังเล่น'}</span>` : ''}
      <div class="p-portrait" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`} title="แตะเพื่อดูสกิล">${portraitHtml(p.godForm === 'peng' ? `${p.general}-peng` : p.general)}</div>

      <div class="p-body">
      <div class="p-head">
        <span class="p-name">${pname(p)}</span>
        ${role ? `<span class="role-chip role-${role}">${ROLE_NAMES[role]}</span>` : ''}
      </div>
      <div class="p-general" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`} title="แตะเพื่อดูสกิล">${esc(g.name)} <small>ⓘ</small></div>
      <div class="p-skills" ${targetable ? '' : `data-act="info" data-id="${esc(p.id)}"`}>${g.skills
        .map(
          (s) =>
            useBtns(s) ||
            `<span class="sk ${s.type === 'ruler' && role !== 'ruler' ? 'off' : ''}" title="${esc(s.name)}: ${esc(skillPlain(s.text))}">${skillIcon(s.icon)} ${esc(s.name)}</span>`,
        )
        .join('')}${borrowed ? useBtns(borrowed, '🎭 ') : ''}</div>
      <div class="p-hp">${hearts(p)}</div>
      <div class="p-meta">
        <span class="hand-backs" title="การ์ดในมือ ${p.handCount} ใบ">${'<i></i>'.repeat(Math.min(p.handCount, 6))}<b>${p.handCount}</b></span>
        ${dist !== null ? `<span class="${inRange ? 'in-range' : ''}" title="ระยะห่างจากคุณ">↔ ${dist}</span>` : ''}
        ${p.poisoned ? '<span class="tag poison" title="การโจมตีครั้งถัดไป +1 ดาเมจ">🧪 ยาพิษ</span>' : ''}
        ${p.planCount ? `<span class="tag" title="การ์ดแผน (คว่ำไว้)">📜 ${p.planCount}</span>` : ''}
        ${p.gold ? `<span class="tag" title="ทองคำ">💰 ${p.gold}</span>` : ''}
        ${statusTags(v, p, targetable)}
        ${isPrompted && !v.prompt?.group ? '<span class="tag warn">รอตอบสนอง</span>' : ''}
      </div>
      </div>
      ${equipSlots(p, !targetable)}
      ${p.alive ? bindsHtml(p.delayed.map((c) => ({ kind: kindOf(c), id: c.id }))) : ''}
      ${p.alive ? '' : deathHtml(p.id)}
    </div>`;
}

/** Public marks left by the reworked expansion skills. */
function statusTags(v: PlayerView, p: PublicPlayer, targetable = false): string {
  const t: string[] = [];
  const tag = (title: string, text: string) => t.push(`<span class="tag" title="${esc(title)}">${esc(text)}</span>`);
  const gt = GOD_TOKENS[p.general];
  if (gt) t.push(`<span class="tag god-tok" title="${esc(`${gt.name} (สูงสุด ${gt.max})`)}">${gt.icon} ${esc(gt.name)} <b>${p.tokens}/${gt.max}</b></span>`);
  else if (p.tokens) tag(p.general === 'menghuo' ? 'โทเคนปล่อยตัว: ทิ้ง 1 อันเพื่อรอดตาย' : 'โทเคนทัพเหนือ: ครบ 3 อันทำดาเมจ 1 หน่วย', `🎖️ ${p.tokens}`);
  if (p.godForm) tag(p.godForm === 'peng' ? 'ร่างเผิง: ระยะ −1 · โจมตีเพิ่ม 1 ครั้ง · โจมตีแรก +1 · โจมตีโดนจั่ว 1' : 'ร่างคุน: ผู้อื่นนับระยะ +1 · ดาเมจ −1 (ไม่ต่ำกว่า 1)', p.godForm === 'peng' ? '🦅 ร่างเผิง' : '🐋 ร่างคุน');
  if (p.chained) {
    const mates = chainOf(v, p.id).filter((id) => id !== p.id).map((id) => (id === v.you ? 'คุณ' : (v.players.find((x) => x.id === id)?.name ?? '')));
    tag(`โซ่ตรวนเส้นเดียวกับ ${mates.join(', ')}: ได้รับความเสียหายไฟหรือไฟฟ้า ลามไปหากัน`, '⛓️ โซ่ตรวน');
  }
  if (p.fireChain) tag('โซ่เพลิง (จิวยี่เทพ): ได้รับความเสียหายไฟ ลามไปผู้ติดโซ่เพลิงคนอื่น', '🔥⛓️ โซ่เพลิง');
  // only he may open his own forms, any time; everyone else just sees how many he holds
  if (p.formCount && p.id === v.you && v.forms.length && !targetable)
    t.push(`<button class="tag tag-form" data-act="myForms" title="แตะเพื่อดูร่างแปลงของคุณ (คนอื่นไม่เห็น)">🂠 ร่างแปลง ${p.formCount} <small>ⓘ</small></button>`);
  else if (p.formCount) tag('ร่างแปลงของจอเจ๋า (คว่ำไว้)', `🂠 ร่างแปลง ${p.formCount}`);
  if (p.borrowed) {
    const sk = GENERALS[p.borrowed.general]?.skills.find((x) => x.key === p.borrowed!.key);
    // tap it (anyone can) to see the form's whole general card, with the skill taken marked
    if (sk && !targetable)
      t.push(
        `<button class="tag tag-form" data-act="formSkill" data-general="${esc(p.borrowed.general)}" data-key="${esc(sk.key)}" title="แตะเพื่อดูการ์ด${esc(GENERALS[p.borrowed.general].name)}">🎭 ${esc(sk.name)} <small>ⓘ</small></button>`,
      );
    else if (sk) tag(`เวทแปลงกาย: ${sk.name} (จาก${GENERALS[p.borrowed.general].name}) — ${skillPlain(sk.text)}`, `🎭 ${sk.name}`);
  }
  if (p.starCount && p.id === v.you && !v.puppetOf && !targetable)
    t.push(`<button class="tag tag-form tag-star" data-act="myStars" title="แตะเพื่อดูดวงดาวของคุณ (คนอื่นไม่เห็น)">🌟 ดวงดาว ${p.starCount}/${MAX_STARS} <small>ⓘ</small></button>`);
  else if (GENERALS[p.general]?.skills.some((x) => x.key === 'sevenStars')) tag('ดวงดาวของจูกัดเหลียงเทพ (คว่ำไว้)', `🌟 ดวงดาว ${p.starCount ?? 0}/${MAX_STARS}`);
  if (p.starShield) tag('ฟ้าคุ้มมังกรหลับ: ไม่ได้รับความเสียหายจนถึงเริ่มเทิร์นถัดไปของจูกัดเหลียงเทพ ยกเว้นสายฟ้า', '🛡️ ฟ้าคุ้ม');
  if (p.alive && GENERALS[p.general]?.skills.some((x) => x.key === 'redBlack')) {
    const [r, b] = [redBlackLeft(p, 'red'), redBlackLeft(p, 'black')];
    tag(`แดงทลาย ดำฟื้น: รอบนี้เหลือ แดง ${r} ครั้ง ดำ ${b} ครั้ง`, `⭐ แดง ${r} · ดำ ${b}`);
  }
  if (p.letterCount) tag('จดหมายลับคว่ำอยู่ ต้องทายสีตอนเริ่มเทิร์น', `✉️ ${p.letterCount}`);
  const DUO: Record<string, string> = { yan: 'งันเหลียงออกรบ', wen: 'บุนทิวออกรบ', hong: 'เตียวเหียน (บุก)', zhao: 'เตียวเจียว (ป้องกัน)' };
  if (p.duo && DUO[p.duo] && (p.general === 'yanliang' || p.general === 'zhangzhao')) tag('ใครออกหน้าเทิร์นนี้', DUO[p.duo]);
  if (p.sick) tag('แสร้งป่วย: คนที่ห่างเกิน 1 โจมตีไม่ได้', '🤒 แสร้งป่วย');
  if (p.escorted) tag('จัดทัพคุ้มกัน: ดาเมจครั้งแรก −1', '🛡️ คุ้มกัน');
  if (p.controlledBy) {
    const c = v.players.find((x) => x.id === p.controlledBy);
    tag('สะกดใจ: เทิร์นหน้าของผู้เล่นนี้ นางเจ๋าสีเป็นคนเล่นช่วงเล่นการ์ด', `💋 ${c ? pname(c) : ''}`);
  }
  return t.join('');
}

/** What a picked card's badge says, set from the current question before the hand is drawn. */
let pickBadge = '✓ เลือก';

function handCard(c: Card, usable: boolean, selected: boolean, picked: boolean, act: 'card' | 'sel' | 'star', plan = false) {
  const def = CARD_DEFS[c.def];
  return `
    <button class="card ${isRed(c) ? 'red' : ''} kind-${def.kind} ${usable ? 'usable' : 'dim'} ${selected ? 'selected' : ''} ${picked ? 'discarding' : ''} ${plan ? 'plan' : ''} ${arriving.has(c.id) ? 'arriving' : ''}"
      data-act="${act}" data-id="${c.id}">
      <span class="c-art" style="background-image:url('${import.meta.env.BASE_URL}art/cards-shadow/${c.def}.jpg')"></span>
      <span class="c-corner">${SUIT_SYMBOL[c.suit]}${RANK[c.rank]}</span>
      <span class="c-name">${esc(def.name)}</span>
      <span class="c-text">${plan ? '📜 การ์ดแผน · ' : ''}${esc(def.short)}</span>
      <span class="c-zoom" data-act="readCard" data-id="${c.id}" role="button" aria-label="ดูการ์ด ${esc(def.name)} เต็มใบ">🔍</span>
      ${picked ? `<span class="pick-badge">${pickBadge}</span>` : ''}
    </button>`;
}

export const SKILL_TYPE: Record<string, string> = {
  '🔵': 'อัตโนมัติ — ทำงานเองตลอดเวลา',
  '🟢': 'กดใช้ — กดปุ่มสกิลในเทิร์นของคุณ',
  '🟡': 'แปลง — ใช้การ์ดใบหนึ่งแทนการ์ดอีกชนิด',
  '🔴': 'ตอบโต้ — ทำงานเมื่อเกิดเหตุการณ์',
  '🟣': 'ตัดสิน — เกี่ยวกับการเปิดการ์ดตัดสิน',
  '⭐': 'สกิลพิเศษ — ทำงานเมื่อเงื่อนไขครบ',
  '👑': 'ทักษะจักรพรรดิ — ใช้ได้เมื่อเป็นจักรพรรดิเท่านั้น ไม่ต้องมีขุนพลก๊กเดียวกัน',
  '💗': 'กดใช้ — กดปุ่มสกิลในเทิร์นของคุณ',
  '🛡️': 'ตอบโต้ — ทำงานเมื่อกำลังจะตาย',
  '🪙': 'อัตโนมัติ — ทองคำ (❌ มีข้อเสียด้วย)',
  '⚖️': 'ดาบสองคม — มีทั้งผลดี ✅ และผลเสีย ❌ ในสกิลเดียว',
  '⚠️': 'ข้อเสีย — ผลเสียที่ติดตัวขุนพล',
};
const RANK_NAME: Record<string, string> = { commander: 'แม่ทัพ', leader: 'ผู้นำ' };

function generalInfo(v: PlayerView, playerId: string): string {
  const p = v.players.find((x) => x.id === playerId);
  if (!p) return '';
  const g = GENERALS[p.general];
  const role = p.id === v.you ? v.myRole : p.role;
  return `
    <div class="overlay" data-act="closeInfo">
      <div class="g-info gcard-info ${KINGDOM_CLASS[g.kingdom]}" data-act="noop">
        <button class="g-info-close" data-act="closeInfo" aria-label="ปิด">✕</button>
        ${generalCard(p.general, role, { hp: p.hp, maxHp: p.maxHp, art: p.godForm === 'peng' ? `${p.general}-peng` : undefined })}
        <div class="gci-owner" style="--pc:${seatColor(p)}">${p.id === v.you ? '<b>คุณ</b>' : pname(p)}${role ? ` <span class="role-chip role-${role}">${ROLE_NAMES[role]}</span>` : ''}</div>
        ${equipSlots(p, true)}
        ${p.id === v.you && v.forms.length ? formsHtml(v.forms) : ''}
      </div>
    </div>`;
}

/** จอเจ๋า's เวทแปลงกาย question, as [general, its skill options] pairs; null for any other prompt. */
function formGroups(prompt: PlayerView['prompt']): [string, { id: string; label: string }[]][] | null {
  if (prompt?.kind !== 'choose' || prompt.tap || !prompt.reason?.startsWith('เวทแปลงกาย')) return null;
  const groups = new Map<string, { id: string; label: string }[]>();
  for (const o of prompt.options ?? []) {
    const g = o.id.split(':')[0];
    if (o.id === 'no' || !GENERALS[g]) continue;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push({ id: o.id, label: o.label.slice(o.label.indexOf(':') + 1).trim() });
  }
  return groups.size ? [...groups] : null;
}

/** จอเจ๋า's เวทแปลงกาย: his forms laid out as full general cards, a button under each for each skill he may take, and a way to take none. */
function formPick(prompt: PlayerView['prompt'], marked: string[] = [], keep = ''): string {
  const groups = formGroups(prompt);
  if (!groups) return '';
  // throwing two away for a fresh one: offered only while the general deck still has cards
  const swaps = (prompt?.options ?? []).filter((o) => o.id.startsWith('swap:'));
  const order = groups.map(([g]) => g); // the forms in the order he holds them, as the option ids count them
  const swapId = marked.length ? swaps.find((o) => o.id === `swap:${marked.map((g) => order.indexOf(g)).sort().join('+')}`)?.id : undefined;
  return `<div class="overlay form-pick">
    <div class="fp-box">
      <div class="fp-title">🎭 เวทแปลงกาย</div>
      <div class="fp-sub">${keep ? `ตอนนี้ใช้สกิล <b>${esc(keep)}</b> อยู่ — เลือกสกิลใหม่มาแทนได้` : 'เลือกสกิลจากร่างแปลงมาใช้ สกิลอยู่จนกว่าจะเลือกอันใหม่มาแทน'} · ร่างที่เลือกจะถูกทิ้งไปเลย</div>
      <div class="fp-cards">${groups
        .map(
          ([g, opts]) => `<div class="fp-item">
            ${generalCard(g, null)}
            <div class="fp-btns">${opts.map((o) => `<button class="btn" data-act="choose" data-id="${esc(o.id)}">ใช้ ${esc(o.label)}</button>`).join('')}
              ${swaps.length ? `<button class="btn ghost fp-mark ${marked.includes(g) ? 'on' : ''}" data-act="formSwap" data-general="${esc(g)}">${marked.includes(g) ? '☑ เลือกทิ้งแล้ว' : '☐ เลือกทิ้งใบนี้'}</button>` : ''}</div>
          </div>`,
        )
        .join('')}</div>
      ${
        swaps.length
          ? `<div class="fp-swap">
        <span>หรือทิ้งร่างแปลงกี่ใบก็ได้ (คว่ำไว้ ไม่มีใครเห็น) แล้วสุ่มร่างใหม่ขึ้นมาเท่ากัน ก่อนเลือกสกิล — เทิร์นละครั้ง</span>
        <button class="btn" data-act="choose" data-id="${esc(swapId ?? '')}" ${swapId ? '' : 'disabled'}>🔄 ${marked.length ? `ทิ้ง ${marked.length} ใบ สุ่มใหม่ ${marked.length} ใบ` : 'ทิ้งแล้วสุ่มใหม่'}</button>
      </div>`
          : ''
      }
      <button class="btn ghost fp-skip" data-act="choose" data-id="no">${keep ? `ใช้ ${esc(keep)} ต่อ` : 'ไม่ใช้'} (เก็บร่างแปลงไว้)</button>
    </div>
  </div>`;
}

/** จอเจ๋า's forms: only he sees them, with the skills he may take from each. */
function formsHtml(forms: string[]): string {
  return `<div class="gci-forms"><b>🎭 ร่างแปลงของคุณ (คนอื่นไม่เห็น)</b>${forms
    .map((k) => {
      const g = GENERALS[k];
      const sks = g.skills.filter((x) => !['⭐', '👑', '⚖️'].includes(x.icon)).map((x) => `${skillIcon(x.icon)} ${esc(x.name)}`);
      return `<div class="gci-form"><span>${esc(g.name)}</span> <small>${sks.join(' · ') || 'ไม่มีสกิลที่ยืมได้'}</small></div>`;
    })
    .join('')}</div>`;
}

/**
 * A full general card: painted art with kingdom seal, life beads and name on it,
 * every skill printed below. `hp` / `maxHp` show current life (empty beads for lost life);
 * `bonus` adds the ruler's extra bead.
 */
export function generalCard(key: string, role: Role | null | undefined, o: { hp?: number; maxHp?: number; bonus?: boolean; art?: string } = {}): string {
  const g = GENERALS[key];
  const max = (o.maxHp ?? g.hp) + (o.bonus ? 1 : 0);
  const hp = o.hp ?? max;
  const beads = Array.from({ length: max }, (_, i) => `<i class="${i < hp ? 'on' : 'off'} ${o.bonus && i === max - 1 ? 'bonus' : ''}"></i>`).join('');
  const meta = [g.rank ? RANK_NAME[g.rank] : '', g.gender === 'f' ? 'หญิง' : 'ชาย'].filter(Boolean).join(' · ');
  return `<div class="gcard ${KINGDOM_CLASS[g.kingdom]}" data-act="zoomCard" data-general="${esc(key)}" title="แตะเพื่อขยายอ่าน">
    <div class="gc-art">${portraitHtml(o.art ?? key)}</div>
    <span class="gc-kingdom" title="ก๊ก${KINGDOM_NAME[g.kingdom]}" aria-label="ก๊ก${KINGDOM_NAME[g.kingdom]}"><img src="${import.meta.env.BASE_URL}art/kingdom-${g.kingdom}.png" alt="" draggable="false"><b class="gc-kname">ก๊ก${KINGDOM_NAME[g.kingdom]}</b></span>
    <span class="gc-hp" title="พลังชีวิต ${hp}/${max}">${beads}</span>
    <span class="gc-zoom" aria-hidden="true">🔍</span>
    <div class="gc-name"><b>${esc(g.name)}</b><small>ก๊ก${KINGDOM_NAME[g.kingdom]} · ${meta}</small></div>
    <div class="gc-skills">${g.skills
      .map(
        (s) => `<div class="gc-skill ${s.type === 'ruler' && role !== 'ruler' ? 'sk-off' : ''}" data-key="${esc(s.key)}" title="${esc(SKILL_TYPE[s.icon] ?? '')}">
          <div class="gc-sk-head">${skillIcon(s.icon)} <b>${esc(s.name)}</b>${s.type === 'ruler' ? ' <span class="gc-sk-kind">ทักษะจักรพรรดิ</span>' : ''}</div><div class="gc-sk-text">${skillLines(s.text)}</div></div>`,
      )
      .join('')}${g.rank === 'leader' ? '<div class="gc-note">⭐ มีผลเมื่อมีขุนพลก๊กเดียวกันคนอื่นยังมีชีวิต</div>' : ''}</div>
  </div>`;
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
    const left = askDeadline === null ? 0 : Math.max(0, askDeadline - Date.now());
    const must = (myPrompt.kind === 'cards' && !myPrompt.optional) || (myPrompt.kind === 'choose' && !myPrompt.options?.some((o) => o.id === 'no'));
    const clock = askDeadline === null ? '' : `<div class="ask-clock" title="${must ? 'หมดเวลาแล้วเกมจะเลือกให้' : 'หมดเวลาแล้วจะถือว่าไม่ใช้'}">⏳ ตัดสินใจภายใน <b>${Math.ceil(left / 1000)}</b> วินาที<span class="ask-bar"><i style="animation-duration:${v.timers.ask * 1000}ms;animation-delay:-${v.timers.ask * 1000 - left}ms"></i></span></div>`;
    if (myPrompt.kind === 'choose' && myPrompt.tap) {
      return `<b class="alert">${tagNames(myPrompt.reason, v)}</b>`;
    }
    if (formGroups(myPrompt)) return `<b class="alert">${tagNames(myPrompt.reason, v)}</b>`;
    if (myPrompt.kind === 'choose') {
      // a question in a box of its own, like the guard and nullify questions, so it is hard to miss
      return `<div class="ask ${askFresh ? 'fresh' : ''}">
        <div class="ask-title">${tagNames(myPrompt.reason, v)}</div>
        ${clock}
        <div class="choices">${(myPrompt.options ?? [])
          .map((o) => o.card ? `<button class="btn pick-gear" data-act="choose" data-id="${esc(o.id)}" aria-label="${esc(o.label)}" style="background-image:url('${import.meta.env.BASE_URL}art/cards-shadow/${o.card.def}.jpg')"><span>${esc(CARD_DEFS[o.card.def].name)}</span></button>` : `<button class="btn ${myPrompt.backs ? 'pick-back' : ''}" data-act="choose" data-id="${esc(o.id)}"${myPrompt.backs ? ` aria-label="${esc(o.label)}"` : ''}>${myPrompt.backs ? '' : esc(o.label)}</button>`)
          .join('')}</div>
      </div>`;
    }
    if (sel) {
      return `<b class="alert">${altMode && myPrompt.alt ? esc(myPrompt.alt.label) : tagNames(myPrompt.reason, v)}</b> เลือกแล้ว ${picked}/${sel.count}
        <button class="btn" data-act="confirm" ${picked === sel.count ? '' : 'disabled'}>${sel.label}</button>
        ${sel.optional ? '<button class="btn ghost" data-act="pass">ไม่เลือก</button>' : ''}
        ${clock}
        ${altMode ? '<button class="btn ghost" data-act="alt">กลับ</button>' : ''}`;
    }
    const fits = [...v.hand, ...v.plans].filter((c) => !myPrompt.taken?.includes(c.id) && answersPrompt(me, myPrompt.kind, c, myPrompt.about, myPrompt.guardAlso, myPrompt.heartOnly));
    const name = PROMPT_NAME[myPrompt.kind] ?? '';
    if (autoSkip) return `<span class="muted">ไม่มีการ์ด${esc(name)} — ข้ามให้อัตโนมัติ</span>`;
    return `<div class="ask ${askFresh ? 'fresh' : ''}">
      <div class="ask-title">${tagNames(myPrompt.reason, v)}</div>
      ${clock}
      <div class="ask-actions">
        ${fits.map((c) => `<button class="btn" data-act="card" data-id="${c.id}">ใช้ ${cardMini(c)}</button>`).join('')}
        ${myPrompt.alt ? `<button class="btn ghost" data-act="alt">${esc(myPrompt.alt.label)}</button>` : ''}
        ${myPrompt.pay ? `<button class="btn" data-act="pay">${esc(myPrompt.pay.label)}</button>` : ''}
        <button class="btn ghost" data-act="pass">${fits.length || myPrompt.pay ? 'ไม่ใช้ (ข้าม)' : 'ข้าม'}</button>
      </div>
      ${fits.length ? '' : `<div class="ask-note">คุณไม่มีการ์ด${esc(name)} (คนอื่นไม่เห็นข้อความนี้)</div>`}
    </div>`;
  }
  if (v.prompt) {
    const group = v.prompt.group ?? [];
    if (group.length > 1 || (group.length && v.prompt.kind !== 'nullify')) {
      const names = v.players.filter((x) => group.includes(x.id)).map((x) => who(x, v)).join(' ');
      // everyone asked the same thing: say what; different skills at once: just who is thinking
      const kinds = new Set(Object.values(v.prompt.asks ?? {}).map((x) => x.kind));
      const own = PROMPT_NAME[v.prompt.kind];
      if (kinds.size > 1 || !own) return `รอ ${names} ตัดสินใจ (ทุกคนตอบพร้อมกัน)…`;
      if (v.prompt.kind === 'elixir') {
        const dying = v.players.find((x) => x.id === v.prompt!.about);
        return `${dying ? who(dying, v) : ''} กำลังจะตาย — รอ ${names} ตัดสินใจว่าจะใช้ยาวิเศษไหม (ทุกคนตอบพร้อมกัน)…`;
      }
      const what = v.prompt.kind === 'nullify' ? 'ว่าจะยับยั้งไหม' : `ว่าจะใช้${own}ไหม`;
      const head = v.prompt.kind === 'nullify' ? v.prompt.reason.replace(/ — .*$/, '') : v.prompt.reason.replace(/! .*$/, '').replace('โจมตีคุณ', 'โจมตี');
      return `${tagNames(head, v)} — รอ ${names} ตัดสินใจ${what} (ทุกคนตอบพร้อมกัน)…`;
    }
    const p = v.players.find((x) => x.id === v.prompt!.player)!;
    if (v.prompt.judging) return `🎴 รอ ${who(p, v)} ตัดสินใจว่าจะเปลี่ยนผลตัดสินไหม…`;
    return `รอ ${who(p, v)} ตัดสินใจ…`;
  }
  if (myTurn) {
    if (skill) {
      if (skillReady) return `<b>${esc(skill.label)}</b> — เลือกเป้าหมาย (กรอบสีทอง) <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
      return `<b>${esc(skill.label)}</b> — เลือกการ์ด ${picked}/${skill.count}
        <button class="btn" data-act="confirm" ${sel && picked === sel.count ? '' : 'disabled'}>${skill.target ? 'ต่อไป' : 'ใช้สกิล'}</button>
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    if (selCard && !CARD_DEFS[selCard.def].needsTarget) {
      const d = CARD_DEFS[selCard.def];
      const slot = (d as { slot?: string }).slot;
      const worn = slot ? (me.equip as Record<string, Card | null | undefined>)[slot] : undefined;
      return `ใช้ <b>${esc(d.name)}</b>?${worn ? ` <span class="replace-note">(แทน ${esc(CARD_DEFS[worn.def].name)} ที่สวมอยู่)</span>` : ''}
        <button class="btn confirm-play" data-act="play-sel">ใช้การ์ด</button>
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    if (selCard) {
      return `${kindOf(selCard) === 'elixir' ? 'แตะกรอบของ<b>ตัวเอง</b>หรือ<b>ผู้เล่นที่บาดเจ็บ</b> เพื่อใช้ <b>ยาวิเศษ</b> (กรอบสีทอง)' : `เลือกเป้าหมายสำหรับ <b>${esc(CARD_DEFS[selCard.def].name)}</b> (กรอบสีทอง)`}
        <button class="btn ghost" data-act="cancel">ยกเลิก</button>`;
    }
    const left = strikeLimit(me) - me.strikesUsed;
    return `<div class="turn-bar">
      <div class="turn-main">
        <div><b>ตาของคุณ</b> แตะการ์ดเพื่อเล่น
          <span class="strike-note" title="เล่นการ์ดอื่นให้ครบก่อน แล้วค่อยโจมตี">⚔️ ${left === Infinity ? 'โจมตีได้ไม่จำกัด' : left > 1 ? `โจมตีได้อีก ${left} ครั้ง` : 'โจมตีแล้วจบช่วงเล่น'}</span></div>
      </div>
      <span class="end-hint">ปุ่ม <b>จบเทิร์น</b> อยู่มุมขวาเหนือกรอบขุนพลของคุณ ➘</span>
    </div>`;
  }
  const cur = v.players[v.current];
  const nx = nextAlive(v, v.current);
  return `ตาของ ${who(cur, v)} (ลำดับที่ ${cur.seat + 1})…${nx && nx.id !== cur.id ? ` <span class="muted">· ถัดไป: ${who(nx, v)}</span>` : ''}`;
}

function iWon(v: PlayerView): boolean {
  return sideWon(v.winner, v.myRole, !!v.players.find((p) => p.id === v.you)?.alive);
}

/** End-of-game summary: winning side's emblem, play time, then every seat with its role. */
function overlay(v: PlayerView) {
  const won = iWon(v);
  const w = v.winner!;
  const ordered = [...v.players].sort((a, b) => Number(sideWon(w, b.role, b.alive)) - Number(sideWon(w, a.role, a.alive)));
  const rows = ordered
    .map((p) => {
      const win = sideWon(w, p.role, p.alive);
      const r = p.role;
      return `<li class="fr ${win ? 'win' : 'lose'} ${p.alive ? '' : 'dead'} ${p.id === v.you ? 'me' : ''}" style="--pc:${seatColor(p)}">
        <span class="final-portrait">${portraitHtml(p.general)}</span>
        <span class="fr-body">
          <span class="fr-name">${p.id === v.you ? '<b>คุณ</b>' : pname(p)}</span>
          <span class="fr-gen">${esc(GENERALS[p.general].name)}${p.alive ? '' : ' · ☠️ ตายแล้ว'}</span>
        </span>
        ${r ? `<span class="role-chip role-${r}">${ROLE_ICON[r]} ${ROLE_NAMES[r]}</span>` : ''}
        <span class="fr-mark">${win ? '🏆' : ''}</span>
      </li>`;
    })
    .join('');
  return `
    <div class="overlay">
      <div class="dialog result ${won ? 'won' : 'lost'}">
        <div class="res-hero" style="background-image:url('${roleArt(w)}')">
          <div class="res-shade">
            <div class="res-title">${won ? 'ชัยชนะ!' : 'พ่ายแพ้'}</div>
            <div class="res-sub">${WINNER_TEXT[w]}</div>
          </div>
        </div>
        <div class="res-stats">
          ${v.startedAt ? `<span>⏱ <b>${longDuration((v.endedAt ?? Date.now()) - v.startedAt)}</b></span>` : ''}
          <span>🔄 <b>${v.turn}</b> เทิร์น</span>
          <span>👥 <b>${v.players.length}</b> คน</span>
        </div>
        <ul class="final">${rows}</ul>
        <button class="btn res-home" data-act="leave">กลับหน้าแรก</button>
      </div>
    </div>`;
}

/** The next living player after seat `from`, in turn order. */
function nextAlive(v: PlayerView, from: number): PublicPlayer | null {
  const n = v.players.length;
  for (let i = 1; i <= n; i++) {
    const p = v.players[(from + i) % n];
    if (p.alive) return p;
  }
  return null;
}

/** A strip under the top bar: everyone in turn order, who is playing now and who is next. */
function turnOrder(v: PlayerView) {
  const nx = nextAlive(v, v.current);
  const items = v.players
    .map((p, i) => {
      const now = i === v.current && v.phase !== 'over';
      const next = !now && nx?.id === p.id && v.phase !== 'over';
      const cls = [now ? 'now' : '', next ? 'next' : '', p.alive ? '' : 'dead', p.id === v.you ? 'me' : ''].join(' ');
      return `<li class="${cls}" style="--pc:${seatColor(p)}"><span class="to-no">${i + 1}</span>${p.id === v.you ? 'คุณ' : pname(p)}${
        now ? ' <em>▶ กำลังเล่น</em>' : next ? ' <em>ถัดไป</em>' : ''
      }</li>`;
    })
    .join('<li class="to-arrow">→</li>');
  return `<div class="turn-order"><span class="to-label">ลำดับการเล่น</span><ol>${items}<li class="to-arrow" title="ครบรอบแล้ววนกลับไปคนแรก">↻</li></ol></div>`;
}

/** A short banner in the middle of the screen when a new player's turn begins. */
function turnBanner(v: PlayerView) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const cur = v.players[v.current];
  if (!cur) return;
  document.querySelectorAll('.turn-banner').forEach((e) => e.remove());
  const el = document.createElement('div');
  el.className = `turn-banner ${cur.id === v.you ? 'mine' : ''}`;
  el.innerHTML = cur.id === v.you ? `<small>ลำดับที่ ${cur.seat + 1}</small>ถึงตาคุณแล้ว!` : `<small>ลำดับที่ ${cur.seat + 1}</small>ตาของ <span style="color:${seatColor(cur)}">${pname(cur)}</span>`;
  document.body.appendChild(el);
  const a = el.animate(
    [
      { transform: 'translate(-50%,-50%) scale(0.7)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
    ],
    { duration: paced(cur.id === v.you ? 1600 : 1200) },
  );
  a.finished.then(() => el.remove(), () => el.remove());
}

const ROLE_ICON: Record<Role, string> = { ruler: '👑', loyal: '🛡️', rebel: '⚔️', spy: '🎭' };

/** Before generals: the role cards lie face down and everyone takes one at the same time, first tap first served. */
function roleScreen(v: PlayerView): string {
  const myTurn = !v.roleDrawn;
  const humansLeft = v.players.filter((p) => !p.isBot && v.drawOrder.includes(p.id));
  const taken = new Set(v.roleTaken ?? []);
  const counts = new Map<Role, number>();
  for (const r of v.roleSet) counts.set(r, (counts.get(r) ?? 0) + 1);
  const order = [...v.players.filter((p) => !p.isBot), ...v.players.filter((p) => p.isBot)];
  return `
    <header class="topbar">
      <div><b>จับชะตา</b> · หยิบการ์ดบทบาท</div>
      <button class="btn small ghost" data-act="leave">ออก</button>
    </header>
    <div class="role-draw">
      <div class="status ${myTurn ? 'my-turn' : ''}">${
        myTurn
          ? '<b>หยิบการ์ดบทบาทได้เลย 1 ใบ — ทุกคนหยิบพร้อมกัน ใครกดก่อนได้ใบนั้น!</b>'
          : humansLeft.length
            ? `คุณหยิบแล้ว · รอ <b>${humansLeft.map((p) => esc(p.name)).join(', ')}</b> หยิบการ์ด…`
            : 'คุณหยิบแล้ว · บอทกำลังหยิบใบที่เหลือ…'
      }</div>
      <div class="role-pile ${myTurn ? 'live' : ''}">${Array.from({ length: v.roleCards }, (_, i) => {
        const tilt = (i - (v.roleCards - 1) / 2) * 4;
        const gone = taken.has(i);
        return `<button class="role-back ${gone ? 'gone' : ''}" style="--tilt:${tilt}deg" ${myTurn && !gone ? `data-act="drawRole" data-index="${i}"` : 'disabled'} aria-label="การ์ดบทบาทใบที่ ${i + 1}${gone ? ' (มีคนหยิบแล้ว)' : ''}">
        </button>`;
      }).join('')}</div>
      <div class="role-info">
        <div class="role-mix"><span class="muted">ในกองมี</span> ${[...counts]
          .map(([r, n]) => `<span class="role-chip role-${r}">${ROLE_ICON[r]} ${ROLE_NAMES[r]} ×${n}</span>`)
          .join(' ')}</div>
        <ol class="draw-order">${order
          .map((p) => {
            const done = !v.drawOrder.includes(p.id);
            const now = !done && (!p.isBot || !humansLeft.length);
            const pub = p.role === 'ruler';
            return `<li class="${now ? 'now' : ''} ${done ? 'done' : ''}">${p.id === v.you ? 'คุณ' : pname(p)}
              <span>${pub ? '👑 จักรพรรดิ' : done ? '✓ หยิบแล้ว' : now ? 'กำลังหยิบ…' : 'รอ'}</span></li>`;
          })
          .join('')}</ol>
        <p class="muted small-note">บทบาทของคนอื่นเป็นความลับ ยกเว้นจักรพรรดิที่ต้องเปิดให้ทุกคนเห็น ผู้เล่นจริงทุกคนหยิบพร้อมกัน ใครกดก่อนได้ใบนั้น แล้วบอทหยิบใบที่เหลือ</p>
      </div>
    </div>`;
}

/** The moment you turn your role card over. */
function roleReveal(v: PlayerView, animate: boolean): string {
  const r = v.myRole;
  return `
    <div class="overlay role-reveal">
      <div class="role-card3d ${animate ? 'anim' : ''}">
      <div class="role-backface" aria-hidden="true"></div>
      <div class="role-face role-${r}">
        <div class="rf-art" style="background-image:url('${roleArt(r)}')">
          <div class="rf-banner"><div class="rf-label">ชะตาของคุณคือ</div><div class="rf-name">${ROLE_ICON[r]} ${ROLE_NAMES[r]}</div></div>
        </div>
        <div class="rf-goal">${esc(ROLE_GOAL[r])}</div>
        ${r === 'ruler' ? '<div class="rf-note">จักรพรรดิเปิดเผยตัวให้ทุกคนเห็น และได้เล่นเป็นคนแรก</div>' : '<div class="rf-note">เก็บเป็นความลับ คนอื่นไม่รู้ว่าคุณเป็นใคร</div>'}
        <button class="btn" data-act="roleOk">รับทราบ</button>
      </div>
      </div>
    </div>`;
}

function leaveDialog(): string {
  return `
    <div class="overlay leave-box">
      <div class="dialog">
        <h2>ออกจากเกม?</h2>
        <p class="muted">เกมที่เล่นอยู่จะจบลง กลับไปหน้าแรก</p>
        <div class="row" style="justify-content:center">
          <button class="btn" data-act="leave">ออกจากเกม</button>
          <button class="btn ghost" data-act="stay">เล่นต่อ</button>
        </div>
      </div>
    </div>`;
}


/** One colour per seat, so a name looks the same everywhere in the log. */
/** One colour per seat: plaque frame, name tags in prompts, log and turn order. */
const SEAT_COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#b197fc', '#ff922b', '#3bc9db', '#f783ac', '#a9e34b'];
const seatColor = (p: { seat: number }) => SEAT_COLORS[p.seat % SEAT_COLORS.length];

/** A coloured name tag ("คุณ" for yourself). */
function who(p: PublicPlayer, v: PlayerView) {
  const me = p.id === v.you;
  return `<b class="who${me ? ' me' : ''}" style="--c:${seatColor(p)}">${me ? 'คุณ' : pname(p)}</b>`;
}

/** Escape plain text and turn every player name in it into a coloured name tag. */
function tagNames(text: string, v: PlayerView | null): string {
  const out = esc(text);
  const players = v?.players ?? [];
  if (!players.length) return out;
  const names = [...players].sort((a, b) => b.name.length - a.name.length);
  const re = new RegExp(names.map((p) => esc(p.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return out.replace(re, (m) => who(players.find((x) => esc(x.name) === m)!, v!));
}

/**
 * Where each opponent sits on a phone: a 3-column ring that starts beside you on the left,
 * climbs up, crosses the top and comes back down on the right (the player before you).
 */
const RING: Record<number, [number, number][]> = {
  1: [[1, 2]],
  2: [[1, 1], [1, 3]],
  3: [[2, 1], [1, 2], [2, 3]],
  4: [[2, 1], [1, 1], [1, 3], [2, 3]],
  5: [[2, 1], [1, 1], [1, 2], [1, 3], [2, 3]],
  6: [[3, 1], [2, 1], [1, 1], [1, 3], [2, 3], [3, 3]],
  7: [[3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3]],
};
/**
 * Wide screens: an upside-down U. Up to three seats run across the top in the middle;
 * the rest hang down the left side (bottom to top, so turn order climbs it) and then the right side.
 */
function wideLayout(n: number): { cols: number; seats: [number, number][] } {
  const top = Math.min(3, n);
  const rest = n - top;
  const left = Math.ceil(rest / 2);
  const right = rest - left;
  const c0 = left ? 2 : 1;
  const seats: [number, number][] = [];
  for (let k = 0; k < left; k++) seats.push([1 + left - k, 1]);
  for (let k = 0; k < top; k++) seats.push([1, c0 + k]);
  for (let k = 0; k < right; k++) seats.push([2 + k, c0 + top]);
  return { cols: (left ? 1 : 0) + top + (right ? 1 : 0), seats };
}
/** The empty middle of the ring (rows), where the turn-direction marker goes. */
const RING_HUB: Record<number, [number, number] | null> = { 1: null, 2: null, 3: [2, 2], 4: [1, 2], 5: [2, 2], 6: [1, 3], 7: [2, 3] };

/** A player's display name: bots get a 🤖 icon instead of the word "bot". */
function pname(p: { name: string; isBot: boolean }) {
  return `${p.isBot ? '🤖 ' : ''}${esc(p.name)}`;
}

/** Sort a log line into a kind, for its colour and icon. */
function logKind(l: string): [string, string] {
  if (/^☠|🏆/.test(l)) return ['death', '☠'];
  if (/เสียพลังชีวิต|💥|ใกล้ตาย|ฟ้าผ่า/.test(l)) return ['dmg', '💥'];
  if (/ฟื้นพลังชีวิต|กลับมามีพลังชีวิต|พลังชีวิตกลับมา|ยาวิเศษ|🍑|🌿/.test(l)) return ['heal', '❤️'];
  if (/ยับยั้ง|ถูกยับยั้ง|ป้องกันได้|ยกเลิกการโจมตี|ตั้งรับ|🚫/.test(l)) return ['block', '🛡️'];
  if (/โจมตี|ประลอง/.test(l)) return ['attack', '⚔️'];
  if (/จั่ว|ได้การ์ด|เก็บ/.test(l)) return ['draw', '🃏'];
  if (/สวมใส่/.test(l)) return ['', '🧰'];
  if (/จบช่วงเล่นการ์ด|ข้ามช่วง/.test(l)) return ['', '⏭️'];
  if (/ทิ้ง|ปล้น|เผา/.test(l)) return ['lose', '🗑️'];
  return ['', '•'];
}

/** Turn a plain log line into readable HTML: icon, coloured name tags, a turn divider. */
function logLine(l: string, v: PlayerView | null, fresh: boolean) {
  const turn = /^— เทิร์นที่ (\d+): (.+?) \((.+)\)$/.exec(l);
  const tag = (text: string) => tagNames(text, v);
  if (turn) {
    return `<li class="turn-div${fresh ? ' fresh' : ''}"><span>เทิร์นที่ ${turn[1]}</span> ตาของ ${tag(turn[2])} <small>(${esc(turn[3])})</small></li>`;
  }
  const [kind, icon] = logKind(l);
  // move a leading emoji into the icon column
  const lead = /^(\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*|→)\s*/u.exec(l);
  const text = lead ? l.slice(lead[0].length) : l;
  const ic = lead && lead[1] !== '→' ? lead[1] : icon;
  return `<li class="ln ${kind}${fresh ? ' fresh' : ''}"><span class="ic">${ic}</span><span class="tx">${tag(text)}</span></li>`;
}

/** Questions that run on a clock, and how long the clock is. */
const TIMED_ASKS = new Set(['guard', 'nullify']);
/** Seconds before the floating deck draws for you. */
/** True for the first drawing of a new question only, so its box pops in once and not on every redraw. */
let askFresh = false;
/** The current question is being skipped for you (bot game, nothing to answer with). */
let autoSkip = false;

/** Whether you hold anything that answers the current guard / nullify question. */
function canAnswer(v: PlayerView): boolean {
  const p = v.prompt;
  const me = v.players.find((x) => x.id === v.you);
  if (!p || !me) return false;
  if (p.alt || p.pay) return true;
  return [...v.hand, ...v.plans].some((c) => !p.taken?.includes(c.id) && answersPrompt(me, p.kind, c, p.about, p.guardAlso, p.heartOnly));
}
/** Clicks on answer buttons this soon after a new question are ignored (they were aimed at the old one). */
const GUARD_MS = 600;
const ANSWER_ACTS = new Set(['pass', 'confirm', 'choose', 'respond', 'card', 'alt', 'pay']);
/** When the current timed question runs out (shared with the status renderer). */
let askDeadline: number | null = null;

/** Three fixed slots on every plaque: weapon, armor, horse. Empty slots stay visible and dim. */
function equipSlots(p: PublicPlayer, tappable = false) {
  const slot = (key: string, icon: string, label: string, c: Card | undefined, extra = '') =>
    c
      ? `<span class="eq-slot on eq-${key.replace(/\d|Plus|Minus/, '')} ${tappable ? 'tap' : ''}" ${tappable ? `data-act="gear" data-pid="${esc(p.id)}" data-slot="${key}"` : ''} title="${esc(CARD_DEFS[c.def].name)}: ${esc(CARD_DEFS[c.def].text)}"><i>${icon}</i><b>${esc(CARD_DEFS[c.def].name)}</b>${extra}</span>`
      : `<span class="eq-slot" title="ยังไม่มี${label}"><i>${icon}</i><b>${label}</b></span>`;
  const w = p.equip.weapon;
  const range = w && CARD_DEFS[w.def].range ? `<small>ระยะ ${CARD_DEFS[w.def].range}${WEAPON_TAG[w.def] ? ` · ${WEAPON_TAG[w.def]}` : ''}</small>` : '';
  const horseKey = p.equip.horsePlus ? 'horsePlus' : 'horseMinus';
  const horse = p.equip.horsePlus ?? p.equip.horseMinus;
  const hx = p.equip.horseMinus ? `<small>+${CARD_DEFS[p.equip.horseMinus.def].reach ?? 1} ระยะ</small>` : p.equip.horsePlus ? '<small>คนอื่น −1</small>' : '';
  const w2 = p.equip.weapon2;
  const second = w2 ? slot('weapon2', '⚔️', 'ดาบเล่มที่สอง', w2, WEAPON_TAG[w2.def] ? `<small>${WEAPON_TAG[w2.def]}</small>` : '') : '';
  return `<div class="p-equip slots${w2 ? ' twin' : ''}">${slot('weapon', '⚔️', 'อาวุธ', w, range)}${second}${slot('armor', '🛡️', 'เกราะ', p.equip.armor)}${slot(horseKey, '🐎', 'ม้า', horse, hx)}</div>`;
}

const SLOT_NAME: Record<string, string> = { weapon: 'อาวุธ', weapon2: 'ดาบเล่มที่สอง', armor: 'เกราะ', horsePlus: 'ม้า (ป้องกัน)', horseMinus: 'ม้า (บุก)' };

/** Tap a worn item: what it is and what it does. */
function gearInfo(v: PlayerView, pid: string, slot: string): string {
  const p = v.players.find((x) => x.id === pid);
  const delayedId = slot.startsWith('delay:') ? Number(slot.slice(6)) : null;
  const c = (delayedId !== null ? p?.delayed.find((x) => x.id === delayedId) : p?.equip[slot as keyof typeof p.equip]) as Card | undefined;
  if (!p || !c) return '';
  const def = CARD_DEFS[c.def];
  const kindLabel = delayedId !== null ? `กลยุทธ์หน่วงเวลา · ${DELAY_HINT[kindOf(c)] ?? 'ตัดสินตอนเริ่มเทิร์น'}` : (SLOT_NAME[slot] ?? '');
  const parts = def.text.split(' · ');
  return `
    <div class="overlay" data-act="closeGear">
      <div class="gear-info" data-act="noop">
        <button class="g-info-close" data-act="closeGear" aria-label="ปิด">✕</button>
        ${cardFace(c, 'gear-face')}
        <div class="gear-body">
          <div class="gear-kind">${kindLabel} · ${p.id === v.you ? 'ของคุณ' : delayedId !== null ? `อยู่หน้า ${pname(p)}` : `สวมโดย ${pname(p)}`}</div>
          <h3>${esc(def.name)}</h3>
          ${def.range ? `<div class="gear-range">ระยะโจมตี <b>${def.range}</b></div>` : ''}
          ${parts
            .map((s) => s.replace(/^อาวุธ ระยะ \d+$/, '').trim())
            .filter(Boolean)
            .map((s) => {
              const m = /^([^:]{2,16}):\s*(.+)$/.exec(s);
              return m && m[1] !== 'อาวุธ' ? `<p class="gear-power"><b>✦ ${esc(m[1])}</b><br>${esc(m[2])}</p>` : `<p>${esc(s.replace(/^อาวุธ:\s*/, ''))}</p>`;
            })
            .join('')}
        </div>
      </div>
    </div>`;
}

/** A weapon's power in two words, for its equipment slot. */
const WEAPON_TAG: Record<string, string> = {
  ironSword: 'ปลดอาวุธ',
  longSpear: 'แทงตกม้า',
  greatBow: 'ศรเพลิง',
  repeater: 'โจมตีไม่จำกัด',
  piercer: 'ทะลวงเกราะ',
  thunderSword: 'ฟ้าผ่าตามดาบ',
  bloodSword: 'แลกเลือด',
  veilBow: 'ม่านศร',
};

/** The running game clock for the top bar. */
function clockHtml(v: PlayerView) {
  if (!v.startedAt) return '';
  return `<span class="game-clock" title="เวลาที่เล่นไปแล้ว">⏱ <b>${shortDuration((v.endedAt ?? Date.now()) - v.startedAt)}</b></span>`;
}

/** 75 000 ms -> "1:15", an hour or more -> "1:02:03". */
function shortDuration(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** 1 395 000 ms -> "23 นาที 15 วินาที". */
function longDuration(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h && `${h} ชั่วโมง`, m && `${m} นาที`, `${s} วินาที`].filter(Boolean).join(' ');
}

/**
 * Every general card keeps one size: shrink each skill box's text until it fits.
 * Skills too long for the usual box are cut short here; the enlarged card (zoomCard) has them in full.
 * Runs after each render.
 */
export function fitCards(scope: ParentNode) {
  scope.querySelectorAll<HTMLElement>('.gc-skills').forEach((box) => {
    // a general opened during play: every skill; cards in a list: short, so the art stays in view
    if (box.closest('.gcard-info')) return fitBox(box, 13, 5, 7.5, 50);
    fitBox(box, 13, 6, 6, 33);
    if (!box.classList.contains('more')) return;
    for (const mode of ['brief two', 'brief', 'names']) {
      box.classList.add(...mode.split(' '));
      fitBox(box, 13, 8, 8, 33);
      if (!box.classList.contains('more')) return;
      if (mode !== 'names') box.classList.remove('brief', 'two');
    }
    fitBox(box, 13, 5, 5, 33);
  });
}

/** Fit one skill box: smaller letters down to `comfy`, then a taller box up to `tallest` %, then letters down to `min`. */
function fitBox(box: HTMLElement, start: number, min: number, comfy: number, tallest: number) {
  const card = box.closest<HTMLElement>('.gcard');
  const over = () => box.scrollHeight > box.clientHeight + 1;
  let size = start;
  const shrink = (to: number) => {
    while (size > to && over()) {
      size -= 0.5;
      box.style.fontSize = `${size}px`;
    }
  };
  card?.style.removeProperty('--skh');
  box.style.fontSize = `${size}px`;
  shrink(comfy);
  for (let h = 36; card && h <= tallest && over(); h += 3) card.style.setProperty('--skh', `${h}%`);
  shrink(min);
  box.classList.toggle('more', over());
}

/** จูกัดเหลียงเทพ's stars, for his eyes only; in his own turn also his hand, to trade card for card. */
function starsBox(v: PlayerView, myTurn: boolean, marked: Set<number>): string {
  const cards = (list: Card[], free: (c: Card) => boolean) => `<div class="star-cards">${list.map((c) => handCard(c, free(c), false, marked.has(c.id), 'star')).join('')}</div>`;
  const nStars = v.stars.filter((c) => marked.has(c.id)).length;
  const nHand = v.hand.filter((c) => marked.has(c.id)).length;
  const ok = nStars > 0 && nStars === nHand;
  return `<div class="overlay form-pick stars-view" data-act="closeStars">
    <div class="fp-box" data-act="noop">
      <div class="fp-title">🌟 ดวงดาวของคุณ (${v.stars.length}/${MAX_STARS})</div>
      <div class="fp-sub">${myTurn ? 'แตะเลือกดวงดาวกับการ์ดในมือจำนวนเท่ากัน แล้วกดแลก' : 'คุณเห็นได้คนเดียว — แลกกับการ์ดในมือได้ในเทิร์นของคุณ'}</div>
      ${cards(v.stars, () => true)}
      ${
        myTurn
          ? `<div class="star-hand">🂠 การ์ดในมือ (${v.hand.length})</div>
      ${v.hand.length ? cards(v.hand, (c) => c.id !== v.sealed) : '<div class="fp-sub">ไม่มีการ์ดในมือให้แลก</div>'}
      <div class="star-go"><button class="btn" data-act="starSwap" ${ok ? '' : 'disabled'}>🔄 แลก ${ok ? `${nStars} ใบ` : `(ดวงดาว ${nStars} · มือ ${nHand})`}</button>`
          : '<div class="star-go">'
      }
      <button class="btn ghost" data-act="closeStars">ปิด</button></div>
    </div>
  </div>`;
}

/** จอเจ๋า's own forms, face up, for his eyes only: open any time from the tag on his plaque. */
function myFormsView(v: PlayerView) {
  document.querySelector('.forms-view')?.remove();
  if (!v.forms.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'overlay form-pick forms-view';
  wrap.innerHTML = `<div class="fp-box">
    <div class="fp-title">🂠 ร่างแปลงของคุณ (${v.forms.length} ใบ)</div>
    <div class="fp-sub">คุณเห็นได้คนเดียว — ตอนเริ่มเทิร์นเลือกสกิลธรรมดาจากใบใดใบหนึ่งมาใช้ได้ แล้วร่างใบนั้นจะถูกทิ้งไป</div>
    <div class="fp-cards">${v.forms.map((g) => `<div class="fp-item">${generalCard(g, null)}</div>`).join('')}</div>
    <button class="btn ghost fp-skip">ปิด</button>
  </div>`;
  wrap.addEventListener('click', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.gcard');
    if (card) {
      e.stopPropagation();
      return zoomCard(card);
    }
    wrap.remove();
  });
  document.body.appendChild(wrap);
  fitCards(wrap);
}

/** จอเจ๋า's borrowed skill: the form's general card, big, with the skill he took marked and the rest dimmed. */
function formSkillCard(general: string, key: string, v: PlayerView, pid?: string) {
  if (!GENERALS[general]) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = generalCard(general, null);
  zoomCard(tmp.firstElementChild as HTMLElement);
  const box = document.querySelector<HTMLElement>('.gzoom');
  if (!box) return;
  box.querySelectorAll<HTMLElement>('.gc-skill').forEach((x) => x.classList.toggle(x.dataset.key === key ? 'sk-chosen' : 'sk-off', true));
  box.querySelector('.sk-chosen')?.scrollIntoView({ block: 'nearest' });
  const who = v.players.find((x) => x.id === pid);
  const sk = GENERALS[general].skills.find((x) => x.key === key);
  const note = document.createElement('div');
  note.className = 'gzoom-note';
  note.innerHTML = `🎭 ${who ? `${pname(who)}${who.id === v.you ? ' (คุณ)' : ''}` : 'จอเจ๋า'} แปลงเป็น<b>${esc(GENERALS[general].name)}</b> ใช้สกิล <b>${esc(sk?.name ?? '')}</b> จนกว่าจะเลือกสกิลใหม่`;
  box.insertBefore(note, box.querySelector('.gcard'));
}

/** The magnifier on a card: the whole card, big, with its full rules. Closes on a tap anywhere or Esc. */
function readCard(c: Card) {
  document.querySelector('.gzoom')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'gzoom card-zoom';
  wrap.innerHTML = `<button class="gzoom-close" aria-label="ปิด">✕</button>${cardFace(c, 'zoom-face')}`;
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const close = () => {
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  };
  wrap.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
}

/** The enlarged card's skill box: small and scrolling, or opened to show every skill. Kept for the next card. */
let allSkills = false;

/** Tap a general card: show it big, full screen, so the skills are easy to read. */
export function zoomCard(card: HTMLElement, v?: PlayerView) {
  document.querySelector('.gzoom')?.remove();
  const key = card.dataset.general!;
  const pickBtn = card.closest<HTMLElement>('[data-act="pick"]');
  const wrap = document.createElement('div');
  wrap.className = 'gzoom';
  const big = card.cloneNode(true) as HTMLElement;
  big.classList.add('big');
  big.removeAttribute('data-act');
  big.removeAttribute('title');
  wrap.innerHTML = `<button class="gzoom-close" aria-label="ปิด">✕</button>`;
  wrap.appendChild(big);
  if (pickBtn && v && v.prompt?.player === v.you) {
    const go = document.createElement('button');
    go.className = 'btn gzoom-pick';
    go.textContent = `เลือก ${GENERALS[key].name}`;
    go.addEventListener('click', (e) => {
      e.stopPropagation();
      wrap.remove();
      document.querySelector<HTMLElement>(`[data-act="pick"][data-general="${CSS.escape(key)}"] .gpick-go`)?.click();
    });
    wrap.appendChild(go);
  }
  wrap.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('.gzoom-pick')) wrap.remove();
  });
  document.body.appendChild(wrap);
  const box = big.querySelector<HTMLElement>('.gc-skills')!;
  box.classList.remove('brief', 'two', 'names');
  const toggle = document.createElement('button');
  toggle.className = 'gc-expand';
  const more = () => box.classList.toggle('more', box.scrollTop + box.clientHeight < box.scrollHeight - 4);
  const fit = () => {
    big.classList.remove('tall');
    fitBox(box, 19, 14, 14, 33);
    // everything already fits the small box: nothing to open up
    toggle.hidden = !box.classList.contains('more');
    if (allSkills && !toggle.hidden) {
      fitBox(box, 19, 12, 14, 72);
      if (box.classList.contains('more')) {
        big.classList.add('tall');
        fitBox(box, 19, 12, 14, 78);
      }
    }
    toggle.textContent = allSkills ? '▼ ย่อสกิล' : '▲ ดูสกิลทั้งหมด';
    toggle.setAttribute('aria-expanded', String(allSkills));
    box.scrollTop = 0;
    more();
  };
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    allSkills = !allSkills;
    fit();
  });
  box.addEventListener('scroll', more, { passive: true });
  big.appendChild(toggle);
  fit();
}
