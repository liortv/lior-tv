'use strict';

// What to study now, the question on the home screen and the countdown to the next holiday.

/* ---------- what to study now ---------- */

// The nearest exam that still has something to do. Works come only when no exam is left.
function whatNow() {
  const list = [...homeItems(), ...upcoming().filter((item) => !homeItems().includes(item))];
  const open = (item) => (item.parts || []).filter((part) => !part.done);
  const [first] = list;
  if (!first) return null;
  const item = open(first).length || !first.parts?.length ? first : list.find((other) => open(other).length) || first;
  return { item, first, parts: open(item), missed: (item.cards || []).filter((card) => card.level === 0).length };
}
function whatNowText() {
  const now = whatNow();
  return !now ? 'אין מה ללמוד כרגע' : now.parts.length ? `${now.item.subject}: ${now.parts[0].text}` : now.item.subject;
}
function openWhatNow() {
  const now = whatNow();
  const body = $('now-body');
  const button = (name, text, hint, action) => {
    const el = tip(make('button', name, text), hint);
    el.type = 'button';
    el.addEventListener('click', () => { $('now-sheet').close(); action(); });
    return el;
  };
  if (!now) {
    const [work] = openWork();
    body.replaceChildren(make('p', '', work ? `אין מבחנים ואין עבודות. יש שיעורי בית ב${work.subject}: ${work.text}.` : 'אין מבחנים, אין עבודות ואין שיעורי בית. אפשר לנוח.'),
      work ? button('primary', 'לשיעורי הבית', 'פותח את הרשימה', () => go('homework')) : button('primary', 'ללוח המבחנים', 'שם מוסיפים מבחן', () => go('exams')));
    $('now-sheet').showModal();
    return;
  }
  const { item, first, parts, missed } = now;
  const box = paint(make('div', 'glass card tinted'), item.subject);
  box.append(subjectName('h3', item.subject), make('p', '', `${item.kind}, ${leftText(daysLeft(item.date))}`));
  const lines = [];
  if (first !== item) lines.push(`את הרשימה של ${first.subject} כבר סיימת. כל הכבוד!`);
  if (parts.length) {
    box.append(make('strong', 'now-first', `להתחיל ב: ${parts[0].text}`));
    if (parts.length > 1) lines.push(`אחר כך: ${parts.slice(1, 4).map((part) => part.text).join(', ')}${parts.length > 4 ? ` ועוד ${parts.length - 4}` : ''}.`);
  } else if (item.parts?.length) {
    box.append(make('strong', 'now-first', quizCards(item).length >= QUIZ_LEAST ? 'סיימת את הרשימה. להתחיל במבחן תרגול.' : 'סיימת את כל הרשימה!'));
  } else {
    box.append(make('strong', 'now-first', missed ? 'להתחיל בכרטיסיות שלא ידעת' : isExam(item) ? 'קודם לכתוב מה יש ללמוד' : 'קודם לכתוב מה צריך לעשות'));
    lines.push('עוד לא כתבת רשימה בלוח המבחנים. כשתכתוב, אגיד לך בדיוק במה להתחיל.');
  }
  if (missed && (parts.length || item.parts?.length)) lines.push(`${missed === 1 ? 'יש כרטיסייה אחת שלא ידעת' : `יש ${missed} כרטיסיות שלא ידעת`}. כדאי לחזור גם עליהן.`);
  body.replaceChildren(box, ...lines.map((line) => make('p', '', line)));
  if (planLeftToday(item.id).length) {
    box.append(make('p', '', `בתוכנית להיום: ${planWords(planLeftToday(item.id)).join(', ')}`));
    body.append(button('primary', 'לתוכנית של היום', 'פותח את מה שחולק להיום', () => openPlan(item.id)));
  } else if (parts.length) body.append(button('primary', 'להתחיל ללמוד', 'פותח את הטיימר עם הרשימה', () => openStudy(item.id)));
  else if (item.parts?.length && quizCards(item).length >= QUIZ_LEAST) body.append(button('primary', 'מבחן תרגול', 'בודק אותך ונותן ציון', () => openQuiz(item.id)));
  else if (missed) body.append(button('primary', 'לכרטיסיות', 'מה שלא ידעת חוזר יותר', () => openCards(item.id)));
  else body.append(button('primary', 'ללוח המבחנים', 'שם כותבים מה ללמוד', () => go('exams')));
  $('now-sheet').showModal();
}
wireSheet('now');

