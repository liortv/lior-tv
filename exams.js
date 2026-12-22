'use strict';

// The exam board. Everything is kept on the phone itself, under this name.
const EXAMS = 'liortv.exams';
const SETUP = 'liortv.setup'; // the version whose exams were already added
const SOON = 3; // this many days or fewer gets the bright color

// Kept only for a phone that used the app before version 14 and never changed its board. A new visitor gets an empty one.
const FIRST_EXAMS = [
  { id: 'geo', subject: 'גאוגרפיה', kind: 'עבודה', date: '2026-12-25', note: '', done: false },
  { id: 'eng', subject: 'אנגלית', kind: 'עבודה', date: '2026-12-30', note: 'פרויקט קטן', done: false },
  { id: 'moed-b', subject: 'מועדי ב׳', kind: 'מבחן', date: '2027-01-04', note: 'צריך להירשם קודם!', done: false },
];

// There are only two kinds: an exam, and a work that has to be handed in.
const isExam = (item) => item.kind === 'מבחן';
let exams = loadExams();
let editing = null; // id of the item being edited, or null for a new one

function loadExams() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXAMS));
    const used = localStorage.getItem('liortv.days');
    let list = Array.isArray(saved) ? saved : [];
    // Once, on a phone that already used the app: the three exams must be there, on the right dates.
    const setup = Number(localStorage.getItem(SETUP)) || 0;
    if (used && setup < 15) {
      for (const exam of FIRST_EXAMS) {
        const found = list.find((e) => e.id === exam.id) || list.find((e) => e.subject === exam.subject && e.date === exam.date);
        list = found ? list.map((e) => (e === found ? { ...e, date: exam.date } : e)) : [...list, exam];
      }
    }
    // Before version 18 a work was called a project or a hand-in. The geography one is a work, whatever was written.
    list = list.map((e) => (['פרויקט', 'הגשה'].includes(e.kind) || (setup < 18 && e.id === 'geo') ? { ...e, kind: 'עבודה' } : e));
    localStorage.setItem(EXAMS, JSON.stringify(list));
    localStorage.setItem(SETUP, '18');
    return list;
  } catch { return []; }
}

function saveExams(list) {
  try { localStorage.setItem(EXAMS, JSON.stringify(list)); }
  catch {
    toast('הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.');
    return false;
  }
  exams = list;
  renderExams();
  return true;
}

