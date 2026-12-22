'use strict';

// What was learned every day, "done for today", the exam day, the weekly summary and the practice exam.
const DIARY = 'liortv.diary';      // { day: { min, cards, known, subjects, done, marks: [{ id, text }] } }
const QUIZZES = 'liortv.quizzes';  // [{ day, exam, subject, score, total }]
const WEEK_SEEN = 'liortv.weekseen'; // the last week whose learning summary was closed

/* ---------- diary ---------- */

const dayLog = (day = dayKey()) => ({ min: 0, cards: 0, known: 0, subjects: [], done: [], marks: [], ...read(DIARY, {})[day] });
function logDay(change, day = dayKey()) {
  const entry = dayLog(day);
  change(entry);
  write(DIARY, { ...read(DIARY, {}), [day]: entry });
}
function addSubject(list, subject) {
  if (subject && !list.some((name) => sameName(name) === sameName(subject))) list.push(subject);
}
// Everything that got a tick. Taking the tick off removes it, also from an earlier day.
function logMark(id, text, on) {
  const diary = read(DIARY, {});
  Object.values(diary).forEach((entry) => { entry.marks = (entry.marks || []).filter((mark) => mark.id !== id); });
  write(DIARY, diary);
  if (on) logDay((entry) => entry.marks.push({ id, text }));
}
function logCard(subject, knew) {
  logDay((entry) => {
    entry.cards++;
    if (knew) entry.known++;
    addSubject(entry.subjects, subject);
  });
}
// Rounds that were counted before the minutes were kept are 25 minutes each.
const minutesOn = (day) => dayLog(day).min || (read(ROUNDS, {})[day] || 0) * 25;
function longTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return rest === 1 ? 'דקה אחת' : `${rest} דקות`;
  const text = hours === 1 ? 'שעה' : hours === 2 ? 'שעתיים' : `${hours} שעות`;
  return rest ? `${text} ו-${rest} דק׳` : text;
}

function tickRow(text, on, change, subject) {
  const button = make('button', 'part');
  button.type = 'button';
  button.setAttribute('role', 'checkbox');
  button.setAttribute('aria-checked', on);
  button.innerHTML = '<i class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.500l4 4 8-9"/></svg></i>';
  button.append(subject ? subjectName('b', text) : make('span', '', text));
  button.addEventListener('click', () => {
    const now = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', now);
    change(now);
  });
  return button;
}

/* ---------- done for today ---------- */

let doneSubjects = new Map(); // key: name
let doneParts = new Map();    // id of a part: id of its exam

