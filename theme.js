'use strict';

// The colors of the app. Loaded before anything is drawn, so the chosen colors are there from the first moment.
// LOOK: { bg, accent, still }, kept on the phone.
const LOOK = 'liortv.look';

// deep: the color of the page itself. glow: the lights on it. light: dark text is needed.
const BACKGROUNDS = {
  original: { name: 'מקורי', deep: '#1B1436', glow: ['#9B5CFF', '#5CE1FF', '#7850FF'] },
  pink: { name: 'ורוד בהיר', deep: '#FFE4F0', glow: ['#FF9CC9', '#FFCDB2', '#EFB4FF'], light: true },
  white: { name: 'לבן', deep: '#F8F8FC', glow: ['#DCD3FF', '#CFEEFF', '#FFDDEC'], light: true },
  lilac: { name: 'לילך', deep: '#EDE5FF', glow: ['#C3A6FF', '#FFC4E8', '#A9C6FF'], light: true },
  sky: { name: 'שמיים', deep: '#E0F2FF', glow: ['#8FD0FF', '#C9C4FF', '#A8F0EA'], light: true },
  mint: { name: 'מנטה', deep: '#E0F8EC', glow: ['#93E6BF', '#FFF0AE', '#9FE3EE'], light: true },
  ocean: { name: 'ים', deep: '#06263F', glow: ['#0E86C4', '#16A89C', '#2C5BE0'] },
  forest: { name: 'יער', deep: '#0A2620', glow: ['#178257', '#7C9A2E', '#0F7F86'] },
  sunset: { name: 'שקיעה', deep: '#35102F', glow: ['#D9483B', '#D9812B', '#A132C9'] },
  black: { name: 'שחור', deep: '#08080C', glow: ['#2A2740', '#1D2B3A', '#2B1D35'] },
};
// bright: for lines and lights. strong: behind white text.
const ACCENTS = {
  original: { name: 'סגול-תכלת', bright: ['#9B5CFF', '#5CE1FF'], strong: ['#7B3FE4', '#1579AC'] },
  pink: { name: 'ורוד', bright: ['#FF6FB1', '#FFB3D9'], strong: ['#C92A78', '#A53CB8'] },
  red: { name: 'אדום', bright: ['#FF6B6B', '#FFB199'], strong: ['#C42E3C', '#B0452A'] },
  orange: { name: 'כתום', bright: ['#FF9A3D', '#FFD25C'], strong: ['#B34E08', '#946000'] },
  green: { name: 'ירוק', bright: ['#3DDC97', '#B6F09C'], strong: ['#117A55', '#3B7A1E'] },
  blue: { name: 'כחול', bright: ['#4D9BFF', '#7FD8FF'], strong: ['#1F62D0', '#0E7490'] },
  gold: { name: 'זהב', bright: ['#E8B93A', '#FFE59A'], strong: ['#8A6208', '#74551A'] },
  gray: { name: 'אפור', bright: ['#B9BDCC', '#F0F1F6'], strong: ['#565B70', '#3F4456'] },
};
// Ready pairs: a background and the color of the buttons.
const PAIRS = [
  ['מקורי', 'original', 'original'], ['ורוד בהיר', 'pink', 'pink'], ['לבן', 'white', 'original'], ['לילך', 'lilac', 'original'],
  ['שמיים', 'sky', 'blue'], ['מנטה', 'mint', 'green'], ['ים', 'ocean', 'blue'], ['יער', 'forest', 'green'],
  ['שקיעה', 'sunset', 'orange'], ['לילה זהוב', 'black', 'gold'],
];

let look = { bg: 'original', accent: 'original', still: false };
try { look = { ...look, ...JSON.parse(localStorage.getItem(LOOK)) }; } catch { /* the original colors */ }
if (!Object.hasOwn(BACKGROUNDS, look.bg)) look.bg = 'original';
if (!Object.hasOwn(ACCENTS, look.accent)) look.accent = 'original';

