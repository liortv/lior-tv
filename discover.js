'use strict';

// "Discover": every day a new list, chosen on the phone itself. Nothing about the user is sent anywhere.
// PICKS: { day, partial, list: [packed video + why, fresh], before: [url] }
const PICKS = 'liortv.discover';
const PICK_COUNT = 20;
const NEW_COUNT = 6; // of them, from subjects that are not among the liked ones

// How much each channel and subject is liked: a heart counts most, then saving, then watching.
function taste() {
  const channels = new Map();
  const subjects = new Map();
  const hearts = { channels: new Set(), subjects: new Set() };
  const add = (map, name, points) => { if (name) map.set(name, (map.get(name) || 0) + points); };
  const learn = (list, points, heart) => list.forEach((video) => {
    add(channels, video.from, points);
    if (heart && video.from) hearts.channels.add(video.from);
    for (const name of subjectsIn(video)) {
      add(subjects, name, points);
      if (heart) hearts.subjects.add(name);
      if (name !== 'כדורגל' && name !== 'כדורסל') continue;
      add(subjects, 'ספורט', points * 0.7);
      if (heart) hearts.subjects.add('ספורט');
    }
  });
  learn(loadLikes(), 5, true);
  learn(loadSaved(), 3, false);
  learn(past.list.filter((entry) => entry.full).slice(0, 300), 1, false);
  return { channels, subjects, hearts, topChannel: Math.max(1, ...channels.values()), topSubject: Math.max(1, ...subjects.values()) };
}

// A number between 0 and 1 that is always the same for the same text, so a day's list doesn't jump around.
function chance(text) {
  let hash = 2166136261;
  for (const c of text) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}

function choose(day, before) {
  const mine = shownTabs().flatMap((tab) => tab.videos);
  const pool = unique([...discoverPool, ...mine]).filter((v) => !isWatched(v.key));
  // Yesterday's list doesn't come back, unless there is nearly nothing else.
  const unseen = pool.filter((v) => !before.includes(v.url));
  const all = unseen.length >= PICK_COUNT ? unseen : pool;
  const likes = taste();
  const rated = all.map((video) => {
    const channel = (likes.channels.get(video.from) || 0) / likes.topChannel;
    const [subject, points] = subjectsIn(video).map((name) => [name, (likes.subjects.get(name) || 0) / likes.topSubject]).sort((a, b) => b[1] - a[1])[0] || ['', 0];
    const age = (Date.now() - (video.at || 0)) / 864e5;
    const score = channel * 3 + points * 3 + Math.max(0, 2 - age / 4) + (video.topic ? 0.8 : 0) + chance(day + video.key);
    const why = likes.hearts.channels.has(video.from) ? `אהבת את ${video.from}`
      : likes.hearts.subjects.has(subject) ? `אהבת ${subject}`
        : points > 0.25 ? `אתה רואה ${subject}` : channel > 0.25 ? `אתה רואה ${video.from}` : video.topic ? `נושא: ${video.topic}` : 'מהעמודים שלך';
    return { video, score, points, why, subject };
  }).sort((a, b) => b.score - a.score);

  const chosen = [];
  const perChannel = {};
  const perSubject = {};
  const take = (item, fresh, most) => {
    const from = item.video.from;
    if (chosen.some((c) => c.video === item.video) || (perChannel[from] || 0) >= most || (item.subject && (perSubject[item.subject] || 0) >= most + 1)) return false;
    perChannel[from] = (perChannel[from] || 0) + 1;
    perSubject[item.subject] = (perSubject[item.subject] || 0) + 1;
    chosen.push({ ...item, fresh });
    return true;
  };
  // First the new subjects, the least known ones, one video from each in turn.
  const weight = (topic) => (likes.subjects.get(topic) || 0) / likes.topSubject;
  const topics = [...new Set(discoverPool.map((v) => v.topic))].filter((topic) => topic !== 'חדשות').sort((a, b) => weight(a) - weight(b) || chance(day + a) - chance(day + b)).slice(0, 5);
  for (let round = 0; round < 3; round++) {
    for (const topic of topics) {
      if (chosen.length >= NEW_COUNT) break;
      const item = rated.find((r) => r.video.topic === topic && !chosen.some((c) => c.video === r.video));
      if (item) take({ ...item, why: `משהו חדש: ${topic}` }, true, 2);
    }
  }
  for (const most of [3, 6, 99]) {
    for (const item of rated) if (chosen.length < PICK_COUNT) take(item, false, most);
  }
  // Two that fit, then one that is new.
  const fit = chosen.filter((c) => !c.fresh).sort((a, b) => b.score - a.score);
  const fresh = chosen.filter((c) => c.fresh);
  const list = [];
  while (fit.length || fresh.length) list.push(...fit.splice(0, 2), ...fresh.splice(0, 1));
  return list.map(({ video, why, fresh: isNew }) => ({ ...pack(video), why, fresh: isNew }));
}

