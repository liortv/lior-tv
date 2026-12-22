'use strict';

// Learning: the checklist of every exam, the timer, the streak of learning days and the greeting.
const STUDY_DAYS = 'liortv.studydays'; // days with learning: ['2026-12-22']
const TIMER = 'liortv.timer';          // { exam, before, since, step }
const WORK = 25 * 60e3;
const REST = 5 * 60e3;
const ROUND = WORK + REST;
const FORGOTTEN = 6 * 36e5; // a timer that ran this long was left on by mistake

/* ---------- learning days ---------- */

const STUDY_FLAME = ['#8CFFB4', '#0FA3B8', '#F2FFF6'];

function loadStudyDays() {
  const list = read(STUDY_DAYS, []);
  return Array.isArray(list) ? list : [];
}
function markStudy() {
  const days = loadStudyDays();
  const today = dayKey();
  if (days.includes(today)) return;
  write(STUDY_DAYS, [...days, today].sort());
  renderStudyStreak();
}
// Until today is over the days up to yesterday still count, but the flame is not lit yet.
function studyStreak() {
  const days = new Set(loadStudyDays());
  const lit = days.has(dayKey());
  let count = 0;
  for (let day = lit ? dayKey() : addDays(dayKey(), -1); days.has(day); day = addDays(day, -1)) count++;
  return { count, lit };
}
function renderStudyStreak() {
  const { count, lit } = studyStreak();
  document.querySelectorAll('.study-streak').forEach((box) => {
    const text = !count ? 'עוד אין רצף לימוד' : count === 1 ? 'יום לימוד אחד' : `${count} ימי לימוד ברצף`;
    const words = make('span', '');
    words.append(make('b', '', text), make('small', '', lit ? 'למדת היום' : count ? 'למד היום כדי להמשיך' : 'טיימר או וי מדליקים להבה'));
    box.classList.toggle('lit', lit);
    box.replaceChildren(flame(0, STUDY_FLAME), words);
  });
}

/* ---------- checklist ---------- */

const folded = new Set(); // lists that were closed on the board
const partsOf = (id) => exams.find((e) => e.id === id)?.parts || [];

// Saves without drawing the whole board again, so the keyboard stays open between one part and the next.
const saveParts = (id, parts) => saveExam(id, { parts });
function saveExam(id, values) {
  const list = exams.map((e) => (e.id === id ? { ...e, ...values } : e));
  if (!write(EXAMS, list)) {
    toast('הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.');
    return false;
  }
  exams = list;
  return true;
}

function progressBar() {
  const bar = make('div', 'progress');
  bar.append(make('i'));
  return bar;
}
function fillBar(bar, parts) {
  const done = parts.filter((part) => part.done).length;
  bar.hidden = !parts.length;
  bar.firstChild.style.width = `${parts.length ? (done / parts.length) * 100 : 0}%`;
  return !parts.length ? 'עוד אין חלקים' : done === parts.length ? 'סיימת הכול!' : `סיימת ${done} מתוך ${parts.length}`;
}