/* ---------- a question at every visit ---------- */

const DAILY = 'liortv.daily'; // id of the last card that was asked, so it isn't asked twice in a row
let daily = null;             // { exam, card, open, answer }
let dailyAway = 0;

function newDaily() {
  daily = null;
  const withCards = (list) => list.filter((exam) => exam.cards?.length);
  const list = withCards(upcoming()).length ? withCards(upcoming()) : withCards(exams);
  const all = list.flatMap((exam) => exam.cards.map((card) => ({ exam: exam.id, card, level: card.level })));
  const last = read(DAILY, '');
  const [picked] = pickCards(all.length > 1 ? all.filter(({ card }) => card.id !== last) : all, 1);
  if (!picked) return;
  daily = { exam: picked.exam, card: picked.card, open: false, answer: '' };
  write(DAILY, picked.card.id);
}
function renderDaily() {
  const now = daily && cardsOf(daily.exam).find((card) => card.id === daily.card.id);
  if (now) daily.card = now;
  else newDaily();
  $('daily').hidden = !daily;
  if (!daily) return;
  const { subject } = exams.find((exam) => exam.id === daily.exam);
  const head = make('div', 'daily-head');
  head.append(make('h2', '', 'שאלה של היום'), subjectName('b', subject));
  const question = make('p', 'daily-question', daily.card.q);
  question.dir = 'auto';
  const parts = [head, question];
  if (!daily.open) {
    const show = tip(make('button', 'quiet', 'להראות תשובה'), 'נסה קודם לענות בראש');
    show.type = 'button';
    show.addEventListener('click', () => { daily.open = true; renderDaily(); });
    parts.push(show);
  } else {
    const reply = make('p', 'daily-answer', daily.card.a);
    reply.dir = 'auto';
    parts.push(reply);
    if (daily.answer) parts.push(make('p', 'daily-end', daily.answer));
    else {
      const answers = make('div', 'answers');
      for (const [name, text, hint, knew] of [['knew', 'ידעתי', 'תחזור פחות', true], ['missed', 'לא ידעתי', 'תחזור יותר', false]]) {
        const button = tip(make('button', name, text), hint);
        button.type = 'button';
        button.addEventListener('click', () => {
          if (!answerCard(daily.exam, daily.card.id, knew)) return;
          daily.answer = knew ? 'יפה! בכניסה הבאה תחכה לך שאלה אחרת.' : 'לא נורא, היא תחזור אליך שוב.';
          renderDaily();
        });
        answers.append(button);
      }
      parts.push(answers);
    }
  }
  const minute = tip(make('button', 'quiet daily-minute', 'חזרה של דקה'), minuteCards().length === 1 ? 'כרטיסייה אחת מהירה' : `${minuteCards().length} כרטיסיות אקראיות, לאוטובוס או להמתנה`);
  minute.type = 'button';
  minute.addEventListener('click', openMinute);
  parts.push(minute);
  $('daily').replaceChildren(...parts);
}
// Registered before the home screen draws itself again, so the new question is already there.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) dailyAway = Date.now();
  else if (dailyAway && Date.now() - dailyAway > 60e3) newDaily();
});

/* ---------- holidays ---------- */

