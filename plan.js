'use strict';

// The study plan of every exam, and a short round of cards.
// exam.plan = { date, days: { '2026-12-22': [keys] }, done: [keys], moved }. It is kept inside its exam.
// A key: p:id for a part of the checklist, n:id for a summary, c:id for a flash card.
// date: the date of the exam when it was divided. moved: the last day on which something was moved forward.
const PLAN_CARDS = 5; // no day gets fewer cards than this, as long as there are enough

let planExam = ''; // the exam whose plan is open

/* ---------- dividing ---------- */

const examById = (id) => exams.find((exam) => exam.id === id);

// Everything there is to learn for an exam.
function planItems(exam) {
  return [
    ...(exam.parts || []).map((part) => ({ key: `p:${part.id}`, part })),
    ...notesOf(exam.subject).reverse().map((note) => ({ key: `n:${note.id}`, note })),
    ...(exam.cards || []).map((card) => ({ key: `c:${card.id}`, card })),
  ];
}
const itemDone = (item, plan) => (item.part ? Boolean(item.part.done) : Boolean(plan?.done.includes(item.key)));

// Spreads what is left evenly over the days from today until the day before the exam.
function dividePlan(exam, old = null, moved = '') {
  const today = dayKey();
  const count = Math.max(1, daysLeft(exam.date));
  const days = {};
  const items = planItems(exam);
  const put = (day, key) => { (days[day] ||= []).push(key); };
  // What was already done stays on the day it was planned for, but never on a day that hasn't come.
  Object.entries(old?.days || {}).forEach(([day, keys]) => keys.forEach((key) => {
    const item = items.find((it) => it.key === key);
    if (item && itemDone(item, old)) put(day > today ? today : day, key);
  }));
  const spread = (list, least) => {
    const parts = Math.min(count, Math.ceil(list.length / least));
    list.forEach((item, i) => put(addDays(today, Math.floor((Math.floor((i * parts) / list.length) * count) / parts)), item.key));
  };
  const left = items.filter((item) => !itemDone(item, old));
  spread(left.filter((item) => item.part), 1);
  spread(left.filter((item) => item.note), 1);
  spread(left.filter((item) => item.card), PLAN_CARDS);
  return { date: exam.date, days, done: old?.done || [], moved };
}

// The plan as it is today. What wasn't done, what was added and a new date all change how the rest is divided.
function planOf(id) {
  const exam = examById(id);
  const plan = exam?.plan;
  if (!plan) return null;
  const today = dayKey();
  const day = new Map(Object.entries(plan.days).flatMap(([key, list]) => list.map((item) => [item, key])));
  const left = planItems(exam).filter((item) => !itemDone(item, plan));
  const late = left.some((item) => day.has(item.key) && day.get(item.key) < today);
  if (!late && plan.date === exam.date && left.every((item) => day.has(item.key))) return plan;
  const next = dividePlan(exam, plan, late ? today : plan.moved);
  saveExam(id, { plan: next });
  return next;
}
function planDay(id, day) {
  const plan = planOf(id);
  if (!plan) return [];
  const keys = plan.days[day] || [];
  return planItems(examById(id)).filter((item) => keys.includes(item.key)).map((item) => ({ ...item, done: itemDone(item, plan) }));
}
const planLeftToday = (id) => planDay(id, dayKey()).filter((item) => !item.done);

// Called from every place where a card is answered or something is read.
function planMark(id, key, on = true) {
  const plan = examById(id)?.plan;
  if (!plan || plan.done.includes(key) === on) return;
  saveExam(id, { plan: { ...plan, done: on ? [...plan.done, key] : plan.done.filter((other) => other !== key) } });
}

const summaryName = (note) => `סיכום מ-${shortDay(note.date)}`;
function planWords(items) {
  const cards = items.filter((item) => item.card).length;
  return [...items.filter((item) => item.part).map((item) => item.part.text), ...items.filter((item) => item.note).map((item) => summaryName(item.note)),
    ...(cards ? [cardsText(cards)] : [])];
}
function planTileText() {
  const withPlan = upcoming().filter((exam) => exam.plan);
  if (!withPlan.length) return 'עוד לא הכנת תוכנית';
  const [exam] = withPlan.filter((item) => planLeftToday(item.id).length);
  return exam ? `היום ב${exam.subject}: ${planWords(planLeftToday(exam.id)).join(', ')}` : 'סיימת את מה שתוכנן להיום';
}

/* ---------- the screen ---------- */