function renderDone() {
  const { done } = dayLog();
  $('done-open').textContent = done.length ? 'סיימת להיום. כל הכבוד!' : 'סיימתי להיום';
  $('done-open').classList.toggle('finished', done.length > 0);
  $('done-open').dataset.tip = done.length ? 'לחיצה מוסיפה או משנה מה סימנת' : 'מסמן מה למדת היום ומדליק את רצף הלימוד';
}
function openDone() {
  const today = dayLog();
  doneSubjects = new Map(today.done.map((name) => [sameName(name), name]));
  doneParts = new Map();
  const names = [];
  // First what the app already knows about today, then what is close, and then all the rest.
  [...today.done, ...today.subjects, ...loadSchedule()[new Date().getDay()].map((lesson) => lesson.subject),
    ...upcoming().map((exam) => exam.subject), ...allSubjects().values()].forEach((name) => addSubject(names, name));
  if (!today.done.length) today.subjects.forEach((name) => doneSubjects.set(sameName(name), name));
  const list = make('div');
  list.append(...names.map((name) => tickRow(name, doneSubjects.has(sameName(name)), (on) => {
    if (on) doneSubjects.set(sameName(name), name);
    else doneSubjects.delete(sameName(name));
  }, true)));
  const parts = [];
  upcoming().forEach((exam) => (exam.parts || []).filter((part) => !part.done).forEach((part) => {
    parts.push(tickRow(`${exam.subject}: ${part.text}`, false, (on) => {
      if (on) doneParts.set(part.id, exam.id);
      else doneParts.delete(part.id);
    }));
  }));
  const known = [today.min ? `${longTime(today.min)} בטיימר` : '', today.cards ? `${cardsText(today.cards)}` : ''].filter(Boolean);
  $('done-known').textContent = known.length ? `היום כבר היו: ${known.join(', ')}.` : 'סמן וי על כל מה שלמדת היום.';
  $('done-list').replaceChildren(list, ...(parts.length ? [make('h2', '', 'סיימת גם משהו מהרשימות של המבחנים?'), ...parts] : []));
  $('done-other').value = '';
  $('done-msg').textContent = '';
  fillSubjects();
  $('done-sheet').showModal();
  $('done-sheet').scrollTop = 0;
}
$('done-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const other = cleanName($('done-other').value);
  if (other) doneSubjects.set(sameName(other), other);
  // A part that was finished also means that its subject was learned today.
  doneParts.forEach((id) => {
    const { subject } = exams.find((exam) => exam.id === id) || {};
    if (subject) doneSubjects.set(sameName(subject), subject);
  });
  if (!doneSubjects.size) {
    $('done-msg').textContent = 'סמן לפחות דבר אחד שלמדת היום.';
    return;
  }
  doneParts.forEach((id, partId) => {
    const part = partsOf(id).find((p) => p.id === partId);
    if (part && saveParts(id, partsOf(id).map((p) => (p.id === partId ? { ...p, done: true } : p)))) {
      logMark(partId, `${exams.find((exam) => exam.id === id).subject}: ${part.text}`, true);
    }
  });
  logDay((entry) => { entry.done = [...doneSubjects.values()]; });
  if (!dayLog().done.length) {
    $('done-msg').textContent = 'השמירה לא הצליחה.';
    return;
  }
  markStudy();
  $('done-sheet').close();
  if (view === 'home') renderHome();
  const { count } = studyStreak();
  toast(count === 1 ? 'כל הכבוד! הרצף התחיל.' : `כל הכבוד! ${count} ימי לימוד ברצף.`);
});
$('done-open').addEventListener('click', openDone);
wireSheet('done');

/* ---------- the day of an exam ---------- */

function finishExam(exam, done) {
  if (!saveExams(exams.map((e) => (e.id === exam.id ? { ...e, done } : e)))) return false;
  logMark(exam.id, `${exam.kind} ב${exam.subject}`, done);
  return true;
}
const cardsAbout = (subject) => exams.filter((exam) => sameName(exam.subject) === sameName(subject)).flatMap((exam) => exam.cards || []);

function examDay(exam) {
  const notes = notesOf(exam.subject);
  const cards = [...cardsAbout(exam.subject)].sort((a, b) => (a.level ?? 0.5) - (b.level ?? 0.5)); // what wasn't known is first
  const box = paint(make('section', 'glass exam-day'), exam.subject);
  const head = make('div', 'exam-day-head');
  head.append(make('strong', '', `היום ${exam.kind} ב${exam.subject}`), make('span', '', 'חזרה אחרונה, ובהצלחה!'));
  box.append(head);

  if (notes.length) {
    box.append(make('h3', '', 'הסיכומים שלך'));
    notes.forEach((note, i) => {
      const item = make('details');
      item.open = i === 0;
      const text = make('p', 'note-text', note.text);
      text.dir = 'auto';
      item.append(make('summary', '', dateText(note.date)), text);
      box.append(item);
    });
    box.append(make('small', 'tip', 'לחיצה על תאריך פותחת וסוגרת את הסיכום'));
  }
  if (cards.length) {
    box.append(make('h3', '', 'הכרטיסיות שלך'));
    const list = make('div', 'quick-cards');
    list.append(...cards.map((card, i) => {
      const button = make('button', 'quick-card');
      button.type = 'button';
      button.hidden = i >= 6;
      button.setAttribute('aria-expanded', 'false');
      const question = make('b', '', card.q);
      const answer = make('span', '', card.a);
      question.dir = answer.dir = 'auto';
      answer.hidden = true;
      button.append(question, answer);
      button.addEventListener('click', () => {
        answer.hidden = !answer.hidden;
        button.setAttribute('aria-expanded', !answer.hidden);
      });
      return button;
    }));
    list.dataset.tip = 'לחיצה על שאלה מראה את התשובה';
    box.append(list);
    if (cards.length > 6) {
      const more = tip(textButton(`עוד ${cards.length - 6}`, 'להציג את כל הכרטיסיות', () => {
        [...list.children].forEach((card) => { card.hidden = false; });
        more.remove();
      }), 'מראה את שאר הכרטיסיות');
      more.className = 'plain';
      box.append(more);
    }
  }
  const buttons = make('div', 'card-buttons');
  if (quizCards(exam).length >= QUIZ_LEAST) buttons.append(tip(textButton('מבחן תרגול', `מבחן תרגול: ${exam.subject}`, () => openQuiz(exam.id)), 'בודק אותך ונותן ציון'));
  buttons.append(tip(textButton('עשיתי', `עשיתי: ${exam.subject}`, () => {
    if (!finishExam(exam, true)) return;
    renderHome();
    toast('כל הכבוד!', () => { finishExam(exam, false); renderHome(); });
  }), 'המבחן נגמר, מוריד מכאן'));
  box.append(buttons);
  return box;
}
let bannersShown = '';
function renderBanners() {
  const near = homeItems().filter((exam) => daysLeft(exam.date) <= 1);
  // Drawn again only when something changed, so what was opened stays open.
  const now = JSON.stringify([dayKey(), near, near.map((exam) => [notesOf(exam.subject), cardsAbout(exam.subject), subjectColor(exam.subject)])]);
  if (now === bannersShown) return;
  bannersShown = now;
  $('banners').replaceChildren(...near.map((exam) => (daysLeft(exam.date) === 0 && isExam(exam) && (notesOf(exam.subject).length || cardsAbout(exam.subject).length) ? examDay(exam) : examBanner(exam))));
}

