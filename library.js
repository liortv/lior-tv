'use strict';

// Watched videos, saved videos and search. All of it is kept only on the phone.
const WATCHED = 'liortv.watched';
const SAVED = 'liortv.saved';

/* ---------- watched ---------- */

let watched = new Set(read(WATCHED, []));
let showWatched = false; // turned on from the last slide, until the app is closed
let seenTimer = 0;
const isWatched = (key) => watched.has(key);

// A video counts as watched after three seconds on screen.
function watchSeen(video) {
  clearTimeout(seenTimer);
  if (video.kind !== 'video') return;
  seenTimer = setTimeout(() => {
    if (document.hidden) return;
    noteWatched(video);
    if (isWatched(video.key)) return;
    watched.add(video.key);
    write(WATCHED, [...watched].slice(-3000));
    logWatched(video);
  }, 3000);
}

function endCard() {
  const card = make('div', 'page-card end-card');
  card.append(make('h2', '', 'ראית הכול'), make('p', '', 'אין כאן עוד סרטונים חדשים. סרטונים חדשים מיוטיוב מגיעים כל כמה שעות.'));
  if (!showWatched) {
    const again = make('button', 'primary', 'להציג גם את מה שראיתי');
    again.type = 'button';
    tip(again, 'מחזיר לפיד סרטונים שכבר ראית');
    again.addEventListener('click', () => { showWatched = true; openTab(activeTab); });
    card.append(again);
  }
  return card;
}

/* ---------- saved ---------- */

// What is kept of a video in the lists on the phone, and back to a full video.
const pack = ({ url, title, from, at, topic }) => ({ url, title, from, at, topic });
function unpack(entry) {
  const video = parseLink(entry.url);
  return video?.kind === 'video' ? { ...entry, ...video, at: entry.at || timeOf(video) } : null;
}

function loadSaved() {
  const list = read(SAVED, []);
  return (Array.isArray(list) ? list : []).map(unpack).filter(Boolean);
}
function setSaved(video, on) {
  const rest = loadSaved().filter((v) => v.key !== video.key);
  const list = on ? [video, ...rest] : rest;
  return write(SAVED, list.map(pack));
}

const BOOKMARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500h10a1 1 0 0 1 1 1V20l-6-4.300L6 20V5.500a1 1 0 0 1 1-1z"/></svg>';

function saveButton(video) {
  const button = make('button', 'save');
  button.type = 'button';
  button.innerHTML = BOOKMARK;
  const draw = (on) => {
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-label', on ? 'הסרה מהמועדפים' : 'שמירה למועדפים');
    button.dataset.tip = on ? 'נשמר' : 'שמירה';
  };
  draw(loadSaved().some((v) => v.key === video.key));
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    if (!setSaved(video, on)) return toast(NO_ROOM);
    draw(on);
    toast(on ? 'נשמר במועדפים' : 'הוסר מהמועדפים');
  });
  return button;
}

function playList(name, items, key) {
  playlist = { name, items, start: key };
  go('videos');
}

