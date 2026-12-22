'use strict';

// The daily streak with its fire, and the weekly summary. All of it is kept only on the phone.
const DAYS = 'liortv.days';     // every day the app was opened: ['2026-12-22']
const LEVEL = 'liortv.level';   // the last level that was celebrated
const LOG = 'liortv.log';       // videos watched in the last weeks: [{ day, from, title }]
const WEEK = 'liortv.week';     // the last week whose summary was shown
const LEVEL_DAYS = 25;

/* ---------- days ---------- */

function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function addDays(key, count) {
  const date = toDate(key);
  date.setDate(date.getDate() + count);
  return dayKey(date);
}
const weekOf = (key) => addDays(key, -toDate(key).getDay()); // the Sunday it began on
const daysText = (count) => (count === 1 ? 'יום אחד' : count === 2 ? 'יומיים' : `${count} ימים`);
const videosText = (count) => (count === 1 ? 'סרטון אחד' : `${count} סרטונים`);

function loadDays() {
  const list = read(DAYS, []);
  return Array.isArray(list) ? list : [];
}
function visit() {
  const days = loadDays();
  const today = dayKey();
  if (!days.includes(today)) write(DAYS, [...days, today].sort());
}
// Days in a row up to today. Missing one day starts it over.
function streak() {
  const days = new Set(loadDays());
  let count = 0;
  for (let day = dayKey(); days.has(day); day = addDays(day, -1)) count++;
  return count;
}
function bestStreak() {
  let best = 0;
  let run = 0;
  let last = '';
  for (const day of loadDays()) {
    run = last && addDays(last, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  return best;
}
const levelOf = (count) => Math.floor(count / LEVEL_DAYS);

/* ---------- the fire ---------- */

// Edge, middle and heart of the flame.
const FLAMES = [
  ['#FFC46B', '#FF8A4A', '#FFF1CF'],
  ['#FFB01F', '#FF4D12', '#FFE48F'],
  ['#5CC8FF', '#2458FF', '#E6F7FF'],
  ['#5CE1FF', '#9B5CFF', '#FFFFFF'],
  ['#FFD84D', '#FF3D8B', '#FFF8DE'],
  ['#8CFFB4', '#0FA3B8', '#F2FFF6'],
];
const FLAME_NAMES = ['אש רגילה', 'אש כתומה', 'אש כחולה', 'אש סגולה-תכלת', 'אש זהב-ורוד', 'אש ירוקה'];
// After the ready-made ones every level gets a new color of its own, so the levels never end.
function flameColors(level) {
  if (FLAMES[level]) return FLAMES[level];
  const hue = Math.round((level * 137.5) % 360);
  return [`hsl(${hue} 100% 66%)`, `hsl(${(hue + 65) % 360} 95% 55%)`, `hsl(${hue} 100% 95%)`];
}
const flameName = (level) => FLAME_NAMES[level] || `אש אגדית ${level - FLAME_NAMES.length + 1}`;

const OUTER = 'M12.700 1.500c.500 3.700 6 6.200 6 12.400a6.700 6.900 0 0 1-13.400.100c0-3.300 2-4.900 2.800-7.300.900.700 1.500 1.700 1.700 3 1.800-1.900 3-4.700 2.900-8.200z';
const INNER = 'M12.300 11.500c.300 2 3 3 3 5.700a3.300 3.300 0 0 1-6.600 0c0-2.400 2.700-3.200 3.600-5.700z';
let flameCount = 0;

// Every level is bigger and has more: side flames, sparks, and later a turning ring.
function flame(level) {
  const [edge, middle, heart] = flameColors(level);
  const box = make('span', 'flame');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = `--edge-color:${edge};--mid-color:${middle};--grow:${level === 0 ? 0.78 : Math.min(1 + (level - 1) * 0.04, 1.2)}`;
  const id = `flame${++flameCount}`;
  const paint = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="${edge}"/><stop offset=".85" stop-color="${middle}"/></linearGradient></defs>`;
  const sides = level >= 4 ? `<g class="sides"><path transform="rotate(-24 12 20) translate(1.500 5) scale(.75)" d="${OUTER}"/><path transform="rotate(24 12 20) translate(4.500 5) scale(.75)" d="${OUTER}"/></g>` : '';
  box.innerHTML = `${level >= 1 ? '<i class="halo"></i>' : ''}${level >= 6 ? '<i class="ring"></i>' : ''}<svg viewBox="0 0 24 24">${paint}<g fill="url(#${id})">${sides}<path class="outer" d="${OUTER}"/></g><path class="heart" fill="${heart}" d="${INNER}"/></svg>`;
  const sparks = level < 3 ? 0 : Math.min(5 + (level - 3) * 2, 15);
  for (let i = 0; i < sparks; i++) {
    const spark = make('i', 'spark');
    spark.style.cssText = `left:${12 + ((i * 47) % 76)}%;--drift:${((i * 29) % 40) - 20}%;animation-delay:${-((i * 0.37) % 1.8)}s;background:${i % 2 ? edge : heart}`;
    box.append(spark);
  }
  return box;
}

function renderStreak() {
  const count = streak();
  $('streak').replaceChildren(flame(levelOf(count)), make('b', '', `${count}`));
  $('streak').setAttribute('aria-label', `רצף: ${daysText(count)}`);
}

function openStreak() {
  const count = streak();
  const level = levelOf(count);
  const next = (level + 1) * LEVEL_DAYS;
  const parts = [];

  const hero = make('div', 'streak-hero');
  const title = make('h1', '', `${daysText(count)} ברצף`);
  title.id = 'streak-title';
  title.tabIndex = -1;
  title.autofocus = true;
  hero.append(flame(level), title, make('p', '', `${flameName(level)} · הרצף הכי ארוך: ${daysText(bestStreak())}`));

  const bar = make('div', 'streak-bar');
  const fill = make('i');
  fill.style.width = `${((count % LEVEL_DAYS) / LEVEL_DAYS) * 100}%`;
  bar.append(fill);
  parts.push(hero, weekDots(weekOf(dayKey())), bar, make('p', 'streak-next', `עוד ${daysText(next - count)} לרמה הבאה: ${flameName(level + 1)}`));

  const levels = make('ul', 'streak-levels');
  for (let i = Math.max(0, level - 1); i < Math.max(0, level - 1) + 4; i++) {
    const li = make('li', i > level ? 'later' : '');
    li.append(flame(i), make('span', '', i ? `${i * LEVEL_DAYS} ימים` : 'התחלה'));
    levels.append(li);
  }
  parts.push(levels);

  const week = weekOf(dayKey());
  for (const [start, name] of [[week, 'הסיכום של השבוע, עד עכשיו'], [addDays(week, -7), 'הסיכום של השבוע שעבר']]) {
    if (!weekVideos(start).length) continue;
    const button = make('button', 'primary', name);
    button.type = 'button';
    button.addEventListener('click', () => { $('streak-sheet').close(); openWrapped(start); });
    parts.push(button);
  }
  if (!parts.some((part) => part.matches('.primary'))) parts.push(make('p', 'streak-next', 'הסיכום השבועי יופיע כאן אחרי שתראה סרטונים.'));
  $('streak-body').replaceChildren(...parts);
  $('streak-sheet').showModal();
  $('streak-sheet').scrollTop = 0;
}

function weekDots(start) {
  const days = new Set(loadDays());
  const today = dayKey();
  const list = make('ul', 'week-dots');
  ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'].forEach((name, i) => {
    const day = addDays(start, i);
    const li = make('li', `${days.has(day) ? 'on' : ''}${day === today ? ' today' : ''}`, name);
    li.setAttribute('aria-label', `${name} ${days.has(day) ? 'נכנסת' : 'לא נכנסת'}`);
    list.append(li);
  });
  return list;
}

/* ---------- what appears by itself on the home screen ---------- */

let celebrateTimer = 0;
// First a new level, and after it is closed the weekly summary.
function celebrate() {
  clearTimeout(celebrateTimer);
  celebrateTimer = setTimeout(() => {
    if (view !== 'home' || document.hidden || document.querySelector('dialog[open]')) return;
    const level = levelOf(streak());
    const before = read(LEVEL, 0);
    if (level !== before) write(LEVEL, level);
    if (level > before) return openLevel(level);
    const last = addDays(weekOf(dayKey()), -7);
    if (read(WEEK, '') === last || !weekVideos(last).length) return;
    write(WEEK, last);
    openWrapped(last);
  }, 600);
}

function openLevel(level) {
  const stage = make('div', 'level-stage');
  const old = flame(level - 1);
  old.classList.add('old');
  const fresh = flame(level);
  fresh.classList.add('fresh');
  stage.append(old, make('i', 'burst'), make('i', 'burst second'), fresh);
  for (let i = 0; i < 18; i++) {
    const shard = make('i', 'shard');
    shard.style.cssText = `--turn:${i * 20}deg;--far:${115 + ((i * 37) % 60)}px;background:${flameColors(level)[i % 3]}`;
    stage.append(shard);
  }
  $('level-stage').replaceChildren(stage);
  $('level-title').textContent = 'האש עלתה רמה!';
  $('level-text').textContent = `${daysText(level * LEVEL_DAYS)} ברצף. עכשיו יש לך ${flameName(level)}.`;
  $('level-sheet').showModal();
}

/* ---------- the weekly summary ---------- */

// Called once for every video that was watched for the first time.
function logWatched(video) {
  const tab = everyTab().find((t) => t.id === video.tab)?.name;
  const from = video.from || tab || (video.author ? `@${video.author}` : NETS[video.net].name);
  const oldest = addDays(dayKey(), -21);
  const log = read(LOG, []).filter((entry) => entry.day >= oldest);
  write(LOG, [...log, { day: dayKey(), from, title: (video.title || '').slice(0, 120) }]);
}
function weekVideos(start) {
  const end = addDays(start, 7);
  return read(LOG, []).filter((entry) => entry.day >= start && entry.day < end);
}

function ranked(names) {
  const counts = new Map();
  names.forEach((name) => counts.set(name, (counts.get(name) || 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1]);
}
// The subjects are recognized from words in the titles, with the same lists the search uses.
function topicsOf(list) {
  const titles = list.map((entry) => plain(entry.title));
  return Object.keys(SUBJECTS).map((name) => {
    const words = subjectOf(name);
    // Sport contains football and basketball, so by itself it counts only the rest.
    const inside = name === 'ספורט' ? ['כדורגל', 'כדורסל'].map((n) => [plain(n), subjectOf(n)]) : [];
    const about = (title) => (title.includes(plain(name)) || words.test(title)) && !inside.some(([n, w]) => title.includes(n) || w.test(title));
    return [name, titles.filter(about).length];
  }).filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]);
}

function ranking(list) {
  const ol = make('ol', 'ranking');
  const most = list[0]?.[1] || 1;
  list.slice(0, 3).forEach(([name, count]) => {
    const li = make('li');
    const bar = make('i');
    bar.style.setProperty('--part', count / most);
    li.append(make('span', '', name), make('b', '', `${count}`), bar);
    ol.append(li);
  });
  return ol;
}

function openWrapped(start) {
  const list = weekVideos(start);
  const channels = ranked(list.map((entry) => entry.from));
  const topics = topicsOf(list);
  const count = streak();
  const end = addDays(start, 6);
  const short = (key) => `${toDate(key).getDate()}.${toDate(key).getMonth() + 1}`;
  const now = start === weekOf(dayKey());

  const page = (small, big, text, ...more) => {
    const section = make('section', 'wrap-page');
    const card = make('div', 'glass wrap-card');
    card.append(make('p', 'wrap-small', small), make('h2', String(big).length > 12 ? 'long' : '', String(big)), ...(text ? [make('p', '', text)] : []), ...more);
    section.append(card);
    return section;
  };
  const chart = make('ul', 'wrap-days');
  const perDay = Array.from({ length: 7 }, (_, i) => list.filter((entry) => entry.day === addDays(start, i)).length);
  perDay.forEach((value, i) => {
    const li = make('li');
    const bar = make('i');
    bar.style.setProperty('--part', value / Math.max(...perDay));
    li.append(make('b', '', value ? `${value}` : ''), bar, make('span', '', ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'][i]));
    chart.append(li);
  });

  const first = page(`${short(start)} עד ${short(end)}`, 'השבוע שלך ב-Lior TV', now ? 'השבוע עוד לא נגמר, אז זה הסיכום עד עכשיו.' : 'בוא נראה מה היה בו.', make('p', 'wrap-swipe', 'החלק ימינה, או הקש'));
  first.querySelector('.wrap-card').prepend(Object.assign(make('img', 'wrap-logo'), { src: 'logo.svg', alt: '' }));
  const fire = page('הרצף שלך', daysText(count), count === 1 ? 'כאן זה מתחיל. חזור מחר והאש תגדל.' : `${flameName(levelOf(count))}. עוד ${daysText((levelOf(count) + 1) * LEVEL_DAYS - count)} לרמה הבאה.`, weekDots(start));
  fire.querySelector('.wrap-card').prepend(flame(levelOf(count)));

  const sum = make('dl', 'wrap-sum');
  for (const [name, value] of [['סרטונים', `${list.length}`], ['הערוץ שלך', channels[0]?.[0] || 'אין'], ['הנושא', topics[0]?.[0] || 'קצת מהכול'], ['רצף', daysText(count)]]) {
    const pair = make('div');
    pair.append(make('dt', '', name), make('dd', '', value));
    sum.append(pair);
  }
  const close = make('button', 'primary', 'סגירה');
  close.type = 'button';
  close.addEventListener('click', () => $('wrapped').close());

  const pages = [
    first,
    page('ראית השבוע', videosText(list.length), '', chart),
    page('הערוץ שהכי ראית', channels[0]?.[0] || 'אין עדיין', '', ranking(channels)),
    topics.length
      ? page('הנושא של השבוע', topics[0][0], 'לפי המילים שבכותרות של הסרטונים.', ranking(topics))
      : page('הנושא של השבוע', 'קצת מהכול', 'לא היה נושא אחד שחזר בכותרות של הסרטונים שראית.'),
    fire,
    page('זה היה השבוע שלך', 'הכול ביחד', '', sum, close),
  ];
  $('wrap-steps').replaceChildren(...pages.map(() => make('i')));
  $('wrap-pages').replaceChildren(...pages);
  $('wrapped').showModal();
  $('wrap-pages').scrollLeft = 0;
  wrapMoved();
}

const wrapIndex = () => Math.round(Math.abs($('wrap-pages').scrollLeft) / $('wrap-pages').clientWidth);
function wrapMoved() {
  const index = wrapIndex();
  [...$('wrap-steps').children].forEach((step, i) => step.classList.toggle('on', i <= index));
  [...$('wrap-pages').children].forEach((page, i) => page.classList.toggle('on', i === index));
}
$('wrap-pages').addEventListener('scroll', wrapMoved, { passive: true });
// A tap also moves on, for whoever doesn't swipe.
$('wrap-pages').addEventListener('click', (event) => {
  if (event.target.closest('button')) return;
  $('wrap-pages').children[wrapIndex() + 1]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
});

$('wrap-close').addEventListener('click', () => $('wrapped').close());
$('level-close').addEventListener('click', () => $('level-sheet').close());
$('level-sheet').addEventListener('close', celebrate);
$('streak').addEventListener('click', openStreak);
$('streak-close').addEventListener('click', () => $('streak-sheet').close());
$('streak-sheet').addEventListener('click', (event) => { if (event.target === $('streak-sheet')) $('streak-sheet').close(); });
