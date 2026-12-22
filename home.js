'use strict';

const VERSION = 16;

// The buttons on the home screen. To add one, add a line here and a <section class="screen"> with the same id in index.html.
const TILES = [
  { screen: 'videos', title: 'סרטונים', text: () => 'הפיד שלך', wide: true, icon: '<path d="M8 5.5v13l10.5-6.5z"/>' },
  { screen: 'discover', title: 'גלה', text: discoverCount, icon: '<circle cx="12" cy="12" r="8.500"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>' },
  { screen: 'history', title: 'היסטוריה', text: () => 'מה שכבר היה', icon: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4.500v4h4M12 8v4.500l3 1.800"/>' },
  { screen: 'exams', title: 'לוח מבחנים', text: nextExam, subject: () => upcoming()[0]?.subject, icon: '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M9 15l2 2 4-4"/>' },
  { screen: 'homework', title: 'שיעורי בית', text: homeworkText, subject: () => openWork()[0]?.subject, icon: '<path d="M5 5.500h9M5 10.500h6M5 15.500h5M13 16.500l2.500 2.500 5-6"/>' },
  { screen: 'schedule', title: 'מערכת שעות', text: scheduleText, icon: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>' },
  { screen: 'notebook', title: 'מחברת', text: allNotesText, icon: '<path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7zM7 4v16M4.500 8H7M4.500 12H7M4.500 16H7M11 9h4.500M11 13h4.500"/>' },
  { screen: 'grades', title: 'ציונים', text: gradesText, icon: '<path d="M5 19.500V13M12 19.500V5M19 19.500V9"/>' },
  { screen: 'cards', title: 'כרטיסיות', text: allCardsText, icon: '<rect x="4" y="8.500" width="13" height="11" rx="2.500"/><path d="M8 8.500V7a2.500 2.500 0 0 1 2.500-2.500h7A2.500 2.500 0 0 1 20 7v6a2.500 2.500 0 0 1-2.500 2.500H17"/>' },
  { href: 'https://claude.ai/new', act: copyForClaude, title: 'תשאל את קלוד', text: () => 'מעתיק הכול ופותח', icon: '<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-6L8 20v-3.500H5A1.500 1.500 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z"/><path d="M8.500 11h.01M12 11h.01M15.500 11h.01"/>' },
  { screen: 'saved', title: 'מועדפים', text: savedCount, icon: '<path d="M7 4.500h10a1 1 0 0 1 1 1V20l-6-4.300L6 20V5.500a1 1 0 0 1 1-1z"/>' },
  { screen: 'search', title: 'חיפוש', text: () => 'סרטונים לפי מילה', icon: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>' },
  { screen: 'requests', title: 'בקשות', text: requestCount, icon: '<path d="M5 19l1-4L16.500 4.500a1.800 1.800 0 0 1 2.600 0l.4.400a1.800 1.800 0 0 1 0 2.600L9 18z"/><path d="M14.500 6.500l3 3M13 19.500h6"/>' },
];
const OTHER_TITLES = { settings: 'הגדרות', study: 'טיימר לימוד' }; // screens that open from another button

function nextExam() {
  const [exam] = upcoming();
  return exam ? `${exam.subject}: ${leftText(daysLeft(exam.date))}` : 'אין מבחנים קרובים';
}
function savedCount() {
  const count = loadSaved().length;
  return count === 0 ? 'עוד אין' : count === 1 ? 'סרטון אחד' : `${count} סרטונים`;
}

function renderHome() {
  visit();
  renderStreak();
  renderToday();
  celebrate();
  if (!$('tiles').children.length) {
    $('tiles').append(...TILES.map((tile) => {
      const button = make(tile.href ? 'a' : 'button', `glass tile${tile.wide ? ' wide' : ''}`);
      if (tile.href) Object.assign(button, { href: tile.href, target: '_blank', rel: 'noopener', draggable: false });
      else { button.type = 'button'; button.dataset.screen = tile.screen; }
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${tile.icon}</svg>`;
      const words = make('span', 'tile-words');
      words.append(make('strong', '', tile.title), make('span', ''));
      button.append(words);
      button.addEventListener('click', () => {
        if (tile.act) return tile.act();
        if (tile.screen === 'videos') playlist = null;
        go(tile.screen);
      });
      return button;
    }));
  }
  TILES.forEach((tile, i) => {
    const text = $('tiles').children[i].querySelector('span span');
    const subject = tile.subject?.();
    text.textContent = tile.text();
    text.classList.toggle('dot', Boolean(subject));
    if (subject) paint(text, subject);
  });
  $('version').textContent = `גרסה ${VERSION}${guard.crashes ? ` · נסגרה באמצע: ${guard.crashes}` : ''}`;
}

/* ---------- moving between screens ---------- */

const trail = []; // the screens to go back through

function go(screen) {
  if (screen === view) return;
  if (screen === 'videos') unlockSound(); // this tap may also allow sound
  trail.push(view);
  history.pushState({ depth: trail.length }, '');
  display(screen);
}
function goBack() {
  if (view === 'videos' && playlist) { stopFeed(); playlist = null; videos = []; slides = []; current = -1; }
  display(trail.pop() || 'home', true);
}

function display(screen, back = false) {
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.close());
  document.activeElement?.blur();
  const before = view;
  view = screen;
  document.body.dataset.screen = screen;
  document.querySelectorAll('.screen').forEach((section) => section.classList.toggle('open', section.id === screen));
  $('title').textContent = TILES.find((tile) => tile.screen === screen)?.title || OTHER_TITLES[screen] || '';
  $('back-text').textContent = trail.length > 1 ? 'חזרה' : 'בית';
  if (screen === 'home') renderHome();
  if (screen === 'exams') renderExams();
  if (screen === 'homework') renderHomework();
  if (screen === 'grades') renderGrades();
  if (screen === 'schedule') { openSchedule(); renderSchedule(); }
  if (screen === 'notebook') renderNotebook();
  if (screen === 'cards') renderCards();
  if (screen === 'saved') renderSaved();
  if (screen === 'search') renderSearch();
  if (screen === 'requests') renderRequests();
  if (screen === 'history') { historyShown = 60; renderHistory(); }
  if (screen === 'discover') renderDiscover();
  if (screen === 'settings') { renderSettings(); renderBackup(); }
  if (screen === 'study') renderStudy();
  keepAwake();
  if (before !== screen) glide(before, screen, back);
  if (before === 'videos' && screen !== 'videos') { stopFeed(); watchMemory(false); }
  if (screen === 'videos' && before !== 'videos') startFeed();
}

// The screen changes at once, without waiting for the browser's history: a player inside the feed
// can add its own steps there, and then going back through it seems to do nothing.
$('back').addEventListener('click', () => { goBack(); history.back(); });
// The iPhone's swipe from the edge arrives here.
window.addEventListener('popstate', (event) => {
  if ((event.state?.depth || 0) < trail.length) goBack();
});

/* ---------- glass movement ---------- */

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let endGlide = () => {};

// The new screen grows out of the button that opened it like a glass bubble, and shrinks back into it.
function glide(from, to, back) {
  endGlide();
  if (calm.matches || !document.body.animate) return;
  const inner = $(back ? from : to);  // the one that grows or shrinks
  const outer = $(back ? to : from);  // the one behind it
  const old = $(from);
  old.classList.add('leaving');
  inner.classList.add('inner');

  const w = innerWidth;
  const h = inner.offsetHeight;
  const tile = $('home').querySelector(`[data-screen="${back ? from : to}"]`)?.getBoundingClientRect();
  const box = tile?.width ? tile : { left: w * 0.3, right: w * 0.7, top: h * 0.35, bottom: h * 0.65 };
  const small = `inset(${box.top}px ${w - box.right}px ${h - box.bottom}px ${box.left}px round 28px)`;
  const full = 'inset(0px 0px 0px 0px round 0px)';
  const timing = { duration: back ? 340 : 440, easing: 'cubic-bezier(.25, 1, .35, 1)' };
  const order = (frames) => (back ? [...frames].reverse() : frames);

  const lens = make('i', 'lens');
  document.body.append(lens);
  const moving = [
    inner.animate(order([{ clipPath: small, opacity: 0.3 }, { opacity: 1, offset: 0.45 }, { clipPath: full, opacity: 1 }]), timing),
    outer.animate(order([{ transform: 'none', opacity: 1 }, { opacity: 0, offset: 0.4 }, { transform: 'scale(.9)', opacity: 0 }]), timing),
    lens.animate(order([{ clipPath: small, opacity: 1 }, { clipPath: full, opacity: 0 }]), timing),
  ];
  document.querySelector('header').animate([{ opacity: 0 }, { opacity: 1 }], timing);
  endGlide = () => {
    endGlide = () => {};
    moving.forEach((animation) => animation.cancel());
    old.classList.remove('leaving');
    inner.classList.remove('inner');
    lens.remove();
    if (to === 'videos' && view === 'videos') lightTab();
  };
  const end = endGlide;
  setTimeout(() => { if (endGlide === end) end(); }, timing.duration);
}

// Pressing any button: it sinks a little and springs back, and a bubble of light spreads from the finger.
// The bubble lives in a layer of its own that takes no room, so it can never stretch the button.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest?.('button, a.tile, fieldset label');
  if (!button || button.disabled || calm.matches) return;
  const target = button.matches('label') ? button.querySelector('span') : button.querySelector('.circle') || button;
  const box = target.getBoundingClientRect();
  const bubble = make('i', 'bubble');
  const size = Math.max(box.width, box.height) * 2.2;
  bubble.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
  const layer = make('i', 'press');
  layer.append(bubble);
  target.append(layer);
  target.animate([{ scale: 1 }, { scale: 0.94, offset: 0.25 }, { scale: 1, offset: 0.6 }, { scale: 0.985, offset: 0.8 }, { scale: 1 }], { duration: 480, easing: 'ease-out' });
  setTimeout(() => layer.remove(), 650);
}, { passive: true });

/* ---------- start ---------- */

// The number of days left changes overnight, while the app may still be open.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  visit();
  fitScreen();
  if (view === 'home') renderHome();
  if (view === 'exams') renderExams();
  if (view === 'homework') renderHomework();
  if (view === 'discover') renderDiscover();
});
$('gear').addEventListener('click', () => go('settings'));

// Without a touch listener, iPhones don't show the press animation.
document.addEventListener('touchstart', () => {}, { passive: true });

history.replaceState({ depth: 0 }, '');
fitScreen();
display('home');
