'use strict';

const $ = (id) => document.getElementById(id);
const feed = $('feed');

let videos = [];      // the videos of the open tab, as parseLink returns them
let slides = [];      // one entry per video: { video, el, frame, ready, state, muted }
let track = null;      // holds the slides that are near the current one
let current = -1;
let soundOn = true;
let unlocked = false;  // browsers allow sound only after the first touch
let unlockedAt = 0;
let preloadTimer = 0;
let userPaused = false;
let soundTimer = 0;
let view = 'home';     // the screen being shown

/* ---------- the whole screen ---------- */

// Opened from its icon, the iPhone sometimes reports a page shorter than the screen and leaves bars.
// The safe area at the top tells that the app really reaches the edges, and then the full height is used.
function fitScreen() {
  const probe = parseFloat(getComputedStyle($('safe')).paddingTop) || 0;
  const portrait = innerHeight > innerWidth;
  const full = navigator.standalone && portrait && probe > 0 ? Math.max(screen.height, innerHeight) : innerHeight;
  document.documentElement.style.setProperty('--app', `${full}px`);
  document.documentElement.style.setProperty('--gap', `${full - innerHeight}px`);
  measure();
}
// The keyboard can leave the page shifted, and then taps land beside the buttons.
function straighten() { setTimeout(() => { scrollTo(0, 0); document.body.scrollTop = 0; }, 60); }
document.addEventListener('focusout', straighten);

/* ---------- protection from running out of memory ---------- */

// Each player is a whole web page. When there are too many the iPhone closes the app without a word.
// This leaves a mark while videos are open. If the mark is still here at the next start, the app was closed
// in the middle, so from then on nothing is loaded in advance.
const GUARD = 'liortv.guard';
let guard = { open: false, crashes: 0, since: 0 };
try { guard = { ...guard, ...JSON.parse(localStorage.getItem(GUARD)) }; } catch { /* first time */ }
let leftAt = 0; // when the feed was last closed or hidden
function watchMemory(open) {
  if (guard.open === open) return;
  if (!open) leftAt = Date.now();
  guard.open = open;
  try { localStorage.setItem(GUARD, JSON.stringify(guard)); } catch { /* not important */ }
}
if (guard.open) {
  Object.assign(guard, { crashes: guard.crashes + 1, since: Date.now() });
  watchMemory(false);
}
const AHEAD = Date.now() - guard.since < 3 * 864e5 ? 0 : 1; // how many videos to load in advance

/* ---------- feed ---------- */

function notice(title, text) {
  const box = document.createElement('div');
  box.className = 'notice';
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  box.append(h, p);
  return box;
}

function build(startKey) {
  current = -1;
  track = document.createElement('div');
  track.className = 'track';
  track.style.height = `calc(var(--h) * ${videos.length})`;
  const space = document.createElement('div');
  space.className = 'space';
  // These markers are what the scroll snaps to.
  const stops = videos.map((_, i) => {
    const stop = document.createElement('div');
    stop.className = 'stop';
    stop.style.top = `calc(var(--h) * ${i})`;
    return stop;
  });
  track.append(space, ...stops);
  slides = videos.map(makeSlide);
  feed.replaceChildren(track);
  const start = Math.max(0, videos.findIndex((v) => v.key === startKey));
  if (slides.length && view === 'videos') {
    feed.scrollTop = start * feed.clientHeight;
    show(start);
    settle();
  }
}

function makeSlide(video, i) {
  const el = document.createElement('section');
  el.className = 'slide';
  el.style.zIndex = videos.length - i;
  const isVideo = video.kind === 'video';
  const manual = isVideo && !NETS[video.net].api;
  if (video.net) el.classList.add(video.net);
  el.classList.toggle('manual', manual);
  const slide = { video, el, manual, frame: null, alive: false, ready: false, state: -1, muted: true, wanted: false, refused: 0 };
  if (video.kind === 'page') el.append(pageCard(video));
  else if (!isVideo) el.append(endCard());
  else {
    el.innerHTML = '<div class="cover"></div><div class="touch"></div><div class="spinner"></div><div class="play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div><div class="hint"></div>';
    el.querySelector('.touch').addEventListener('click', () => togglePlay(slide));
    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.innerHTML = netIcon(video.net);
    badge.append(ageText(video.at));
    badge.setAttribute('aria-label', `${NETS[video.net].name}, ${ageText(video.at)}`);
    el.append(badge, saveButton(video), likeButton(video));
  }
  return slide;
}

