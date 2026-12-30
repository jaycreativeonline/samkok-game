import './style.css';
import './theme.css';
import { cleanTimers, DEFAULT_TIMERS, fitCast, MAX_PLAYERS, MIN_PLAYERS, ROLE_NAMES, roleSet, TIMER_LIMITS, type Cast, type Role, type Timers } from '../shared/engine';
import { mountBoard } from './board';
import { createRoom, joinRoom, LocalClient, mockCastRoom, serverRoom, type RoomApi } from './clients';
import { esc, toast } from './dom';
import { preloadPortraits } from './portraits';
import { openGuide } from './guide';
import { openSoundSettings } from './soundpanel';
import { openStats } from './stats';
import { roleIcon, rolePicker } from './rolepick';
import { mountSandboxTools, sandboxScreen } from './sandbox';
import { startLiving } from './living';
import { auth, ensureSignedIn, login, logout, memberUser } from './firebase';
import { makePassword, mockAdmin, serverAdmin, type AdminApi } from './admin';
import { versionHtml } from './version';
import { skyHtml, startSky } from './menubg';

/** The offline preview build has no server: sign-in is skipped and the admin screens use fake data. */
const PREVIEW = import.meta.env.VITE_PREVIEW === '1';
startLiving(document.body);
const adminApi: AdminApi = PREVIEW ? mockAdmin() : serverAdmin;
let account: { name: string; root: boolean; owner?: boolean } | null = null;

preloadPortraits();

const app = document.getElementById('app')!;
const NAME_KEY = 'samkok.name';
const TIMERS_KEY = 'samkok.timers';
const SPIES_KEY = 'samkok.spies';

