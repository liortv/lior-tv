'use strict';

// The weekly goal of learning hours, and the badges. Everything is kept only on the phone.
const TARGET = 'liortv.weektarget'; // minutes of learning in a week, 0: no goal
const BADGES = 'liortv.badges';     // the badges that were earned: { id: the day }

/* ---------- the weekly goal ---------- */

const TARGET_STEP = 30;
const TARGET_MOST = 40 * 60;
const targetNow = () => read(TARGET, 0);
const minutesThisWeek = () => WEEKDAYS.reduce((sum, _, i) => sum + minutesOn(addDays(weekOf(dayKey()), i)), 0);

function hoursText(minutes) {
  const half = minutes % 60 === 30;
  const hours = Math.floor(minutes / 60);
  if (!hours) return 'חצי שעה';
  return `${hours === 1 ? 'שעה' : hours === 2 ? 'שעתיים' : `${hours} שעות`}${half ? ' וחצי' : ''}`;
}

// The same button is on the home screen and in the timer.
function renderTarget() {
  const target = targetNow();
  const minutes = minutesThisWeek();
  document.querySelectorAll('.week-target').forEach((button) => {
    if (!target) {
      button.replaceChildren(make('b', '', 'לבחור מטרה שבועית'));
      tip(button, 'קובעים כמה שעות ללמוד בשבוע');
      return;
    }
    const words = make('span', 'goal-words');
    words.append(make('b', '', `המטרה: ${hoursText(target)} בשבוע`), make('span', '', `${Math.min(999, Math.floor((minutes / target) * 100))}%`));
    const bar = make('span', 'progress');
    const fill = make('i');
    fill.style.width = `${Math.min(100, (minutes / target) * 100)}%`;
    bar.append(fill);
    const left = target - minutes;
    const more = left <= 0 ? `הגעת למטרה! למדת ${longTime(minutes)}.` : minutes ? `למדת ${longTime(minutes)}, נשאר ${longTime(left)}` : 'עוד לא למדת השבוע בטיימר';
    button.replaceChildren(words, bar, make('small', '', more));
    tip(button, 'לחיצה משנה את המטרה');
  });
}
function drawTargetSheet() {
  const target = targetNow();
  $('target-value').textContent = target ? hoursText(target) : 'בלי מטרה';
  $('target-less').disabled = target <= 0;
  $('target-more').disabled = target >= TARGET_MOST;
}
function moveTarget(by) {
  const next = Math.min(TARGET_MOST, Math.max(0, targetNow() + by));
  if (!write(TARGET, next)) return toast(NO_ROOM);
  drawTargetSheet();
  renderTarget();
}
$('target-less').addEventListener('click', () => moveTarget(-TARGET_STEP));
$('target-more').addEventListener('click', () => moveTarget(TARGET_STEP));
document.querySelectorAll('.week-target').forEach((button) => button.addEventListener('click', () => {
  drawTargetSheet();
  $('target-sheet').showModal();
}));
wireSheet('target');
$('target-sheet').addEventListener('close', () => { if (view === 'home') celebrate(); });

/* ---------- badges ---------- */

function longestStudy() {
  const days = new Set(loadStudyDays());
  let best = 0;
  days.forEach((first) => {
    if (days.has(addDays(first, -1))) return;
    let count = 0;
    for (let day = first; days.has(day); day = addDays(day, 1)) count++;
    best = Math.max(best, count);
  });
  return best;
}
// The biggest rise between two grades that follow each other in the same subject.
const biggestRise = () => Math.max(0, ...gradeSubjects().flatMap(({ list }) => list.slice(1).map((older, i) => list[i].score - older.score)));

