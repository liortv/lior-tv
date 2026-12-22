'use strict';

// The weekly schedule, the notebook, the chart of learning and the goals. Everything is kept only on the phone.
const SCHEDULE = 'liortv.schedule'; // { 0: [{ id, subject }], ... 6 }, Sunday is 0. An empty subject is a free lesson.
const NOTES = 'liortv.notes';       // [{ id, subject, date, text }]
const DRAFT = 'liortv.draft';       // the summary that is being written: { id, subject, date, text }
const ROUNDS = 'liortv.rounds';     // finished rounds of 25 minutes: { '2026-12-22': 3 }
const GOALS = 'liortv.goals';       // { subject: { subject, goal } }
const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const FREE = 'חלון';

/* ---------- schedule ---------- */

let scheduleDay = 0;
let editingLesson = ''; // id of a lesson that is being changed

function loadSchedule() {
  const saved = read(SCHEDULE, {});
  return Object.fromEntries(WEEKDAYS.map((_, i) => [i, Array.isArray(saved[i]) ? saved[i] : []]));
}
function saveDay(day, lessons) {
  if (!write(SCHEDULE, { ...loadSchedule(), [day]: lessons })) {
    toast(NO_ROOM);
    return false;
  }
  if (view === 'schedule') renderSchedule();
  return true;
}
const lessonsText = (count) => (count === 1 ? 'שיעור אחד' : `${count} שיעורים`);
function scheduleText() {
  const week = loadSchedule();
  if (!Object.values(week).flat().length) return 'עוד לא מילאת';
  const count = week[new Date().getDay()].filter((lesson) => lesson.subject).length;
  return count ? `היום ${lessonsText(count)}` : 'אין שיעורים היום';
}

// The row on the home screen. The same subject twice in a row is written once, with the number of lessons.
function renderDay() {
  const week = loadSchedule();
  const day = new Date().getDay();
  const groups = [];
  week[day].forEach(({ subject }) => {
    const last = groups[groups.length - 1];
    if (last && sameName(last.subject) === sameName(subject)) last.count++;
    else groups.push({ subject, count: 1 });
  });
  const filled = Object.values(week).flat().length;
  const row = make('span', 'day-lessons');
  row.append(...groups.map(({ subject, count }) => {
    const text = `${subject || FREE}${count > 1 ? ` ×${count}` : ''}`;
    return subject ? paint(make('b', 'subject', text), subject) : make('span', 'free', text);
  }));
  if (!groups.length) row.textContent = filled ? 'אין שיעורים היום' : 'לחץ כדי למלא מערכת שעות';
  $('day-row').replaceChildren(make('span', 'day-name', `יום ${WEEKDAYS[day]}`), row);
}

function openSchedule() { scheduleDay = new Date().getDay(); editingLesson = ''; }