// Only the slides around the current one are really on the page. They are stacked, each waiting behind
// the one before it, so the next video is on screen and can load.
function place(prune) {
  slides.forEach((slide, i) => {
    const near = i >= current - 1 && i <= current + 2;
    if (near && !slide.el.isConnected) {
      track.insertBefore(slide.el, slides.slice(i + 1, i + 5).find((s) => s.el.isConnected)?.el || null);
    } else if (!near && prune && slide.el.isConnected) {
      unmount(slide);
      slide.tries = 0;
      slide.el.remove();
    }
  });
  track.firstChild.style.height = `calc(var(--h) * ${slides.findIndex((s) => s.el.isConnected)})`;
}

// What a page's slide shows: the network's own window with the page's latest videos, if it has one.
function pageCard(page) {
  const net = NETS[page.net];
  const card = document.createElement('div');
  card.className = 'page-card';
  const head = document.createElement('h2');
  head.innerHTML = netIcon(page.net);
  head.append(`${net.name} · `);
  const name = document.createElement('bdi');
  name.textContent = page.handle.replace(/^@/, '');
  head.append(name);
  const text = document.createElement('p');
  text.textContent = net.widget
    ? 'אלה הסרטונים האחרונים בעמוד. הקשה על סרטון פותחת אותו.'
    : `${net.name} לא נותנת לאפליקציה את רשימת הסרטונים של העמוד. אפשר לפתוח את העמוד, להעתיק קישור לסרטון ולהוסיף אותו בכפתור הפלוס.`;
  const open = document.createElement('a');
  open.href = page.url;
  open.target = '_blank';
  open.rel = 'noopener';
  open.textContent = 'פתיחת העמוד';
  open.dataset.tip = 'פותח את העמוד ברשת עצמה';
  card.append(head, text, open);
  return card;
}

function mount(slide) {
  if (slide.frame) return;
  const { video } = slide;
  if (video.kind === 'end') return;
  const net = NETS[video.net];
  const isPage = video.kind === 'page';
  if (isPage && !net.widget) return;
  const frame = document.createElement('iframe');
  frame.src = isPage ? net.widget(video.handle) : net.player(video);
  frame.allow = 'autoplay; encrypted-media; fullscreen';
  // A player may open its app when a link in it is tapped, but may never replace this app with another page.
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-presentation allow-popups allow-popups-to-escape-sandbox');
  frame.referrerPolicy = 'strict-origin-when-cross-origin'; // YouTube refuses to play without it
  frame.title = isPage ? `העמוד ב${net.name}` : `סרטון מ${net.name}`;
  slide.frame = frame;
  slide.since = Date.now();
  slide.el.classList.add('loading');
  if (!usesApi(slide)) frame.addEventListener('load', () => slide.el.classList.remove('loading'));
  if (isPage) slide.el.querySelector('.page-card').append(frame);
  else slide.el.prepend(frame);
  const { greet } = PLAYERS[video.net] || {};
  if (greet && !isPage) {
    slide.greeting = setInterval(() => {
      if (slide.ready || slide.frame !== frame) clearInterval(slide.greeting);
      else greet(frame);
    }, 250);
  }
}

function unmount(slide) {
  clearInterval(slide.greeting);
  if (slide.frame) slide.frame.remove();
  slide.el.querySelector('.notice')?.remove();
  slide.el.classList.remove('direct', 'soundtap', 'askSound', 'paused', 'covered', 'loading');
  Object.assign(slide, { frame: null, alive: false, ready: false, state: -1, muted: true, wanted: false, refused: 0, busy: false });
}

function send(slide, type) {
  if (slide.ready) PLAYERS[slide.video.net].send(slide.frame, type);
}