function loadTimers(): Timers {
  try {
    return cleanTimers(JSON.parse(localStorage.getItem(TIMERS_KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_TIMERS };
  }
}

/** Every screen gets a fresh container so old event listeners go away with it. */
function screen(): HTMLElement {
  app.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'screen';
  app.appendChild(el);
  return el;
}

/** Generals fanned out behind the title on the menu. */
function heroHtml(): string {
  return `
    <header class="ink-hero">
      <img class="ink-logo-seal" src="${import.meta.env.BASE_URL}brand/icon-512.png" alt="" aria-hidden="true" draggable="false">
      <div class="ink-title">
        <h1>สามก๊ก</h1>
        <p class="ink-sub"><i class="cl l"></i><span>ศึกชิงแผ่นดิน</span><i class="cl r"></i></p>
      </div>
    </header>`;
}

function errorText(e: unknown) {
  return e && typeof e === 'object' && 'message' in e ? String((e as Error).message) : 'เกิดข้อผิดพลาด';
}

function home() {
  const el = screen();
  const savedName = localStorage.getItem(NAME_KEY) || account?.name || '';
  const savedTimers = loadTimers();
  const roomFromUrl = new URLSearchParams(location.search).get('room') ?? '';
  el.innerHTML = `
    ${skyHtml()}
    <div class="ink-page">
      ${heroHtml()}
      <p class="ink-tag">เกมการ์ดบทบาทลับ · ปกป้องจักรพรรดิ ก่อกบฏ หรือแฝงตัวเป็นทรยศ</p>
      <div class="ink-account">
        <span>ขุนพล <b>${esc(account?.name ?? '')}</b>${account?.root ? ' <span class="root-tag">ผู้ดูแล</span>' : ''}</span>
        ${account?.root ? '<button class="ink-link" id="admin">จัดการผู้เล่น</button><button class="ink-link" id="sandbox">โหมดทดสอบ</button>' : ''}
        <button class="ink-link" id="logout">ออกจากระบบ</button>
      </div>
      <label class="ink-field">ชื่อในสนามรบ <input id="name" maxlength="16" value="${esc(savedName)}" placeholder="เช่น ขุนพลไร้นาม"></label>

      <div class="ink-divider" aria-hidden="true"><span></span></div>
      <div class="ink-modes">
        <section class="ink-mode">
          <span class="ink-chop" aria-hidden="true">戰</span>
          <span class="ink-water" aria-hidden="true">戰</span>
          <h3>เล่นกับบอท</h3>
          <p>ฝึกฝีมือกับขุนพลบอท เล่นได้ทันที</p>
          <label class="ink-field">จำนวนผู้เล่น
            <select id="count">${Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS)
              .map((n) => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`)
              .join('')}</select>
          </label>
          <div id="roles"></div>
          <button class="ink-btn" id="local">เริ่มศึก</button>
        </section>

        <section class="ink-mode">
          <span class="ink-chop" aria-hidden="true">盟</span>
          <span class="ink-water" aria-hidden="true">盟</span>
          <h3>เล่นออนไลน์กับเพื่อน</h3>
          <p>ตั้งค่ายแล้วส่งรหัสให้เพื่อน หรือเข้าค่ายของเพื่อน</p>
          <div class="ink-timers">
            <label class="ink-field">เวลาตอบโต้ (วินาที)
              <input id="t-ask" type="number" inputmode="numeric" min="${TIMER_LIMITS.ask[0]}" max="${TIMER_LIMITS.ask[1]}" value="${savedTimers.ask}">
              <small>เช่น ตั้งรับ ยับยั้ง</small>
            </label>
            <label class="ink-field">เวลาจั่วการ์ด (วินาที)
              <input id="t-tap" type="number" inputmode="numeric" min="${TIMER_LIMITS.tap[0]}" max="${TIMER_LIMITS.tap[1]}" value="${savedTimers.tap}">
              <small>ไม่แตะ ระบบจั่วให้</small>
            </label>
          </div>
          <button class="ink-btn" id="create">สร้างห้อง</button>
          <div class="ink-join">
            <input id="code" placeholder="รหัสห้อง" maxlength="6" value="${esc(roomFromUrl)}">
            <button class="ink-btn line" id="join">เข้าร่วม</button>
          </div>
        </section>
        ${
          account?.root
            ? `<section class="ink-mode ink-cast">
          <span class="ink-chop" aria-hidden="true">命</span>
          <span class="ink-water" aria-hidden="true">命</span>
          <h3>ห้องกำหนดบทบาท</h3>
          <p>เฉพาะผู้ดูแล: ตั้งห้องที่คุณเลือกบทบาทให้ทุกคนเอง ทั้งเพื่อนและบอท เพื่อนเข้าห้องด้วยรหัสเหมือนห้องปกติ ใช้เวลาตอบโต้และเวลาจั่วตามที่ตั้งไว้ด้านบน</p>
          <button class="ink-btn" id="create-cast">สร้างห้องกำหนดบทบาท</button>
        </section>`
            : ''
        }
      </div>

      <div class="ink-more">
        <button class="ink-btn line wide" id="guide">คู่มือการเล่น</button>
        <button class="ink-btn line wide" id="stats">สถิติการเล่น</button>
        <button class="ink-btn line wide" id="sound">ตั้งค่าเสียง</button>
      </div>
      <footer class="ink-foot">
        ${versionHtml()}
      </footer>
    </div>`;
  startSky(el);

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

  el.querySelector('#admin')?.addEventListener('click', () => adminScreen());
  el.querySelector('#sandbox')?.addEventListener('click', () =>
    sandboxScreen(
      screen(),
      (count, spies, setup, passive) => {
        const client = new LocalClient(count, name(), spies, { setup, passive });
        const removeTools = mountSandboxTools(client);
        mountBoard(screen(), client, () => {
          removeTools();
          home();
        });
      },
      home,
    ),
  );
  el.querySelector('#guide')!.addEventListener('click', () => openGuide());
  el.querySelector('#stats')!.addEventListener('click', () => openStats());
  el.querySelector('#sound')!.addEventListener('click', () => openSoundSettings());
  el.querySelector('#logout')!.addEventListener('click', async () => {
    if (!PREVIEW) await logout();
    account = null;
    history.replaceState(null, '', location.pathname);
    loginScreen();
  });
  const countEl = el.querySelector<HTMLSelectElement>('#count')!;
  const rolesEl = el.querySelector<HTMLElement>('#roles')!;
  let spies = localStorage.getItem(SPIES_KEY) === '2' ? 2 : 1;
  const drawRoles = () => (rolesEl.innerHTML = rolePicker(Number(countEl.value), spies));
  countEl.addEventListener('change', drawRoles);
  rolesEl.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-spies]');
    if (!b) return;
    spies = Number(b.dataset.spies);
    localStorage.setItem(SPIES_KEY, String(spies));
    drawRoles();
  });
  drawRoles();
  el.querySelector('#local')!.addEventListener('click', () => {
    const client = new LocalClient(Number(countEl.value), name(), spies);
    mountBoard(screen(), client, home);
  });
  for (const [id, cast] of [['#create', false], ['#create-cast', true]] as const) {
    const btn = el.querySelector<HTMLButtonElement>(id);
    btn?.addEventListener(
      'click',
      withBusy(btn, async () => {
        if (!name()) throw new Error('กรุณาใส่ชื่อก่อน');
        const timers = cleanTimers({
          ask: el.querySelector<HTMLInputElement>('#t-ask')!.value,
          tap: el.querySelector<HTMLInputElement>('#t-tap')!.value,
        });
        localStorage.setItem(TIMERS_KEY, JSON.stringify(timers));
        if (cast && PREVIEW) return void lobby('พรีวิว', mockCastRoom(name(), timers));
        lobby(await createRoom(name(), timers, cast));
      }),
    );
  }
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

/** A choice of role for one player; a role already given to someone else can be picked too (the two swap). */
function roleSelect(id: string, name: string, cast: Cast, roles: Role[]): string {
  const now = cast[id];
  return `<select class="cast-role ${now ? `role-${now}` : ''}" data-cast="${esc(id)}" aria-label="บทบาทของ ${esc(name)}">
    <option value="">🎲 สุ่ม</option>
    ${roles.map((r) => `<option value="${r}" ${r === now ? 'selected' : ''}>${roleIcon(r)} ${ROLE_NAMES[r]}</option>`).join('')}
  </select>`;
}

async function lobby(roomId: string, stand?: RoomApi) {
  const room = stand ?? serverRoom(roomId, (await ensureSignedIn()).uid);
  const user = { uid: room.uid };
  const el = screen();
  if (!stand) history.replaceState(null, '', `?room=${roomId}`);
  const link = `${location.origin}${location.pathname}?room=${roomId}`;

  // onValue may fire synchronously from cache, so stop() must work before watchRoom returns.
  let unwatch: (() => void) | null = null;
  let stopped = false;
  const stop = () => {
    stopped = true;
    unwatch?.();
  };
  unwatch = room.watch((meta, entries, given) => {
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
      mountBoard(screen(), room.open(), leave);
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
    const casting = !!meta.cast && isHost;
    const cast = fitCast(list.map(([id]) => id), given, meta.spies);
    const roles = [...new Set(roleSet(Math.max(list.length, MIN_PLAYERS), meta.spies))];
    el.innerHTML = `
      <div class="home">
        <h2>ห้อง <span class="code">${esc(roomId)}</span></h2>
        ${stand ? '<p class="sub">พรีวิวไม่มีเซิร์ฟเวอร์ จึงลองได้กับบอทเท่านั้น</p>' : `<p class="sub">ส่งลิงก์ให้เพื่อน: <a href="${esc(link)}">${esc(link)}</a></p>`}
        <div class="panel">
          <h3>ผู้เล่น (${list.length}/${MAX_PLAYERS})</h3>
          <p class="sub lobby-timers">⏳ เวลาตอบโต้ <b>${(meta.timers ?? DEFAULT_TIMERS).ask}</b> วินาที · เวลาจั่วการ์ด <b>${(meta.timers ?? DEFAULT_TIMERS).tap}</b> วินาที</p>
          ${
            casting
              ? '<p class="sub cast-note">เลือกบทบาทให้แต่ละคนได้เลย มีแต่คุณที่เห็น · ถ้าบทบาทนั้นเต็มแล้ว จะสลับกับคนที่ถืออยู่ · คนที่เป็น 🎲 จะสุ่มจากบทบาทที่เหลือ</p>'
              : meta.cast
                ? '<p class="sub cast-note">ห้องนี้เจ้าของห้องเป็นคนกำหนดบทบาท คุณจะรู้บทบาทของตัวเองเมื่อเริ่มเกม</p>'
                : ''
          }
          <ul class="lobby-list">${list
            .map(
              ([id, e]) => `<li><span class="ll-name">${e.isBot ? '🤖 ' : ''}${esc(e.name)}${id === meta.host ? (meta.cast ? ' <small>เจ้าของห้อง</small>' : ' 👑') : ''}${id === user.uid ? ' (คุณ)' : ''}</span>
                ${casting ? roleSelect(id, e.name, cast, roles) : ''}
                ${isHost && id !== user.uid ? `<button class="btn small ghost" data-kick="${esc(id)}">นำออก</button>` : casting ? '<span class="ll-gap"></span>' : ''}</li>`,
            )
            .join('')}</ul>
          ${list.length >= MIN_PLAYERS ? `<h4 class="rp-head">บทบาทในเกมนี้ (${list.length} คน)</h4>${rolePicker(list.length, meta.spies, isHost)}` : ''}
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
        await room.removePlayer(user.uid);
      } catch {
        /* ignore */
      }
      leave();
    });
    el.querySelector('#bot')?.addEventListener('click', () => room.addBot().catch((e) => toast(errorText(e))));
    el.querySelectorAll<HTMLElement>('[data-spies]').forEach((b) =>
      b.addEventListener('click', () => room.setSpies(Number(b.dataset.spies)).catch((e) => toast(errorText(e)))),
    );
    el.querySelector('#start')?.addEventListener('click', () => room.start().catch((e) => toast(errorText(e))));
    el.querySelectorAll<HTMLElement>('[data-kick]').forEach((b) =>
      b.addEventListener('click', () => room.removePlayer(b.dataset.kick!).catch((e) => toast(errorText(e)))),
    );
    el.querySelectorAll<HTMLSelectElement>('[data-cast]').forEach((b) =>
      b.addEventListener('change', () => {
        b.disabled = true;
        room.setRole(b.dataset.cast!, (b.value || null) as Role | null).catch((e) => {
          toast(errorText(e));
          b.disabled = false;
          b.value = cast[b.dataset.cast!] ?? '';
        });
      }),
    );
  });

  if (stopped) unwatch();

  function leave() {
    stop();
    history.replaceState(null, '', location.pathname);
    home();
  }
}