function renderSchedule() {
  const lessons = loadSchedule()[scheduleDay];
  const today = new Date().getDay();
  $('schedule-days').replaceChildren(...WEEKDAYS.map((name, i) => {
    const button = make('button', i === today ? 'today' : '', name);
    button.type = 'button';
    button.setAttribute('aria-pressed', i === scheduleDay);
    button.addEventListener('click', () => { scheduleDay = i; editingLesson = ''; $('lesson-text').value = ''; renderSchedule(); });
    return button;
  }));

  const icon = (label, path, action, off) => {
    const button = make('button', 'part-remove');
    button.type = 'button';
    button.disabled = Boolean(off);
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    button.addEventListener('click', action);
    return button;
  };
  const move = (at, by) => {
    const next = [...lessons];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    saveDay(scheduleDay, next);
  };
  const list = tip(make('ol', 'glass card lessons'), 'לחיצה על שם מחליפה אותו, חץ מזיז, איקס מוחק');
  list.append(...lessons.map((lesson, i) => {
    const name = lesson.subject || FREE;
    const li = make('li', lesson.id === editingLesson ? 'editing' : '');
    const open = make('button', 'lesson');
    open.type = 'button';
    open.setAttribute('aria-label', `שיעור ${i + 1}, ${name}, שינוי`);
    open.append(make('i', 'lesson-number', `${i + 1}`), lesson.subject ? subjectName('b', name) : make('span', 'free', name));
    open.addEventListener('click', () => {
      editingLesson = lesson.id === editingLesson ? '' : lesson.id;
      $('lesson-text').value = editingLesson ? lesson.subject : '';
      renderSchedule();
    });
    const day = scheduleDay;
    li.append(open, icon(`למעלה: ${name}`, 'M6 14.500l6-6 6 6', () => move(i, -1), i === 0),
      icon(`למטה: ${name}`, 'M6 9.500l6 6 6-6', () => move(i, 1), i === lessons.length - 1),
      icon(`מחיקה: ${name}`, 'M7 7l10 10M17 7L7 17', () => {
        if (!saveDay(day, lessons.filter((l) => l.id !== lesson.id))) return;
        toast('נמחק', () => {
          const back = [...loadSchedule()[day]];
          back.splice(i, 0, lesson);
          saveDay(day, back);
        });
      }));
    return li;
  }));
  $('schedule-list').replaceChildren(lessons.length ? list : emptyCard(`יום ${WEEKDAYS[scheduleDay]} ריק`, 'הוסף את השיעורים לפי הסדר, מהשיעור הראשון.'));

  if (!lessons.some((lesson) => lesson.id === editingLesson)) editingLesson = '';
  $('lesson-label').textContent = editingLesson ? 'מה יהיה במקום?' : `שיעור ${lessons.length + 1}`;
  $('lesson-go').textContent = editingLesson ? 'החלפה' : 'הוספה';
  // Subjects that were already written are one tap away.
  const names = [...allSubjects().values()].sort((a, b) => a.localeCompare(b, 'he'));
  $('lesson-quick').replaceChildren(...[...names, ''].map((name) => {
    const button = make('button', '', name || FREE);
    button.type = 'button';
    if (name) paint(button, name);
    button.addEventListener('click', () => putLesson(name));
    return button;
  }));
}
function putLesson(subject) {
  const lessons = loadSchedule()[scheduleDay];
  const next = editingLesson
    ? lessons.map((lesson) => (lesson.id === editingLesson ? { ...lesson, subject } : lesson))
    : [...lessons, { id: newId(), subject }];
  const before = editingLesson;
  editingLesson = '';
  if (saveDay(scheduleDay, next)) $('lesson-text').value = '';
  else editingLesson = before;
}
$('lesson-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('lesson-text').value);
  if (!hasName(subject)) return $('lesson-text').focus();
  putLesson(subject === FREE ? '' : subject);
});
$('day-row').addEventListener('click', () => go('schedule'));

/* ---------- notebook ---------- */

let notebook = ''; // the subject whose summaries are shown
let editingNote = null;

const notesOf = (subject) => loadList(NOTES).filter((note) => sameName(note.subject) === sameName(subject)).sort(byDate).reverse();
const notesText = (count) => (count === 0 ? 'עוד אין סיכומים' : count === 1 ? 'סיכום אחד' : `${count} סיכומים`);
const drawNotes = () => { if (view === 'notebook') renderNotebook(); };
function openNotebook(subject) {
  notebook = subject;
  notebookPart = 'notes';
  go('notebook');
}

function renderNotebook() {
  const names = [...allSubjects().values()].sort((a, b) => a.localeCompare(b, 'he'));
  if (!names.some((name) => sameName(name) === sameName(notebook))) notebook = names.find((name) => ofSubject([NOTES, PHOTOS, TERMS][['notes', 'photos', 'terms'].indexOf(notebookPart)], name).length) || names[0] || '';
  $('notebook-names').replaceChildren(...names.map((name) => {
    const button = paint(make('button', '', name), name);
    button.type = 'button';
    button.setAttribute('aria-pressed', sameName(name) === sameName(notebook));
    button.addEventListener('click', () => { notebook = name; renderNotebook(); });
    return button;
  }));
  renderParts();
  if (notebookPart === 'photos') return drawPhotos();
  if (notebookPart === 'terms') return drawTerms();
  const notes = notebook ? notesOf(notebook) : [];
  if (!notes.length) {
    $('notebook-list').replaceChildren(emptyCard(notebook ? `אין עוד סיכומים ב${notebook}` : 'המחברת ריקה', 'לחץ על הפלוס למעלה כדי לכתוב סיכום מהשיעור.'));
    return;
  }
  const list = make('ul', 'cards');
  list.append(...notes.map((note) => {
    const li = paint(make('li', 'glass card tinted'), note.subject);
    const text = make('p', 'note-text', note.text);
    text.dir = 'auto';
    const foot = make('div', 'work-foot');
    foot.append(textButton('עריכה', `עריכה: סיכום מ${dateText(note.date)}`, () => openNote(loadList(NOTES).find((n) => n.id === note.id))),
      textButton('מחיקה', `מחיקה: סיכום מ${dateText(note.date)}`, () => {
        const gone = loadList(NOTES).find((n) => n.id === note.id);
        if (gone && saveList(NOTES, loadList(NOTES).filter((n) => n.id !== note.id), drawNotes)) {
          toast('נמחק', () => saveList(NOTES, [...loadList(NOTES), gone], drawNotes));
        }
      }));
    li.append(make('h3', 'note-date', dateText(note.date)), text, foot);
    return li;
  }));
  $('notebook-list').replaceChildren(make('p', 'deck-known', notesText(notes.length)), list);
}

