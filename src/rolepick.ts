import { ROLE_NAMES, roleSet, TWO_SPIES_FROM, type Role } from '../shared/engine';

const ICON: Record<Role, string> = { ruler: '👑', loyal: '🛡️', spy: '🎭', rebel: '⚔️' };
export const roleIcon = (r: Role) => ICON[r];

/** How many of each role a table gets, as chips. */
export function roleChips(players: number, spies = 1): string {
  const set = roleSet(players, spies);
  return `<span class="rp-chips">${(['ruler', 'loyal', 'spy', 'rebel'] as Role[])
    .map((r) => `<span class="role-chip role-${r}">${ICON[r]} ${ROLE_NAMES[r]} ${set.filter((x) => x === r).length}</span>`)
    .join('')}</span>`;
}

/** The roles in play; from six players on, two sets to choose between (buttons carry data-spies). */
export function rolePicker(players: number, spies = 1, canPick = true): string {
  const two = players >= TWO_SPIES_FROM;
  if (!two || !canPick) return `<div class="role-pick"><span class="rp-one">${roleChips(players, spies)}</span></div>`;
  return `<div class="role-pick" role="group" aria-label="เลือกจำนวนทรยศ">${[1, 2]
    .map((n) => {
      const on = (spies === 2 ? 2 : 1) === n;
      return `<button type="button" class="rp-set ${on ? 'on' : ''}" data-spies="${n}" aria-pressed="${on}"><b>ทรยศ ${n} คน</b>${roleChips(players, n)}</button>`;
    })
    .join('')}</div>`;
}