function checklist(exam, foldable) {
  const { id, subject } = exam;
  const box = make('div', 'checklist');
  const head = make(foldable ? 'button' : 'div', 'check-head');
  const count = make('small');
  head.append(make('b', '', isExam(exam) ? 'מה ללמוד' : 'מה לעשות'), count);
  const bar = progressBar();
  const body = make('div');
  const list = make('ul', 'parts');
  const form = make('form', 'part-form');
  form.noValidate = true;
  const input = make('input');
  Object.assign(input, { type: 'text', maxLength: 80, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'למשל: פרק 3' });
  input.setAttribute('aria-label', `חלק חדש ללמוד: ${subject}`);
  const plus = make('button', '', 'הוספה');
  plus.type = 'submit';
  tip(plus, 'מוסיף לרשימה');
  tip(list, 'לחיצה מסמנת וי, איקס מוחק');
  form.append(input, plus);
  body.append(list, form);
  box.append(head, bar, body);

  if (foldable) {
    head.type = 'button';
    tip(head, 'פותח וסוגר את הרשימה');
    head.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg>');
    const fold = () => {
      body.hidden = folded.has(id);
      head.setAttribute('aria-expanded', !body.hidden);
    };
    head.addEventListener('click', () => {
      if (!folded.delete(id)) folded.add(id);
      fold();
    });
    fold();
  }

  const update = () => { count.textContent = fillBar(bar, partsOf(id)); };
  const row = (part) => {
    const li = make('li');
    const check = make('button', 'part');
    check.type = 'button';
    check.setAttribute('role', 'checkbox');
    check.setAttribute('aria-checked', part.done);
    check.innerHTML = '<i class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.500l4 4 8-9"/></svg></i>';
    check.append(make('span', '', part.text));
    check.addEventListener('click', () => {
      const done = check.getAttribute('aria-checked') !== 'true';
      if (!saveParts(id, partsOf(id).map((p) => (p.id === part.id ? { ...p, done } : p)))) return;
      check.setAttribute('aria-checked', done);
      if (done) markStudy();
      logMark(part.id, `${subject}: ${part.text}`, done);
      update();
    });
    const remove = make('button', 'part-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `מחיקה: ${part.text}`);
    remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
    remove.addEventListener('click', () => {
      const at = partsOf(id).findIndex((p) => p.id === part.id);
      const gone = partsOf(id)[at];
      if (!gone || !saveParts(id, partsOf(id).filter((p) => p.id !== part.id))) return;
      li.remove();
      update();
      toast('נמחק', () => {
        const parts = [...partsOf(id)];
        parts.splice(at, 0, gone);
        if (!saveParts(id, parts)) return;
        if (box.isConnected) draw();
        else refreshStudyViews();
      });
    });
    li.append(check, remove);
    return li;
  };
  const draw = () => { list.replaceChildren(...partsOf(id).map(row)); update(); };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return input.focus();
    const part = { id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, text, done: false };
    if (!saveParts(id, [...partsOf(id), part])) return;
    input.value = '';
    list.append(row(part));
    update();
    input.focus();
  });
  draw();
  return box;
}

function refreshStudyViews() {
  if (view === 'exams') renderExams();
  if (view === 'study') renderStudy();
  if (view === 'home') renderToday();
}

/* ---------- greeting ---------- */

function greeting(hour = new Date().getHours()) {
  const words = hour >= 5 && hour < 12 ? 'בוקר טוב' : hour >= 12 && hour < 17 ? 'צהריים טובים' : hour >= 17 && hour < 21 ? 'ערב טוב' : 'לילה טוב';
  return `${words} ליאור`;
}

function renderToday() {
  const [exam] = homeItems();
  $('greeting').textContent = greeting();
  $('next-exam').replaceChildren(...(exam
    ? [make('span', '', isExam(exam) ? 'המבחן הכי קרוב:' : 'העבודה הכי קרובה:'), subjectName('b', exam.subject), make('span', '', leftText(daysLeft(exam.date)))]
    : [make('span', '', 'אין מבחנים קרובים')]));
  renderBanners();
  renderWeekCard();
  renderDone();
  renderBackup();
  renderDay();
  renderHolidayRow();
  renderDaily();
  const parts = exam?.parts || [];
  const text = fillBar($('next-bar'), parts);
  $('next-done').textContent = parts.length ? text : '';
  renderStudyStreak();
  showTime();
}

// The day before an exam, and on the day itself.
function examBanner(exam) {
  const today = daysLeft(exam.date) === 0;
  const banner = paint(make('button', 'banner'), exam.subject);
  banner.type = 'button';
  const parts = exam.parts || [];
  const left = parts.filter((part) => !part.done).length;
  const more = today ? 'בהצלחה!' : !parts.length ? 'אפשר להוסיף בלוח מה ללמוד' : !left ? 'סיימת את כל הרשימה. כל הכבוד!' : left === 1 ? 'נשאר לך עוד חלק אחד ללמוד' : `נשארו לך עוד ${left} חלקים ללמוד`;
  banner.append(make('strong', '', `${today ? 'היום' : 'מחר'} ${exam.kind} ב${exam.subject}`), make('span', '', more));
  tip(banner, 'לחיצה פותחת את לוח המבחנים');
  banner.addEventListener('click', () => go('exams'));
  return banner;
}

/* ---------- timer ---------- */

const NO_TIMER = { exam: '', before: 0, since: 0, step: 0, counted: 0, saved: 0 }; // counted, saved: rounds and minutes that were already written down
let timer = { ...NO_TIMER, ...read(TIMER, {}) };
let ticking = 0;
let sound = null;
let awake = null;