/* ---------- the weekly summary ---------- */

// About when Shabbat ends in every month, by the clock in Israel.
const SHABBAT_ENDS = [18, 18.5, 19.5, 20, 20.5, 21, 21, 20.5, 19.5, 19, 17.5, 17.5];
let weekBack = false;

function shabbatIsOut() {
  const now = new Date();
  return now.getDay() === 6 && now.getHours() + now.getMinutes() / 60 >= SHABBAT_ENDS[now.getMonth()];
}
// From Saturday night until the end of Monday there is a week to sum up.
function finishedWeek() {
  const week = weekOf(dayKey());
  if (shabbatIsOut()) return week;
  return new Date().getDay() <= 1 ? addDays(week, -7) : '';
}
function weekFacts(start) {
  const days = WEEKDAYS.map((_, i) => addDays(start, i));
  const logs = days.map(dayLog);
  const studied = new Set(loadStudyDays());
  const subjects = [];
  logs.forEach((entry) => entry.done.forEach((name) => addSubject(subjects, name)));
  const quizzes = loadList(QUIZZES).filter((quiz) => days.includes(quiz.day));
  const from = days.includes(dayKey()) && !shabbatIsOut() ? dayKey() : addDays(start, 7);
  const until = addDays(start, 13);
  return {
    minutes: days.reduce((sum, day) => sum + minutesOn(day), 0),
    cards: logs.reduce((sum, entry) => sum + entry.cards, 0),
    known: logs.reduce((sum, entry) => sum + entry.known, 0),
    days: days.filter((day) => studied.has(day)).length,
    subjects, quizzes,
    marks: logs.flatMap((entry) => entry.marks),
    exams: exams.filter((exam) => !exam.done && exam.date >= from && exam.date <= until).sort(byDate),
    works: openWork().filter((work) => work.date <= until), // also what is already late
  };
}
const learnedAnything = (facts) => facts.minutes || facts.cards || facts.days || facts.marks.length || facts.subjects.length || facts.quizzes.length;

