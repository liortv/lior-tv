'use strict';

// Saving everything to a file and loading it back, and the text for asking Claude.
const BACKUP = 'liortv.backup'; // { at: the last backup, later: don't remind before }
const WEEK_MS = 7 * 864e5;
// Belongs to this phone only: the password, the running timer and technical notes.
const NOT_SAVED = [PASS, PASS_OK, BACKUP, TIMER, MINE, VISITS, UNSENT, ALIVE, REPORTED];

/* ---------- backup ---------- */

const ownKeys = () => Object.keys(localStorage).filter((key) => key.startsWith('liortv.') && !NOT_SAVED.includes(key));

async function backupFile() {
  const data = Object.fromEntries(ownKeys().map((key) => [key, localStorage.getItem(key)]));
  const { parts, missing } = await photosForBackup();
  if (missing) toast(`בגיבוי חסרות ${missing} תמונות שלא נמצאו בטלפון.`);
  const text = JSON.stringify({ app: 'Lior TV', version: VERSION, at: Date.now(), data });
  return new File([text.slice(0, -1), ',"photos":{', ...parts, '}}'], `lior-tv-${dayKey()}.json`, { type: 'application/json' });
}

let readyFile = null; // { file, at }: a file that was prepared, but the phone asked for another tap
let backingUp = false;
async function backup() {
  if (backingUp) return;
  backingUp = true;
  try { await makeBackup(); } catch { toast('הגיבוי לא הצליח. נסה שוב.'); }
  backingUp = false;
}
async function makeBackup() {
  const file = readyFile && Date.now() - readyFile.at < 60e3 ? readyFile.file : await backupFile();
  readyFile = null;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (error) {
      // Preparing many pictures takes time, and then the iPhone wants a new tap before it opens the saving window.
      if (error.name === 'NotAllowedError') {
        readyFile = { file, at: Date.now() };
        toast('הקובץ מוכן. לחץ שוב על גיבוי.');
      } else if (error.name !== 'AbortError') toast('הגיבוי לא הצליח. נסה שוב.');
      return; // closed without saving: the reminder stays
    }
  } else {
    const link = make('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60e3);
  }
  write(BACKUP, { at: Date.now(), later: 0 });
  toast('הגיבוי מוכן');
  renderBackup();
}

const lastBackup = () => read(BACKUP, {}).at || 0;
function backupText() {
  const at = lastBackup();
  if (!at) return 'עוד לא עשית גיבוי';
  const days = -daysLeft(dayKey(new Date(at)));
  return `גיבוי אחרון: ${days <= 0 ? 'היום' : days === 1 ? 'אתמול' : `לפני ${daysText(days)}`}`;
}
function backupDue() {
  const { at = 0, later = 0 } = read(BACKUP, {});
  return Date.now() - at >= WEEK_MS && Date.now() >= later && (exams.length > 0 || loadDays().length > 1);
}
function renderBackup() {
  $('backup-last').textContent = backupText();
  $('remind').hidden = !backupDue();
  $('remind-text').textContent = lastBackup() ? 'עבר שבוע מהגיבוי האחרון.' : 'עוד לא עשית גיבוי.';
}

/* ---------- restore ---------- */

let restoring = null;

function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  if (file?.app !== 'Lior TV' || typeof file.data !== 'object' || !file.data) return null;
  // Only a color, a text or a number may come from a file. What is wrong inside is repaired by mend.js when the app opens again.
  const data = Object.entries(file.data).filter(([key, value]) => {
    if (!key.startsWith('liortv.') || NOT_SAVED.includes(key) || typeof value !== 'string') return false;
    try { JSON.parse(value); return true; } catch { return false; }
  });
  const picture = (text) => typeof text === 'string' && text.startsWith('data:image/jpeg;base64,');
  const photos = Object.entries(file.photos || {}).filter(([, pair]) => Array.isArray(pair) && pair.length === 2 && pair.every(picture));
  return data.length ? { at: Number(file.at) || 0, data, photos } : null;
}

function replaceAll(data) {
  const before = ownKeys().map((key) => [key, localStorage.getItem(key)]);
  const put = (list) => {
    ownKeys().forEach((key) => localStorage.removeItem(key));
    list.forEach(([key, value]) => localStorage.setItem(key, value));
  };
  try { put(data); return true; } catch {
    put(before); // no room: everything goes back to how it was
    return false;
  }
}

