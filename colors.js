'use strict';

// Every subject has a color of its own, everywhere in the app. The choice is kept on the phone.
const SUBJECT_COLORS = 'liortv.colors'; // { subject: number in HUES }

// [behind white text, for lines and dots on a dark background]
const HUES = [
  ['#15803D', '#45E07A'], // 0 green
  ['#1D5FE0', '#5B9BFF'], // 1 blue
  ['#C4222F', '#FF6670'], // 2 red
  ['#B84D00', '#FF9A3D'], // 3 orange
  ['#C21872', '#FF70B8'], // 4 pink
  ['#0B7670', '#2FD6C8'], // 5 turquoise
  ['#7A35E0', '#B184FF'], // 6 purple
  ['#876400', '#F0C33C'], // 7 gold
  ['#06749E', '#4FCBF5'], // 8 light blue
  ['#4F7300', '#B0DE3C'], // 9 lime
  ['#A21CAF', '#EE7BFA'], // 10 magenta
  ['#85492A', '#D69A72'], // 11 brown
];
const USUAL = [
  [/גי?אוגרפי/, 0], [/אנגלית/, 1], [/מתמטיק|חשבון/, 2], [/מועד/, 3], [/ספרות/, 4], [/מדעים|ביולוגי/, 5],
  [/פיזיק/, 6], [/תנך|תורה/, 7], [/אזרחות/, 8], [/ערבית/, 9], [/כימי/, 10], [/היסטורי/, 11],
];

// How a color looks to the eye: lightness, and two directions of color (OKLab).
function seen(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
function tooClose(first, second) {
  const [a, b] = [seen(first), seen(second)];
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.09) return true;
  if (Math.hypot(a[1], a[2]) < 0.06 || Math.hypot(b[1], b[2]) < 0.06) return false; // a gray has no real hue
  const turn = Math.abs(Math.atan2(a[2], a[1]) - Math.atan2(b[2], b[1])) * (180 / Math.PI);
  return Math.min(turn, 360 - turn) < 20;
}

let palette = { key: '', shown: {} };

// The color each subject really gets now. One that looks like the app's own colors is replaced while they are chosen.
function shownColors(chosen) {
  const key = `${JSON.stringify(chosen)}${look.bg}${look.accent}`;
  if (palette.key === key) return palette.shown;
  const bg = BACKGROUNDS[look.bg] || BACKGROUNDS.original;
  const accent = ACCENTS[look.accent] || ACCENTS.original;
  const own = [...accent.strong, ...(bg.light ? [] : [bg.glow[0]])];
  const good = HUES.map((_, i) => i).filter((i) => !own.some((color) => tooClose(HUES[i][0], color)));
  const shown = {};
  const names = Object.keys(chosen);
  names.filter((name) => good.includes(chosen[name])).forEach((name) => { shown[name] = chosen[name]; });
  names.filter((name) => !(name in shown)).forEach((name) => {
    const used = Object.values(shown);
    shown[name] = good.find((i) => !used.includes(i)) ?? good[chosen[name] % good.length];
  });
  palette = { key, shown };
  return shown;
}

function subjectColor(subject) {
  const name = sameName(subject);
  let chosen = read(SUBJECT_COLORS, {});
  if (!(name in chosen)) {
    const usual = USUAL.find(([words]) => words.test(name));
    const used = [...Object.values(chosen), ...Object.values(shownColors(chosen))];
    const free = HUES.findIndex((_, i) => !used.includes(i));
    chosen = { ...chosen, [name]: usual ? usual[1] : free >= 0 ? free : Object.keys(chosen).length % HUES.length };
    write(SUBJECT_COLORS, chosen);
  }
  return HUES[shownColors(chosen)[name]];
}

// Gives an element the colors of a subject. style.css decides what is painted with them.
function paint(el, subject) {
  const [strong, bright] = subjectColor(subject);
  el.classList.add('hued');
  el.style.setProperty('--s', strong);
  el.style.setProperty('--sb', bright);
  return el;
}
const subjectName = (tag, subject) => paint(make(tag, 'subject', subject), subject);