function weekParts(start, most = 99) {
  const facts = weekFacts(start);
  const parts = [];
  const sum = make('dl', 'wrap-sum');
  for (const [name, value] of [['זמן לימוד', facts.minutes ? longTime(facts.minutes) : 'עוד אין'], ['ימי לימוד', `${facts.days} מתוך 7`], ['כרטיסיות', `${facts.cards}`], ['מהן ידעת', `${facts.known}`]]) {
    const pair = make('div');
    pair.append(make('dt', '', name), make('dd', '', value));
    sum.append(pair);
  }
  parts.push(sum);
  const list = (title, items, empty) => {
    parts.push(make('h3', '', title));
    if (!items.length) return parts.push(make('p', '', empty));
    const ul = make('ul', 'week-list');
    ul.append(...items.slice(0, most));
    if (items.length > most) ul.append(make('li', '', `ועוד ${items.length - most}`));
    parts.push(ul);
  };
  const line = (text, subject, mark = '') => {
    const li = make('li', mark);
    if (subject) li.append(subjectName('b', subject));
    li.append(make('span', '', text));
    return li;
  };
  list('מה סימנת שסיימת', [
    ...facts.subjects.map((name) => line('למדת', name, 'check')),
    ...facts.marks.map((mark) => line(mark.text, '', 'check')),
    ...facts.quizzes.map((quiz) => line(`מבחן תרגול: ${quiz.score}`, quiz.subject, 'check')),
  ], 'לא סימנת כלום השבוע.');
  const title = start === weekOf(dayKey()) && !shabbatIsOut() ? 'מה מחכה לך עד סוף השבוע הבא' : 'מה מחכה לך בשבוע הבא';
  list(title, [
    ...facts.exams.map((exam) => line(`${exam.kind}, ${dateText(exam.date)}`, exam.subject)),
    ...facts.works.map((work) => line(`${work.text}, ${dueText(daysLeft(work.date))}`, work.subject)),
  ], 'אין מבחנים ואין שיעורי בית. אפשר לנוח.');
  return parts;
}
const shortDay = (key) => `${toDate(key).getDate()}.${toDate(key).getMonth() + 1}`;
function renderWeekCard() {
  const start = finishedWeek();
  const facts = start && read(WEEK_SEEN, '') !== start ? weekFacts(start) : null;
  $('week-card').hidden = !facts || !(learnedAnything(facts) || facts.exams.length || facts.works.length);
  if ($('week-card').hidden) return;
  $('week-body').replaceChildren(make('h2', '', 'הסיכום השבועי שלך'), make('p', '', `${shortDay(start)} עד ${shortDay(addDays(start, 6))}`), ...weekParts(start, 5));
}
function weekTileText() {
  const minutes = weekFacts(weekOf(dayKey())).minutes;
  return minutes ? `השבוע: ${longTime(minutes)}` : 'השבוע עוד לא למדת';
}
function renderWeek() {
  const now = weekOf(dayKey());
  $('week-now').setAttribute('aria-pressed', !weekBack);
  $('week-before').setAttribute('aria-pressed', weekBack);
  const start = weekBack ? addDays(now, -7) : now;
  const card = make('div', 'glass card');
  card.append(make('h2', '', `${shortDay(start)} עד ${shortDay(addDays(start, 6))}`), ...weekParts(start));
  $('week-full').replaceChildren(card);
}
$('week-now').addEventListener('click', () => { weekBack = false; renderWeek(); });
$('week-before').addEventListener('click', () => { weekBack = true; renderWeek(); });
$('week-open').addEventListener('click', () => { weekBack = finishedWeek() !== weekOf(dayKey()); go('week'); });
$('week-close').addEventListener('click', () => {
  write(WEEK_SEEN, finishedWeek());
  renderWeekCard();
});

/* ---------- practice exam ---------- */

const QUIZ_MOST = 20;
const QUIZ_LEAST = 4;
let quizExam = '';
let quiz = null; // { exam, subject, list: [{ card, options }], at, right, picked, wrong, part }

const plainText = (text) => sameName(text).toLowerCase();
function shuffle(list) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
// Answers of other cards that are really wrong for this question.
function wrongAnswers(card, cards) {
  const right = new Set(cards.filter((c) => plainText(c.q) === plainText(card.q)).map((c) => plainText(c.a)));
  const found = new Map();
  cards.forEach((c) => { if (!right.has(plainText(c.a))) found.set(plainText(c.a), c.a); });
  return [...found.values()];
}
const quizCards = (exam) => (exam?.cards || []).filter((card) => wrongAnswers(card, exam.cards).length);
const lastQuiz = (id) => loadList(QUIZZES).filter((entry) => entry.exam === id).pop();
function quizText() {
  const last = loadList(QUIZZES).pop();
  return last ? `${last.subject}: ${last.score}` : 'עוד לא עשית';
}
function openQuiz(id) {
  if (!quiz || quiz.exam !== id) { quiz = null; quizExam = id; }
  go('quiz');
}
function startQuiz(exam, only) {
  const cards = only || quizCards(exam);
  const picked = pickCards(cards, QUIZ_MOST);
  quiz = {
    total: picked.length, exam: exam.id, subject: exam.subject, at: 0, right: 0, picked: '', wrong: [], part: Boolean(only),
    list: picked.map((card) => ({ card, options: shuffle([card.a, ...shuffle(wrongAnswers(card, exam.cards)).slice(0, 3)]) })),
  };
  renderQuiz();
}