function play(slide) {
  slide.wanted = true;
  if (!usesApi(slide)) return manualHint(slide);
  slide.wantedAt = Date.now();
  const isCurrent = slide === slides[current];
  const loud = soundOn && unlocked && isCurrent && !slide.refused;
  send(slide, loud ? 'unMute' : 'mute');
  send(slide, 'play');
  if (loud) {
    slide.loudAt = Date.now();
    checkSound(slide);
  } else if (soundOn && isCurrent && !slide.refused) askForSound(slide);
}

// These players start only when their own button is touched. The hint says so once per slide.
function manualHint(slide) {
  if (!slide.manual) return;
  slide.el.querySelector('.hint').textContent = 'הקש על ▶ כדי להפעיל. מחליקים בקצוות';
  slide.el.classList.add('direct');
}

function askForSound(slide) {
  slide.el.querySelector('.hint').textContent = 'הקש פעם אחת כדי להפעיל קול';
  slide.el.classList.add('askSound');
}

// Runs while a finger touches the screen. That is the only moment an iPhone may allow sound,
// so it is used for every video already loaded, not just the one on screen.
function unlockSound() {
  if (navigator.userActivation && !navigator.userActivation.isActive) return false;
  unlocked = true;
  if (!soundOn) return true;
  slides.forEach((slide, i) => {
    if (i !== current && slide.ready && slide.muted && !slide.wanted && slide.state === 2) send(slide, 'unMute');
  });
  return true;
}

// A waiting player still loads: it is paused only once its first frames have arrived.
function hold(slide) {
  slide.wanted = false;
  if (slide.state !== 1) return;
  send(slide, 'mute');
  send(slide, 'pause');
}

// Makes a video the current one. Called in the middle of a swipe, so it only does quick things.
function show(index) {
  if (index === current || !slides[index]) return;
  const before = slides[current];
  const slide = slides[index];
  const jump = Math.abs(index - current) > 1;
  current = index;
  place(jump);
  noteShown(slide.video);
  watchSeen(slide.video);
  userPaused = false;
  clearTimeout(soundTimer);
  if (before) {
    before.el.classList.remove('direct', 'soundtap', 'askSound', 'paused');
    before.refused = 0;
    send(before, 'mute');
    if (!usesApi(before)) unmount(before); // no other way to stop it
  }
  if (slide.el.querySelector('.notice')) unmount(slide); // failed while waiting, try again
  mount(slide);
  play(slide);
}

// After the swipe ends: keep only the current player and the ones coming next.
function settle() {
  place(true);
  slides.forEach((slide, i) => {
    if (!slide.frame) return;
    if (i < current || i > current + AHEAD) {
      unmount(slide);
      slide.tries = 0;
    } else if (i !== current) hold(slide);
  });
  preload();
}

const usesApi = (slide) => slide.video.kind === 'video' && !slide.manual;

// Loads the coming videos one after the other, nearest first, so they don't slow down the one playing.
// If TikTok says it is overloaded, stop asking for more.
function preload() {
  clearTimeout(preloadTimer);
  const coming = slides.slice(current, current + 1 + AHEAD);
  if (coming.some((slide) => slide.busy)) return;
  const next = coming.find((slide) => !slide.frame && slide.el.isConnected && (slide.video.kind === 'video' || NETS[slide.video.net]?.widget));
  if (!next) return;
  const loading = coming.find((slide) => slide.frame && usesApi(slide) && !slide.ready);
  if (loading && Date.now() - loading.since < 2500) {
    preloadTimer = setTimeout(preload, 500);
    return;
  }
  mount(next);
  preloadTimer = setTimeout(preload, 500);
}

// Now and then TikTok's player gets stuck while loading, and loading it again fixes it.
// Checks every second, so a stuck video is usually replaced before anyone swipes to it.
const PATIENCE = [4000, 6000, 8000]; // how long to wait on each try
function rescue() {
  if (document.hidden) return;
  slides.forEach((slide, i) => {
    if (!slide.frame || !usesApi(slide) || slide.el.querySelector('.notice')) return;
    if (slide.ready) {
      // Ready, but the phone didn't let it start by itself.
      const idle = slide.wanted && (slide.state === -1 || slide.state === 5);
      if (i === current && idle && Date.now() - slide.wantedAt > 4000) needsTap(slide);
      return;
    }
    const tries = slide.tries || 0;
    if (Date.now() - slide.since < PATIENCE[Math.min(tries, 2)]) return;
    if (i === current && slide.alive) needsTap(slide);
    else if (tries < 2) {
      const wanted = slide.wanted;
      unmount(slide);
      slide.tries = tries + 1;
      mount(slide);
      slide.wanted = wanted;
    } else if (i === current) showError(slide);
  });
}
setInterval(rescue, 1000);
function needsTap(slide) {
  slide.el.classList.remove('loading');
  slide.el.querySelector('.hint').textContent = 'הקש על הסרטון כדי להפעיל. להמשך, החלק כאן למעלה';
  slide.el.classList.add('direct');
}