// Closing without saving doesn't lose anything: what was written waits for the next time.
function openNote(note = {}) {
  editingNote = note;
  const draft = read(DRAFT, null);
  const waiting = draft && (draft.id || '') === (note.id || '') ? draft : null;
  const values = waiting || note;
  fillSubjects();
  $('note-title').textContent = note.id ? 'עריכת סיכום' : 'סיכום חדש';
  $('note-subject').value = values.subject ?? notebook;
  $('note-date').value = values.date || dayKey();
  $('note-text').value = values.text || '';
  $('note-msg').textContent = waiting ? 'המשך ממה שכתבת ועוד לא שמרת.' : '';
  $('note-sheet').showModal();
}
$('note-form').addEventListener('input', () => {
  const text = $('note-text').value;
  if (text.trim()) write(DRAFT, { id: editingNote.id || '', subject: $('note-subject').value, date: $('note-date').value, text });
  else localStorage.removeItem(DRAFT);
});
$('note-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('note-subject').value);
  const date = $('note-date').value;
  const text = $('note-text').value.trim();
  if (!hasName(subject) || dateProblem(date) || !text) {
    $('note-msg').textContent = !hasName(subject) ? 'צריך לכתוב מקצוע.' : dateProblem(date) ? dateProblem(date) : 'צריך לכתוב סיכום.';
    return;
  }
  const note = { id: editingNote.id || newId(), subject, date, text };
  const list = loadList(NOTES);
  const next = list.some((n) => n.id === note.id) ? list.map((n) => (n.id === note.id ? note : n)) : [...list, note];
  if (!saveList(NOTES, next, () => {})) {
    $('note-msg').textContent = 'השמירה לא הצליחה.';
    return;
  }
  localStorage.removeItem(DRAFT);
  notebook = subject;
  drawNotes();
  $('note-sheet').close();
});
wireSheet('note');

/* ---------- the chart of learning ---------- */

const roundsText = (count) => (count === 0 ? 'בלי סבבים' : count === 1 ? 'סבב אחד, 25 דקות' : `${count} סבבים, ${count * 25} דקות`);
let chartDay = -1; // the day that was tapped

function addRounds(days) {
  const rounds = read(ROUNDS, {});
  days.forEach((day) => { rounds[day] = (rounds[day] || 0) + 1; });
  write(ROUNDS, rounds);
  if (view === 'study') renderChart();
}
function renderChart() {
  const start = weekOf(dayKey());
  const rounds = read(ROUNDS, {});
  const counts = WEEKDAYS.map((_, i) => rounds[addDays(start, i)] || 0);
  const today = new Date().getDay();
  const day = chartDay < 0 ? today : chartDay;
  const top = Math.max(4, ...counts); // one round doesn't fill the whole height
  const bars = tip(make('div', 'bars'), 'לחיצה על יום מראה כמה למדת בו');
  bars.append(...counts.map((count, i) => {
    const button = make('button', i === today ? 'today' : '');
    button.type = 'button';
    button.setAttribute('aria-pressed', i === day);
    button.setAttribute('aria-label', `יום ${WEEKDAYS[i]}: ${roundsText(count)}`);
    const bar = make('i', 'bar');
    bar.style.height = `calc((100% - 22px) * ${count / top})`; // 22px: the number above it
    const room = make('span', 'bar-room');
    room.append(make('b', '', count ? `${count}` : ''), bar);
    button.append(room, make('small', '', i === 6 ? 'ש׳' : `${'אבגדהו'[i]}׳`));
    button.addEventListener('click', () => { chartDay = i; renderChart(); });
    return button;
  }));
  const total = counts.reduce((sum, count) => sum + count, 0);
  $('chart').replaceChildren(make('strong', 'chart-total', total ? roundsText(total) : 'עוד לא סיימת סבב השבוע'), bars,
    make('p', '', total ? `יום ${WEEKDAYS[day]}: ${roundsText(counts[day])}` : 'כל 25 דקות לימוד בטיימר נספרות כסבב.'));
}