// The official calendar of the Ministry of Education for 2026-2027, notices 0363 and 0364 from 30.3.2026.
// https://apps.education.gov.il/mankal/Hodaa.aspx?siduri=362 and 363. The next year has to be added when it is published.
// about: what it is. school: said instead of the usual words about school. from, to: the first and the last day. to_: the name after "until". back: the first day of school. open: a school day.
const HOLIDAYS = [
  { name: 'ראש השנה', about: 'תחילת השנה העברית: תוקעים בשופר ואוכלים תפוח בדבש.', to_: 'לראש השנה', from: '2026-09-11', to: '2026-09-13', back: '2026-09-14' },
  { name: 'יום הכיפורים', about: 'יום של צום ושל בקשת סליחה, הקדוש ביותר בשנה.', to_: 'ליום הכיפורים', from: '2026-09-20', to: '2026-09-21' },
  { name: 'החופשה שלפני סוכות', about: 'ימי החופש שבין יום הכיפורים לסוכות.', to_: 'לחופשה שלפני סוכות', from: '2026-09-22', to: '2026-09-24' },
  { name: 'סוכות', about: 'חג שבו יושבים בסוכה, לזכר הדרך של בני ישראל במדבר.', to_: 'לסוכות', from: '2026-09-25', to: '2026-10-03', note: 'בחטיבה העליונה עד 4.10' },
  { name: 'חג הסיגד', about: 'חג של יהודי אתיופיה, שבו מתפללים ונזכרים בגעגוע לירושלים.', to_: 'לחג הסיגד', from: '2026-11-09', to: '2026-11-09', open: true },
  { name: 'חופשת חנוכה', about: 'מדליקים נרות שמונה ימים, לזכר ניצחון המכבים ונס פך השמן.', to_: 'לחופשת חנוכה', from: '2026-12-06', to: '2026-12-12', back: '2026-12-13' },
  { name: 'ט״ו בשבט', about: 'ראש השנה לאילנות, החג של העצים: נוטעים עצים ואוכלים פירות.', to_: 'לט״ו בשבט', from: '2027-01-23', to: '2027-01-23', school: 'אין לימודים, אבל רק כי הוא יוצא בשבת.' },
  { name: 'פורים', about: 'מתחפשים וקוראים במגילה איך אסתר הצילה את היהודים מהמן.', to_: 'לפורים', from: '2027-03-23', to: '2027-03-24', back: '2027-03-25' },
  { name: 'חופשת פסח', about: 'חג החירות, לזכר יציאת מצרים: עושים ליל סדר ואוכלים מצות.', to_: 'לחופשת פסח', from: '2027-04-13', to: '2027-04-28', back: '2027-04-29' },
  { name: 'יום העצמאות', about: 'יום ההולדת של מדינת ישראל, שהוקמה ב-1948.', to_: 'ליום העצמאות', from: '2027-05-12', to: '2027-05-12' },
  { name: 'ל״ג בעומר', about: 'היום ה-33 בספירת העומר, שבו נהוג להדליק מדורות.', to_: 'לל״ג בעומר', from: '2027-05-25', to: '2027-05-25', open: true },
  { name: 'יום ירושלים', about: 'היום שבו זוכרים את איחוד ירושלים במלחמת ששת הימים, ב-1967.', to_: 'ליום ירושלים', from: '2027-06-04', to: '2027-06-04', open: true },
  { name: 'שבועות', about: 'חג מתן תורה וחג הביכורים, שבו נהוג לאכול מאכלי חלב.', to_: 'לשבועות', from: '2027-06-10', to: '2027-06-11', back: '2027-06-13' },
  { name: 'החופש הגדול', about: 'חופשת הקיץ, בין שנת לימודים אחת לבאה.', to_: 'לחופש הגדול', from: '2027-06-21', to: '2027-08-31', back: '2027-09-01', note: 'ביסודי מתחיל ב-1.7' },
];
// The last day of school in middle and high school. In elementary school it is 30.6.
const YEAR_END = '2027-06-20';
// Is there school on Friday? Chosen on the holidays screen. Until then, by the weekly schedule.
const FRIDAY = 'liortv.friday';
function fridaySchool() {
  const chosen = localStorage.getItem(FRIDAY);
  return chosen === null ? loadSchedule()[5].some((lesson) => lesson.subject) : chosen === 'true';
}
const restDay = (day) => { const weekday = toDate(day).getDay(); return weekday === 6 || (weekday === 5 && !fridaySchool()); };
const isVacation = (day) => !day.open && !day.school;
const schoolText = (day) => day.school || (!day.open ? 'אין לימודים.' : restDay(day.from) ? 'החג לא מבטל לימודים, אבל ביום שישי אתה לא לומד.' : 'יש לימודים כרגיל.');
// All the days without school in a row: the vacation itself, and the Fridays and Saturdays that touch it.
function vacationRun({ from, to }) {
  let [first, last] = [from, to];
  const other = (day) => HOLIDAYS.find((entry) => isVacation(entry) && entry.from !== from && entry.from <= day && entry.to >= day);
  while (restDay(addDays(first, -1)) && !other(addDays(first, -1))) first = addDays(first, -1);
  while (restDay(addDays(last, 1)) && !other(addDays(last, 1))) last = addDays(last, 1);
  return { first, last, count: Math.round((toDate(last) - toDate(first)) / 864e5) + 1, joined: [other(addDays(first, -1)), other(addDays(last, 1))].filter(Boolean) };
}
const freeDaysText = (count) => (count === 1 ? 'יום אחד בלי לימודים' : count === 2 ? 'יומיים בלי לימודים' : `${count} ימים בלי לימודים`);
function vacationText(day) {
  if (!isVacation(day)) return 'לא מוסיף ימי חופש';
  const { first, last, count, joined } = vacationRun(day);
  const more = first < day.from || last > day.to ? `, כולל ${fridaySchool() ? 'השבת הצמודה' : 'סוף השבוע הצמוד'}: ${dateText(first).replace(/\.\d+$/, '')} עד ${dateText(last).replace(/\.\d+$/, '')}` : '';
  return `${freeDaysText(count)}${more}${joined.length ? `. ברצף עם ${joined.map((entry) => entry.name).join(' ועם ')}` : ''}`;
}
const holidayDates = (day) => (day.from === day.to ? dateText(day.from) : `${dateText(day.from).replace(/\.\d+$/, '')} עד ${dateText(day.to)}`);
const nowHoliday = () => HOLIDAYS.find((day) => daysLeft(day.from) <= 0 && daysLeft(day.to) >= 0);
const nextHoliday = () => HOLIDAYS.find((day) => daysLeft(day.from) > 0);
function untilHoliday(day) {
  const days = daysLeft(day.from);
  return days === 1 ? `מחר ${day.name}` : `${days === 2 ? 'עוד יומיים' : `עוד ${days} ימים`} ${day.to_}`;
}
const yearLeft = () => daysLeft(YEAR_END);
// Exams and works that are still ahead, until the last day of school.
function leftThisYear() {
  const list = upcoming().filter((item) => item.date <= YEAR_END);
  const tests = list.filter(isExam).length;
  const works = list.length - tests;
  return {
    tests: tests === 0 ? 'אין מבחנים בלוח עד אז' : tests === 1 ? 'נשאר לך מבחן אחד עד אז' : `נשארו לך ${tests} מבחנים עד אז`,
    works: works === 0 ? '' : works === 1 ? 'ועוד עבודה אחת' : `ועוד ${works} עבודות`,
  };
}
const yearText = () => (yearLeft() === 0 ? 'זה היום האחרון של שנת הלימודים!' : yearLeft() === 1 ? 'מחר היום האחרון של שנת הלימודים' : `עוד ${yearLeft() === 2 ? 'יומיים' : `${yearLeft()} ימים`} לסוף שנת הלימודים`);
function yearCard() {
  const card = make('div', 'glass average');
  if (yearLeft() < 0) {
    card.append(make('b', '', 'שנת הלימודים נגמרה'));
    return card;
  }
  const { tests, works } = leftThisYear();
  card.append(make('span', '', 'סוף שנת הלימודים'), make('strong', '', yearLeft() === 0 ? 'היום!' : leftText(yearLeft())), make('b', '', `${[tests, works].filter(Boolean).join(', ')}.`),
    make('small', '', `היום האחרון: ${dateText(YEAR_END)}, בחטיבה ובתיכון. ביסודי: 30.6`));
  return card;
}