// YouTube has a picture for every video. The other networks don't give one, so their icon is shown.
function picture(video) {
  const box = make('span', `picture ${video.net}`);
  box.innerHTML = netIcon(video.net);
  if (video.net === 'youtube') {
    const img = make('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
    img.addEventListener('error', () => img.remove());
    box.append(img);
  }
  return box;
}

function videoRow(video, name, list, about = '') {
  const li = make('li', 'video-row');
  const open = make('button', 'row-open');
  open.type = 'button';
  open.append(picture(video));
  const words = make('span', 'row-words');
  const where = video.from || (video.author ? `@${video.author}` : NETS[video.net].name);
  words.append(make('strong', '', video.title || `סרטון מ${NETS[video.net].name}`), make('small', '', `${where} · ${ageText(video.at)}${about}`));
  open.append(words);
  open.addEventListener('click', () => playList(name, list, video.key));
  li.append(open);
  return li;
}

function renderSaved() {
  const list = loadSaved();
  if (!list.length) {
    const empty = make('div', 'glass empty');
    empty.append(make('h2', '', 'עוד לא שמרת סרטונים'), make('p', '', 'לחץ על הסימנייה שעל סרטון, והוא יופיע כאן.'));
    $('saved-list').replaceChildren(empty);
    return;
  }
  const ul = make('ul', 'video-rows');
  ul.append(...list.map((video) => {
    const li = videoRow(video, 'מועדפים', list);
    const remove = make('button', 'row-remove', 'הסרה');
    remove.type = 'button';
    tip(remove, 'מהמועדפים');
    remove.setAttribute('aria-label', `הסרה מהמועדפים: ${video.title || ''}`);
    remove.addEventListener('click', () => {
      const before = read(SAVED, []);
      setSaved(video, false);
      renderSaved();
      toast('הוסר מהמועדפים', () => { write(SAVED, before); renderSaved(); });
    });
    li.append(remove);
    return li;
  }));
  $('saved-list').replaceChildren(ul);
}

/* ---------- search ---------- */

// Small spelling differences don't matter: case, vowel marks, quotes and final letters.
function plain(text) {
  const ends = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
  return String(text || '').toLowerCase().replace(/[\u0591-\u05c7"'׳״`’]/g, '').replace(/[ךםןףץ]/g, (c) => ends[c]);
}

// Titles rarely name their own subject: a football video says "Maccabi" or "goal". So a word that is a subject
// also finds these words. They must match as whole words (with ה, ב, ל and so on before them).
const SUBJECTS = {
  'כדורגל': 'מונדיאל|נבחרת ישראל|נבחרת הנוער|ליגת האלופות|ליגת העל|פרמייר ליג|שחקן כדורגל|גול|הבקיע|שוער|חלוץ|אצטדיון|פיפ״א|מסי|רונאלדו|אמבפה|ברצלונה|ריאל מדריד|בית״ר ירושלים|מכבי חיפה|הפועל באר שבע',
  'כדורסל': 'יורוליג|nba|דני אבדיה|אבדיה|לברון',
  'ספורט': 'כדורגל|כדורסל|מונדיאל|נבחרת ישראל|אולימפיאדה|אולימפי|טניס|ג׳ודו|שחייה|מרתון|מדליה|אליפות|אליפות העולם|יורוליג|nba|אצטדיון',
  'פוליטיקה': 'כנסת|ממשלה|בחירות|קואליציה|אופוזיציה|ח״כ|שר|השר|ראש הממשלה|נתניהו|לפיד|בנט|גנץ|איזנקוט|ליברמן|בן גביר|סמוטריץ׳',
  'צבא': 'צה״ל|חייל|חיילים|חיילי|לוחם|לוחמים|מילואים|מילואימניק|גולני|גבעתי|חיל האוויר|רמטכ״ל',
  'מלחמה': 'צה״ל|עזה|לבנון|חמאס|חיזבאללה|איראן|טיל|טילים|אזעקה|אזעקות|חטופים|לוחם|לוחמים',
  'מזג אוויר': 'גשם|גשמים|סערה|סופה|שלג|שרב|חמסין|שיטפון|שיטפונות|ברד',
  'מוזיקה': 'שיר|שירים|זמר|זמרת|קליפ|אלבום|הופעה|אירוויזיון|להקה',
  'הפגנות': 'הפגנה|הפגנת|מפגינים|מפגין|מחאה|מחאת|הפגנות',
  'פלילים': 'רצח|משטרה|משטרת|שוטר|שוטרים|מעצר|מעצרים|נעצר|נעצרו|חשוד|כלא|בית משפט|בית המשפט|גנב|עוקץ',
  'כלכלה': 'כסף|אוצר|תקציב|תקציבי|מס|בנק|בנקים|הלוואה|מחירים|יוקר המחיה|בורסה',
  'טכנולוגיה': 'בינה מלאכותית|בינה המלאכותית|ai|סייבר|אייפון|אפליקציה|רובוט',
  'חדשות העולם': 'טראמפ|ארה״ב|ארצות הברית|רוסיה|רוסי|אוקראינה|אוקראיני|סין|בריטניה|צרפת|גרמניה|ניו יורק|מלך מרוקו',
  'סדרות': 'סדרה|הסדרה|פרק|פרקים|הפרקים|ריאליטי|קופה ראשית|ישראל שידוך|ברקוני',
};
function subjectOf(text) {
  const subject = Object.keys(SUBJECTS).find((name) => plain(name) === plain(text).trim());
  return subject && new RegExp(`(?:^|[^א-ת\\w])[והבלמשכ]{0,2}(?:${plain(SUBJECTS[subject])})(?![א-ת\\w])`);
}

// Which subjects a video is about, by the words in its title and by its channel.
const patterns = Object.keys(SUBJECTS).map((name) => [name, plain(name), subjectOf(name)]);
function subjectsIn(video) {
  const title = plain(video.title);
  // (An "episode" of a sports podcast is not a series.)
  const found = patterns.filter(([name, word, words]) => (title.includes(word) || words.test(title)) && !(name === 'סדרות' && video.topic)).map(([name]) => name);
  if (video.topic && video.topic !== 'חדשות' && !found.includes(video.topic)) found.push(video.topic);
  // Football and basketball are named by themselves, so sport is only what is left.
  const exact = found.includes('כדורגל') || found.includes('כדורסל');
  return exact ? found.filter((name) => name !== 'ספורט') : found;
}

function search(text) {
  const related = subjectOf(text);
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const everything = unique([...loadAdded(), ...shownTabs().flatMap((tab) => tab.videos), ...discoverPool, ...loose, ...loadSaved()]);
  return newestFirst(everything.filter((video) => {
    const about = plain(`${video.title} ${video.from} ${video.author}`);
    return words.every((word) => about.includes(word)) || Boolean(related?.test(plain(video.title)));
  }));
}

async function renderSearch() {
  const text = $('search-text').value.trim();
  const waiting = freshList();
  if (waiting) await waiting;
  if (text !== $('search-text').value.trim()) return; // something else was typed meanwhile
  const found = search(text);
  $('search-count').textContent = !text ? 'החיפוש הוא בכותרות של הסרטונים שבאפליקציה.'
    : found.length === 1 ? 'נמצא סרטון אחד' : found.length ? `נמצאו ${found.length} סרטונים` : fileFailed ? 'אין חיבור לאינטרנט.' : 'לא מצאתי סרטונים על זה. נסה מילה אחרת או קצרה יותר.';
  const ul = make('ul', 'video-rows');
  ul.append(...found.slice(0, 80).map((video) => videoRow(video, `חיפוש: ${text}`, found)));
  $('search-list').replaceChildren(ul);
  if (!text) return;
  // The app knows only the videos of its own pages. For everything else, the networks' own search.
  const more = make('p', 'search-more', 'לחפש בכל הרשת:');
  for (const [name, address] of [['יוטיוב', 'https://www.youtube.com/results?search_query='], ['טיקטוק', 'https://www.tiktok.com/search?q=']]) {
    const link = make('a', '', name);
    link.href = address + encodeURIComponent(text);
    link.target = '_blank';
    link.rel = 'noopener';
    tip(link, 'פותח חיפוש שם');
    more.append(link);
  }
  $('search-list').append(more);
}
let searchTimer = 0;
$('search-text').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderSearch, 200);
});
$('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('search-text').blur(); // closes the keyboard
  renderSearch();
});
$('find').addEventListener('click', () => go('search'));
