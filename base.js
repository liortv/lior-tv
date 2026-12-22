'use strict';

// What all the other files use: finding an element, saving on the phone, the size of the screen and short messages.
const $ = (id) => document.getElementById(id);
let view = 'home'; // the screen being shown

/* ---------- saved on the phone ---------- */

const NO_ROOM = 'הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.';
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

// Draws one part of a screen. If it fails, the other parts are still there.
function safely(draw) {
  try { draw(); return true; } catch (error) { reportCaught(error); return false; }
}

/* ---------- what is typed ---------- */

// The date boxes accept any year, also 0026 or 20266.
function dateProblem(date) {
  if (!date) return 'צריך לבחור תאריך.';
  return Math.abs(Number(date.split('-')[0]) - new Date().getFullYear()) <= 10 ? '' : 'התאריך לא נראה נכון. בדוק את השנה.';
}
// A name needs at least one letter, number or emoji. Only spaces, quotes or invisible marks are not a name.
const hasName = (text) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(text);
// Every box has a longest text. The phone cuts the rest without a word, so the app says it.
document.addEventListener('paste', (event) => {
  const box = event.target;
  if (!(box.maxLength > 0)) return;
  const coming = (event.clipboardData?.getData('text') || '').length;
  if (box.value.length - (box.selectionEnd - box.selectionStart) + coming <= box.maxLength) return;
  const text = `הטקסט ארוך מדי. נכנסו רק ${box.maxLength} התווים הראשונים.`;
  const place = box.form?.querySelector('.form-msg');
  if (place) setTimeout(() => { place.textContent = text; }, 0);
  else toast(text);
});

/* ---------- the whole screen ---------- */

// Opened from its icon, the iPhone sometimes reports a page shorter than the screen and leaves bars.
// The safe area at the top tells that the app really reaches the edges, and then the full height is used.
function fitScreen() {
  const probe = parseFloat(getComputedStyle($('safe')).paddingTop) || 0;
  const portrait = innerHeight > innerWidth;
  const full = navigator.standalone && portrait && probe > 0 ? Math.max(screen.height, innerHeight) : innerHeight;
  document.documentElement.style.setProperty('--app', `${full}px`);
  document.documentElement.style.setProperty('--gap', `${full - innerHeight}px`);
}
window.addEventListener('resize', fitScreen);
window.addEventListener('pageshow', fitScreen);
// The keyboard can leave the page shifted, and then taps land beside the buttons.
function straighten() { setTimeout(() => { scrollTo(0, 0); document.body.scrollTop = 0; }, 60); }
document.addEventListener('focusout', straighten);

/* ---------- short messages ---------- */

let toastTimer = 0;
function toast(text, undo) {
  const box = $('toast');
  box.textContent = text;
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'ביטול';
    button.dataset.tip = 'מחזיר למה שהיה';
    button.addEventListener('click', () => { box.classList.remove('show'); undo(); });
    box.append(button);
  }
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), undo ? 6000 : 2600);
}
