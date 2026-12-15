import type { ChatChannel, ChatMsg } from './clients';
import { esc } from './dom';
import { sfx } from './sound';

export interface ChatWho {
  name: string;
  color: string;
}

const QUICK = ['👍', '555', 'เก่งมาก!', 'ช่วยด้วย!', 'ขอโทษ 🙏', 'รอแป๊บ'];
const MAX = 120;

/**
 * The table chat: a round button that opens a chat window (kept outside the board, so redraws never
 * take away what you are typing), and a speech bubble
 * over the speaker's portrait for each new message.
 */
export function createChat(channel: ChatChannel, who: (uid: string) => ChatWho | null) {
  const panel = document.createElement('div');
  panel.className = 'chat-panel';
  panel.innerHTML = `
    <div class="chat-head">💬 แชท <button type="button" class="chat-close" data-c="close" aria-label="ปิดแชท">✕</button></div>
    <ol class="chat-list"><li class="chat-empty">ยังไม่มีข้อความ ทักทายเพื่อนๆ ได้เลย</li></ol>
    <div class="chat-quick">${QUICK.map((q) => `<button type="button" class="chat-chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="chat-form"><input class="chat-input" maxlength="${MAX}" placeholder="พิมพ์ข้อความ..." enterkeyhint="send" autocomplete="off"><button class="btn small" type="submit">ส่ง</button></form>`;
  // the round button that opens the chat, and a see-through layer behind the open chat: tap it to close
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'chat-fab';
  fab.setAttribute('aria-label', 'เปิดแชท');
  fab.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="8.5" cy="9.6" r="1.2" fill="currentColor"/><circle cx="12" cy="9.6" r="1.2" fill="currentColor"/><circle cx="15.5" cy="9.6" r="1.2" fill="currentColor"/></svg><span class="chat-badge" hidden>0</span>`;
  const scrim = document.createElement('div');
  scrim.className = 'chat-scrim';
  const bubbles = document.createElement('div');
  bubbles.className = 'chat-bubbles';
  document.body.append(scrim, panel, fab, bubbles);
  fab.addEventListener('click', () => (isOpen() ? hide() : show()));
  scrim.addEventListener('click', () => hide());
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen()) hide();
  };
  addEventListener('keydown', onKey);

  const list = panel.querySelector<HTMLOListElement>('.chat-list')!;
  const input = panel.querySelector<HTMLInputElement>('.chat-input')!;
  const badge = fab.querySelector<HTMLElement>('.chat-badge')!;
  /** The chat stays closed behind its round button until tapped. */
  const isOpen = () => panel.classList.contains('open');
  let unread = 0;
  let seen: Set<string> | null = null;
  let msgs: ChatMsg[] = [];

  const setUnread = (n: number) => {
    unread = n;
    badge.textContent = String(n);
    badge.hidden = n === 0;
  };
  const send = (text: string) => {
    const t = text.trim().slice(0, MAX);
    if (!t) return;
    channel.send(t).catch(() => {});
  };
  panel.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-c],[data-q]');
    if (!el) return;
    if (el.dataset.c === 'close') hide();
    else if (el.dataset.q) send(el.dataset.q);
  });
  panel.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    send(input.value);
    input.value = '';
    input.focus();
  });

  const line = (m: ChatMsg) => {
    const w = who(m.uid);
    return `<li><b style="color:${w?.color ?? 'var(--gold)'}">${esc(w?.name ?? 'ผู้เล่น')}</b> ${esc(m.text)}</li>`;
  };
  const draw = () => {
    if (!msgs.length) return;
    list.innerHTML = msgs.map(line).join('');
    list.scrollTop = list.scrollHeight;
  };

  // ---- speech bubbles, kept over the speaker's portrait while the board redraws
  const live: { el: HTMLElement; uid: string; until: number }[] = [];
  let raf = 0;
  const place = () => {
    const now = performance.now();
    for (let i = live.length - 1; i >= 0; i--) {
      const b = live[i];
      const anchor = document.querySelector<HTMLElement>(`.player[data-pid="${CSS.escape(b.uid)}"] .p-portrait`);
      if (now > b.until || !anchor) {
        b.el.classList.add('out');
        const el = b.el;
        setTimeout(() => el.remove(), 250);
        live.splice(i, 1);
        continue;
      }
      const r = anchor.getBoundingClientRect();
      b.el.style.left = `${r.left + r.width / 2}px`;
      b.el.style.top = `${r.top}px`;
    }
    raf = live.length ? requestAnimationFrame(place) : 0;
  };
  const bubble = (m: ChatMsg) => {
    // one bubble per speaker: a new message replaces the old one
    const old = live.findIndex((b) => b.uid === m.uid);
    if (old >= 0) {
      live[old].el.remove();
      live.splice(old, 1);
    }
    const el = document.createElement('div');
    el.className = 'chat-bubble';
    el.textContent = m.text;
    bubbles.appendChild(el);
    live.push({ el, uid: m.uid, until: performance.now() + 4000 + Math.min(4000, m.text.length * 60) });
    if (!raf) raf = requestAnimationFrame(place);
  };

  const unsub = channel.subscribe((all) => {
    msgs = all;
    const first = seen === null;
    const fresh = first ? [] : all.filter((m) => !seen!.has(m.id));
    seen = new Set(all.map((m) => m.id));
    draw();
    if (!fresh.length) return;
    fresh.forEach(bubble);
    sfx('click');
    if (!isOpen()) setUnread(unread + fresh.length);
  });

  function show() {
    panel.classList.add('open');
    document.body.classList.add('chat-open');
    setUnread(0);
    draw();
    input.focus();
  }
  function hide() {
    panel.classList.remove('open');
    document.body.classList.remove('chat-open');
    input.blur();
  }

  return {
    /** Names and colours may change once the game view arrives. */
    refresh: draw,
    destroy() {
      unsub();
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey);
      document.body.classList.remove('chat-open');
      panel.remove();
      fab.remove();
      scrim.remove();
      bubbles.remove();
    },
  };
}
