'use strict';

// Grades and homework. Everything is kept only on the phone.
const GRADES = 'liortv.grades';     // [{ id, subject, date, score, exam }]
const HOMEWORK = 'liortv.homework'; // [{ id, subject, text, date, done }]

const loadList = (key) => {
  const list = read(key, []);
  return Array.isArray(list) ? list : [];
};
function saveList(key, list, draw) {
  if (!write(key, list)) {
    toast('הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.');
    return false;
  }
  draw();
  return true;
}
const newId = () => `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
const cleanName = (text) => text.trim().replace(/\s+/g, ' ');
const sameName = (text) => cleanName(text).replace(/['"׳״’”]/g, ''); // מתמטיקה א' and א׳ are one subject
const byDate = (a, b) => a.date.localeCompare(b.date);

function textButton(text, label, action) {
  const button = make('button', '', text);
  button.type = 'button';
  button.setAttribute('aria-label', label);
  if (WORD_TIPS[text]) wordTip(button, text);
  button.addEventListener('click', action);
  return button;
}
// Suggests the subjects that were already written, so each has one spelling.
function fillSubjects() {
  $('subjects').replaceChildren(...[...allSubjects().values()].map((name) => Object.assign(make('option'), { value: name })));
}
function wireSheet(name) {
  const sheet = $(`${name}-sheet`);
  $(`${name}-close`).addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
}
function emptyCard(title, text) {
  const card = make('div', 'glass empty');
  card.append(make('h2', '', title), make('p', '', text));
  return card;
}

/* ---------- grades ---------- */

let editingGrade = null; // the grade being edited, or what a new one starts with

const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;
const scoreText = (value) => `${Math.round(value * 10) / 10}`;
const gradeOf = (examId) => loadList(GRADES).find((grade) => grade.exam === examId);

function gradeSubjects() {
  const groups = new Map();
  [...loadList(GRADES)].sort(byDate).reverse().forEach((grade) => {
    const key = sameName(grade.subject);
    if (!groups.has(key)) groups.set(key, { name: grade.subject, list: [] });
    groups.get(key).list.push(grade);
  });
  return [...groups.values()].map((group) => ({ ...group, average: mean(group.list.map((grade) => grade.score)) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'he'));
}
// Every subject counts the same, however many exams it had.
const totalAverage = (subjects) => mean(subjects.map((subject) => subject.average));

function gradesText() {
  const subjects = gradeSubjects();
  return subjects.length ? `ממוצע ${scoreText(totalAverage(subjects))}` : 'עוד אין ציונים';
}

function drawGrades() {
  if (view === 'exams') renderExams();
  if (view === 'grades') renderGrades();
}
function renderGrades() {
  const subjects = gradeSubjects();
  const add = make('button', 'plain', 'הוספת יעד למקצוע');
  add.type = 'button';
  tip(add, 'כותבים איזה ממוצע אתה רוצה');
  add.addEventListener('click', () => openGoal());
  // Goals of subjects that have no grade yet.
  const waiting = Object.values(read(GOALS, {})).filter((goal) => !subjects.some((subject) => sameName(subject.name) === sameName(goal.subject)));
  if (!subjects.length && !waiting.length) {
    $('grade-list').replaceChildren(emptyCard('עוד אין ציונים', 'לחץ על הפלוס למעלה כדי לרשום ציון.'), add);
    return;
  }
  const total = make('div', 'glass average');
  if (subjects.length) total.append(make('span', '', 'ממוצע כללי'), make('strong', '', scoreText(totalAverage(subjects))),
    make('small', '', subjects.length === 1 ? 'לפי מקצוע אחד' : `לפי ${subjects.length} מקצועות, כל מקצוע נחשב אותו דבר`));
  const cards = make('ul', 'cards');
  cards.append(...subjects.map((subject) => {
    const li = paint(make('li', 'glass card tinted'), subject.name);
    const top = make('div', 'card-top');
    const words = make('div', 'card-words');
    words.append(subjectName('h3', subject.name), make('p', '', 'ממוצע במקצוע'));
    top.append(words, make('span', 'left', scoreText(subject.average)));
    const rows = make('ul', 'grade-rows');
    rows.append(...subject.list.map((grade) => {
      const row = make('li');
      row.append(make('b', '', scoreText(grade.score)), make('span', '', dateText(grade.date)),
        textButton('עריכה', `עריכה: ${grade.subject}, ${scoreText(grade.score)}`, () => openGrade(grade)),
        textButton('מחיקה', `מחיקה: ${grade.subject}, ${scoreText(grade.score)}`, () => {
          if (saveList(GRADES, loadList(GRADES).filter((g) => g.id !== grade.id), drawGrades)) {
            toast('נמחק', () => saveList(GRADES, [...loadList(GRADES), grade], drawGrades));
          }
        }));
      return row;
    }));
    li.append(top, goalBox(subject.name, subject.list.map((grade) => grade.score)), rows);
    return li;
  }), ...waiting.map(({ subject }) => {
    const li = paint(make('li', 'glass card tinted'), subject);
    li.append(subjectName('h3', subject), goalBox(subject, []));
    return li;
  }));
  $('grade-list').replaceChildren(...(subjects.length ? [total] : []), cards, add);
}

function openGrade(grade = {}) {
  editingGrade = grade;
  fillSubjects();
  $('grade-title').textContent = grade.id ? 'עריכת ציון' : 'ציון חדש';
  $('grade-subject').value = grade.subject || '';
  $('grade-date').value = grade.date || dayKey();
  $('grade-score').value = grade.score ?? '';
  $('grade-msg').textContent = '';
  $('grade-sheet').showModal();
}
// From the exam board: the grade of that exam, or a new one that is already half filled.
const openExamGrade = (exam) => openGrade(gradeOf(exam.id) || { subject: exam.subject, date: exam.date, exam: exam.id });

$('grade-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('grade-subject').value);
  const date = $('grade-date').value;
  const typed = $('grade-score').value.trim().replace(',', '.');
  const score = Number(typed);
  if (!subject || !date || !/^\d+(\.\d+)?$/.test(typed) || score > 100) {
    $('grade-msg').textContent = !subject ? 'צריך לכתוב מקצוע.' : !date ? 'צריך לבחור תאריך.' : 'צריך לכתוב ציון בין 0 ל-100.';
    return;
  }
  const grade = { ...editingGrade, id: editingGrade.id || newId(), subject, date, score };
  const list = loadList(GRADES);
  const next = list.some((g) => g.id === grade.id) ? list.map((g) => (g.id === grade.id ? grade : g)) : [...list, grade];
  if (saveList(GRADES, next, drawGrades)) $('grade-sheet').close();
  else $('grade-msg').textContent = 'השמירה לא הצליחה.';
});

/* ---------- homework ---------- */

let editingWork = null;
let workTimer = 0;

const openWork = () => loadList(HOMEWORK).filter((work) => !work.done).sort(byDate);

function homeworkText() {
  const list = openWork();
  if (!list.length) return 'אין שיעורים פתוחים';
  return `${list[0].subject}: ${dueText(daysLeft(list[0].date))}`;
}
function dueText(days) {
  if (days >= 0) return leftText(days);
  return days === -1 ? 'באיחור של יום' : days === -2 ? 'באיחור של יומיים' : `באיחור של ${-days} ימים`;
}
function drawHomework() { if (view === 'homework') renderHomework(); }

function workCard(work) {
  const days = daysLeft(work.date);
  const li = paint(make('li', `glass card tinted work${work.done ? ' done' : days <= 1 ? ' soon' : ''}`), work.subject);
  const check = make('button', 'part');
  check.type = 'button';
  tip(check, 'לחיצה מסמנת שסיימת');
  check.setAttribute('role', 'checkbox');
  check.setAttribute('aria-checked', work.done);
  check.innerHTML = '<i class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.500l4 4 8-9"/></svg></i>';
  const words = make('span', 'work-words');
  words.append(subjectName('strong', work.subject), make('span', '', work.text), make('small', '', dateText(work.date)));
  check.append(words);
  check.addEventListener('click', () => {
    const done = check.getAttribute('aria-checked') !== 'true';
    // The tick is seen first, and only then the card moves to its new place.
    const later = () => { clearTimeout(workTimer); workTimer = setTimeout(drawHomework, 650); };
    if (saveList(HOMEWORK, loadList(HOMEWORK).map((w) => (w.id === work.id ? { ...w, done } : w)), later)) {
      check.setAttribute('aria-checked', done);
      logMark(work.id, `שיעורי בית ב${work.subject}: ${work.text}`, done);
    }
  });
  const foot = make('div', 'work-foot');
  if (!work.done) foot.append(make('span', 'left', dueText(days)));
  foot.append(textButton('עריכה', `עריכה: ${work.subject}, ${work.text}`, () => openHomework(loadList(HOMEWORK).find((w) => w.id === work.id))),
    textButton('מחיקה', `מחיקה: ${work.subject}, ${work.text}`, () => {
      const gone = loadList(HOMEWORK).find((w) => w.id === work.id);
      if (gone && saveList(HOMEWORK, loadList(HOMEWORK).filter((w) => w.id !== work.id), drawHomework)) {
        toast('נמחק', () => saveList(HOMEWORK, [...loadList(HOMEWORK), gone], drawHomework));
      }
    }));
  li.append(check, foot);
  return li;
}

function renderHomework() {
  clearTimeout(workTimer);
  const open = openWork();
  const done = loadList(HOMEWORK).filter((work) => work.done).sort(byDate).reverse();
  const parts = [];
  const cards = (list) => {
    const ul = make('ul', 'cards');
    ul.append(...list.map(workCard));
    return ul;
  };
  parts.push(open.length ? cards(open) : emptyCard(done.length ? 'הכול מוכן!' : 'אין שיעורי בית', 'לחץ על הפלוס למעלה כדי להוסיף.'));
  if (done.length) {
    const clear = make('button', 'plain', 'מחיקת כל מה שסיימתי');
    clear.type = 'button';
    tip(clear, 'מנקה מהרשימה את מה שסומן');
    clear.addEventListener('click', () => {
      const gone = loadList(HOMEWORK).filter((work) => work.done);
      if (saveList(HOMEWORK, openWork(), drawHomework)) toast('נמחק', () => saveList(HOMEWORK, [...loadList(HOMEWORK), ...gone], drawHomework));
    });
    parts.push(make('h2', 'group', 'סיימתי'), cards(done), clear);
  }
  $('homework-list').replaceChildren(...parts);
}

function openHomework(work = {}) {
  editingWork = work;
  fillSubjects();
  $('homework-title').textContent = work.id ? 'עריכה' : 'שיעורי בית חדשים';
  $('homework-subject').value = work.subject || '';
  $('homework-text').value = work.text || '';
  $('homework-date').value = work.date || '';
  $('homework-msg').textContent = '';
  $('homework-sheet').showModal();
}
$('homework-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('homework-subject').value);
  const text = $('homework-text').value.trim();
  const date = $('homework-date').value;
  if (!subject || !text || !date) {
    $('homework-msg').textContent = !subject ? 'צריך לכתוב מקצוע.' : !text ? 'צריך לכתוב מה לעשות.' : 'צריך לבחור עד מתי.';
    return;
  }
  const work = { done: false, ...editingWork, id: editingWork.id || newId(), subject, text, date };
  const list = loadList(HOMEWORK);
  const next = list.some((w) => w.id === work.id) ? list.map((w) => (w.id === work.id ? work : w)) : [...list, work];
  if (saveList(HOMEWORK, next, drawHomework)) $('homework-sheet').close();
  else $('homework-msg').textContent = 'השמירה לא הצליחה.';
});

$('add-grade').addEventListener('click', () => openGrade());
$('add-homework').addEventListener('click', () => openHomework());
wireSheet('grade');
wireSheet('homework');