const timerOn = () => timer.since > 0 || timer.before > 0;
const elapsed = () => timer.before + (timer.since ? Math.max(0, Date.now() - timer.since) : 0);
function phase(ms = elapsed()) {
  const inRound = ms % ROUND;
  const rest = inRound >= WORK;
  return { rest, left: (rest ? ROUND : WORK) - inRound, total: rest ? REST : WORK, round: Math.floor(ms / ROUND) + 1, step: Math.floor(ms / ROUND) * 2 + (rest ? 1 : 0) };
}
const learned = (ms) => Math.floor((Math.floor(ms / ROUND) * WORK + Math.min(ms % ROUND, WORK)) / 60e3);
const countdown = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};
const minutesText = (count) => (count === 0 ? 'פחות מדקה' : count === 1 ? 'דקה אחת' : `${count} דקות`);

function setTimer(values) {
  timer = { ...timer, ...values };
  write(TIMER, timer);
  clearInterval(ticking);
  if (timer.since) ticking = setInterval(tick, 500);
  keepAwake();
  showTime();
}
function startTimer() {
  allowSound();
  setTimer({ since: Date.now() });
  markStudy();
}
// Every 25 minutes that were finished are counted, also if the phone was closed when they ended.
function countRounds() {
  const ms = elapsed();
  const minutes = learned(ms);
  if (minutes > timer.saved) {
    // Every minute goes to the day it was in, also when the phone was closed and midnight passed.
    const started = (timer.since || Date.now()) - timer.before;
    const byDay = {};
    for (let m = timer.saved; m < minutes; m++) {
      const day = dayKey(new Date(started + Math.floor(m / 25) * ROUND + (m % 25) * 60e3));
      byDay[day] = (byDay[day] || 0) + 1;
    }
    Object.entries(byDay).forEach(([day, count]) => logDay((entry) => {
      entry.min += count;
      addSubject(entry.subjects, exams.find((e) => e.id === timer.exam)?.subject);
    }, day));
    timer.saved = minutes;
    write(TIMER, timer);
  }
  const done = Math.floor(ms / ROUND) + (ms % ROUND >= WORK ? 1 : 0);
  if (done <= timer.counted) return;
  const days = [];
  for (let n = timer.counted; n < done; n++) days.push(dayKey(new Date((timer.since || Date.now()) - timer.before + n * ROUND + WORK)));
  timer.counted = done;
  write(TIMER, timer);
  addRounds(days);
}
function pauseTimer() {
  countRounds();
  setTimer({ before: elapsed(), since: 0 });
}
function endTimer() {
  countRounds();
  const before = { ...timer };
  const minutes = learned(elapsed());
  setTimer({ before: 0, since: 0, step: 0, counted: 0, saved: 0 });
  toast(`למדת ${minutesText(minutes)}`, () => setTimer(before));
}

function tick() {
  const ms = elapsed();
  if (ms > FORGOTTEN) {
    setTimer({ before: 0, since: 0, step: 0, counted: 0, saved: 0 });
    toast('הטיימר נשאר דלוק הרבה זמן, אז עצרתי אותו.');
    return;
  }
  countRounds();
  if (focusOn() && VIDEO_SCREENS.includes(view)) leaveVideos();
  const { rest, step } = phase(ms);
  if (step !== timer.step && !document.hidden) {
    timer.step = step;
    write(TIMER, timer);
    ring(rest);
    toast(rest ? 'כל הכבוד! 5 דקות הפסקה.' : 'ההפסקה נגמרה, חוזרים ללמוד.');
  }
  showTime();
}

// While the 25 minutes run, the videos are locked. They open in the break, when the timer is paused and when it ends.
const VIDEO_SCREENS = ['hub-videos', 'videos', 'discover', 'saved', 'history', 'search'];
const focusOn = () => timer.since > 0 && elapsed() <= FORGOTTEN && !phase().rest;
const focusText = () => (focusOn() ? `נעול. נפתח בעוד ${countdown(phase().left)}` : '');
function showFocus() {
  const tile = $('tiles').querySelector('[data-screen=hub-videos]');
  if (!tile) return;
  tile.classList.toggle('locked', focusOn());
  tile.setAttribute('aria-disabled', focusOn());
  tile.querySelector('.tile-text').textContent = focusText();
}
function leaveVideos() {
  if (view === 'videos' && playlist) { stopFeed(); playlist = null; videos = []; slides = []; current = -1; }
  trail.length = 0;
  display('home', true);
  history.replaceState({ depth: 0 }, '');
  toast('חוזרים ללמוד. הסרטונים ייפתחו שוב בסוף 25 הדקות.');
}

