// 주간 요약 카드: 오늘까지 7일 연습을 1200×630 이미지로 그립니다 (SNS·메신저 공유용).
import { t, getUiLang } from '../core/i18n.js';
import { formatTime } from '../core/stats.js';
import { REPO_URL } from '../version.js';

const WIDTH = 1200;
const HEIGHT = 630;
const FONT = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
const CHART = Object.freeze({ left: 150, right: 1050, top: 400, bottom: 520 });
const MIN_BAR = 4; // so a day with a little practice is still visible

/** 'YYYY-MM-DD' as a local date, never shifted by the time zone. */
const toDate = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
};

const locale = () => (getUiLang() === 'ko' ? 'ko-KR' : 'en-US');

function drawBars(g, days) {
  const longest = Math.max(...days.map((d) => d.ms), 1);
  const width = (CHART.right - CHART.left) / days.length;
  const height = CHART.bottom - CHART.top;
  days.forEach((day, index) => {
    const x = CHART.left + index * width;
    const bar = day.ms > 0 ? Math.max(MIN_BAR, Math.round((day.ms / longest) * height)) : 0;
    g.fillStyle = day.ms > 0 ? '#fde68a' : 'rgba(255, 255, 255, 0.18)';
    g.fillRect(x + 12, bar ? CHART.bottom - bar : CHART.bottom - MIN_BAR, width - 24, bar || MIN_BAR);
    g.fillStyle = 'rgba(255, 255, 255, 0.8)';
    g.font = `500 26px ${FONT}`;
    g.fillText(toDate(day.day).toLocaleDateString(locale(), { weekday: 'narrow' }), x + width / 2, CHART.bottom + 38);
  });
}

function drawStat(g, x, value, label) {
  g.fillStyle = '#ffffff';
  g.font = `800 62px ${FONT}`;
  g.fillText(value, x, 270);
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  g.font = `400 28px ${FONT}`;
  g.fillText(label, x, 315);
}

/**
 * @param {{ summary: object, name: string }} params summary comes from core/week-summary.js
 * @returns {HTMLCanvasElement}
 */
export function drawWeekCard({ summary, name }) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext('2d');
  const sky = g.createLinearGradient(0, 0, WIDTH, HEIGHT);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(1, '#5b21b6');
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  g.lineWidth = 6;
  g.strokeRect(28, 28, WIDTH - 56, HEIGHT - 56);

  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.font = `700 52px ${FONT}`;
  g.fillText(t('week.title', { name }), WIDTH / 2, 120, WIDTH - 140);
  g.fillStyle = 'rgba(255, 255, 255, 0.7)';
  g.font = `400 28px ${FONT}`;
  const range = [summary.from, summary.to].map((d) => toDate(d).toLocaleDateString(locale())).join(' – ');
  g.fillText(range, WIDTH / 2, 168);

  drawStat(g, 300, t('rec.days', { count: summary.practised }), t('week.practised'));
  drawStat(g, 600, formatTime(summary.totalMs), t('week.time'));
  drawStat(g, 900, summary.best.score > 0 ? summary.best.score.toLocaleString() : '-', t('week.best'));

  drawBars(g, summary.days);

  g.fillStyle = 'rgba(255, 255, 255, 0.7)';
  g.font = `400 26px ${FONT}`;
  g.fillText(`⌨️ Typing Warrior · ${REPO_URL.replace('https://', '')}`, WIDTH / 2, 600);
  return canvas;
}
