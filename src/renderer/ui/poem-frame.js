// 시 액자: 끝까지 친 시 한 편을 액자처럼 그려 저장하거나 보냅니다 (성경이 아닌 글에서만).
import { t } from '../core/i18n.js';
import { REPO_URL } from '../version.js';

const WIDTH = 1200;
const PAD = 90; // frame to text
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
const BODY = Object.freeze({ size: 34, lineHeight: 54, min: 18 });
const MAX_BODY_HEIGHT = 1500; // a long piece shrinks to fit rather than running off the card
const HEAD = 250; // title block
const FOOT = 170; // signature line, kept clear of the inner frame border (at height - 48)

/** One line of the poem, broken to fit the card. Breaks at a space when there is one nearby. */
function wrap(g, text, maxWidth) {
  const out = [];
  let line = '';
  for (const ch of text) {
    if (g.measureText(line + ch).width <= maxWidth) {
      line += ch;
      continue;
    }
    const space = line.lastIndexOf(' ');
    if (space > 0 && line.length - space < 20) {
      out.push(line.slice(0, space));
      line = `${line.slice(space + 1)}${ch}`;
    } else {
      out.push(line);
      line = ch;
    }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

/** Body font size that keeps the whole piece on the card. */
function fit(count) {
  const needed = count * BODY.lineHeight;
  if (needed <= MAX_BODY_HEIGHT) return { size: BODY.size, lineHeight: BODY.lineHeight };
  const scale = MAX_BODY_HEIGHT / needed;
  const size = Math.max(BODY.min, Math.round(BODY.size * scale));
  return { size, lineHeight: Math.round(BODY.lineHeight * scale) };
}

/**
 * @param {{ lines: string[], piece: string, title: string, author?: string, name: string, date?: Date }} params
 * @returns {HTMLCanvasElement}
 */
export function drawPoemFrame({ lines, piece, title, author, name, date = new Date() }) {
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `400 ${BODY.size}px ${FONT}`;
  const maxWidth = WIDTH - PAD * 2 - 60;
  const wrapped = lines.flatMap((line) => (line.trim() ? wrap(measure, line, maxWidth) : ['']));
  const body = fit(wrapped.length);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEAD + wrapped.length * body.lineHeight + FOOT;
  const g = canvas.getContext('2d');
  g.fillStyle = '#faf6ee'; // cream paper
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = '#b08d57'; // a thin gold frame
  g.lineWidth = 10;
  g.strokeRect(26, 26, canvas.width - 52, canvas.height - 52);
  g.strokeStyle = 'rgba(176, 141, 87, 0.45)';
  g.lineWidth = 2;
  g.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

  g.textAlign = 'center';
  g.fillStyle = '#2b2419';
  g.font = `700 56px ${FONT}`;
  g.fillText(piece, WIDTH / 2, 140, WIDTH - PAD * 2);
  g.fillStyle = '#6b5b43';
  g.font = `400 30px ${FONT}`;
  g.fillText([title, author].filter(Boolean).join(' · '), WIDTH / 2, 190, WIDTH - PAD * 2);

  g.fillStyle = '#2b2419';
  g.font = `400 ${body.size}px ${FONT}`;
  wrapped.forEach((line, index) => g.fillText(line, WIDTH / 2, HEAD + (index + 1) * body.lineHeight, maxWidth));

  const base = canvas.height - FOOT;
  g.strokeStyle = 'rgba(107, 91, 67, 0.3)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(PAD + 40, base + 20);
  g.lineTo(WIDTH - PAD - 40, base + 20);
  g.stroke();
  g.fillStyle = '#6b5b43';
  g.font = `600 30px ${FONT}`;
  g.fillText(t('badge.cardBy', { name, date: date.toLocaleDateString() }), WIDTH / 2, base + 68, WIDTH - PAD * 2);
  g.font = `400 22px ${FONT}`;
  g.fillStyle = 'rgba(107, 91, 67, 0.75)';
  g.fillText(`⌨️ Typing Warrior · ${REPO_URL.replace('https://', '')}`, WIDTH / 2, base + 108);
  return canvas;
}