function openPlan(id) {
  planExam = id;
  go('plan');
}
function renderPlan() {
  const list = upcoming();
  if (!list.length) {
    $('plan-body').replaceChildren(emptyCard('אין מבחנים קרובים', 'קודם הוסף מבחן בלוח המבחנים, ואז אפשר להכין לו תוכנית.'));
    return;
  }
  if (!list.some((exam) => exam.id === planExam)) planExam = (homeItems().find((exam) => exam.plan) || homeItems()[0]).id;
  const names = tip(make('div', 'chips'), 'בוחר לאיזה מבחן התוכנית');
  names.id = 'plan-names';
  names.append(...list.map((exam) => {
    const button = paint(make('button', '', exam.subject), exam.subject);
    button.type = 'button';
    button.setAttribute('aria-pressed', exam.id === planExam);
    button.addEventListener('click', () => { planExam = exam.id; renderPlan(); });
    return button;
  }));
  const plan = planOf(planExam);
  const exam = examById(planExam);
  $('plan-body').replaceChildren(names, ...(plan ? planCards(exam, plan) : [planStart(exam)]));
}
function planButton(name, text, hint, action) {
  const button = tip(make('button', name, text), hint);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function planStart(exam) {
  const card = paint(make('div', 'glass card tinted'), exam.subject);
  card.append(subjectName('h3', exam.subject), make('p', '', `${exam.kind}, ${dateText(exam.date)}, ${leftText(daysLeft(exam.date))}`));
  const left = planItems(exam).filter((item) => !itemDone(item));
  if (!left.length) {
    card.append(make('p', 'note', 'עוד אין מה לחלק. קודם הוסף רשימה של מה ללמוד, כרטיסיות או סיכומים.'),
      planButton('primary plan-go', 'ללוח המבחנים', 'שם מוסיפים מה ללמוד', () => go('exams')));
    return card;
  }
  const count = (what) => left.filter((item) => item[what]).length;
  const parts = count('part');
  const words = [parts ? (parts === 1 ? 'חלק אחד מהרשימה' : `${parts} חלקים מהרשימה`) : '', count('note') ? notesText(count('note')) : '', count('card') ? cardsText(count('card')) : ''].filter(Boolean);
  const days = Math.max(1, daysLeft(exam.date));
  card.append(make('p', 'note', `יש לך ללמוד: ${words.join(', ')}.`),
    make('p', '', days === 1 ? 'נשאר רק היום, אז הכול יהיה להיום.' : `אחלק את זה ל-${days} הימים שנשארו, עד יום לפני.`),
    planButton('primary plan-go', 'להכין לי תוכנית', 'מחלק את הכול לימים', () => {
      if (!saveExam(exam.id, { plan: dividePlan(exam) })) return;
      renderPlan();
    }));
  return card;
}

function planCards(exam, plan) {
  const today = dayKey();
  const items = planItems(exam).filter((item) => Object.values(plan.days).some((keys) => keys.includes(item.key)));
  const doneCount = items.filter((item) => itemDone(item, plan)).length;
  const top = paint(make('div', 'glass card tinted'), exam.subject);
  const bar = progressBar();
  bar.firstChild.style.width = `${items.length ? (doneCount / items.length) * 100 : 0}%`;
  top.append(subjectName('h3', exam.subject), make('p', '', `${exam.kind}, ${dateText(exam.date)}, ${leftText(daysLeft(exam.date))}`), bar,
    make('p', '', items.length && doneCount === items.length ? 'סיימת את כל התוכנית. כל הכבוד!' : `סיימת ${Math.round((doneCount / Math.max(1, items.length)) * 100)}% מהתוכנית`));
  if (plan.moved === today) top.append(make('p', 'note', 'מה שלא הספקת חולק מחדש לימים שנשארו.'));

  const now = make('div', 'glass card');
  now.append(make('h3', '', 'היום'));
  const list = planDay(exam.id, today);
  if (!list.length) now.append(make('p', '', 'אין משהו שתוכנן להיום.'));
  list.filter((item) => item.part).forEach(({ part, done }) => now.append(tickRow(part.text, done, (on) => {
    if (!saveParts(exam.id, partsOf(exam.id).map((p) => (p.id === part.id ? { ...p, done: on } : p)))) return;
    if (on) markStudy();
    logMark(part.id, `${exam.subject}: ${part.text}`, on);
    renderPlan();
  })));
  list.filter((item) => item.note).forEach(({ key, note, done }) => {
    const box = make('details');
    const text = make('p', 'note-text', note.text);
    text.dir = 'auto';
    box.append(make('summary', '', `לפתוח את ה${summaryName(note)}`), text);
    now.append(tickRow(`לקרוא ${summaryName(note)}`, done, (on) => {
      planMark(exam.id, key, on);
      if (on) markStudy();
      renderPlan();
    }), box);
  });
  const cards = list.filter((item) => item.card);
  const open = cards.filter((item) => !item.done);
  if (open.length) {
    now.append(planButton('primary plan-go', `${cardsText(open.length)}${open.length < cards.length ? ' שנשארו' : ''}`, 'שואל אותך אחת אחרי השנייה',
      () => openSession(shuffle(open).map(({ card }) => ({ exam: exam.id, card })), 'הכרטיסיות של היום', exam.id)));
  } else if (cards.length) now.append(make('p', 'plan-done', `✓ ענית על ${cardsText(cards.length)}`));
  if (list.length && list.every((item) => item.done)) now.append(make('p', 'plan-done', 'סיימת להיום. כל הכבוד!'));
  if (list.some((item) => !item.card)) now.append(make('small', 'tip', 'לחיצה על שורה מסמנת וי'));

  const next = Object.keys(plan.days).filter((day) => day > today).sort().map((day) => [day, planDay(exam.id, day)]).filter(([, entries]) => entries.length);
  const parts = [top, now];
  if (next.length) {
    const ul = make('ul', 'glass card plan-days');
    ul.append(...next.map(([day, entries]) => {
      const li = make('li');
      li.append(make('b', '', day === addDays(today, 1) ? `מחר, ${dateText(day)}` : dateText(day)), make('span', '', planWords(entries).join(', ')));
      return li;
    }));
    parts.push(make('h2', 'group', 'הימים הבאים'), ul);
  }
  parts.push(planButton('plain', 'מחיקת התוכנית', 'מוחק רק את החלוקה, לא את החומר', () => {
    const before = examById(exam.id).plan;
    if (!saveExam(exam.id, { plan: undefined })) return;
    renderPlan();
    toast('התוכנית נמחקה', () => { saveExam(exam.id, { plan: before }); if (view === 'plan') renderPlan(); });
  }));
  return parts;
}

/* ---------- a short round of cards ---------- */

const MINUTE = 5;
let session = null; // { list: [{ exam, card }], title, plan, at, known }

function openSession(list, title, plan = '') {
  session = { list, title, plan, at: 0, known: 0 };
  if (view === 'session') renderSession();
  else go('session');
}
// Cards of what is ahead. When there are too few of them, also of exams that are over.
function minuteCards() {
  const of = (list) => list.flatMap((exam) => (exam.cards || []).map((card) => ({ exam: exam.id, card })));
  const ahead = shuffle(of(upcoming()));
  return [...ahead, ...shuffle(of(exams.filter((exam) => !upcoming().includes(exam))))].slice(0, MINUTE);
}
const openMinute = () => openSession(shuffle(minuteCards()), 'חזרה של דקה');

function renderSession() {
  if (!session) return $('session-body').replaceChildren(emptyCard('אין עכשיו שאלות', 'חזור אחורה ובחר שוב.'));
  $('title').textContent = session.title;
  const { list, at, known, plan } = session;
  if (at >= list.length) {
    const card = make('div', 'glass average');
    card.append(make('span', '', 'סיימת!'), make('strong', '', `${known} מתוך ${list.length}`), make('b', '', known === list.length ? 'ידעת הכול!' : 'ידעת. מה שלא ידעת יחזור יותר.'));
    const buttons = plan ? [] : [planButton('primary', 'עוד סיבוב', 'שואל שוב כרטיסיות אקראיות', openMinute)];
    $('session-body').replaceChildren(card, ...buttons, planButton(plan ? 'primary' : 'plain', 'סיום', 'חוזר למסך הקודם', () => $('back').click()));
    return;
  }
  const { exam: id, card } = list[at];
  const subject = examById(id)?.subject || '';
  const bar = progressBar();
  bar.firstChild.style.width = `${(at / list.length) * 100}%`;
  const count = make('p', 'deck-known');
  count.append(make('span', '', `${at + 1} מתוך ${list.length}`), subjectName('b', subject));
  $('session-body').replaceChildren(count, bar, ...flipCard(subject, card, (knew) => {
    if (!answerCard(id, card.id, knew)) return;
    session.at++;
    if (knew) session.known++;
    if (session.at === list.length && plan) markStudy();
    renderSession();
  }));
}
