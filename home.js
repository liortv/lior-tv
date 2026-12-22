'use strict';

const VERSION = 19;

// The screens of buttons. The home screen has only a few, and each opens a screen with everything that belongs to it.
// Something new goes into one of the inner lists. It needs a line here and a <section class="screen"> with the same id in index.html.
const MENUS = {
  home: [
    { screen: 'hub-exams', title: 'מבחנים', tip: 'מה ללמוד, לוח, תרגול, כרטיסיות, סיכומים וציונים', text: nextExam, subject: () => homeItems()[0]?.subject, icon: '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M9 15l2 2 4-4"/>' },
    { screen: 'hub-study', title: 'לימודים', tip: 'מערכת, שיעורי בית, טיימר, סיכום שבועי וקלוד', text: homeworkText, subject: () => openWork()[0]?.subject, icon: '<path d="M12 7c-2-1.500-5-2-8-1.500v12c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500v-12c-3-.5-6 0-8 1.500zM12 7v12"/>' },
    { screen: 'hub-videos', title: 'סרטונים', tip: 'הפיד, גלה, מועדפים, היסטוריה וחיפוש', text: focusText, icon: '<path d="M8 5.5v13l10.5-6.5z"/>' },
  ],
  'hub-exams': [
    { act: openWhatNow, title: 'מה ללמוד עכשיו', tip: 'אומר לך במה להתחיל', text: whatNowText, subject: () => whatNow()?.item.subject, icon: '<path d="M9.500 18.500h5M10.500 21h3M12 3.500a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2v.1h5v-.1c0-.8.4-1.500 1-2A6 6 0 0 0 12 3.500z"/>' },
    { screen: 'exams', title: 'לוח מבחנים', tip: 'מבחנים, עבודות, ומה ללמוד לכל אחד', text: nextExam, subject: () => homeItems()[0]?.subject, icon: '<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4M9 15l2 2 4-4"/>' },
    { screen: 'quiz', title: 'מבחן תרגול', tip: 'שואל, נותן ציון וחוזר על טעויות', text: quizText, icon: '<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.800a2.500 2.500 0 1 1 3.600 2.200c-.8.400-1.100.900-1.100 1.700M12 16.500h.01"/>' },
    { screen: 'cards', title: 'כרטיסיות', tip: 'שאלה, תשובה, ומה לא ידעת חוזר', text: allCardsText, icon: '<rect x="4" y="8.500" width="13" height="11" rx="2.500"/><path d="M8 8.500V7a2.500 2.500 0 0 1 2.500-2.500h7A2.500 2.500 0 0 1 20 7v6a2.500 2.500 0 0 1-2.500 2.500H17"/>' },
    { screen: 'notebook', title: 'סיכומים', tip: 'מה למדת בשיעור, לפי מקצוע', text: allNotesText, icon: '<path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7zM7 4v16M4.500 8H7M4.500 12H7M4.500 16H7M11 9h4.500M11 13h4.500"/>' },
    { screen: 'grades', title: 'ציונים ויעדים', tip: 'ממוצעים וכמה חסר ליעד', text: gradesText, icon: '<path d="M5 19.500V13M12 19.500V5M19 19.500V9"/>' },
  ],
  'hub-study': [
    { screen: 'schedule', title: 'מערכת שעות', tip: 'השיעורים של כל יום', text: scheduleText, icon: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>' },
    { screen: 'homework', title: 'שיעורי בית', tip: 'מה להכין ועד מתי', text: homeworkText, subject: () => openWork()[0]?.subject, icon: '<path d="M5 5.500h9M5 10.500h6M5 15.500h5M13 16.500l2.500 2.500 5-6"/>' },
    { screen: 'study', act: () => openStudy(), title: 'טיימר לימוד', tip: '25 דקות לימוד, הפסקה וגרף', icon: '<circle cx="12" cy="13.500" r="7"/><path d="M12 9.500v4l2.500 1.500M10 3.500h4M12 3.500v3"/>' },
    { screen: 'week', act: () => { weekBack = false; go('week'); }, title: 'סיכום שבועי', tip: 'מה למדת ומה מחכה לך', text: weekTileText, icon: '<path d="M5 4.500h14v15H5zM8.500 9h7M8.500 12.500h7M8.500 16h4"/>' },
    { href: 'https://claude.ai/new', act: copyForClaude, title: 'תשאל את קלוד', tip: 'מעתיק את המצב שלך ופותח את קלוד. שם רק מדביקים.', icon: '<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-6L8 20v-3.500H5A1.500 1.500 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z"/><path d="M8.500 11h.01M12 11h.01M15.500 11h.01"/>' },
  ],
  'hub-videos': [
    { screen: 'videos', title: 'הפיד', tip: 'מתחיל להפעיל סרטונים', icon: '<path d="M8 5.5v13l10.5-6.5z"/>' },
    { screen: 'discover', title: 'גלה', tip: 'סרטונים חדשים להיום', text: discoverCount, icon: '<circle cx="12" cy="12" r="8.500"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>' },
    { screen: 'saved', title: 'מועדפים', tip: 'הסרטונים ששמרת', text: savedCount, icon: '<path d="M7 4.500h10a1 1 0 0 1 1 1V20l-6-4.300L6 20V5.500a1 1 0 0 1 1-1z"/>' },
    { screen: 'history', title: 'היסטוריה', tip: 'סרטונים שכבר היו לך', icon: '<path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4.500v4h4M12 8v4.500l3 1.800"/>' },
    { screen: 'search', title: 'חיפוש', tip: 'מוצא סרטונים לפי מילה', icon: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5 5"/>' },
  ],
  settings: [
    { screen: 'set-look', title: 'תצוגה', tip: 'צבע הרקע והכפתורים', icon: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M12 3.500a8.500 8.500 0 0 1 0 17" fill="currentColor"/>' },
    { screen: 'set-colors', title: 'צבעים למקצועות', tip: 'בוחרים צבע לכל מקצוע', icon: '<circle cx="8" cy="9" r="4"/><circle cx="16" cy="9" r="4"/><circle cx="12" cy="15.500" r="4"/>' },
    { screen: 'set-backup', title: 'גיבוי', tip: 'שומר הכול לקובץ או מחזיר ממנו', text: backupText, icon: '<path d="M12 4v10M8 10.500l4 4 4-4M5 18.500h14"/>' },
    { screen: 'set-visits', title: 'כניסות לאתר', tip: 'כמה פעמים נכנסו, ומאיפה', icon: '<path d="M3 12c2.500-4.500 5.500-6.500 9-6.500s6.500 2 9 6.500c-2.500 4.500-5.500 6.500-9 6.500S5.500 16.500 3 12z"/><circle cx="12" cy="12" r="2.800"/>' },
    { screen: 'set-alerts', title: 'התראה על תקלה', tip: 'מייל כשיש שגיאה באפליקציה', text: alertsText, icon: '<path d="M12 4L21 19.500H3zM12 10v4.500M12 17h.01"/>' },
    { act: openPass, title: 'סיסמה', tip: 'מחליף את סיסמת הכניסה', icon: '<rect x="5.500" y="10.500" width="13" height="9.500" rx="2.500"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>' },
    { screen: 'requests', title: 'בקשות', tip: 'רושמים מה לתקן או להוסיף', text: requestCount, icon: '<path d="M5 19l1-4L16.500 4.500a1.800 1.800 0 0 1 2.600 0l.4.400a1.800 1.800 0 0 1 0 2.600L9 18z"/><path d="M14.500 6.500l3 3M13 19.500h6"/>' },
  ],
};
const TITLES = { settings: 'הגדרות', holidays: 'חגים וחופשות', ...Object.fromEntries(Object.values(MENUS).flat().filter((tile) => tile.screen).map((tile) => [tile.screen, tile.title])) };

function nextExam() {
  const [exam] = homeItems();
  return exam ? `${isExam(exam) ? '' : 'עבודה ב'}${exam.subject}: ${leftText(daysLeft(exam.date))}` : 'אין מבחנים קרובים';
}
function savedCount() {
  const count = loadSaved().length;
  return count === 0 ? 'עוד אין' : count === 1 ? 'סרטון אחד' : `${count} סרטונים`;
}

function renderMenu(screen) {
  const menu = $(screen).querySelector('.menu');
  const tiles = MENUS[screen];
  if (!menu.children.length) {
    menu.append(...tiles.map((tile) => {
      const button = make(tile.href ? 'a' : 'button', `glass tile${screen === 'home' ? ' wide' : ''}`);
      if (tile.href) Object.assign(button, { href: tile.href, target: '_blank', rel: 'noopener', draggable: false });
      else button.type = 'button';
      if (tile.screen) button.dataset.screen = tile.screen;
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${tile.icon}</svg>`;
      const words = make('span', 'tile-words');
      words.append(make('strong', '', tile.title), make('span', 'tile-text'), make('small', 'tile-tip', tile.tip));
      button.append(words);
      button.addEventListener('click', () => {
        if (tile.act) return tile.act();
        if (tile.screen === 'videos') playlist = null;
        go(tile.screen);
      });
      return button;
    }));
  }
  tiles.forEach((tile, i) => {
    const text = menu.children[i].querySelector('.tile-text');
    const subject = tile.subject?.();
    text.textContent = tile.text?.() || '';
    text.classList.toggle('dot', Boolean(subject));
    if (subject) paint(text, subject);
  });
}

function renderHome() {
  visit();
  renderStreak();
  renderToday();
  celebrate();
  renderMenu('home');
  showFocus();
  $('version').textContent = `גרסה ${VERSION}${guard.crashes ? ` · נסגרה באמצע: ${guard.crashes}` : ''}`;
}

/* ---------- moving between screens ---------- */

const trail = []; // the screens to go back through

function go(screen) {
  if (screen === view) return;
  if (focusOn() && VIDEO_SCREENS.includes(screen)) return toast(`הסרטונים נעולים בזמן הלימוד. נפתחים בעוד ${countdown(phase().left)}.`);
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
  $('title').textContent = TITLES[screen] || '';
  $('back-text').textContent = trail.length > 1 ? 'חזרה' : 'בית';
  if (screen === 'home') renderHome();
  else if (MENUS[screen]) renderMenu(screen);
  if (screen === 'quiz') renderQuiz();
  if (screen === 'week') renderWeek();
  if (screen === 'set-look') renderSettings();
  if (screen === 'set-colors') renderColors();
  if (screen === 'set-backup') renderBackup();
  if (screen === 'set-visits') renderVisits();
  if (screen === 'set-alerts') renderAlerts();
  if (screen === 'holidays') renderHolidays();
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
  if (screen === 'study') renderStudy();
  keepAwake();
  if (before !== screen) glide(before, screen, back);
  if (before === 'videos' && screen !== 'videos') { stopFeed(); watchMemory(false); }
  if (screen === 'videos' && before !== 'videos') startFeed();
  watcher.mark();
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
  const tile = $(back ? to : from).querySelector(`[data-screen="${back ? from : to}"]`)?.getBoundingClientRect();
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
