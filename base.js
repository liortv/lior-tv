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