/* ---------- goals ---------- */

let editingGoal = '';

const oneDigit = (value) => Math.round(value * 10) / 10;
const pointsText = (count) => (count === 1 ? 'נקודה אחת' : `${count} נקודות`);
const goalOf = (subject) => read(GOALS, {})[sameName(subject)]?.goal;

// What is still missing, and what the next grade has to be.
function goalWords(goal, scores) {
  if (!scores.length) return ['עוד אין ציונים במקצוע הזה.'];
  const average = mean(scores);
  const gap = oneDigit(goal - oneDigit(average));
  if (gap <= 0) return [gap ? `הגעת ליעד, ועוד ${pointsText(-gap)} מעליו!` : 'הגעת ליעד!'];
  const sum = average * scores.length;
  const next = Math.ceil(goal * (scores.length + 1) - sum - 1e-6);
  return [`חסרות לך ${pointsText(gap)}`.replace('חסרות לך נקודה', 'חסרה לך נקודה'), next <= 100
    ? `ציון ${next} במבחן הבא יביא אותך ליעד.`
    : `עם 100 במבחן הבא הממוצע יעלה ל-${scoreText((sum + 100) / (scores.length + 1))}.`];
}
function goalBox(subject, scores) {
  const goal = goalOf(subject);
  const button = make('button', 'goal');
  button.type = 'button';
  tip(button, goal === undefined ? 'קובעים איזה ממוצע אתה רוצה' : 'לחיצה משנה את היעד');
  button.addEventListener('click', () => openGoal(subject));
  if (goal === undefined) {
    button.append(make('b', '', 'הוספת יעד'));
    return button;
  }
  const [main, more] = goalWords(goal, scores);
  const bar = make('span', 'goal-bar');
  const fill = make('i');
  fill.style.width = `${scores.length ? mean(scores) : 0}%`;
  const mark = make('u');
  mark.style.insetInlineStart = `${goal}%`;
  bar.append(fill, mark);
  const words = make('span', 'goal-words');
  words.append(make('b', '', `יעד ${goal}`), make('span', '', main));
  button.append(words, bar, ...(more ? [make('small', '', more)] : []));
  return button;
}
function openGoal(subject = '') {
  editingGoal = subject;
  fillSubjects();
  const goal = subject ? goalOf(subject) : undefined;
  $('goal-title').textContent = subject ? `יעד ב${subject}` : 'יעד חדש';
  $('goal-subject').value = subject;
  $('goal-score').value = goal ?? '';
  $('goal-delete').hidden = goal === undefined;
  $('goal-msg').textContent = '';
  $('goal-sheet').showModal();
}
function saveGoals(goals) {
  if (!write(GOALS, goals)) return false;
  drawGrades();
  return true;
}
$('goal-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('goal-subject').value);
  const typed = $('goal-score').value.trim().replace(',', '.');
  const goal = Number(typed);
  if (!hasName(subject) || !/^\d+(\.\d+)?$/.test(typed) || goal < 1 || goal > 100) {
    $('goal-msg').textContent = hasName(subject) ? 'צריך לכתוב ממוצע בין 1 ל-100.' : 'צריך לכתוב מקצוע.';
    return;
  }
  const goals = read(GOALS, {});
  if (editingGoal) delete goals[sameName(editingGoal)];
  goals[sameName(subject)] = { subject, goal: oneDigit(goal) };
  if (saveGoals(goals)) $('goal-sheet').close();
  else $('goal-msg').textContent = 'השמירה לא הצליחה.';
});
$('goal-delete').addEventListener('click', () => {
  const before = read(GOALS, {});
  const goals = { ...before };
  delete goals[sameName(editingGoal)];
  if (!saveGoals(goals)) return;
  $('goal-sheet').close();
  toast('היעד נמחק', () => saveGoals(before));
});
wireSheet('goal');
