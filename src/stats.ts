import { endBefore, get, limitToLast, orderByChild, query, ref } from 'firebase/database';
import { GENERALS, ROLE_NAMES, type GameRecord, type Role, type Winner } from '../shared/engine';
import { esc } from './dom';
import { db, memberUser } from './firebase';

/**
 * Game statistics: how long each finished game took, who won, who lost and who was what.
 * Only online games count: the server files each one when it ends. Games against bots are not kept.
 * Everyone sees only the games they played in themselves.
 */

const PREVIEW = import.meta.env.VITE_PREVIEW === '1';
/** Games are fetched this many at a time, newest first, until this many of yours are found or there are no more. */
const PAGE = 200;
const MINE_MAX = 200;

const playedIn = (r: GameRecord, uid: string | null) => r.players.some((p) => p.id === uid);

async function loadMine(uid: string | null): Promise<GameRecord[]> {
  // the offline preview has no server (a test page may hand it sample records)
  if (PREVIEW) return ((window as unknown as { __previewStats?: GameRecord[] }).__previewStats ?? []).filter((r) => playedIn(r, uid));
  const mine: GameRecord[] = [];
  let before: { at: number; key: string } | null = null;
  while (mine.length < MINE_MAX) {
    const from = before ? [endBefore(before.at, before.key)] : [];
    const snap = await get(query(ref(db, 'stats'), orderByChild('endedAt'), ...from, limitToLast(PAGE)));
    const page: { key: string; rec: GameRecord }[] = [];
    snap.forEach((c) => {
      page.push({ key: c.key!, rec: c.val() as GameRecord });
    });
    mine.push(...page.map((x) => x.rec).filter((r) => playedIn(r, uid)));
    if (page.length < PAGE) break;
    before = { at: page[0].rec.endedAt, key: page[0].key };
  }
  return mine;
}

const WINNER_TEXT: Record<Winner, string> = {
  ruler: '👑 ฝ่ายจักรพรรดิชนะ',
  rebel: '⚔️ ฝ่ายกบฏชนะ',
  spy: '🎭 ทรยศชนะ',
};
const ROLE_ICON: Record<Role, string> = { ruler: '👑', loyal: '🛡️', rebel: '⚔️', spy: '🎭' };

/** 1 395 000 ms -> "23 นาที 15 วินาที". */
function duration(ms: number) {
  const sec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h} ชม. ${m} นาที`;
  if (m) return `${m} นาที ${s} วินาที`;
  return `${s} วินาที`;
}

function when(t: number) {
  const d = new Date(t);
  return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** My seat in a record (my account). */
function meIn(r: GameRecord, uid: string | null) {
  return r.players.find((p) => p.id === uid);
}

function summaryHtml(list: GameRecord[], uid: string | null): string {
  const mine = list.map((r) => meIn(r, uid)).filter((p) => !!p);
  const played = mine.length;
  const won = mine.filter((p) => p!.won).length;
  const total = list.reduce((n, r) => n + r.ms, 0);
  const byRole = (['ruler', 'loyal', 'rebel', 'spy'] as Role[])
    .map((role) => {
      const as = mine.filter((p) => p!.role === role);
      if (!as.length) return '';
      const w = as.filter((p) => p!.won).length;
      return `<span class="role-chip role-${role}">${ROLE_ICON[role]} ${ROLE_NAMES[role]} ชนะ ${w}/${as.length}</span>`;
    })
    .join(' ');
  const tile = (n: string, label: string) => `<div class="st-tile"><b>${n}</b><span>${label}</span></div>`;
  return `
    <div class="st-tiles">
      ${tile(String(list.length), 'เกมที่คุณเล่น')}
      ${tile(played ? `${won}/${played}` : '–', 'คุณชนะ')}
      ${tile(played ? `${Math.round((won / played) * 100)}%` : '–', 'อัตราชนะ')}
      ${tile(list.length ? `${Math.max(1, Math.round(total / list.length / 60000))} นาที` : '–', 'เฉลี่ยต่อเกม')}
    </div>
    ${byRole ? `<div class="st-roles">${byRole}</div>` : ''}`;
}

function recordHtml(r: GameRecord, uid: string | null): string {
  const me = meIn(r, uid);
  const players = [...r.players].sort((a, b) => Number(b.won) - Number(a.won));
  return `
    <article class="st-game ${me ? (me.won ? 'won' : 'lost') : ''}">
      <header>
        <span class="st-when">${esc(when(r.endedAt))}</span>
        <span class="st-time">⏱ ${duration(r.ms)} · ${r.turns} เทิร์น · ${r.players.length} คน</span>
        ${me ? `<span class="st-me">${me.won ? '🏆 คุณชนะ' : 'คุณแพ้'}</span>` : ''}
      </header>
      <div class="st-winner">${WINNER_TEXT[r.winner] ?? ''}</div>
      <ul class="st-players">${players
        .map(
          (p) => `<li class="${p.won ? 'won' : 'lost'} ${me && p.id === me.id ? 'me' : ''}">
            <span class="st-res">${p.won ? 'ชนะ' : 'แพ้'}</span>
            <span class="role-chip role-${p.role}">${ROLE_ICON[p.role]} ${ROLE_NAMES[p.role]}</span>
            <span class="st-name">${p.isBot ? '🤖 ' : ''}${esc(p.name)}${me && p.id === me.id ? ' (คุณ)' : ''}</span>
            <span class="st-gen">${esc(GENERALS[p.general]?.name ?? '')}${p.alive ? '' : ' · 💀 สิ้นชีพ'}</span>
          </li>`,
        )
        .join('')}</ul>
    </article>`;
}

/** The statistics window, over whatever screen is showing. */
export async function openStats() {
  document.querySelector('.guide')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'guide stats';
  document.body.appendChild(wrap);
  const uid = PREVIEW ? 'you' : (memberUser()?.uid ?? null);
  let online: GameRecord[] | null = null;
  let failed = false;

  const draw = () => {
    const list = (online ?? []).filter((r) => r.mode !== 'solo').sort((a, b) => b.endedAt - a.endedAt);
    const body =
      online === null
        ? '<div class="center-msg">กำลังโหลดสถิติ…</div>'
        : failed
          ? '<p class="st-empty">โหลดสถิติไม่ได้ในตอนนี้ ลองใหม่อีกครั้ง</p>'
          : `${summaryHtml(list, uid)}
          ${list.length ? list.map((r) => recordHtml(r, uid)).join('') : '<p class="st-empty">คุณยังไม่มีเกมออนไลน์ที่เล่นจบ เล่นกับเพื่อนให้จบสักเกมแล้วผลจะมาอยู่ที่นี่</p>'}
          <p class="st-note">แสดงเฉพาะเกมออนไลน์ที่คุณเล่นและเล่นจนจบ · เกมกับบอทไม่ถูกเก็บ</p>`;
    wrap.innerHTML = `
      <div class="gd-box" role="dialog" aria-label="สถิติการเล่น">
        <header class="gd-head">
          <h2>📜 สถิติการเล่น</h2>
          <button class="gd-close" aria-label="ปิด">✕</button>
        </header>
        <div class="gd-body">${body}</div>
      </div>`;
  };
  wrap.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el === wrap || el.closest('.gd-close')) wrap.remove();
  });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key !== 'Escape') return;
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  });
  draw();
  try {
    online = await loadMine(uid);
  } catch {
    online = [];
    failed = true;
  }
  if (wrap.isConnected) draw();
}
