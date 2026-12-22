'use strict';

// The buttons on the home screen. To add one, add a line here and a <section class="screen"> with the same id in index.html.
const TILES = [
  { screen: 'videos', title: 'סרטונים', text: () => 'הפיד שלך', wide: true, icon: '<path d="M8 5.5v13l10.5-6.5z"/>' },
  { screen: 'exams', title: 'לוח מבחנים', text: nextExam, icon: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15l2 2 4-4"/>' },
  { screen: 'discover', title: 'גלה', text: () => 'בקרוב', icon: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>' },
];

function nextExam() {
  const [exam] = upcoming();
  return exam ? `${exam.subject}: ${leftText(daysLeft(exam.date))}` : 'אין מבחנים קרובים';
}

function renderHome() {
  $('tiles').replaceChildren(...TILES.map((tile) => {
    const button = make('button', `glass tile${tile.wide ? ' wide' : ''}`);
    button.type = 'button';
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${tile.icon}</svg>`;
    const words = make('span', 'tile-words');
    words.append(make('strong', '', tile.title), make('span', '', tile.text()));
    button.append(words);
    button.addEventListener('click', () => go(tile.screen));
    return button;
  }));
}

function go(screen) {
  history.pushState({ screen }, '');
  if (screen === 'videos') unlockSound(); // this tap may also allow sound
  display(screen);
}

function display(screen) {
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  if (view === 'videos' && screen !== 'videos') stopFeed();
  const changed = view !== screen;
  view = screen;
  document.body.dataset.screen = screen;
  $('title').textContent = TILES.find((tile) => tile.screen === screen)?.title || '';
  if (screen === 'home') renderHome();
  if (screen === 'exams') renderExams();
  if (screen === 'videos' && changed) startFeed();
}

// Going through the browser's history also makes the iPhone's swipe-back gesture work.
$('back').addEventListener('click', () => history.back());
window.addEventListener('popstate', (event) => display(event.state?.screen || 'home'));

// The number of days left changes overnight, while the app may still be open.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (view === 'home') renderHome();
  if (view === 'exams') renderExams();
});

// Without a touch listener, iPhones don't show the press animation.
document.addEventListener('touchstart', () => {}, { passive: true });

history.replaceState(null, '');
display('home');
