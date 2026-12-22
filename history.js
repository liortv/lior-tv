'use strict';

// Every video that was on screen, also for a moment, and the ones that got a heart. Kept only on the phone.
// HISTORY: { seeded, list: [{ url, title, from, at, topic, when, full }] }, newest first. full: it stayed at least 3 seconds.
const HISTORY = 'liortv.history';
const LIKES = 'liortv.likes';
const HISTORY_SIZE = 1000;

/* ---------- history ---------- */

let past = { seeded: false, list: [], ...read(HISTORY, {}) };
let pastTimer = 0;
function savePast() {
  clearTimeout(pastTimer);
  pastTimer = 0;
  write(HISTORY, past);
}
// Written a moment later, so it never slows down a swipe.
function savePastSoon() { pastTimer ||= setTimeout(savePast, 500); }
window.addEventListener('pagehide', () => { if (pastTimer) savePast(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && pastTimer) savePast(); });

function noteShown(video) {
  if (video.kind !== 'video') return;
  const old = past.list.find((entry) => entry.url === video.url);
  past.list = [{ ...pack(video), when: Date.now(), full: Boolean(old?.full) }, ...past.list.filter((entry) => entry !== old)].slice(0, HISTORY_SIZE);
  savePastSoon();
}
function noteWatched(video) {
  const entry = past.list.find((e) => e.url === video.url);
  if (!entry || entry.full) return;
  entry.full = true;
  savePastSoon();
}
// The versions before the history kept only which videos were watched, not when.
function seedPast() {
  if (past.seeded) return;
  const known = new Set(past.list.map((entry) => entry.url));
  const older = unique([...ready.flatMap((tab) => tab.videos), ...loadSaved()]).filter((v) => isWatched(v.key) && !known.has(v.url));
  past = { seeded: true, list: [...past.list, ...newestFirst(older).map((v) => ({ ...pack(v), when: 0, full: true }))] };
  savePast();
}

function dayName(when) {
  if (!when) return 'לפני העדכון';
  const left = daysLeft(dayKey(new Date(when)));
  return left === 0 ? 'היום' : left === -1 ? 'אתמול' : dateText(dayKey(new Date(when)));
}
const clock = (when) => new Date(when).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

let onlyMissed = false;
let historyShown = 60; // how many rows are on the page; the rest come with a button
function renderHistory() {
  const list = past.list.filter((entry) => !onlyMissed || !entry.full).map(unpack).filter(Boolean);
  $('history-all').setAttribute('aria-pressed', !onlyMissed);
  $('history-missed').setAttribute('aria-pressed', onlyMissed);
  const parts = [];
  if (!list.length) {
    const empty = make('div', 'glass empty');
    empty.append(make('h2', '', onlyMissed ? 'לא פספסת כלום' : 'עוד אין היסטוריה'),
      make('p', '', onlyMissed ? 'כאן יופיעו סרטונים שעברת עליהם מהר.' : 'כל סרטון שיופיע על המסך יישמר כאן.'));
    parts.push(empty);
  }
  let day = '';
  let ul = null;
  for (const video of list.slice(0, historyShown)) {
    const name = dayName(video.when);
    if (name !== day) {
      day = name;
      ul = make('ul', 'video-rows');
      parts.push(make('h2', 'group', name), ul);
    }
    const about = video.when ? ` · ${video.full ? 'ראית' : 'עברת מהר'} ב-${clock(video.when)}` : '';
    ul.append(videoRow(video, 'היסטוריה', list, about));
  }
  const button = (text, className, act) => {
    const b = make('button', className, text);
    b.type = 'button';
    tip(b, className === 'plain' ? 'מוחק את הרשימה. הסרטונים נשארים' : 'מוסיף סרטונים ישנים יותר');
    b.addEventListener('click', act);
    parts.push(b);
  };
  if (list.length > historyShown) button('להציג עוד', 'primary more', () => { historyShown += 60; renderHistory(); });
  if (past.list.length) {
    button('ניקוי ההיסטוריה', 'plain', () => {
      const before = past;
      past = { seeded: true, list: [] };
      savePast();
      renderHistory();
      toast('ההיסטוריה נוקתה', () => { past = { ...before, list: [...past.list, ...before.list] }; savePast(); renderHistory(); });
    });
  }
  $('history-list').replaceChildren(...parts);
}
for (const [id, value] of [['history-all', false], ['history-missed', true]]) {
  $(id).addEventListener('click', () => { onlyMissed = value; historyShown = 60; renderHistory(); });
}

/* ---------- hearts ---------- */

const loadLikes = () => { const list = read(LIKES, []); return Array.isArray(list) ? list : []; };

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.800C6.500 15.900 4 12.900 4 9.500A4.200 4.200 0 0 1 8.200 5.300c1.600 0 3 .8 3.800 2.200.8-1.400 2.200-2.200 3.800-2.200A4.200 4.200 0 0 1 20 9.500c0 3.400-2.500 6.400-8 10.300z"/></svg>';

function likeButton(video) {
  const button = make('button', 'save like');
  button.type = 'button';
  button.innerHTML = HEART;
  const draw = (on) => {
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-label', on ? 'ביטול הלב' : 'אהבתי');
    button.dataset.tip = 'אהבתי';
  };
  draw(loadLikes().some((entry) => entry.url === video.url));
  button.addEventListener('click', () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    const rest = loadLikes().filter((entry) => entry.url !== video.url);
    if (!write(LIKES, on ? [pack(video), ...rest].slice(0, 500) : rest)) return toast(NO_ROOM);
    draw(on);
    if (on && !calm.matches) button.animate([{ scale: 1 }, { scale: 1.45, offset: 0.35 }, { scale: 0.9, offset: 0.65 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
    toast(on ? 'אהבת. "גלה" ילמד מזה' : 'הלב בוטל');
  });
  return button;
}
