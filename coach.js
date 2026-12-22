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
  if (parts.length) body.append(button('primary', 'להתחיל ללמוד', 'פותח את הטיימר עם הרשימה', () => openStudy(item.id)));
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
          const level = knew ? Math.min((daily.card.level || 0) + 1, 4) : 0;
          if (!saveCards(daily.exam, cardsOf(daily.exam).map((card) => (card.id === daily.card.id ? { ...card, level } : card)))) return;
          logCard(subject, knew);
          daily.answer = knew ? 'יפה! בכניסה הבאה תחכה לך שאלה אחרת.' : 'לא נורא, היא תחזור אליך שוב.';
          renderDaily();
        });
        answers.append(button);
      }
      parts.push(answers);
    }
  }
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
// from, to: the first and the last day. to_: the name after "until". back: the first day of school. open: a school day.
const HOLIDAYS = [
  { name: 'ראש השנה', to_: 'לראש השנה', from: '2026-09-11', to: '2026-09-13', back: '2026-09-14' },
  { name: 'יום הכיפורים', to_: 'ליום הכיפורים', from: '2026-09-20', to: '2026-09-21' },
  { name: 'החופשה שלפני סוכות', to_: 'לחופשה שלפני סוכות', from: '2026-09-22', to: '2026-09-24' },
  { name: 'סוכות', to_: 'לסוכות', from: '2026-09-25', to: '2026-10-03', note: 'בחטיבה העליונה עד 4.10' },
  { name: 'חג הסיגד', to_: 'לחג הסיגד', from: '2026-11-09', to: '2026-11-09', open: true },
  { name: 'חופשת חנוכה', to_: 'לחופשת חנוכה', from: '2026-12-06', to: '2026-12-12', back: '2026-12-13' },
  { name: 'ט״ו בשבט', to_: 'לט״ו בשבט', from: '2027-01-23', to: '2027-01-23' },
  { name: 'פורים', to_: 'לפורים', from: '2027-03-23', to: '2027-03-24', back: '2027-03-25' },
  { name: 'חופשת פסח', to_: 'לחופשת פסח', from: '2027-04-13', to: '2027-04-28', back: '2027-04-29' },
  { name: 'יום העצמאות', to_: 'ליום העצמאות', from: '2027-05-12', to: '2027-05-12' },
  { name: 'ל״ג בעומר', to_: 'לל״ג בעומר', from: '2027-05-25', to: '2027-05-25', open: true },
  { name: 'יום ירושלים', to_: 'ליום ירושלים', from: '2027-06-04', to: '2027-06-04', open: true },
  { name: 'שבועות', to_: 'לשבועות', from: '2027-06-10', to: '2027-06-11', back: '2027-06-13' },
  { name: 'החופש הגדול', to_: 'לחופש הגדול', from: '2027-06-21', to: '2027-08-31', back: '2027-09-01', note: 'ביסודי מתחיל ב-1.7' },
];
const nowHoliday = () => HOLIDAYS.find((day) => daysLeft(day.from) <= 0 && daysLeft(day.to) >= 0);
const nextHoliday = () => HOLIDAYS.find((day) => daysLeft(day.from) > 0);
function untilHoliday(day) {
  const days = daysLeft(day.from);
  return days === 1 ? `מחר ${day.name}` : `${days === 2 ? 'עוד יומיים' : `עוד ${days} ימים`} ${day.to_}`;
}
function renderHolidayRow() {
  const now = nowHoliday();
  const next = nextHoliday();
  $('holiday-row').hidden = !now && !next;
  $('holiday-row').replaceChildren(
    ...(now ? [make('b', '', `${now.from === now.to ? 'היום' : 'עכשיו'} ${now.name}!`)] : []),
    ...(next ? [make(now ? 'span' : 'b', '', untilHoliday(next))] : []));
}
function renderHolidays() {
  const row = (day) => {
    const li = make('li', 'glass card holiday');
    const words = make('div', 'card-words');
    const dates = day.from === day.to ? dateText(day.from) : `${shortDay(day.from)} עד ${shortDay(day.to)}.${day.to.slice(0, 4)}`;
    words.append(make('h3', '', day.name), make('p', '', dates));
    const more = [day.open ? 'יום לימודים רגיל' : '', day.back ? `חוזרים ללימודים: ${dateText(day.back)}` : '', day.note || ''].filter(Boolean).join('. ');
    if (more) words.append(make('p', 'note', more));
    const left = daysLeft(day.from);
    li.append(words, make('span', 'left', daysLeft(day.to) < 0 ? 'עבר' : left <= 0 ? 'עכשיו' : leftText(left)));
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
  $('holiday-list').replaceChildren(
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
