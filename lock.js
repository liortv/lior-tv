'use strict';

// The password screen. The password itself is never saved or sent, only a scrambled mark of it on this phone.
// This is a curtain, not a safe: the app's files are public, and every phone chooses its own password.
const PASS = 'liortv.pass';     // { salt, hash }
const PASS_OK = 'liortv.passok'; // true after it was typed once on this phone (theme.js reads it too)
const SHORTEST = 4;

const locked = () => document.documentElement.classList.contains('locked');
const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function scramble(text, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(text), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 200000 }, key, 256));
}
async function savePass(text) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  return write(PASS, { salt, hash: await scramble(text, salt) }) && write(PASS_OK, true);
}
// A saved mark that is broken can never match, so it counts as no password at all.
function savedPass() {
  const saved = read(PASS, null);
  return typeof saved?.salt === 'string' && typeof saved.hash === 'string' ? saved : null;
}
async function rightPass(text) {
  const saved = savedPass();
  return Boolean(saved) && (await scramble(text, saved.salt)) === saved.hash;
}
function newPassProblem(first, second) {
  if (first.length < SHORTEST) return `הסיסמה צריכה להיות באורך ${SHORTEST} תווים לפחות.`;
  return first === second ? '' : 'שתי הסיסמאות לא זהות. נסה שוב.';
}

function unlock() {
  document.documentElement.classList.remove('locked');
  document.querySelector('main').inert = false;
  $('lock').hidden = true;
  $('lock-form').reset();
  document.activeElement?.blur();
  celebrate();
}
function showLock() {
  const fresh = !savedPass();
  document.querySelector('main').inert = true;
  $('lock').hidden = false;
  $('lock-title').textContent = fresh ? 'בחר סיסמה' : 'מה הסיסמה?';
  $('lock-text').textContent = fresh ? 'תקליד אותה רק פעם אחת. אחר כך הטלפון זוכר.' : 'אחרי שתקליד אותה, הטלפון יזכור.';
  $('lock-again').hidden = !fresh;
  $('lock-pass').autocomplete = fresh ? 'new-password' : 'current-password';
}

// Runs one form at a time, so a double tap can't save twice.
function onSubmit(form, message, action) {
  let busy = false;
  $(form).addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    $(message).textContent = '';
    try { $(message).textContent = (await action()) || ''; } catch { $(message).textContent = 'משהו השתבש. נסה שוב.'; }
    busy = false;
  });
}

onSubmit('lock-form', 'lock-msg', async () => {
  const text = $('lock-pass').value;
  if (savedPass()) {
    if (!(await rightPass(text))) return 'הסיסמה לא נכונה.';
    write(PASS_OK, true);
  } else {
    const problem = newPassProblem(text, $('lock-pass2').value);
    if (problem) return problem;
    if (!(await savePass(text))) toast('הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.');
  }
  unlock();
});

onSubmit('pass-form', 'pass-msg', async () => {
  if (!(await rightPass($('pass-old').value))) return 'הסיסמה הנוכחית לא נכונה.';
  const problem = newPassProblem($('pass-new').value, $('pass-new2').value);
  if (problem) return problem;
  if (!(await savePass($('pass-new').value))) return 'השמירה לא הצליחה.';
  $('pass-sheet').close();
  toast('הסיסמה הוחלפה');
});
function openPass() {
  $('pass-form').reset();
  $('pass-msg').textContent = '';
  $('pass-sheet').showModal();
}
$('pass-close').addEventListener('click', () => $('pass-sheet').close());
$('pass-sheet').addEventListener('click', (event) => { if (event.target === $('pass-sheet')) $('pass-sheet').close(); });

if (locked()) showLock();
