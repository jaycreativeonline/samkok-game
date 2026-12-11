import './style.css';
import { GENERALS, MAX_PLAYERS, MIN_PLAYERS } from '../shared/engine';
import { mountBoard } from './board';
import { addBot, createRoom, joinRoom, LocalClient, OnlineClient, removePlayer, startGame, watchRoom } from './clients';
import { esc, toast } from './dom';
import { portraitHtml } from './portraits';
import { auth, ensureSignedIn } from './firebase';

const app = document.getElementById('app')!;
const NAME_KEY = 'samkok.name';

/** Every screen gets a fresh container so old event listeners go away with it. */
function screen(): HTMLElement {
  app.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'screen';
  app.appendChild(el);
  return el;
}

function errorText(e: unknown) {
  return e && typeof e === 'object' && 'message' in e ? String((e as Error).message) : 'เกิดข้อผิดพลาด';
}

function home() {
  const el = screen();
  const savedName = localStorage.getItem(NAME_KEY) ?? '';
  const roomFromUrl = new URLSearchParams(location.search).get('room') ?? '';
  el.innerHTML = `
    <div class="home">
      <h1>สามก๊ก <span>ศึกชิงแผ่นดิน</span></h1>
      <p class="sub">เกมการ์ดบทบาทลับ — ปกป้องเจ้าผู้ครอง ก่อกบฏ หรือแฝงตัวเป็นไส้ศึก</p>
      <label class="field">ชื่อของคุณ <input id="name" maxlength="16" value="${esc(savedName)}" placeholder="เช่น ขุนพลไร้นาม"></label>

      <div class="panel">
        <h3>เล่นกับบอท</h3>
        <label class="field">จำนวนผู้เล่น
          <select id="count">${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS)
            .map((n) => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`)
            .join('')}</select>
        </label>
        <button class="btn" id="local">เริ่มเกม</button>
      </div>

      <div class="panel">
        <h3>เล่นออนไลน์กับเพื่อน</h3>
        <button class="btn" id="create">สร้างห้อง</button>
        <div class="row">
          <input id="code" placeholder="รหัสห้อง" maxlength="6" value="${esc(roomFromUrl)}">
          <button class="btn ghost" id="join">เข้าร่วม</button>
        </div>
      </div>

      <details class="panel rules">
        <summary>วิธีเล่นแบบย่อ</summary>
        <ul>
          <li><b>เจ้าผู้ครอง</b> (เปิดเผย) + <b>ขุนพลภักดี</b>: กำจัดกบฏและไส้ศึกให้หมด</li>
          <li><b>กบฏ</b>: สังหารเจ้าผู้ครอง · <b>ไส้ศึก</b>: ต้องเป็นคนสุดท้ายที่รอด</li>
          <li>แต่ละเทิร์น: จั่ว 2 ใบ → เล่นการ์ด → ทิ้งจนเหลือไม่เกินพลังชีวิต</li>
          <li>การ์ดโจมตีใช้ได้เทิร์นละ 1 ครั้ง กับเป้าหมายในระยะโจมตี (ปกติ 1, อาวุธช่วยเพิ่ม)</li>
          <li>พลังหมดแล้วยังรอดได้ ถ้ามีคนใช้ยาวิเศษช่วย</li>
        </ul>
        <h4>ขุนพล</h4>
        <div class="gallery">${Object.entries(GENERALS)
          .map(
            ([key, g]) => `<div class="g-card">${portraitHtml(key)}
              <div><b>${esc(g.name)}</b> <small>${g.hp} พลัง</small>${g.skills
                .map((s) => `<br>${esc(s.icon)} <span class="g-skill">${esc(s.name)}</span>: ${esc(s.text)}`)
                .join('')}</div></div>`,
          )
          .join('')}</div>
        <p class="sub credits">ภาพขุนพล: ภาพวาดจีนโบราณสมัยหมิงและชิง (สาธารณสมบัติ) จาก Wikimedia Commons —
          <a href="${import.meta.env.BASE_URL}portraits/CREDITS.md" target="_blank" rel="noopener">ดูที่มาของแต่ละภาพ</a></p>
      </details>
    </div>`;

  const name = () => {
    const v = (el.querySelector<HTMLInputElement>('#name')!.value || '').trim();
    localStorage.setItem(NAME_KEY, v);
    return v;
  };
  const withBusy = (btn: HTMLButtonElement, fn: () => Promise<void>) => async () => {
    btn.disabled = true;
    try {
      await fn();
    } catch (e) {
      toast(errorText(e));
      btn.disabled = false;
    }
  };

  el.querySelector('#local')!.addEventListener('click', () => {
    const count = Number(el.querySelector<HTMLSelectElement>('#count')!.value);
    const client = new LocalClient(count, name());
    mountBoard(screen(), client, home);
  });
  const createBtn = el.querySelector<HTMLButtonElement>('#create')!;
  createBtn.addEventListener(
    'click',
    withBusy(createBtn, async () => {
      if (!name()) throw new Error('กรุณาใส่ชื่อก่อน');
      const roomId = await createRoom(name());
      lobby(roomId);
    }),
  );
  const joinBtn = el.querySelector<HTMLButtonElement>('#join')!;
  joinBtn.addEventListener(
    'click',
    withBusy(joinBtn, async () => {
      const code = el.querySelector<HTMLInputElement>('#code')!.value.trim().toUpperCase();
      if (!name()) throw new Error('กรุณาใส่ชื่อก่อน');
      if (!code) throw new Error('กรุณาใส่รหัสห้อง');
      await joinRoom(code, name());
      lobby(code);
    }),
  );
}

async function lobby(roomId: string) {
  const user = await ensureSignedIn();
  const el = screen();
  history.replaceState(null, '', `?room=${roomId}`);
  const link = `${location.origin}${location.pathname}?room=${roomId}`;

  // onValue may fire synchronously from cache, so stop() must work before watchRoom returns.
  let unwatch: (() => void) | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    unwatch?.();
  };
  unwatch = watchRoom(roomId, (meta, entries) => {
    if (stopped) return;
    if (!meta) {
      el.innerHTML = `<div class="center-msg">ไม่พบห้อง ${esc(roomId)} <button class="btn" id="back">กลับ</button></div>`;
      el.querySelector('#back')!.addEventListener('click', leave);
      return;
    }
    if (meta.status !== 'lobby') {
      if (!entries[user.uid]) {
        el.innerHTML = `<div class="center-msg">เกมในห้องนี้เริ่มไปแล้ว <button class="btn" id="back">กลับ</button></div>`;
        el.querySelector('#back')!.addEventListener('click', leave);
        return;
      }
      stop();
      mountBoard(screen(), new OnlineClient(roomId, user.uid), leave);
      return;
    }
    if (!entries[user.uid]) {
      // Not (or no longer) in this room: back to the home screen with the code filled in.
      stop();
      home();
      return;
    }
    const isHost = meta.host === user.uid;
    const list = Object.entries(entries).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
    el.innerHTML = `
      <div class="home">
        <h2>ห้อง <span class="code">${esc(roomId)}</span></h2>
        <p class="sub">ส่งลิงก์ให้เพื่อน: <a href="${esc(link)}">${esc(link)}</a></p>
        <div class="panel">
          <h3>ผู้เล่น (${list.length}/${MAX_PLAYERS})</h3>
          <ul class="lobby-list">${list
            .map(
              ([id, e]) => `<li>${e.isBot ? '🤖 ' : ''}${esc(e.name)}${id === meta.host ? ' 👑' : ''}${id === user.uid ? ' (คุณ)' : ''}
                ${isHost && id !== user.uid ? `<button class="btn small ghost" data-kick="${esc(id)}">นำออก</button>` : ''}</li>`,
            )
            .join('')}</ul>
          ${
            isHost
              ? `<div class="row">
                  <button class="btn ghost" id="bot" ${list.length >= MAX_PLAYERS ? 'disabled' : ''}>+ เพิ่มบอท</button>
                  <button class="btn" id="start" ${list.length < MIN_PLAYERS ? 'disabled' : ''}>เริ่มเกม</button>
                </div>
                <p class="sub">ต้องมีอย่างน้อย ${MIN_PLAYERS} คน (เพิ่มบอทได้)</p>`
              : '<p class="sub">รอเจ้าของห้องเริ่มเกม…</p>'
          }
        </div>
        <button class="btn ghost" id="leave">ออกจากห้อง</button>
      </div>`;
    el.querySelector('#leave')!.addEventListener('click', async () => {
      try {
        await removePlayer(roomId, user.uid);
      } catch {
        /* ignore */
      }
      leave();
    });
    el.querySelector('#bot')?.addEventListener('click', () => addBot(roomId).catch((e) => toast(errorText(e))));
    el.querySelector('#start')?.addEventListener('click', () => startGame(roomId).catch((e) => toast(errorText(e))));
    el.querySelectorAll<HTMLElement>('[data-kick]').forEach((b) =>
      b.addEventListener('click', () => removePlayer(roomId, b.dataset.kick!).catch((e) => toast(errorText(e)))),
    );
  });

  if (stopped) unwatch();

  function leave() {
    stop();
    history.replaceState(null, '', location.pathname);
    home();
  }
}

// Rejoin a room after a page reload if we were already in it.
const roomParam = new URLSearchParams(location.search).get('room');
if (roomParam) {
  auth.authStateReady().then(() => {
    if (auth.currentUser) lobby(roomParam.toUpperCase()).catch(() => home());
    else home();
  });
} else {
  home();
}