function togglePlay(slide) {
  if (slide !== slides[current] || !slide.ready) return;
  if (Date.now() - unlockedAt < 600) return; // this tap already turned the sound on
  if (soundOn && (!unlocked || slide.refused === 1)) {
    if (!unlockSound()) return;
    slide.el.classList.remove('askSound');
    slide.retried = slide.refused === 1;
    slide.refused = 0;
    play(slide);
  } else if (slide.state === 1) {
    userPaused = true;
    slide.wanted = false;
    slide.el.classList.add('paused', 'covered');
    send(slide, 'pause');
  } else {
    userPaused = false;
    slide.el.classList.remove('paused');
    play(slide);
  }
  unlockSound();
}

feed.addEventListener('touchend', () => {
  const first = !unlocked;
  if (!unlockSound() || !first || !soundOn || !slides[current]) return;
  unlockedAt = Date.now();
  slides[current].el.classList.remove('askSound');
  if (!userPaused) play(slides[current]);
}, { passive: true });

function checkSound(slide) {
  clearTimeout(soundTimer);
  soundTimer = setTimeout(() => {
    if (slide !== slides[current] || userPaused || !soundOn || !slide.ready || slide.refused) return;
    if (slide.state === 3) checkSound(slide); // still loading
    else if (slide.state !== 1 || slide.muted) soundRefused(slide);
  }, 900);
}

// The iPhone blocked sound for this video. Keep it playing silently and ask for a tap.
// If a tap on the video was not enough, the player's own speaker button is the last resort.
function soundRefused(slide) {
  slide.refused = slide.retried ? 2 : 1;
  send(slide, 'mute');
  send(slide, 'play');
  if (slide.refused === 1) return askForSound(slide);
  slide.el.querySelector('.hint').textContent = 'לקול: הקש על הרמקול שבתחתית הסרטון';
  slide.el.classList.add('soundtap');
}

window.addEventListener('message', (event) => {
  const slide = slides.find((s) => s.frame && s.frame.contentWindow === event.source);
  const player = slide && slide.video.kind === 'video' && PLAYERS[slide.video.net];
  if (!player || event.origin !== player.origin) return;
  slide.alive = true;
  let data = event.data;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { return; } }
  if (!data) return;
  player.read(data, slide).forEach(([type, value]) => heard(slide, type, value));
});

