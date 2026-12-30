// App shell: navigation, settings, theme, fullscreen, status bar and key routing.
import { loadSettings, saveSettings } from './core/storage.js';
import { isLangToggle } from './core/typing-input.js';
import { setSoundEnabled } from './core/sound.js';
import { t, setUiLang, getUiLang, detectUiLang } from './core/i18n.js';
import { el } from './ui/dom.js';
import { createKeyboardView } from './ui/keyboard-view.js';
import { isModalOpen, closeModal } from './ui/result-modal.js';
import { openProfileDialog, isProfileDialogOpen } from './ui/profile-dialog.js';
import { openProfileSetup } from './ui/profile-setup.js';
import { loadProfiles, loadProfileData, saveProfileData, PROFILE_KEYS } from './core/profiles.js';
import { createJamoMode } from './modes/jamo.js';
import { createWordsMode } from './modes/words.js';
import { createSentencesMode } from './modes/sentences.js';
import { createVersesMode } from './modes/verses.js';
import { createLongTextMode } from './modes/long-text.js';
import { createAcidRainMode } from './modes/acid-rain.js';
import { createVersePuzzleMode } from './modes/verse-puzzle.js';
import { createShooterMode } from './modes/shooter.js';
import { createShortcutsMode } from './modes/shortcuts.js';
import { createRecordsMode } from './modes/records.js';
import { createAboutMode } from './modes/about.js';

// Menus: the top bar shows the groups; a group with several items shows them in the row underneath.
const MODES = Object.freeze([
  { id: 'jamo', group: 'practice', create: createJamoMode, keyboard: true },
  { id: 'words', group: 'practice', create: createWordsMode, keyboard: true },
  { id: 'sentences', group: 'practice', create: createSentencesMode, keyboard: true, fixedLang: true },
  { id: 'verses', group: 'practice', create: createVersesMode, keyboard: false },
  { id: 'longtext', group: 'practice', create: createLongTextMode, keyboard: true, fixedLang: true },
  { id: 'acid', group: 'games', create: createAcidRainMode, keyboard: false },
  { id: 'shooter', group: 'games', create: createShooterMode, keyboard: false },
  { id: 'puzzle', group: 'games', create: createVersePuzzleMode, keyboard: false },
  { id: 'shortcuts', group: 'shortcuts', create: createShortcutsMode, keyboard: true, fixedLang: true },
  { id: 'records', group: 'records', create: createRecordsMode, keyboard: false },
  { id: 'about', group: 'about', create: createAboutMode, keyboard: false },
]);
const GROUPS = Object.freeze(['practice', 'games', 'shortcuts', 'records', 'about']);
const lastInGroup = {}; // the item last opened in each group, reopened when the group is chosen again

const $ = (id) => document.getElementById(id);
const desktop = window.desktop; // undefined when opened in a plain browser
// The iPad app (ios/) has no F keys or fullscreen toggle; its keyboards use the Mac layout.
const isIPad = desktop?.platform === 'ipad';
const platform = isIPad || /Mac/i.test(navigator.userAgent) ? 'mac' : 'win';

/** App-wide settings merged with the active profile's own values (records progress, finished stages…). */
function composeSettings() {
  const global = loadSettings();
  const uiLang = global.uiLang ?? detectUiLang(navigator.language);
  const { activeId } = loadProfiles(uiLang === 'ko' ? '나' : 'Me');
  return Object.freeze({ ...global, ...loadProfileData(activeId, global) }); // languages and progress belong to the profile
}

let settings = composeSettings();
let activeDef = MODES[0];
let active = null;
let isFullscreen = false;

const keyboard = createKeyboardView($('keyboard-dock'), { platform });

function updateSettings(patch) {
  settings = Object.freeze({ ...settings, ...patch });
  saveSettings(settings);
  if (PROFILE_KEYS.some((key) => key in patch)) saveProfileData(loadProfiles().activeId, settings);
  applySettings();
  active?.onSettingsChange?.(settings);
}

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  setUiLang(settings.uiLang ?? detectUiLang(navigator.language));
  document.documentElement.lang = getUiLang();
  document.documentElement.style.setProperty('--game-scale', String(settings.gameTextScale));
  setSoundEnabled(settings.sound);
  const dock = $('keyboard-dock');
  dock.hidden = !(settings.showKeyboard && activeDef.keyboard);
  dock.classList.toggle('fingers-on', settings.showFingers);
  renderTools();
}