function renderHolidayRow() {
  const now = nowHoliday();
  const next = nextHoliday();
  const day = now || next;
  const year = yearLeft() >= 0;
  $('holiday-row').hidden = !day && !year;
  $('holiday-row').replaceChildren(
    ...(now ? [make('b', '', `${now.from === now.to ? 'היום' : 'עכשיו'} ${now.name}!`)] : []),
    ...(!now && next ? [make('b', '', untilHoliday(next))] : []),
    ...(day ? [make('span', '', `${holidayDates(day)}. ${isVacation(day) ? `${freeDaysText(vacationRun(day).count)}.` : schoolText(day)}`), make('span', 'row-about', day.about)] : []),
    ...(now && next ? [make('span', '', untilHoliday(next))] : []),
    ...(year ? [make('b', 'row-year', yearText()), make('span', '', `${leftThisYear().tests}.`)] : []));
}
function renderHolidays() {
  const row = (day) => {
    const li = make('li', 'glass card');
    const words = make('div', 'card-top');
    const left = daysLeft(day.from);
    words.append(make('h3', 'card-words', day.name), make('span', 'left', daysLeft(day.to) < 0 ? 'עבר' : left <= 0 ? 'עכשיו' : leftText(left)));
    const more = [schoolText(day), day.back ? `חוזרים ללימודים: ${dateText(day.back)}.` : '', day.note ? `${day.note}.` : ''].filter(Boolean).join(' ');
    li.append(words, make('p', '', holidayDates(day)), make('p', 'free-days', vacationText(day)), make('p', 'note', day.about), make('p', day.open ? 'school yes' : 'school', more));
    return li;
  };
  const list = (title, days) => {
    if (!days.length) return [];
    const ul = make('ul', 'cards');
    ul.append(...days.map(row));
    return [make('h2', 'group', title), ul];
  };
  const past = HOLIDAYS.filter((day) => daysLeft(day.to) < 0);
  const ahead = HOLIDAYS.filter((day) => daysLeft(day.to) >= 0);
  const friday = make('button', 'glass panel switch friday');
  friday.type = 'button';
  friday.setAttribute('role', 'switch');
  friday.setAttribute('aria-checked', fridaySchool());
  const about = make('span');
  about.append(make('strong', '', 'אני לומד ביום שישי'), make('small', '', 'לחיצה משנה את ספירת ימי החופש'));
  friday.append(about, make('i'));
  friday.addEventListener('click', () => {
    if (!write(FRIDAY, !fridaySchool())) return toast(NO_ROOM);
    renderHolidays();
  });
  $('holiday-list').replaceChildren(yearCard(), friday,
    ...(ahead.length ? list('מה מחכה לך', ahead) : [emptyCard('השנה נגמרה', 'צריך להוסיף את לוח החופשות של השנה הבאה.')]),
    ...list('כבר עברו השנה', past),
    make('p', 'holiday-source', 'לפי לוח החופשות של משרד החינוך לשנת תשפ״ז. בית הספר שלך יכול לשנות מעט.'));
}
$('holiday-row').addEventListener('click', () => go('holidays'));