function heard(slide, type, value) {
  const isCurrent = slide === slides[current];
  if (type === 'ready') {
    slide.ready = true;
    slide.tries = 0;
    slide.el.classList.remove('direct');
    slide.el.querySelector('.notice')?.remove(); // it was only slow
    if (slide.wanted) play(slide); else send(slide, 'mute');
    preload();
  } else if (type === 'state') {
    slide.state = value;
    if (value === 1) {
      slide.el.classList.remove('loading');
      if (slide.wanted) slide.el.classList.remove('direct', 'paused', 'covered');
      else send(slide, 'pause');
      // A new player mutes itself as it starts, even if sound was already turned on.
      if (isCurrent && slide.wanted && slide.muted && soundOn && unlocked && !slide.refused) {
        slide.loudAt = Date.now();
        send(slide, 'unMute');
        checkSound(slide);
      }
    } else if (value === 0 && slide.video.net === 'youtube' && slide.wanted) {
      send(slide, 'play'); // from the start again
    } else if (value === 2) {
      // While paused, TikTok fills the player with "More videos". The cover hides it.
      slide.el.classList.add('covered');
      if (isCurrent && slide.wanted && soundOn && unlocked && !slide.refused && Date.now() - (slide.loudAt || 0) < 1500) soundRefused(slide);
      else if (isCurrent) slide.el.classList.add('paused'); // also when a tap on likes opened TikTok
    }
  } else if (type === 'muted') {
    slide.muted = value;
    if (!slide.muted && isCurrent) {
      slide.refused = 0;
      slide.el.classList.remove('soundtap', 'askSound');
    }
  } else if (type === 'error') {
    if (slide.video.net !== 'tiktok' || value !== 3002) showError(slide, value);
    else if (isCurrent) needsTap(slide);
  }
}
function showError(slide, code) {
  if (slide.el.querySelector('.notice')) return;
  slide.el.classList.remove('loading');
  const { name } = NETS[slide.video.net];
  const busy = slide.video.net === 'tiktok' && code >= 2000 && code < 3000;
  slide.busy = busy;
  const box = busy
    ? notice('טיקטוק עמוסה כרגע', 'היא מגבילה כמה סרטונים אפשר לטעון. חכה דקה ונסה שוב.')
    : notice('הסרטון לא נטען', 'ייתכן שהוא נמחק, שהוא פרטי, שהיוצר לא מרשה להציג אותו מחוץ לרשת או שיש בעיית חיבור. אפשר להחליק לסרטון הבא.');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'ניסיון נוסף';
  retry.dataset.tip = 'טוען את הסרטון שוב';
  retry.addEventListener('click', () => { unmount(slide); slide.tries = 0; mount(slide); play(slide); });
  const link = document.createElement('a');
  link.href = slide.video.url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = `פתיחה ב${name}`;
  link.dataset.tip = 'פותח את הסרטון מחוץ לאפליקציה';
  box.append(retry, link);
  slide.el.append(box);
}
let scrollTimer = 0;
feed.addEventListener('scroll', () => {
  if (view !== 'videos' || !slides.length) return;
  const position = feed.scrollTop / feed.clientHeight;
  // Start the video being uncovered as soon as the finger moves.
  for (const i of [Math.floor(position + 0.02), Math.ceil(position - 0.02)]) {
    const slide = slides[i];
    if (slide && i !== current && slide.frame && !slide.wanted) play(slide);
  }
  show(Math.round(position));
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(settle, 120);
}, { passive: true });

function measure() {
  if (view !== 'videos') return;
  feed.style.setProperty('--h', `${feed.clientHeight}px`);
  if (current >= 0) feed.scrollTop = current * feed.clientHeight;
}
window.addEventListener('resize', fitScreen);
window.addEventListener('pageshow', fitScreen);

// Players exist only while the feed is open, so nothing plays or downloads behind the other screens.
function startFeed() {
  measure();
  watchMemory(true);
  loadFeed();
}
function stopFeed() {
  [preloadTimer, scrollTimer, soundTimer, seenTimer].forEach(clearTimeout);
  slides.forEach((slide) => { unmount(slide); slide.tries = 0; });
}
document.addEventListener('keydown', (event) => {
  if (view !== 'videos' || document.querySelector('dialog[open]')) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = Math.min(slides.length - 1, Math.max(0, current + step));
  feed.scrollTo({ top: next * feed.clientHeight, behavior: 'smooth' });
});

window.addEventListener('pagehide', () => watchMemory(false));
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (view === 'videos') watchMemory(!document.hidden);
  if (document.hidden) hiddenAt = Date.now();
  else if (view === 'videos' && Date.now() - hiddenAt > 15 * 60e3) return loadFeed(); // back after a while: look for news
  const slide = slides[current];
  if (!slide || view !== 'videos') return;
  if (document.hidden) send(slide, 'pause');
  else if (!userPaused) play(slide);
});

/* ---------- buttons ---------- */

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
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  document.body.classList.toggle('sound-on', soundOn);
  $('sound').setAttribute('aria-label', soundOn ? 'השתקה' : 'הפעלת קול');
  unlockSound();
  const slide = slides[current];
  if (!slide) return;
  slide.el.classList.remove('soundtap', 'askSound', 'paused');
  slide.refused = 0;
  userPaused = false;
  play(slide);
});