function toast(message) {
  const node = el('div', { class: 'toast' }, message);
  $('toast-root').append(node);
  setTimeout(() => node.remove(), 2200);
}

function renderStatus({ cpm, accuracy, time, progress }) {
  const item = (label, value) => el('span', { class: 'st' }, el('em', {}, label), el('b', {}, value));
  $('statusbar').replaceChildren(
    el('div', { class: 'st-group' }, item(t('status.cpm'), cpm), item(t('status.accuracy'), typeof accuracy === 'number' ? `${accuracy}%` : accuracy), item(t('status.time'), time), item(t('status.progress'), progress)),
    el('div', { class: 'st-help' }, t(isIPad ? 'status.helpTouch' : 'status.help')),
  );
}

const iconButton = (label, title, active, onClick) =>
  el('button', { class: `tool${active ? ' active' : ''}`, type: 'button', title, tabindex: '-1', onclick: onClick }, label);

/** Another profile was chosen (or the current one renamed, reset or removed): reload its data and reopen the menu. */
function onProfileChanged() {
  settings = composeSettings();
  switchMode(activeDef);
}

function renderTools() {
  const { activeId, profiles } = loadProfiles();
  const current = profiles.find((p) => p.id === activeId);
  $('tools').replaceChildren(...[
    iconButton(`👤 ${current?.name ?? ''}`, t('tool.profile'), false, () => openProfileDialog(onProfileChanged)),
    iconButton(`🌐 ${getUiLang().toUpperCase()}`, t('tool.uiLang'), false, toggleUiLang),
    iconButton(settings.lang === 'ko' ? '한' : 'EN', t('tool.practiceLang'), false, toggleLang),
    iconButton('⌨', t('tool.keyboard'), settings.showKeyboard, () => updateSettings({ showKeyboard: !settings.showKeyboard })),
    iconButton('🖐', t('tool.fingers'), settings.showFingers, () => updateSettings({ showFingers: !settings.showFingers })),
    iconButton(settings.sound ? '🔊' : '🔇', t('tool.sound'), settings.sound, () => updateSettings({ sound: !settings.sound })),
    iconButton(settings.theme === 'dark' ? '🌙' : '☀️', t('tool.theme'), false, () => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })),
    !isIPad && iconButton(isFullscreen ? '🗗' : '⛶', t('tool.fullscreen'), isFullscreen, toggleFullscreen),
  ].filter(Boolean)); // the fullscreen button is left out on iPad
}

const navButton = (cls, active, label, onClick) =>
  el('button', { class: `${cls}${active ? ' active' : ''}`, type: 'button', tabindex: '-1', onclick: onClick }, label);

function openGroup(group) {
  switchMode(lastInGroup[group] ?? MODES.find((def) => def.group === group));
}

function renderNav() {
  $('mode-nav').replaceChildren(...GROUPS.map((group) =>
    navButton('nav-item', group === activeDef.group, t(`group.${group}`), () => openGroup(group))));
  const items = MODES.filter((def) => def.group === activeDef.group);
  const sub = $('sub-nav');
  sub.hidden = items.length < 2;
  sub.replaceChildren(...(items.length < 2 ? [] : items.map((def) =>
    navButton('sub-item', def === activeDef, t(`mode.${def.id}`), () => switchMode(def)))));
}

function toggleLang() {
  closeModal();
  updateSettings({ lang: settings.lang === 'ko' ? 'en' : 'ko' });
  if (!activeDef.fixedLang) keyboard.setLang(settings.lang);
  active?.onLangChange(settings.lang);
  toast(t(settings.lang === 'ko' ? 'toast.practiceKo' : 'toast.practiceEn'));
}