// What was done until now. Counted once for all the badges.
function deeds() {
  const diary = Object.values(read(DIARY, {}));
  const minutes = [...new Set([...Object.keys(read(DIARY, {})), ...Object.keys(read(ROUNDS, {}))])].reduce((sum, day) => sum + minutesOn(day), 0);
  const cards = exams.flatMap((exam) => exam.cards || []);
  return {
    days: longestStudy(),
    asked: diary.reduce((sum, entry) => sum + (entry.cards || 0), 0),
    strong: cards.filter((card) => card.level >= 4).length,
    hours: Math.floor(minutes / 60),
    week: targetNow() && minutesThisWeek() >= targetNow() ? 1 : 0,
    lists: exams.filter((exam) => exam.parts?.length && exam.parts.every((part) => part.done)).length,
    quiz: Math.max(0, ...loadList(QUIZZES).map((quiz) => quiz.score)),
    grade: Math.max(0, ...loadList(GRADES).map((grade) => grade.score)),
    rise: biggestRise(),
    goals: gradeSubjects().filter(({ name, average }) => goalOf(name) !== undefined && average >= goalOf(name)).length,
    exams: exams.filter((exam) => isExam(exam) && exam.done).length,
  };
}

// what: which number from deeds(), most: how much of it is needed.
const FLAME_ICON = '<path d="M12 3.500c.5 3.500 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.200 2-4 .2 1.500 1 2 1.500 2 .5-2.500-.5-5 1.500-8z"/>';
const CARDS_ICON = '<rect x="4.500" y="8" width="11" height="11" rx="2.500"/><path d="M9 8V6.500A1.500 1.500 0 0 1 10.500 5H18a1.500 1.500 0 0 1 1.500 1.500V14a1.500 1.500 0 0 1-1.500 1.500h-2.500"/>';
const CLOCK_ICON = '<circle cx="12" cy="13" r="6.500"/><path d="M12 9.500V13l2.300 1.500M10 4h4"/>';
const BADGE_LIST = [
  { id: 'first', name: 'צעד ראשון', about: 'יום הלימוד הראשון', what: 'days', most: 1, color: '#15803D', icon: '<path d="M7 20V4.500M7 5.500h9.500L14 9l2.500 3.500H7"/>' },
  { id: 'week', name: 'שבוע ברצף', about: '7 ימי לימוד ברצף', what: 'days', most: 7, color: '#C2410C', icon: FLAME_ICON },
  { id: 'month', name: 'חודש ברצף', about: '30 ימי לימוד ברצף', what: 'days', most: 30, color: '#B91C1C', icon: FLAME_ICON },
  { id: 'cards100', name: '100 כרטיסיות', about: 'ענית על 100 כרטיסיות', what: 'asked', most: 100, color: '#1D4ED8', icon: CARDS_ICON },
  { id: 'cards500', name: '500 כרטיסיות', about: 'ענית על 500 כרטיסיות', what: 'asked', most: 500, color: '#6D28D9', icon: CARDS_ICON },
  { id: 'strong', name: 'זיכרון חזק', about: '10 כרטיסיות שידעת 4 פעמים ברצף', what: 'strong', most: 10, color: '#0F766E', icon: '<path d="M9.500 18.500h5M10.500 21h3M12 3.500a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2v.1h5v-.1c0-.8.4-1.500 1-2A6 6 0 0 0 12 3.500z"/>' },
  { id: 'target', name: 'מטרה שבועית', about: 'למדת בשבוע כמה שקבעת', what: 'week', most: 1, color: '#BE185D', icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>' },
  { id: 'hours10', name: '10 שעות', about: '10 שעות לימוד בטיימר', what: 'hours', most: 10, color: '#0369A1', icon: CLOCK_ICON },
  { id: 'hours50', name: '50 שעות', about: '50 שעות לימוד בטיימר', what: 'hours', most: 50, color: '#4338CA', icon: CLOCK_ICON },
  { id: 'list', name: 'רשימה מלאה', about: 'סיימת את כל הרשימה של מבחן או עבודה', what: 'lists', most: 1, color: '#047857', icon: '<path d="M5 12.500l4.500 4.500L19 7"/>' },
  { id: 'quiz100', name: 'מאה בתרגול', about: 'ציון 100 במבחן תרגול', what: 'quiz', most: 100, color: '#A21CAF', icon: '<path d="M12 4l2.400 5 5.600.700-4.100 3.800 1.100 5.500-5-2.700-5 2.700 1.100-5.500L4 9.700 9.600 9z"/>' },
  { id: 'grade90', name: 'ציון 90', about: 'ציון 90 ומעלה במבחן', what: 'grade', most: 90, color: '#A16207', icon: '<path d="M8 4.500h8V10a4 4 0 0 1-8 0zM8 6H5c0 3 1 4.500 3 4.500M16 6h3c0 3-1 4.500-3 4.500M12 14v3.500M8.500 19.500h7"/>' },
  { id: 'rise', name: 'קפיצה למעלה', about: 'ציון שעלה ב-10 נקודות באותו מקצוע', what: 'rise', most: 10, color: '#4D7C0F', icon: '<path d="M4.500 17l5-5 3 3 7-8M14.500 7h5v5"/>' },
  { id: 'goal', name: 'הגעת ליעד', about: 'הממוצע במקצוע הגיע ליעד שקבעת', what: 'goals', most: 1, color: '#B45309', icon: '<path d="M12 20V9M12 9l5.500-2.500L12 4zM7.500 20h9"/>' },
  { id: 'exams5', name: '5 מבחנים', about: 'סיימת 5 מבחנים', what: 'exams', most: 5, color: '#334155', icon: '<rect x="4.500" y="6" width="15" height="13.500" rx="3"/><path d="M4.500 10.500h15M8.500 4v4M15.500 4v4M9.500 15l2 2 3.500-4"/>' },
];

function newBadges() {
  const have = read(BADGES, {});
  const now = deeds();
  return BADGE_LIST.filter((badge) => !have[badge.id] && now[badge.what] >= badge.most);
}
// A badge that was earned stays, also if the streak stops or the card is deleted later.
function keepBadges(list) {
  if (!list.length) return true;
  return write(BADGES, { ...read(BADGES, {}), ...Object.fromEntries(list.map((badge) => [badge.id, dayKey()])) });
}

function badgeItem(badge, day, now) {
  const li = make('li', `badge${day ? '' : ' waiting'}`);
  const sticker = make('span', 'sticker');
  sticker.style.setProperty('--b', badge.color);
  sticker.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${badge.icon}</svg>`;
  li.append(sticker, make('b', '', badge.name), make('span', 'badge-about', badge.about));
  if (day) li.append(make('small', '', `קיבלת ב-${shortDay(day)}`));
  else if (badge.most > 1) {
    const value = Math.min(now[badge.what], badge.most);
    const bar = progressBar();
    bar.firstChild.style.width = `${(value / badge.most) * 100}%`;
    li.append(bar, make('small', '', `${scoreText(value)} מתוך ${badge.most}`));
  } else li.append(make('small', '', 'עוד לא'));
  return li;
}
function renderBadges() {
  keepBadges(newBadges());
  const have = read(BADGES, {});
  const now = deeds();
  const group = (title, list) => {
    if (!list.length) return [];
    const ul = make('ul', 'badges');
    ul.append(...list.map((badge) => badgeItem(badge, have[badge.id], now)));
    return [make('h2', 'group', title), ul];
  };
  const mine = BADGE_LIST.filter((badge) => have[badge.id]);
  $('badge-list').replaceChildren(
    ...(mine.length ? group(`התגים שקיבלת (${mine.length})`, mine) : [emptyCard('עוד אין תגים', 'התג הראשון מחכה לך ביום הלימוד הראשון.')]),
    ...group('עוד אפשר לקבל', BADGE_LIST.filter((badge) => !have[badge.id])));
}
function badgesText() {
  const count = Object.keys(read(BADGES, {})).length;
  return count === 0 ? 'עוד אין תגים' : count === 1 ? 'תג אחד' : `${count} תגים`;
}

// Opens by itself on the home screen, once, with everything that was earned since the last time.
function openBadges(list) {
  if (!list.length || !keepBadges(list)) return;
  $('badge-title').textContent = list.length === 1 ? 'קיבלת תג חדש!' : `קיבלת ${list.length} תגים חדשים!`;
  const ul = make('ul', 'badges');
  ul.append(...list.map((badge) => badgeItem(badge, dayKey(), {})));
  $('badge-new').replaceChildren(ul);
  $('badge-sheet').showModal();
  $('badge-sheet').scrollTop = 0;
}
$('badge-all').addEventListener('click', () => go('badges'));
wireSheet('badge');
