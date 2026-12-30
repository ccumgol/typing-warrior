// 구절 퍼즐: 섞어 놓은 어절을 원래 순서대로 쳐서 구절 한 줄을 되살립니다.
// 외운 말씀을 떠올리며 치는 놀이라, 타수보다 순서를 기억하는 재미가 큽니다.
import { BIBLE_VERSES } from '../data/bible.js';
import { KO_QUOTES, EN_SENTENCES } from '../data/quotes.js';
import { WORKS as EN_POETRY } from '../data/poetry-en.js';
import { strokeCount, decompose } from '../core/hangul.js';
import { isTypable } from '../core/keyboard-layout.js';
import { el, shuffle, pickRandom } from '../ui/dom.js';
import { createGameInput } from '../ui/game-input.js';
import { createTextSizeControl } from '../ui/text-size-control.js';
import { formatTime } from '../core/stats.js';
import { sounds } from '../core/sound.js';
import { t, loc } from '../core/i18n.js';
import { createSession, finishSession } from './session.js';

const ROUND = 5; // 한 판에 맞출 구절 수
const MIN_WORDS = 4;
const MAX_WORDS = 10;
const HINT_AFTER = 2; // 같은 자리에서 이만큼 틀리면 맞는 조각을 짚어 줍니다

const wordsOf = (text) => text.trim().split(/\s+/);

/** Long enough to be a puzzle, short enough to fit the row, and typable on this keyboard. */
function usable(text) {
  const count = wordsOf(text).length;
  return count >= MIN_WORDS && count <= MAX_WORDS && decompose(text).every(isTypable);
}

/** Lines to rebuild: Korean uses the memory verses and the quotes, English the sayings and the poems. */
function linePool(lang) {
  const all = lang === 'ko'
    ? [...BIBLE_VERSES, ...KO_QUOTES].map((item) => ({ text: item.text, source: item.source }))
    : [
      ...EN_SENTENCES.map((item) => ({ text: item.text, source: item.source })),
      ...EN_POETRY.flatMap((work) => work.pieces.flatMap((piece) => piece.lines.map((line) => ({ text: line, source: loc(work.title) })))),
    ];
  return all.filter((item) => usable(item.text));
}

export function createVersePuzzleMode(ctx) {
  const session = createSession();
  const input = createGameInput({ placeholder: t('puzzle.input') });
  const hud = el('div', { class: 'game-hud' });
  const source = el('div', { class: 'puzzle-source' });
  const line = el('div', { class: 'puzzle-line' });
  const chips = el('div', { class: 'puzzle-chips' });
  const overlay = el('div', { class: 'game-overlay' });
  ctx.root.replaceChildren(
    el('section', { class: 'mode game verse-puzzle' },
      el('div', { class: 'puzzle-stage' }, hud, source, line, chips, overlay),
      el('div', { class: 'game-input-row' }, input.el, createTextSizeControl(ctx))),
  );
  ctx.keyboard.highlight(null);

  let lang = ctx.settings().lang;
  let pool = linePool(lang);
  let state = 'ready'; // ready | playing | over
  let queue = [];
  let index = 0; // which line of the round
  let words = []; // the line, in its real order
  let placed = 0; // how many are back in place
  let left = []; // the shuffled pieces still waiting, as { word, used }
  let misses = 0; // wrong tries at the current spot
  let solved = 0;

  const expected = () => words[placed];

  function renderHud() {
    const snap = session.snapshot();
    hud.textContent = t('puzzle.hud', { done: Math.min(index + 1, ROUND), total: ROUND, solved });
    ctx.status({ cpm: snap.cpm, accuracy: snap.accuracy, time: formatTime(snap.ms), progress: t('puzzle.progress', { done: Math.min(index + 1, ROUND), total: ROUND }) });
  }

  function renderLine() {
    line.replaceChildren(...words.map((word, i) =>
      el('span', { class: i < placed ? 'puzzle-word' : 'puzzle-blank' }, i < placed ? word : '·'.repeat(Math.max(2, word.length)))));
  }

  function renderChips() {
    const hint = misses >= HINT_AFTER ? expected() : null;
    let hinted = false;
    chips.replaceChildren(...left.map((piece) => {
      const showHint = !piece.used && !hinted && piece.word === hint;
      if (showHint) hinted = true;
      return el('span', { class: `puzzle-chip${piece.used ? ' used' : ''}${showHint ? ' hint' : ''}` }, piece.word);
    }));
  }

  function openLine() {
    const item = queue[index];
    words = wordsOf(item.text);
    placed = 0;
    misses = 0;
    left = shuffle(words).map((word) => ({ word, used: false }));
    source.textContent = item.source ? `— ${item.source}` : '';
    renderLine();
    renderChips();
    renderHud();
  }

  function finish() {
    state = 'over';
    const snap = session.snapshot();
    finishSession({
      mode: 'puzzle',
      label: t('mode.puzzle'),
      title: t('puzzle.done', { solved, total: ROUND }),
      snap,
      extraStats: [{ label: t('puzzle.solved'), value: `${solved}/${ROUND}` }],
      actions: [
        { label: t('puzzle.again'), primary: true, onClick: start },
        { label: t('action.close'), onClick: showIntro },
      ],
    });
  }

  function nextLine() {
    solved += 1;
    session.item();
    sounds.levelUp();
    index += 1;
    if (index >= ROUND) return finish();
    setTimeout(() => state === 'playing' && openLine(), 700); // let the finished line be read
  }

  /** One submitted word: right only when it is the piece this spot is waiting for. */
  function submit(word) {
    if (placed >= words.length) return;
    if (word !== expected()) {
      misses += 1;
      session.stroke(false);
      sounds.miss();
      input.setState('miss');
      renderChips();
      return;
    }
    for (let i = 0; i < strokeCount(word); i += 1) session.stroke(true);
    const piece = left.find((p) => !p.used && p.word === word);
    if (piece) piece.used = true;
    placed += 1;
    misses = 0;
    input.setState('hit');
    sounds.hit({ combo: placed });
    renderLine();
    renderChips();
    renderHud();
    if (placed === words.length) nextLine();
  }

  function showIntro() {
    state = 'ready';
    overlay.hidden = false;
    overlay.replaceChildren(el('h3', {}, t('mode.puzzle')), el('p', {}, t('puzzle.intro')), el('p', { class: 'muted' }, t('game.pressEnter')));
    ctx.status({ cpm: 0, accuracy: 100, time: formatTime(0), progress: t('game.pressEnter') });
  }

  function start() {
    if (pool.length === 0) return showIntro();
    state = 'playing';
    overlay.hidden = true;
    queue = [];
    while (queue.length < ROUND) {
      const pick = pickRandom(pool);
      if (!queue.some((item) => item.text === pick.text)) queue.push(pick);
    }
    index = 0;
    solved = 0;
    session.reset();
    session.begin();
    input.clear();
    openLine();
  }

  function onKeyDown(event) {
    if (state !== 'playing') {
      if (event.code === 'Enter' || event.code === 'NumpadEnter') start();
      return event.code === 'Enter' || event.code === 'NumpadEnter';
    }
    const { handled, submitted } = input.handleKey(event, lang);
    if (submitted) submit(submitted);
    return handled;
  }

  showIntro();
  return {
    onKeyDown,
    onLangChange(next) {
      lang = next;
      pool = linePool(lang);
      input.clear();
      showIntro();
    },
    tick: () => state === 'playing' && renderHud(),
    destroy() {},
  };
}
