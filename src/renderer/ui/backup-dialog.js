// 기록 옮기기 창: 이 기기의 기록을 파일 하나로 내보내고, 다른 기기에서 만든 파일을 가져옵니다.
// 어떤 서버에도 올리지 않습니다. 파일은 사용자가 직접 들고 다닙니다.
import { exportBackup, backupFileName, parseBackup, importBackup } from '../core/backup.js';
import { APP_VERSION } from '../version.js';
import { t } from '../core/i18n.js';
import { el } from './dom.js';

let openDialog = null;

function close() {
  openDialog?.remove();
  openDialog = null;
  document.removeEventListener('keydown', onEscape, true);
}

function onEscape(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
  }
}

/** Hands the file to the iPad share sheet, or downloads it on desktop and in a browser. */
async function saveFile(text, name) {
  if (window.desktop?.shareFile) return window.desktop.shareFile(text, name);
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // let the download start before the url goes
  return true;
}

/** @param {() => void} onImported called after a file was brought in, so the screen can redraw */
export function openBackupDialog(onImported) {
  close();
  const backdrop = el('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === backdrop) close(); } });
  const box = el('div', { class: 'modal profile-modal', role: 'dialog', 'aria-modal': 'true' });
  const note = el('p', { class: 'muted' }, t('backup.intro'));
  const file = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  const button = (label, onClick) => el('button', { class: 'pill', type: 'button', onclick: onClick }, label);

  const say = (message) => { note.textContent = message; };

  async function save() {
    try {
      await saveFile(JSON.stringify(exportBackup({ appVersion: APP_VERSION })), backupFileName());
      say(t('backup.saved'));
    } catch (error) {
      console.warn('Could not save the backup file.', error);
      say(t('backup.saveFailed'));
    }
  }

  async function load() {
    const chosen = file.files?.[0];
    file.value = ''; // so picking the same file again still fires change
    if (!chosen) return;
    let parsed;
    try {
      parsed = parseBackup(await chosen.text());
    } catch (error) {
      return say(t(`backup.bad.${error.message}`));
    }
    if (!window.confirm(t('backup.confirm', { count: parsed.profiles.length }))) return;
    const { added, updated, texts } = importBackup(parsed);
    say(t('backup.done', { added, updated, texts }));
    onImported();
  }

  file.addEventListener('change', load);
  box.append(
    el('div', { class: 'modal-title' }, t('backup.title')),
    note,
    el('div', { class: 'profile-row' }, button(t('backup.save'), save), button(t('backup.load'), () => file.click()), file),
    el('p', { class: 'muted' }, t('backup.skips')),
    el('div', { class: 'modal-actions' }, el('button', { class: 'pill primary', type: 'button', onclick: close }, t('action.close'))),
  );
  backdrop.append(box);
  document.getElementById('modal-root').append(backdrop);
  openDialog = backdrop;
  document.addEventListener('keydown', onEscape, true);
}