function todaysPicks() {
  const day = dayKey();
  const saved = { day: '', list: [], before: [], partial: false, ...read(PICKS, {}) };
  const usable = saved.day === day && saved.list.length;
  if (usable && !(saved.partial && discoverPool.length)) return saved.list;
  const before = saved.day === day ? saved.before : [...saved.list.map((v) => v.url), ...saved.before].slice(0, 100);
  const list = choose(day, before);
  // Without the internet part of the videos is missing, so it is tried again next time.
  if (list.length) write(PICKS, { day, list, before, partial: !discoverPool.length });
  return list;
}

function discoverCount() {
  const saved = read(PICKS, {});
  if (saved.day !== dayKey() || !saved.list) return 'סרטונים חדשים להיום';
  const left = saved.list.map(unpack).filter((v) => v && !isWatched(v.key)).length;
  return left === 0 ? 'ראית הכול להיום' : left === 1 ? 'עוד סרטון אחד להיום' : `עוד ${left} להיום`;
}

function pickCard(video, list, i) {
  const button = make('button', `pick${video.fresh ? ' fresh' : ''}`);
  button.type = 'button';
  button.style.animationDelay = `${Math.min(i, 9) * 45}ms`;
  const words = make('span', 'pick-words');
  words.append(make('small', 'why', video.why), make('strong', '', video.title || `סרטון מ${NETS[video.net].name}`), make('small', '', `${video.from} · ${ageText(video.at)}`));
  button.append(picture(video), words);
  if (isWatched(video.key)) {
    button.classList.add('seen');
    button.append(make('span', 'seen-mark', 'ראית'));
  }
  button.addEventListener('click', () => playList('גלה', list, video.key));
  return button;
}

async function renderDiscover() {
  const waiting = freshList();
  if (waiting) {
    if (!$('discover-list').children.length) $('discover-list').replaceChildren(make('div', 'spinner wait'));
    await waiting;
  }
  const list = todaysPicks().map((entry) => { const video = unpack(entry); return video && { ...video, why: entry.why, fresh: entry.fresh }; }).filter(Boolean);
  if (!list.length) {
    const empty = make('div', 'glass empty');
    empty.append(make('h2', '', fileFailed ? 'אין חיבור לאינטרנט' : 'אין סרטונים חדשים כרגע'), make('p', '', 'נסה שוב עוד מעט.'));
    $('discover-list').replaceChildren(empty);
    return;
  }
  const head = make('p', 'discover-help', loadLikes().length
    ? 'הסרטונים של היום. מחר תהיה כאן רשימה חדשה.'
    : 'הסרטונים של היום. לחץ על הלב בסרטונים שאתה אוהב, ומחר הרשימה תתאים לך יותר.');
  const all = make('button', 'primary', 'להפעיל את הכול');
  all.type = 'button';
  tip(all, 'מתחיל לנגן אחד אחרי השני');
  all.addEventListener('click', () => playList('גלה', list, list.find((v) => !isWatched(v.key))?.key));
  const grid = tip(make('div', 'picks'), 'לחיצה על תמונה מפעילה את הסרטון');
  grid.append(...list.map((video, i) => pickCard(video, list, i)));
  $('discover-list').replaceChildren(head, all, grid);
}
