declare const __APP_VERSION__: string;
declare const __APP_BUILT__: string;
declare const __APP_COMMIT__: string;

/** The game's version: from package.json, set at build time (see vite.config.ts). */
export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const APP_COMMIT = typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : '';
const BUILT = typeof __APP_BUILT__ === 'string' ? new Date(__APP_BUILT__) : null;

/** "16 ธ.ค. 2569" in Thai, or '' when unknown. */
export function builtDate(): string {
  if (!BUILT || Number.isNaN(BUILT.getTime())) return '';
  return BUILT.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The small seal at the foot of the menu. */
export function versionHtml(): string {
  const date = builtDate();
  return `<div class="version-seal" title="เวอร์ชันของเกม${APP_COMMIT ? ` · commit ${APP_COMMIT}` : ''}">
    <span class="vs-chop">版</span>
    <span class="vs-text">เวอร์ชัน <b>${APP_VERSION}</b>${date ? ` · ${date}` : ''}${APP_COMMIT ? ` · <code>${APP_COMMIT}</code>` : ''}</span>
  </div>`;
}
