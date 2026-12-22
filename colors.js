'use strict';

// Every subject has a color of its own, everywhere in the app, clearly different from all the others.
const SUBJECT_COLORS = 'liortv.hues'; // { subject: { c: color, mine: chosen by hand } }
try { localStorage.removeItem('liortv.colors'); } catch { /* the list of version 15 */ }

// Chosen by measuring: any two of them are far from each other for the eye.
const HUES = {
  '#2563EB': 'כחול', '#16873C': 'ירוק', '#E0202F': 'אדום', '#FF8A1F': 'כתום', '#FFDD00': 'צהוב', '#F046E8': 'ורוד חזק',
  '#00BBBB': 'טורקיז', '#7A3A0C': 'חום', '#93F25C': 'ירוק ליים', '#9999FF': 'סגלגל', '#005577': 'כחול ים', '#FFCCFF': 'ורוד בהיר',
  '#9911FF': 'סגול', '#00CC22': 'ירוק דשא', '#A3007F': 'יין', '#66FFFF': 'תכלת', '#FF7799': 'ורוד אפרסק', '#4B1A9E': 'סגול כהה',
};
const NEAR = 0.14;       // two subjects closer than this look alike
const NEAR_APP = 0.11;   // the same, for a subject and the app's own colors
const USUAL = [
  [/גי?אוגרפי/, '#16873C'], [/אנגלית/, '#2563EB'], [/מתמטיק|חשבון/, '#E0202F'], [/מועד/, '#FF8A1F'],
  [/תנך|תורה/, '#FFDD00'], [/ספרות/, '#F046E8'], [/היסטורי/, '#7A3A0C'], [/ערבית/, '#93F25C'],
];