function renderQuiz() {
  if (quiz) return quiz.at < quiz.list.length ? drawQuestion() : drawScore();
  const list = decks();
  if (!list.some((exam) => exam.id === quizExam)) quizExam = (list.find((exam) => quizCards(exam).length >= QUIZ_LEAST) || list[0])?.id || '';
  if (!quizExam) {
    $('quiz-body').replaceChildren(emptyCard('אין מבחנים בלוח', 'קודם הוסף מבחן בלוח המבחנים, ואז כרטיסיות.'));
    return;
  }
  const names = make('div', 'chips');
  names.dataset.tip = 'בוחר על איזה מבחן לתרגל';
  names.append(...list.map((exam) => {
    const button = paint(make('button', '', exam.subject), exam.subject);
    button.type = 'button';
    button.setAttribute('aria-pressed', exam.id === quizExam);
    button.addEventListener('click', () => { quizExam = exam.id; renderQuiz(); });
    return button;
  }));
  const exam = list.find((e) => e.id === quizExam);
  const ready = quizCards(exam).length;
  const card = paint(make('div', 'glass card tinted quiz-start'), exam.subject);
  const last = lastQuiz(exam.id);
  card.append(subjectName('h3', exam.subject));
  const button = make('button', 'primary');
  button.type = 'button';
  if (ready >= QUIZ_LEAST) {
    const count = Math.min(ready, QUIZ_MOST);
    card.append(make('p', '', `${count} שאלות מהכרטיסיות שלך, עם כמה תשובות לבחירה. מה שטעית בו מגיע יותר, וחוזר שוב בסוף. אחר כך תקבל ציון.`));
    if (last) card.append(make('p', 'note', `הציון האחרון שלך: ${last.score} (${dayText(toDate(last.day))})`));
    button.textContent = 'מתחילים';
    button.dataset.tip = 'מציג את השאלה הראשונה';
    button.addEventListener('click', () => startQuiz(exam));
  } else {
    card.append(make('p', '', `כדי להתחיל צריך לפחות ${QUIZ_LEAST} כרטיסיות עם תשובות שונות. יש לך עכשיו ${cardsText(exam.cards?.length || 0).replace('עוד אין כרטיסיות', '0')}.`));
    button.textContent = 'להוספת כרטיסיות';
    button.dataset.tip = 'פותח את הכרטיסיות של המבחן';
    button.addEventListener('click', () => openCards(exam.id));
  }
  card.append(button);
  $('quiz-body').replaceChildren(names, card);
}