// ---------------------------------------------------------------- sign-in

function loginScreen(msg = '') {
  const el = screen();
  el.innerHTML = `
    ${skyHtml()}
    <div class="ink-page login">
      ${heroHtml()}
      <form class="ink-mode ink-login" id="login-form" autocomplete="on">
        <span class="ink-chop" aria-hidden="true">入</span>
        <span class="ink-water" aria-hidden="true">入</span>
        <h3>เข้าสู่ระบบ</h3>
        <label class="ink-field">ชื่อผู้ใช้ <input id="lg-id" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
        <label class="ink-field">รหัสผ่าน <input id="lg-pw" name="password" type="password" autocomplete="current-password" required></label>
        <button class="ink-btn wide" type="submit" id="lg-go">เข้าสู่ระบบ</button>
        ${msg ? `<p class="login-err">${esc(msg)}</p>` : ''}
        <p class="ink-note">ยังไม่มีบัญชี? ขอชื่อผู้ใช้และรหัสผ่านจากผู้ดูแลกลุ่ม (สมัครเองไม่ได้)</p>
        ${PREVIEW ? '<p class="ink-note">โหมดพรีวิว: ใส่อะไรก็ได้ แล้วกดเข้าสู่ระบบ</p>' : ''}
      </form>
      <footer class="ink-foot">${versionHtml()}</footer>
    </div>`;
  startSky(el);
  const form = el.querySelector<HTMLFormElement>('#login-form')!;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = el.querySelector<HTMLButtonElement>('#lg-go')!;
    btn.disabled = true;
    try {
      if (!PREVIEW) await login(el.querySelector<HTMLInputElement>('#lg-id')!.value, el.querySelector<HTMLInputElement>('#lg-pw')!.value);
      await afterLogin();
    } catch (e) {
      loginScreen(errorText(e));
    }
  });
}