function toDate(text) {
  const [y, m, d] = text.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysLeft(text) {
  const now = new Date();
  return Math.round((toDate(text) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}

function leftText(days) {
  if (days === 0) return 'היום!';
  if (days === 1) return 'מחר';
  if (days === 2) return 'עוד יומיים';
  if (days > 2) return `עוד ${days} ימים`;
  if (days === -1) return 'היה אתמול';
  if (days === -2) return 'היה לפני יומיים';
  return `היה לפני ${-days} ימים`;
}

function dateText(text) {
  const date = toDate(text);
  const day = date.toLocaleDateString('he-IL', { weekday: 'long' });
  return `${day}, ${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

function upcoming() {
  return exams.filter((e) => !e.done && daysLeft(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
}

// What the home screen talks about: exams, and works only when there is no exam ahead.
function homeItems() {
  const list = upcoming();
  return list.some(isExam) ? list.filter(isExam) : list;
}

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function examCard(exam) {
  const days = daysLeft(exam.date);
  const li = paint(make('li', 'glass card tinted'), exam.subject);
  if (exam.done) li.classList.add('done');
  else if (days >= 0 && days <= SOON) li.classList.add('soon');

  const top = make('div', 'card-top');
  const words = make('div', 'card-words');
  words.append(subjectName('h3', exam.subject), make('p', '', `${exam.kind} · ${dateText(exam.date)}`));
  if (exam.note) words.append(make('p', 'note', exam.note));
  top.append(words, make('span', 'left', exam.done ? 'עשיתי' : leftText(days)));

  const buttons = make('div', 'card-buttons');
  const add = (text, action) => {
    const button = make('button', '', text);
    button.type = 'button';
    button.setAttribute('aria-label', `${text}: ${exam.subject}`);
    wordTip(button, text);
    button.addEventListener('click', action);
    buttons.append(button);
  };
  add(exam.done ? 'עוד לא עשיתי' : 'עשיתי', () => {
    finishExam(exam, !exam.done);
  });
  if (exam.done || days <= 0) add(gradeOf(exam.id) ? `ציון: ${scoreText(gradeOf(exam.id).score)}` : 'ציון', () => openExamGrade(exam));
  if (!exam.done && days >= 0) add('ללמוד', () => openStudy(exam.id));
  add('עריכה', () => openExam(exam));
  add('מחיקה', () => {
    const before = exams;
    if (saveExams(exams.filter((e) => e.id !== exam.id))) toast('נמחק', () => saveExams(before));
  });

  const cards = make('button', 'cards-link');
  cards.type = 'button';
  tip(cards, 'פותח את הכרטיסיות של המבחן');
  cards.append(make('b', '', 'כרטיסיות שינון'), make('small', '', cardsText(cardsOf(exam.id).length)));
  cards.addEventListener('click', () => openCards(exam.id));
  const links = exam.done && !exam.cards?.length ? [] : [cards];
  const notes = notesOf(exam.subject).length;
  if (notes) {
    const link = make('button', 'cards-link');
    link.type = 'button';
    tip(link, 'פותח את מה שכתבת מהשיעורים');
    link.append(make('b', '', 'סיכומים מהמחברת'), make('small', '', notesText(notes)));
    link.addEventListener('click', () => openNotebook(exam.subject));
    links.push(link);
  }
  li.append(top, ...(exam.done ? [] : [checklist(exam, true)]), ...links, buttons);
  return li;
}

function renderExams() {
  const byDate = (a, b) => a.date.localeCompare(b.date);
  const groups = [
    ['מבחנים', upcoming().filter(isExam)],
    ['עבודות', upcoming().filter((e) => !isExam(e))],
    ['התאריך עבר', exams.filter((e) => !e.done && daysLeft(e.date) < 0).sort(byDate).reverse()],
    ['עשיתי', exams.filter((e) => e.done).sort(byDate).reverse()],
  ];
  const parts = [];
  if (!upcoming().length) {
    const empty = make('div', 'glass empty');
    empty.append(make('h2', '', 'אין מבחנים ואין עבודות'), make('p', '', 'לחץ על הפלוס למעלה כדי להוסיף מבחן או עבודה.'));
    parts.push(empty);
  }
  for (const [title, list] of groups) {
    if (!list.length) continue;
    if (title) parts.push(make('h2', 'group', title));
    const ul = make('ul', 'cards');
    ul.append(...list.map(examCard));
    parts.push(ul);
  }
  $('exam-list').replaceChildren(...parts);
}

function openExam(exam) {
  editing = exam ? exam.id : null;
  fillSubjects();
  $('exam-title').textContent = exam ? 'עריכה' : 'הוספה ללוח';
  $('exam-subject').value = exam ? exam.subject : '';
  $('exam-date').value = exam ? exam.date : '';
  $('exam-note').value = exam ? exam.note : '';
  const kind = exam ? exam.kind : 'מבחן';
  document.querySelectorAll('[name=kind]').forEach((radio) => { radio.checked = radio.value === kind; });
  $('exam-msg').textContent = '';
  $('exam-sheet').showModal();
}

$('add-exam').addEventListener('click', () => openExam(null));
$('exam-close').addEventListener('click', () => $('exam-sheet').close());
$('exam-sheet').addEventListener('click', (event) => { if (event.target === $('exam-sheet')) $('exam-sheet').close(); });

$('exam-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = $('exam-subject').value.trim();
  const date = $('exam-date').value;
  if (!subject || !date) {
    $('exam-msg').textContent = subject ? 'צריך לבחור תאריך.' : 'צריך לכתוב מקצוע.';
    return;
  }
  const values = { subject, date, kind: document.querySelector('[name=kind]:checked').value, note: $('exam-note').value.trim() };
  const list = editing
    ? exams.map((e) => (e.id === editing ? { ...e, ...values } : e))
    : [...exams, { id: `${Date.now()}`, done: false, ...values }];
  if (saveExams(list)) $('exam-sheet').close();
  else $('exam-msg').textContent = 'השמירה לא הצליחה.';
});