function showTime() {
  const { rest, left, total, round } = phase();
  const on = timerOn();
  const running = timer.since > 0;
  $('study-open').textContent = !on ? 'טיימר לימוד' : `${!running ? 'בעצירה' : rest ? 'הפסקה' : 'לומדים'} ${countdown(left)}`;
  if (view === 'home') showFocus();
  if (view !== 'study') return;
  $('study').classList.toggle('resting', on && rest);
  $('study-time').textContent = countdown(left);
  $('study-phase').textContent = !on ? 'מוכן?' : !running ? 'בעצירה' : rest ? 'הפסקה' : 'לומדים';
  $('study-round').textContent = on ? `סיבוב ${round}` : '25 דקות לימוד, 5 הפסקה';
  $('study-ring').style.strokeDashoffset = on ? 100 * (1 - left / total) : 0;
  $('study-go').textContent = !on ? 'מתחיל ללמוד' : running ? 'עצירה רגע' : 'ממשיכים';
  $('study-end').hidden = !on;
}

function pickExam(id) {
  setTimer({ exam: id });
  if (view === 'study') renderStudy();
}

function renderStudy() {
  const list = upcoming();
  const exam = list.find((e) => e.id === timer.exam);
  const options = [...list.map((e) => [e.id, e.subject]), ['', 'משהו אחר']];
  $('study-exams').replaceChildren(...options.map(([id, name]) => {
    const button = make('button', '', name);
    button.type = 'button';
    if (id) paint(button, name);
    button.setAttribute('aria-pressed', id === (exam?.id || ''));
    button.addEventListener('click', () => pickExam(id));
    return button;
  }));
  const card = make('div', 'glass card tinted');
  if (exam) paint(card, exam.subject).append(subjectName('h3', exam.subject), make('p', '', leftText(daysLeft(exam.date))), checklist(exam));
  $('study-list').replaceChildren(...(exam ? [card] : []));
  renderChart();
  renderStudyStreak();
  showTime();
}

function openStudy(id) {
  if (id) setTimer({ exam: id });
  else if (!timerOn() && !upcoming().some((e) => e.id === timer.exam)) setTimer({ exam: homeItems()[0]?.id || '' });
  chartDay = -1;
  go('study');
}

// Two or three soft notes. iPhones allow sound only after a tap, so it is prepared when the timer starts.
function allowSound() {
  try {
    sound ||= new (window.AudioContext || window.webkitAudioContext)();
    if (sound.state !== 'running') sound.resume().catch(() => {});
  } catch { sound = null; }
}
function ring(rest) {
  if (sound?.state !== 'running') return;
  (rest ? [523, 659, 784] : [784, 523]).forEach((note, i) => {
    const start = sound.currentTime + i * 0.24;
    const tone = sound.createOscillator();
    const volume = sound.createGain();
    tone.frequency.value = note;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.3, start + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
    tone.connect(volume).connect(sound.destination);
    tone.start(start);
    tone.stop(start + 0.75);
  });
}

// The screen stays on while the timer runs and is being looked at.
let asking = false;
async function keepAwake() {
  const wanted = () => timer.since > 0 && view === 'study' && !document.hidden;
  if (!wanted()) {
    awake?.release().catch(() => {});
    awake = null;
    return;
  }
  if (asking || (awake && !awake.released) || !navigator.wakeLock) return;
  asking = true;
  try { awake = await navigator.wakeLock.request('screen'); } catch { awake = null; }
  asking = false;
  if (!wanted()) keepAwake();
}

$('study-go').addEventListener('click', () => (timer.since ? pauseTimer() : startTimer()));
$('study-end').addEventListener('click', endTimer);
$('study-open').addEventListener('click', () => openStudy());
$('next-exam').addEventListener('click', () => go('exams'));
document.addEventListener('pointerdown', () => { if (timer.since) allowSound(); }, { passive: true });
document.addEventListener('visibilitychange', () => {
  keepAwake();
  if (document.hidden) return;
  if (timer.since) tick();
  if (view === 'study') renderStudy();
});
setInterval(() => { if (view === 'home' && !document.hidden) $('greeting').textContent = greeting(); }, 60e3);
if (timer.since) ticking = setInterval(tick, 500);
