// 카드 창: 그려 둔 카드 이미지를 보여 주고 저장·복사하게 합니다 (주간 요약 카드, 시 액자).
import { saveCard, copyCard } from './card-image.js';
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

/**
 * @param {{ title: string, canvas: HTMLCanvasElement, fileName: string,
 *           note?: string, toast?: (message: string) => void }} params
 */
export function openCardDialog({ title, canvas, fileName, note, toast = () => {} }) {
  close();
  canvas.className = 'card-preview';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', title);
  const backdrop = el('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === backdrop) close(); } });
  const box = el('div', { class: 'modal card-modal', role: 'dialog', 'aria-modal': 'true' },
    el('div', { class: 'modal-title' }, title),
    canvas,
    note && el('p', { class: 'muted' }, note),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'pill', type: 'button', onclick: () => saveCard(canvas, fileName) }, t('badge.save')),
      el('button', { class: 'pill', type: 'button', onclick: async () => toast(t(await copyCard(canvas) ? 'badge.copied' : 'badge.copyFailed')) }, t('badge.copy')),
      el('button', { class: 'pill primary', type: 'button', onclick: close }, t('action.close')),
    ),
  );
  backdrop.append(box);
  document.getElementById('modal-root').append(backdrop);
  openDialog = backdrop;
  document.addEventListener('keydown', onEscape, true);
}