function applyLook() {
  const bg = BACKGROUNDS[look.bg] || BACKGROUNDS.original;
  const accent = ACCENTS[look.accent] || ACCENTS.original;
  const root = document.documentElement;
  const set = (name, value) => root.style.setProperty(name, value);
  set('--deep', bg.deep);
  bg.glow.forEach((color, i) => set(`--glow${i + 1}`, color));
  set('--violet', accent.bright[0]);
  set('--cyan', accent.bright[1]);
  set('--strong1', accent.strong[0]);
  set('--strong2', accent.strong[1]);
  // The original buttons are clear glass. Any other choice colors the glass.
  if (accent === ACCENTS.original && !bg.light) root.style.removeProperty('--button');
  else set('--button', bg.light ? `color-mix(in srgb, ${accent.bright[0]} 20%, transparent)` : `color-mix(in srgb, ${accent.strong[0]} 58%, transparent)`);
  root.classList.toggle('light', Boolean(bg.light));
  root.classList.toggle('still', Boolean(look.still));
  document.querySelector('meta[name=theme-color]').content = bg.deep;
}
applyLook();

/* ---------- the settings screen ---------- */

function changeLook(change) {
  look = { ...look, ...change };
  applyLook();
  if (!write(LOOK, look)) toast(NO_ROOM);
  renderSettings();
}

// The circle: the background with its lights, and in its middle the color of the buttons.
function swatch(name, bg, accent, on, change) {
  const li = make('li');
  const button = make('button', 'swatch');
  button.type = 'button';
  button.setAttribute('aria-pressed', on);
  const circle = make('span', 'circle');
  const colors = [];
  if (accent) colors.push(`radial-gradient(circle at 50% 50%, ${accent.bright[0]} 0 ${bg ? '32%' : '100%'}, transparent ${bg ? '34%' : '100%'})`);
  if (accent && !bg) colors[0] = `linear-gradient(135deg, ${accent.bright[0]} 20%, ${accent.bright[1]})`;
  if (bg) colors.push(`radial-gradient(circle at 85% 10%, ${bg.glow[0]}, transparent 62%)`, `radial-gradient(circle at 10% 85%, ${bg.glow[1]}, transparent 60%)`, `linear-gradient(${bg.deep}, ${bg.deep})`);
  circle.style.background = colors.join(',');
  button.append(circle, make('span', 'swatch-name', name));
  button.addEventListener('click', () => changeLook(change));
  li.append(button);
  return li;
}

function renderSettings() {
  const focused = document.activeElement?.closest?.('.swatches')?.id;
  const place = [...(focused ? $(focused).querySelectorAll('button') : [])].indexOf(document.activeElement);
  $('look-pairs').replaceChildren(...PAIRS.map(([name, bg, accent]) => swatch(name, BACKGROUNDS[bg], ACCENTS[accent], look.bg === bg && look.accent === accent, { bg, accent })));
  $('look-bg').replaceChildren(...Object.entries(BACKGROUNDS).map(([id, bg]) => swatch(bg.name, bg, null, look.bg === id, { bg: id })));
  $('look-accent').replaceChildren(...Object.entries(ACCENTS).map(([id, accent]) => swatch(accent.name, null, accent, look.accent === id, { accent: id })));
  renderColors();
  $('look-move').setAttribute('aria-checked', !look.still);
  if (place >= 0) $(focused).querySelectorAll('button')[place]?.focus({ preventScroll: true });
}
document.addEventListener('DOMContentLoaded', () => {
  $('look-move').addEventListener('click', () => changeLook({ still: !look.still }));
});

// Until the password was typed once, the app is hidden from the first moment. The rest is in lock.js.
try { if (localStorage.getItem('liortv.passok') !== 'true') document.documentElement.classList.add('locked'); } catch { document.documentElement.classList.add('locked'); }