/** Display language is separate from the practice language; rebuild the screen in the new language. */
function toggleUiLang() {
  closeModal();
  updateSettings({ uiLang: getUiLang() === 'ko' ? 'en' : 'ko' });
  switchMode(activeDef);
  toast(t('toast.uiLang'));
}

async function toggleFullscreen() {
  try {
    if (desktop) {
      isFullscreen = await desktop.toggleFullscreen();
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
  } catch (error) {
    console.warn('Fullscreen toggle failed.', error);
    toast(t('toast.fullscreenFail'));
  }
  renderTools();
}

const ctx = {
  root: $('stage'),
  keyboard,
  platform,
  isIPad,
  settings: () => settings,
  updateSettings,
  status: renderStatus,
  toast,
  setKeyboardLang: (lang) => keyboard.setLang(lang),
  reloadProfile: () => onProfileChanged(),
  openMode(id, options) {
    const def = MODES.find((mode) => mode.id === id);
    if (def) switchMode(def, options);
  },
  markStageDone(id) {
    if (!settings.completedStages.includes(id)) updateSettings({ completedStages: [...settings.completedStages, id] });
  },
};

/** `options` lets one menu open another with a preset, e.g. 말씀 → 문장 with a topic. */
function switchMode(def, options = {}) {
  closeModal(); // its actions belong to the mode being destroyed
  active?.destroy();
  activeDef = def;
  lastInGroup[def.group] = def;
  keyboard.setLang(settings.lang);
  keyboard.highlight(null);
  applySettings(); // sets the display language first, so the menus below use it
  renderNav();
  active = def.create(ctx, options);
}

const ALWAYS_PREVENT = new Set(['Space', 'Tab', 'Backspace', 'Quote', 'Slash']);

function onKeyDown(event) {
  if (isModalOpen() || isProfileDialogOpen() || $('modal-root').childElementCount > 0) return; // a dialog is open
  if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return; // typing in a form field
  if (event.code === 'F2') return updateSettings({ showKeyboard: !settings.showKeyboard });
  if (event.code === 'F3') return updateSettings({ showFingers: !settings.showFingers });
  if (event.code === 'F11' && !desktop) return toggleFullscreen();
  if (!active) return;
  if (!active.capturesAllKeys && !activeDef.fixedLang && isLangToggle(event)) {
    event.preventDefault();
    return toggleLang();
  }
  const handled = active.onKeyDown(event);
  if (handled || ALWAYS_PREVENT.has(event.code)) event.preventDefault();
}

document.addEventListener('keydown', onKeyDown);
// Keep keyboard focus off buttons so Space/Enter always go to typing.
document.addEventListener('mousedown', (event) => {
  if (event.target.closest('button')) event.preventDefault();
});
document.addEventListener('fullscreenchange', () => {
  isFullscreen = Boolean(document.fullscreenElement);
  renderTools();
});
desktop?.onFullscreenChange((value) => {
  isFullscreen = value;
  renderTools();
});
/** iPad: ask for a hardware keyboard when none is connected (typing practice needs one). */
function showKeyboardNotice(connected) {
  $('keyboard-notice')?.remove();
  if (connected) return;
  const notice = el('div', { class: 'keyboard-notice', id: 'keyboard-notice', role: 'status' },
    el('span', {}, t('notice.noKeyboard')),
    el('button', { class: 'pill', type: 'button', onclick: () => $('keyboard-notice')?.remove() }, t('action.close')));
  document.body.append(notice);
}
desktop?.onKeyboardChange?.(showKeyboardNotice);
desktop?.hasKeyboard?.().then(showKeyboardNotice).catch((error) => console.warn('Keyboard check failed.', error));
setInterval(() => active?.tick(), 500);

renderStatus({ cpm: 0, accuracy: 100, time: '00:00', progress: '-' });
switchMode(MODES[0]);
{
  // First run (or a profile that has never been set up): ask for a name and the languages.
  const { activeId, profiles } = loadProfiles();
  if (!profiles.find((p) => p.id === activeId)?.setup) openProfileSetup({ profileId: activeId, first: true, onDone: onProfileChanged });
}