$('restore-file').addEventListener('change', async () => {
  const [file] = $('restore-file').files;
  if (!file) return;
  let found = null;
  try { found = readBackup(await file.text()); } catch { /* reported below */ }
  $('restore-file').value = '';
  if (!found) return toast('זה לא קובץ גיבוי של Lior TV.');
  restoring = found;
  const size = (key) => { const list = JSON.parse(found.data.find(([name]) => name === key)?.[1] || '[]'); return Array.isArray(list) ? list : []; };
  const boards = size(EXAMS);
  const cards = boards.reduce((sum, exam) => sum + (exam?.cards?.length || 0), 0);
  $('restore-text').textContent = `${found.at ? `הגיבוי נעשה ב-${dayText(found.at)}. ` : ''}יש בו: מבחנים ${boards.length}, ציונים ${size(GRADES).length}, שיעורי בית ${size(HOMEWORK).length}, כרטיסיות ${cards}, סיכומים ${size(NOTES).length}, מושגים ${size(TERMS).length}, תמונות ${found.photos.length}.`;
  $('restore-sheet').showModal();
});
$('restore-go').addEventListener('click', async () => {
  if (!restoring) return;
  const { data, photos } = restoring;
  restoring = null; // a second tap does nothing
  const failed = () => { $('restore-sheet').close(); toast('השחזור לא הצליח: הקובץ פגום או שאין מקום בטלפון. המידע שלך לא השתנה.'); };
  // The pictures first: until the list itself is replaced, nothing that is seen in the app has changed.
  try { await restorePhotos(photos); } catch { return failed(); }
  if (!data.some(([key]) => key === PHOTOS)) data.push([PHOTOS, '[]']); // a backup from before the pictures
  if (!replaceAll(data)) return failed();
  Storage.prototype.setItem = () => {}; // nothing old may be written over it while the page closes
  location.reload();
});
$('restore-close').addEventListener('click', () => $('restore-sheet').close());
$('restore-sheet').addEventListener('click', (event) => { if (event.target === $('restore-sheet')) $('restore-sheet').close(); });

$('backup-go').addEventListener('click', backup);
$('remind-go').addEventListener('click', backup);
$('remind-later').addEventListener('click', () => {
  write(BACKUP, { ...read(BACKUP, {}), later: Date.now() + 864e5 });
  renderBackup();
  toast('אזכיר לך מחר');
});
navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear the data by itself

/* ---------- asking Claude ---------- */

function studyText() {
  const lines = [`זה המצב שלי בלימודים, נכון ל-${dayText(Date.now())}:`];
  const title = (text) => lines.push('', text);

  title('מבחנים והגשות:');
  const open = exams.filter((exam) => !exam.done).sort(byDate);
  if (!open.length) lines.push('אין');
  open.forEach((exam) => {
    lines.push(`- ${exam.subject} (${exam.kind}), ${dateText(exam.date)}, ${leftText(daysLeft(exam.date))}${exam.note ? `. הערה: ${exam.note}` : ''}`);
    (exam.parts || []).forEach((part) => lines.push(`   ${part.done ? '[סיימתי]' : '[עוד לא]'} ${part.text}`));
  });
  const done = exams.filter((exam) => exam.done).sort(byDate);
  if (done.length) lines.push(`כבר עשיתי: ${done.map((exam) => `${exam.subject} (${exam.kind})`).join(', ')}`);

  title('ציונים:');
  const subjects = gradeSubjects();
  if (!subjects.length) lines.push('עוד אין');
  subjects.forEach((subject) => lines.push(`- ${subject.name}: ממוצע ${scoreText(subject.average)}${goalOf(subject.name) === undefined ? '' : `, יעד ${goalOf(subject.name)}`} (${subject.list.map((grade) => `${scoreText(grade.score)} ב-${dayText(toDate(grade.date))}`).join(', ')})`));
  if (subjects.length) lines.push(`ממוצע כללי: ${scoreText(totalAverage(subjects))}`);

  const last = loadList(QUIZZES).slice(-5);
  if (last.length) {
    title('מבחני תרגול אחרונים:');
    last.forEach((quiz) => lines.push(`- ${quiz.subject}: ${quiz.score} (${dayText(toDate(quiz.day))})`));
  }

  title('שיעורי בית:');
  const works = openWork();
  if (!works.length) lines.push('אין שיעורים פתוחים');
  works.forEach((work) => lines.push(`- ${work.subject}: ${work.text}, עד ${dateText(work.date)} (${dueText(daysLeft(work.date))})`));

  lines.push('', 'השאלה שלי: ');
  return lines.join('\n');
}
// The link itself opens Claude. Nothing is sent: the text is only copied.
function copyForClaude() {
  copyText(studyText()).then((copied) => toast(copied ? 'הועתק. עכשיו תדביק בקלוד.' : 'ההעתקה לא הצליחה. נסה שוב.'));
}