async function afterLogin() {
  if (PREVIEW) {
    account = await adminApi.whoami();
  } else {
    const u = memberUser();
    if (!u) return loginScreen();
    account = { name: u.displayName ?? '', root: false };
    try {
      account = await adminApi.whoami();
    } catch (e) {
      // e.g. an old anonymous session: make them sign in properly
      await logout();
      return loginScreen(errorText(e));
    }
  }
  const roomParam = new URLSearchParams(location.search).get('room');
  if (roomParam) lobby(roomParam.toUpperCase()).catch(() => home());
  else home();
}

// ---------------------------------------------------------------- accounts (root only)

async function adminScreen(flash = '') {
  const el = screen();
  el.innerHTML = `<div class="home admin"><div class="center-msg">กำลังโหลดรายชื่อ…</div></div>`;
  let rows;
  try {
    rows = await adminApi.list();
  } catch (e) {
    toast(errorText(e));
    return home();
  }
  const isOwner = !!account?.owner;
  const when = (s: string) => (s ? new Date(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '—');
  el.innerHTML = `
    <div class="home admin">
      <div class="admin-head"><button class="btn small ghost" id="back">← กลับ</button><h2>👥 จัดการผู้เล่น</h2></div>
      ${flash}
      <form class="panel" id="new-user" autocomplete="off">
        <h3>สร้างบัญชีให้เพื่อน</h3>
        <label class="field">ชื่อผู้ใช้ (ใช้ล็อกอิน: a-z 0-9 . _ -) <input id="nu-user" maxlength="20" autocapitalize="none" spellcheck="false" placeholder="เช่น somchai" required></label>
        <label class="field">ชื่อที่แสดงในเกม <input id="nu-name" maxlength="16" placeholder="เช่น สมชาย"></label>
        <label class="field">รหัสผ่าน
          <span class="row"><input id="nu-pw" maxlength="64" value="${makePassword()}" required><button type="button" class="btn small ghost" id="nu-gen">สุ่มใหม่</button></span>
        </label>
        <button class="btn" type="submit" id="nu-go">สร้างบัญชี</button>
      </form>
      <div class="panel">
        <h3>บัญชีทั้งหมด (${rows.length})</h3>
        <ul class="user-list">${rows
          .map(
            (r) => `<li class="${r.disabled ? 'off' : ''}">
              <div class="u-main"><b>${esc(r.name || r.username)}</b> <small>${r.owner ? 'เจ้าของ' : `@${esc(r.username)}`}</small>
                ${r.root && !r.owner ? '<span class="u-tag root">👑 ผู้ดูแล</span>' : ''}
                ${r.disabled ? '<span class="u-tag off">ถูกระงับ</span>' : ''}
                <div class="u-meta">สร้าง ${when(r.created)} · เข้าล่าสุด ${when(r.lastSignIn)}</div></div>
              ${
                // nobody edits the owner; only the owner edits another root
                r.owner || (r.root && !isOwner)
                  ? ''
                  : `<div class="u-acts">
                  ${isOwner ? `<button class="btn small ghost" data-u="${r.root ? 'unroot' : 'root'}" data-uid="${esc(r.uid)}" data-name="${esc(r.name || r.username)}">${r.root ? 'ถอดผู้ดูแล' : '👑 ตั้งเป็นผู้ดูแล'}</button>` : ''}
                  <button class="btn small ghost" data-u="pw" data-uid="${esc(r.uid)}" data-name="${esc(r.username)}">ตั้งรหัสใหม่</button>
                  <button class="btn small ghost" data-u="${r.disabled ? 'on' : 'off'}" data-uid="${esc(r.uid)}">${r.disabled ? 'เปิดใช้' : 'ระงับ'}</button>
                  <button class="btn small ghost danger" data-u="del" data-uid="${esc(r.uid)}" data-name="${esc(r.username)}">ลบ</button>
                </div>`
              }
            </li>`,
          )
          .join('')}</ul>
      </div>
    </div>`;
  const card = (user: string, pw: string, title: string) => `
    <div class="panel cred-card">
      <h3>✅ ${esc(title)}</h3>
      <p>ส่งข้อมูลนี้ให้เพื่อน:</p>
      <pre id="cred-text">เว็บ: ${esc(location.origin + location.pathname)}
ชื่อผู้ใช้: ${esc(user)}
รหัสผ่าน: ${esc(pw)}</pre>
      <button class="btn small" id="cred-copy">📋 คัดลอก</button>
    </div>`;
  el.querySelector('#back')!.addEventListener('click', () => home());
  el.querySelector('#cred-copy')?.addEventListener('click', async () => {
    await navigator.clipboard?.writeText(el.querySelector('#cred-text')!.textContent ?? '').catch(() => {});
    toast('คัดลอกแล้ว');
  });
  el.querySelector('#nu-gen')!.addEventListener('click', () => (el.querySelector<HTMLInputElement>('#nu-pw')!.value = makePassword()));
  el.querySelector<HTMLFormElement>('#new-user')!.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = el.querySelector<HTMLButtonElement>('#nu-go')!;
    btn.disabled = true;
    const user = el.querySelector<HTMLInputElement>('#nu-user')!.value.trim().toLowerCase();
    const pw = el.querySelector<HTMLInputElement>('#nu-pw')!.value;
    try {
      const r = await adminApi.create(user, el.querySelector<HTMLInputElement>('#nu-name')!.value.trim(), pw);
      adminScreen(card(r.username, pw, `สร้างบัญชี ${r.name} แล้ว`));
    } catch (e) {
      toast(errorText(e));
      btn.disabled = false;
    }
  });
  el.querySelectorAll<HTMLButtonElement>('[data-u]').forEach((b) =>
    b.addEventListener('click', async () => {
      const uid = b.dataset.uid!;
      try {
        if (b.dataset.u === 'pw') {
          const pw = prompt(`รหัสผ่านใหม่ของ ${b.dataset.name} (อย่างน้อย 6 ตัว)`, makePassword());
          if (!pw) return;
          await adminApi.update(uid, { password: pw });
          return adminScreen(card(b.dataset.name!, pw, `ตั้งรหัสใหม่ให้ ${b.dataset.name} แล้ว`));
        }
        if (b.dataset.u === 'root' || b.dataset.u === 'unroot') {
          const on = b.dataset.u === 'root';
          if (!confirm(on ? `ตั้ง ${b.dataset.name} เป็นผู้ดูแล? เขาจะเพิ่มสมาชิก ตั้งรหัสใหม่ ระงับ และลบบัญชีผู้เล่นทั่วไปได้` : `ถอด ${b.dataset.name} ออกจากผู้ดูแล?`)) return;
          await adminApi.setRoot(uid, on);
          return adminScreen();
        }
        if (b.dataset.u === 'del') {
          if (!confirm(`ลบบัญชี ${b.dataset.name} ถาวร?`)) return;
          await adminApi.remove(uid);
        } else {
          await adminApi.update(uid, { disabled: b.dataset.u === 'off' });
        }
        adminScreen();
      } catch (e) {
        toast(errorText(e));
      }
    }),
  );
}

// ---------------------------------------------------------------- start

if (PREVIEW) {
  loginScreen();
} else {
  auth.authStateReady().then(() => (memberUser() ? afterLogin() : loginScreen()));
}
