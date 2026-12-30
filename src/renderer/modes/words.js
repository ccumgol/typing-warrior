// 단어 연습: 주제별 단어를 Space/Enter로 넘기며 입력합니다.
import { KO_WORD_SETS, EN_WORD_SETS } from '../data/words.js';
import { applyKey, createTarget, typedText } from '../core/typing-input.js';
import { el, pills, shuffle } from '../ui/dom.js';
import { renderTypingLine } from '../ui/typing-line.js';
import { sounds } from '../core/sound.js';
import { t } from '../core/i18n.js';
import { createSession, statusFrom, finishSession } from './session.js';
import { createPaceBar } from '../ui/pace-bar.js';
import { bestScore } from '../core/storage.js';
import { strokeCount } from '../core/hangul.js';

const WORDS_PER_ROUND = 25;
const ALL = 'all';
const setsFor = (lang) => (lang === 'ko' ? KO_WORD_SETS : EN_WORD_SETS);

function buildQueue(lang, setName) {
  const sets = setsFor(lang);
  const pool = setName === ALL ? Object.values(sets).flat() : sets[setName];
  return shuffle([...new Set(pool)]).slice(0, WORDS_PER_ROUND);
}

export function createWordsMode(ctx) {
  const session = createSession();
  let lang = ctx.settings().lang;
  let setName = ALL;
  let queue = [];
  let index = 0;
  let typed = [];
  let target = null;
  let missed = 0;
  let best = 0; // 유령이 달리는 속도: 이 모드의 내 최고 타수
  let totalStrokes = 0;

  const pace = createPaceBar();
  const toolbar = el('div', { class: 'mode-toolbar' });
  const current = el('div', { class: 'word-current' });
  const input = el('div', { class: 'typed-box', 'data-placeholder': t('typed.placeholder') });
  const upcoming = el('div', { class: 'word-upcoming' });
  ctx.root.replaceChildren(
    el('section', { class: 'mode words' }, toolbar, el('div', { class: 'practice-area' }, current, input, upcoming, pace.el, el('div', { class: 'practice-desc' }, t('words.desc')))),
  );

  function restart(nextSet = setName) {
    setName = nextSet;
    queue = buildQueue(lang, setName);
    index = 0;
    missed = 0;
    typed = [];
    target = createTarget(queue[0]);
    best = bestScore(`words-${lang}`);
    totalStrokes = queue.reduce((sum, word) => sum + strokeCount(word), 0);
    session.reset();
    render();
  }

  function render() {
    const names = [ALL, ...Object.keys(setsFor(lang))];
    toolbar.replaceChildren(pills(names.map((n) => ({ value: n, label: n === ALL ? t('words.all') : t(`wordset.${n}`) })), setName, restart));
    renderWord();
  }

  function renderWord() {
    current.replaceChildren(renderTypingLine(target.text, typed));
    input.textContent = typedText(typed);
    input.classList.toggle('empty', typed.length === 0);
    upcoming.replaceChildren(...queue.slice(index + 1, index + 6).map((w) => el('span', {}, w)));
    ctx.keyboard.highlight(target.nextKey(typed));
    tick();
  }

  function tick() {
    const snap = session.snapshot();
    ctx.status(statusFrom(snap, `${index}/${queue.length}`));
    pace.update({ best, strokes: snap.strokes, ms: snap.ms, total: totalStrokes });
  }

  function submit() {
    if (typed.length === 0) return;
    const ok = typedText(typed) === target.text;
    // Untyped remainder counts as missed strokes.
    for (let i = typed.length; i < target.tokens.length; i += 1) session.stroke(false);
    if (!ok) {
      missed += 1;
      sounds.typo();
    }
    session.item();
    index += 1;
    if (index >= queue.length) return complete();
    typed = [];
    target = createTarget(queue[index]);
    renderWord();
  }

  function complete() {
    const snap = session.snapshot();
    renderWord();
    finishSession({
      mode: `words-${lang}`,
      label: t('words.label', { set: setName === ALL ? t('words.all') : t(`wordset.${setName}`) }),
      title: t('words.done'),
      snap,
      extraStats: [{ label: t('words.correct'), value: `${queue.length - missed}/${queue.length}` }],
      actions: [
        { label: t('words.continue'), primary: true, onClick: () => restart() },
        { label: t('action.close'), onClick: () => {} }, // closing leaves the finished round on screen; Enter starts the next one
      ],
    });
  }

  function onKeyDown(event) {
    const isEnter = event.code === 'Enter' || event.code === 'NumpadEnter';
    if (index >= queue.length) {
      // The round is over and the dialog was closed: Enter starts the next round.
      if (isEnter) restart();
      return isEnter;
    }
    if (event.code === 'Space' || isEnter) {
      submit();
      return true;
    }
    const result = applyKey(typed, event, lang);
    if (!result) return false;
    if (result.added !== null) {
      const ok = target.isCorrectAt(typed.length, result.added);
      session.stroke(ok);
      ctx.keyboard.flash(event.code, ok);
      if (!ok) sounds.typo();
    }
    typed = result.tokens;
    renderWord();
    return true;
  }

  restart();
  return {
    onKeyDown,
    onLangChange(nextLang) {
      lang = nextLang;
      restart(ALL);
    },
    tick,
    destroy() {},
  };
}