function drawQuestion() {
  const { card, options, again } = quiz.list[quiz.at];
  const bar = progressBar();
  bar.firstChild.style.width = `${(quiz.at / quiz.list.length) * 100}%`;
  const box = paint(make('div', 'quiz-question'), quiz.subject);
  const question = make('h2', '', card.q);
  question.dir = 'auto';
  question.tabIndex = -1;
  box.append(question);
  const next = make('button', 'primary');
  next.type = 'button';
  next.addEventListener('click', () => {
    quiz.at++;
    quiz.picked = '';
    if (quiz.at === quiz.list.length) endQuiz();
    renderQuiz();
    $('quiz').scrollTop = 0;
  });
  const say = make('p', 'quiz-say');
  say.setAttribute('role', 'status');
  const answers = make('div', 'options');
  answers.dataset.tip = 'לחיצה בוחרת את התשובה';
  const show = () => {
    [...answers.children].forEach((button, i) => {
      const right = options[i] === card.a;
      button.disabled = Boolean(quiz.picked);
      button.classList.toggle('right', Boolean(quiz.picked) && right);
      button.classList.toggle('wrong', options[i] === quiz.picked && !right);
    });
    next.hidden = !quiz.picked;
    const more = quiz.at + 1 < quiz.list.length; // a mistake adds one more question
    next.textContent = more ? 'לשאלה הבאה' : 'לציון';
    next.dataset.tip = more ? 'ממשיך הלאה' : 'מראה איך הלך';
    say.textContent = !quiz.picked ? '' : quiz.picked === card.a ? 'נכון!' : 'לא נכון. התשובה הנכונה מסומנת בירוק.';
  };
  answers.append(...options.map((text) => {
    const button = make('button', 'option', text);
    button.type = 'button';
    button.dir = 'auto';
    button.addEventListener('click', () => {
      if (quiz.picked) return;
      quiz.picked = text;
      const knew = text === card.a;
      if (!again) {
        if (knew) quiz.right++;
        else {
          quiz.wrong.push(card);
          quiz.list.push({ card, options: shuffle(options), again: true }); // once more at the end, without changing the score
        }
        // A mistake will also come back more often among the flash cards and in the next practice exams.
        const level = knew ? Math.min((card.level || 0) + 1, 4) : 0;
        if (exams.some((exam) => exam.id === quiz.exam)) saveCards(quiz.exam, cardsOf(quiz.exam).map((c) => (c.id === card.id ? { ...c, level } : c)));
      }
      logCard(quiz.subject, knew);
      show();
    });
    return button;
  }));
  show();
  const stop = make('button', 'plain', 'עצירה');
  stop.type = 'button';
  stop.dataset.tip = 'יוצא מהמבחן בלי ציון';
  stop.addEventListener('click', () => { quiz = null; renderQuiz(); });
  $('quiz-body').replaceChildren(make('p', 'deck-known', again ? 'שוב מה שטעית בו. זה לא משנה את הציון.' : `שאלה ${quiz.at + 1} מתוך ${quiz.total}`), bar, box, answers, say, next, stop);
}

const quizScore = () => Math.round((quiz.right / quiz.total) * 100);
function endQuiz() {
  if (quiz.part) return; // only the mistakes again: not a real grade
  write(QUIZZES, [...loadList(QUIZZES), { day: dayKey(), exam: quiz.exam, subject: quiz.subject, score: quizScore(), total: quiz.total }]);
}
function drawScore() {
  const score = quizScore();
  const exam = exams.find((e) => e.id === quiz.exam);
  const card = paint(make('div', 'glass average'), quiz.subject);
  const words = score >= 85 ? 'אתה מוכן!' : score >= 70 ? 'כמעט מוכן. עוד קצת חזרה.' : 'עוד לא מוכן. כדאי לחזור על החומר.';
  card.append(make('span', '', quiz.part ? 'חזרה על הטעויות' : `מבחן תרגול ב${quiz.subject}`), make('strong', '', `${score}`), make('b', '', words), make('small', '', `ענית נכון על ${quiz.right} מתוך ${quiz.total}`));
  const parts = [card];
  if (quiz.wrong.length) {
    const list = make('ul', 'cards');
    list.append(...quiz.wrong.map((c) => {
      const li = make('li', 'glass card card-row');
      const question = make('strong', '', c.q);
      const answer = make('p', '', c.a);
      question.dir = answer.dir = 'auto';
      li.append(question, answer);
      return li;
    }));
    parts.push(make('h2', 'group', 'כדאי לחזור על אלה'), list);
  }
  const add = (name, text, hint, action) => {
    const button = make('button', name, text);
    button.type = 'button';
    button.dataset.tip = hint;
    button.addEventListener('click', () => { action(); $('quiz').scrollTop = 0; });
    parts.push(button);
  };
  const wrong = quiz.wrong.filter((c) => wrongAnswers(c, exam?.cards || []).length);
  if (exam && wrong.length) add('primary quiz-more', 'רק הטעויות', 'שואל שוב רק מה שלא ידעת', () => startQuiz(exam, wrong));
  if (exam && quizCards(exam).length >= QUIZ_LEAST) add(`${wrong.length ? 'plain' : 'primary'} quiz-more`, 'מבחן חדש', 'מתחיל מההתחלה בסדר אחר', () => startQuiz(exam));
  add('plain', 'סיום', 'חוזר לבחירת מבחן', () => { quizExam = quiz.exam; quiz = null; renderQuiz(); });
  $('quiz-body').replaceChildren(...parts);
}