/* ---------- an email about a crash ---------- */

function alertsText() {
  const { on, key } = watcher.settings();
  return !on ? 'כבוי' : key ? 'פועל' : 'חסר מפתח';
}
function renderAlerts() {
  const { on = false, key = '' } = watcher.settings();
  $('alerts-on').setAttribute('aria-checked', on);
  $('alerts-steps').hidden = !on;
  $('alerts-key').value = key;
  showKey();
}
function showKey() {
  const { key } = watcher.settings();
  $('alerts-state').textContent = key ? 'המפתח נשמר.' : $('alerts-key').value.trim() ? 'זה לא נראה כמו מפתח שלם. תעתיק אותו שוב מהמייל.' : 'עוד אין מפתח.';
  $('alerts-test').disabled = !key;
}
$('alerts-on').addEventListener('click', () => {
  const now = watcher.settings();
  if (!write(ALERTS, { ...now, on: !now.on })) return toast(NO_ROOM);
  renderAlerts();
});
// More than the key may have been copied from the email, so only the key itself is taken.
$('alerts-key').addEventListener('input', () => {
  const key = $('alerts-key').value.match(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/i)?.[0] || '';
  if (!write(ALERTS, { ...watcher.settings(), key })) return toast(NO_ROOM);
  if (key) $('alerts-key').value = key;
  showKey();
});
$('alerts-test').addEventListener('click', async () => {
  $('alerts-test').disabled = true;
  const answer = await watcher.post('Lior TV: בדיקה', 'אם קיבלת את זה, ההתראות עובדות.');
  $('alerts-test').disabled = false;
  toast(answer === 200 ? 'נשלח. בדוק את המייל, גם בספאם.'
    : answer === 0 ? 'השליחה לא הצליחה. בדוק שיש אינטרנט.'
    : answer === 429 ? 'נשלחו יותר מדי הודעות. נסה שוב מאוחר יותר.' : 'השירות לא קיבל את המפתח. תעתיק אותו שוב מהמייל.');
});