// How a color looks to the eye: lightness, and two directions of color (OKLab).
const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
function seen(hex) {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
function distance(first, second) {
  const [a, b] = [seen(first), seen(second)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
const closest = (color, others) => Math.min(9, ...others.map((other) => distance(color, other)));
// The letters on a color: white or almost black, whichever is easier to read.
function inkOn(hex) {
  const [r, g, b] = linear(hex);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (light + 0.05) > (light + 0.05) / 0.055 ? '#FFFFFF' : '#15101F';
}

function likeApp(color) {
  const bg = BACKGROUNDS[look.bg] || BACKGROUNDS.original;
  const accent = ACCENTS[look.accent] || ACCENTS.original;
  return closest(color, [...accent.strong, ...accent.bright, bg.deep, bg.glow[0]]) < NEAR_APP;
}

// Every subject that is written anywhere in the app: { key: name }
function allSubjects() {
  const names = new Map();
  const goals = Object.values(read(GOALS, {}));
  [...exams, ...Object.values(loadSchedule()).flat(), ...loadList(GRADES), ...loadList(HOMEWORK), ...loadList(NOTES), ...loadList(PHOTOS), ...loadList(TERMS), ...goals].forEach(({ subject }) => {
    if (subject && !names.has(sameName(subject))) names.set(sameName(subject), cleanName(subject));
  });
  return names;
}

function shareColors(names) {
  const saved = read(SUBJECT_COLORS, {});
  const known = Object.keys(saved).filter((name) => names.includes(name));
  const fresh = names.filter((name) => !known.includes(name));
  const shown = {};
  const used = () => Object.values(shown);
  const free = (color) => !likeApp(color) && closest(color, used()) >= NEAR;

  known.filter((name) => saved[name].mine).forEach((name) => { shown[name] = saved[name].c; });
  known.filter((name) => !shown[name] && free(saved[name].c)).forEach((name) => { shown[name] = saved[name].c; });
  // Colors that look like the app or like a color chosen by hand are replaced, for as long as that lasts.
  const kept = known.map((name) => saved[name].c);
  const best = () => {
    const all = Object.keys(HUES);
    const good = all.filter((color) => !likeApp(color));
    for (const [list, others] of [[good, [...used(), ...kept]], [good, used()], [all, used()]]) {
      const pick = list.reduce((a, b) => (closest(b, others) > closest(a, others) ? b : a));
      if (closest(pick, others) >= NEAR) return pick;
    }
    return good[used().length % good.length]; // more subjects than colors
  };
  known.filter((name) => !shown[name]).forEach((name) => { shown[name] = best(); });
  if (fresh.length) {
    // First the subjects that have a usual color, so that nobody else takes it.
    const usual = (name) => USUAL.find(([words]) => words.test(name))?.[1];
    [...fresh.filter(usual), ...fresh.filter((name) => !usual(name))].forEach((name) => {
      shown[name] = usual(name) && free(usual(name)) ? usual(name) : best();
      saved[name] = { c: shown[name] };
    });
    write(SUBJECT_COLORS, saved);
  }
  return shown;
}

let shared = null; // worked out once for everything that is drawn together
function colorsNow(extra) {
  if (!shared || (extra && !shared[extra])) {
    const names = [...allSubjects().keys()];
    shared = shareColors(extra && !names.includes(extra) ? [...names, extra] : names);
    setTimeout(() => { shared = null; }, 0);
  }
  return shared;
}
function subjectColor(subject) {
  const color = colorsNow(sameName(subject))[sameName(subject)];
  return typeof color === 'string' ? color : '#2563EB'; // a name that can't have a color of its own
}

// Gives an element the color of a subject. style.css decides what is painted with it.
function paint(el, subject) {
  const color = subjectColor(subject);
  el.classList.add('hued');
  el.style.setProperty('--s', color);
  el.style.setProperty('--ink', inkOn(color));
  return el;
}
const subjectName = (tag, subject) => paint(make(tag, 'subject', subject), subject);

/* ---------- choosing by hand, in the settings ---------- */

let coloring = '';  // the subject whose color is being chosen
let doubtful = '';  // a color that waits for a yes

function renderColors() {
  shared = null;
  const subjects = [...allSubjects().values()].sort((a, b) => a.localeCompare(b, 'he'));
  if (!subjects.length) {
    $('color-list').replaceChildren(make('p', '', 'עוד אין מקצועות. הם יופיעו כאן אחרי שתוסיף מבחן, ציון או מערכת שעות.'));
    return;
  }
  $('color-list').replaceChildren(...subjects.map((name) => {
    const button = make('button', 'color-row');
    button.type = 'button';
    button.append(subjectName('b', name), make('small', '', 'החלפת צבע'));
    button.addEventListener('click', () => openColors(name));
    return button;
  }));
}
function openColors(name) {
  coloring = name;
  doubtful = '';
  drawColors();
  $('color-sheet').showModal();
}
function drawColors() {
  const key = sameName(coloring);
  const names = allSubjects();
  const shown = colorsNow(key);
  $('color-title').replaceChildren('צבע ל', subjectName('span', coloring));
  $('color-circles').replaceChildren(...Object.entries(HUES).map(([color, label]) => {
    const li = make('li');
    const button = make('button', 'swatch');
    button.type = 'button';
    button.setAttribute('aria-pressed', color === (doubtful || shown[key]));
    const circle = make('span', 'circle');
    circle.style.background = color;
    const owner = Object.keys(shown).find((other) => other !== key && shown[other] === color);
    button.setAttribute('aria-label', owner ? `${label}, הצבע של ${names.get(owner)}` : label);
    button.append(circle, make('span', 'swatch-name', owner ? names.get(owner) : ''));
    button.addEventListener('click', () => tryColor(color));
    li.append(button);
    return li;
  }));
  $('color-auto').hidden = !read(SUBJECT_COLORS, {})[key]?.mine;
  $('color-warn').hidden = !doubtful;
}
function tryColor(color) {
  const key = sameName(coloring);
  const shown = colorsNow(key);
  const saved = read(SUBJECT_COLORS, {});
  const names = allSubjects();
  const alike = Object.keys(shown).filter((other) => other !== key && distance(shown[other], color) < NEAR);
  doubtful = '';
  if (!alike.length && !likeApp(color)) return saveColor({ c: color, mine: true });
  doubtful = color;
  const list = (keys) => keys.map((other) => names.get(other)).join(', ');
  const fixed = alike.filter((other) => saved[other]?.mine);
  const moving = alike.filter((other) => !saved[other]?.mine);
  const lines = [];
  if (alike.length) lines.push(`שים לב: הצבע הזה דומה מדי לצבע של ${list(alike)}.`);
  if (moving.length) lines.push(`אם תבחר בו, הצבע של ${list(moving)} יתחלף לבד.`);
  if (fixed.length) lines.push(`את הצבע של ${list(fixed)} בחרת בעצמך, אז הוא יישאר, ויהיה קשה להבדיל.`);
  if (likeApp(color)) lines.push(`${alike.length ? '' : 'שים לב: '}הצבע דומה לצבעים של האפליקציה, אז הוא יבלוט פחות.`);
  $('color-text').textContent = lines.join(' ');
  drawColors();
  $('color-warn').scrollIntoView({ block: 'nearest' });
}
function saveColor(value) {
  const saved = read(SUBJECT_COLORS, {});
  const key = sameName(coloring);
  if (value) saved[key] = value;
  else delete saved[key];
  if (!write(SUBJECT_COLORS, saved)) return toast(NO_ROOM);
  renderColors();
  $('color-sheet').close();
  toast('הצבע נשמר');
}
$('color-yes').addEventListener('click', () => saveColor({ c: doubtful, mine: true }));
$('color-no').addEventListener('click', () => { doubtful = ''; drawColors(); });
$('color-auto').addEventListener('click', () => saveColor(null));
wireSheet('color');
