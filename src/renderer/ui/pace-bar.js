// 유령 대결: 이 모드의 내 최고 타수로 달리는 '유령'과 지금의 나를 한 줄에 나란히 보여 줍니다.
// 최고 기록이 없으면 숨어 있다가, 한 번 기록을 세우면 그때부터 나타납니다.
import { el } from './dom.js';
import { t } from '../core/i18n.js';

export function createPaceBar() {
  const me = el('span', { class: 'pace-me', title: t('pace.me') }, '🙂');
  const ghost = el('span', { class: 'pace-ghost', title: t('pace.ghost') }, '👻');
  const label = el('span', { class: 'pace-label' });
  const bar = el('div', { class: 'pace-bar', hidden: true }, el('div', { class: 'pace-track' }, ghost, me), label);

  return {
    el: bar,
    /**
     * @param {{best:number, strokes:number, ms:number, total:number}} params
     *   best = my best score (타수) in this mode, total = strokes the whole round takes
     */
    update({ best, strokes, ms, total }) {
      bar.hidden = !(best > 0 && total > 0);
      if (bar.hidden) return;
      const mine = Math.min(1, strokes / total);
      const theirs = Math.min(1, (best * (ms / 60_000)) / total);
      me.style.left = `${mine * 100}%`;
      ghost.style.left = `${theirs * 100}%`;
      const ahead = mine >= theirs;
      bar.classList.toggle('ahead', ahead);
      label.textContent = t(ahead ? 'pace.ahead' : 'pace.behind', { best });
    },
  };
}
