'use strict';

const STORE = 'liortv.added';
const SITE = 'https://www.tiktok.com';
const PLAYER = SITE;
const $ = (id) => document.getElementById(id);
const feed = $('feed');

let videos = [];      // [{ id, url }]
let slides = [];      // one entry per video: { video, el, frame, ready, state, muted }
let current = -1;
const AHEAD = 5;       // how many videos to load in advance
let soundOn = true;
let unlocked = false;  // browsers allow sound only after the first touch
let unlockedAt = 0;
let preloadTimer = 0;
let userPaused = false;
let soundTimer = 0;
let view = 'home';     // the screen being shown


/* ---------- links ---------- */

function parseLink(text) {
  const m = String(text).match(/tiktok\.com\/(?:(@[\w.-]*)\/)?(?:video|photo|player\/v1|embed(?:\/v2)?)\/(\d{15,21})/i);
  if (!m) return null;
  return { id: m[2], url: `${SITE}/${m[1] || '@'}/video/${m[2]}` };
}

function shortLink(text) {
  const m = String(text).match(/(?:https?:\/\/)?((?:vm|vt)\.tiktok\.com\/[\w-]+|(?:www\.)?tiktok\.com\/t\/[\w-]+)/i);
  return m ? `https://${m[1]}/` : null;
}

// Links copied on a phone are short and hide the video number, so they need a lookup.
async function resolveShort(url) {
  try {
    const data = await (await fetch(`${SITE}/oembed?url=${encodeURIComponent(url)}`)).json();
    return /^\d{15,21}$/.test(data.embed_product_id) ? parseLink(`tiktok.com/@/video/${data.embed_product_id}`) : null;
  } catch { return null; }
}
function loadAdded() {
  try {
    const list = JSON.parse(localStorage.getItem(STORE)) || [];
    return list.map(parseLink).filter(Boolean);
  } catch { return []; }
}
function saveAdded(list) {
  try { localStorage.setItem(STORE, JSON.stringify(list.map((v) => v.url))); return true; }
  catch { return false; }
}

/* ---------- feed ---------- */

async function loadVideos() {
  let fromFile = [];
  let failed = false;
  try {
    const res = await fetch('videos.txt', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    fromFile = (await res.text()).split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('#')).map(parseLink).filter(Boolean);
  } catch { failed = true; }
  const seen = new Set();
  videos = [...loadAdded(), ...fromFile].filter((v) => !seen.has(v.id) && seen.add(v.id));
  return failed;
}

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

function build(startId) {
  feed.replaceChildren();
  current = -1;
  const track = document.createElement('div');
  track.className = 'track';
  slides = videos.map((video, i) => {
    // The slides are stacked, each waiting behind the one before it. These markers are what the scroll snaps to.
    const stop = document.createElement('div');
    stop.className = 'stop';
    stop.style.top = `calc(var(--h) * ${i})`;
    const el = document.createElement('section');
    el.className = 'slide';
    el.style.zIndex = videos.length - i;
    el.innerHTML = '<div class="cover"></div><div class="touch"></div><div class="play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div><div class="hint"></div>';
    const slide = { video, el, frame: null, alive: false, ready: false, state: -1, muted: true, wanted: false, refused: 0 };
    el.querySelector('.touch').addEventListener('click', () => togglePlay(slide));
    track.append(stop, el);
    return slide;
  });
  feed.append(track);
  const start = Math.max(0, videos.findIndex((v) => v.id === startId));
  if (slides.length && view === 'videos') {
    feed.scrollTop = start * feed.clientHeight;
    show(start);
    settle();
  }
}

function mount(slide) {
  if (slide.frame) return;
  const frame = document.createElement('iframe');
  // Without autoplay=1 the player shows a still picture and ignores commands until it is touched.
  const options = 'autoplay=1&controls=1&fullscreen_button=0&timestamp=0&play_button=0&loop=1&rel=0&muted=1&description=0&music_info=0&native_context_menu=0';
  frame.src = `${PLAYER}/player/v1/${slide.video.id}?${options}`;
  frame.allow = 'autoplay; encrypted-media; fullscreen';
  frame.title = 'סרטון טיקטוק';
  slide.frame = frame;
  slide.since = Date.now();
  slide.el.prepend(frame);
}

function unmount(slide) {
  if (slide.frame) slide.frame.remove();
  slide.el.querySelector('.notice')?.remove();
  slide.el.classList.remove('direct', 'soundtap', 'askSound', 'paused', 'covered');
  Object.assign(slide, { frame: null, alive: false, ready: false, state: -1, muted: true, wanted: false, refused: 0 });
}

function send(slide, type) {
  if (slide.ready) slide.frame.contentWindow.postMessage({ 'x-tiktok-player': true, type }, PLAYER);
}

function play(slide) {
  slide.wanted = true;
  const isCurrent = slide === slides[current];
  const loud = soundOn && unlocked && isCurrent && !slide.refused;
  send(slide, loud ? 'unMute' : 'mute');
  send(slide, 'play');
  if (loud) {
    slide.loudAt = Date.now();
    checkSound(slide);
  } else if (soundOn && isCurrent && !slide.refused) askForSound(slide);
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
  current = index;
  userPaused = false;
  clearTimeout(soundTimer);
  if (before) {
    before.el.classList.remove('direct', 'soundtap', 'askSound', 'paused');
    before.refused = 0;
    send(before, 'mute');
  }
  if (slide.el.querySelector('.notice')) unmount(slide); // failed while waiting, try again
  mount(slide);
  play(slide);
}

// After the swipe ends: keep the previous video and the next ones, remove the rest.
function settle() {
  slides.forEach((slide, i) => {
    if (i < current - 1 || i > current + AHEAD) {
      unmount(slide);
      slide.tries = 0;
    }
    else if (i !== current) hold(slide);
  });
  preload();
}

// Loads the coming videos one after the other, nearest first, so they don't slow down the one playing.
// If TikTok says it is overloaded, stop asking for more.
function preload() {
  clearTimeout(preloadTimer);
  const coming = slides.slice(current, current + 1 + AHEAD);
  if (coming.some((slide) => slide.el.querySelector('.notice'))) return;
  const next = coming.find((slide) => !slide.frame);
  if (!next) return;
  const loading = coming.find((slide) => slide.frame && !slide.ready);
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
    if (!slide.frame || slide.ready || slide.el.querySelector('.notice')) return;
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
  if (event.origin !== PLAYER) return;
  const slide = slides.find((s) => s.frame && s.frame.contentWindow === event.source);
  if (!slide) return;
  slide.alive = true;
  let data = event.data;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { return; } }
  if (!data || !data['x-tiktok-player']) return;
  const isCurrent = slide === slides[current];

  if (data.type === 'onPlayerReady') {
    slide.ready = true;
    slide.tries = 0;
    slide.el.classList.remove('direct');
    slide.el.querySelector('.notice')?.remove(); // it was only slow
    if (slide.wanted) play(slide); else send(slide, 'mute');
    preload();
  } else if (data.type === 'onStateChange') {
    slide.state = data.value;
    if (data.value === 1) {
      if (slide.wanted) slide.el.classList.remove('direct', 'paused', 'covered');
      else send(slide, 'pause');
      // A new player mutes itself as it starts, even if sound was already turned on.
      if (isCurrent && slide.wanted && slide.muted && soundOn && unlocked && !slide.refused) {
        slide.loudAt = Date.now();
        send(slide, 'unMute');
        checkSound(slide);
      }
    } else if (data.value === 2) {
      // While paused, TikTok fills the player with "More videos". The cover hides it.
      slide.el.classList.add('covered');
      if (isCurrent && slide.wanted && soundOn && unlocked && !slide.refused && Date.now() - (slide.loudAt || 0) < 1500) soundRefused(slide);
      else if (isCurrent) slide.el.classList.add('paused'); // also when a tap on likes opened TikTok
    }
  } else if (data.type === 'onMute') {
    slide.muted = Boolean(data.value);
    if (!slide.muted && isCurrent) {
      slide.refused = 0;
      slide.el.classList.remove('soundtap', 'askSound');
    }
  } else if (data.type === 'onPlayerError') {
    if (data.value?.errorCode !== 3002) showError(slide, data.value?.errorCode);
    else if (isCurrent) needsTap(slide);
  }
});
function showError(slide, code) {
  if (slide.el.querySelector('.notice')) return;
  const busy = code >= 2000 && code < 3000;
  const box = busy
    ? notice('טיקטוק עמוסה כרגע', 'היא מגבילה כמה סרטונים אפשר לטעון. חכה דקה ונסה שוב.')
    : notice('הסרטון לא נטען', 'ייתכן שהוא נמחק, שהוא פרטי או שיש בעיית חיבור. אפשר להחליק לסרטון הבא.');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'ניסיון נוסף';
  retry.addEventListener('click', () => { unmount(slide); slide.tries = 0; mount(slide); play(slide); });
  const link = document.createElement('a');
  link.href = slide.video.url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'פתיחה בטיקטוק';
  box.append(retry, link);
  slide.el.append(box);
}
let scrollTimer = 0;
feed.addEventListener('scroll', () => {
  if (view !== 'videos') return;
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
window.addEventListener('resize', measure);

// Players exist only while the feed is open, so nothing plays or downloads behind the other screens.
function startFeed() {
  measure();
  if (!slides.length) return refresh();
  const index = Math.max(0, current);
  current = -1;
  feed.scrollTop = index * feed.clientHeight;
  show(index);
  settle();
}
function stopFeed() {
  [preloadTimer, scrollTimer, soundTimer].forEach(clearTimeout);
  slides.forEach((slide) => { unmount(slide); slide.tries = 0; });
}
document.addEventListener('keydown', (event) => {
  if (view !== 'videos' || $('sheet').open) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = Math.min(slides.length - 1, Math.max(0, current + step));
  feed.scrollTo({ top: next * feed.clientHeight, behavior: 'smooth' });
});

document.addEventListener('visibilitychange', () => {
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
function renderMine() {
  const added = loadAdded();
  $('mine').hidden = added.length === 0;
  $('mine-list').replaceChildren(...added.map((video) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.dir = 'ltr';
    name.textContent = video.url.replace(`${SITE}/`, '').replace(/^@\/video\//, '').replace('/video/', ' · ');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'הסרה';
    remove.addEventListener('click', async () => {
      saveAdded(loadAdded().filter((v) => v.id !== video.id));
      const watching = videos[current]?.id;
      await refresh(watching);
      renderMine();
    });
    li.append(name, remove);
    return li;
  }));
}

$('add').addEventListener('click', () => {
  if (slides[current]) send(slides[current], 'pause');
  $('link').value = '';
  $('form-msg').textContent = '';
  renderMine();
  $('sheet').showModal();
  $('link').focus();
});
$('close').addEventListener('click', () => $('sheet').close());
$('sheet').addEventListener('click', (event) => { if (event.target === $('sheet')) $('sheet').close(); });
$('sheet').addEventListener('close', () => {
  if (view === 'videos' && slides[current] && !userPaused) play(slides[current]);
});

$('add-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = $('link').value.trim();
  const msg = $('form-msg');
  msg.textContent = '';
  let video = parseLink(text);
  const short = video ? null : shortLink(text);
  if (!video && !short) {
    msg.textContent = text ? 'זה לא נראה כמו קישור לסרטון טיקטוק.' : 'הדבק כאן קישור לסרטון.';
    return;
  }
  if (short) {
    $('submit').disabled = true;
    $('submit').textContent = 'בודק את הקישור…';
    video = await resolveShort(short);
    $('submit').disabled = false;
    $('submit').textContent = 'הוספה לפיד';
    if (!video) {
      msg.textContent = 'לא הצלחתי לפענח את הקישור המקוצר. צריך קישור מלא, כזה שכתוב בו video ומספר ארוך.';
      return;
    }
  }
  if (!videos.some((v) => v.id === video.id)) {
    if (!saveAdded([video, ...loadAdded()])) {
      msg.textContent = 'הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.';
      return;
    }
    toast('הסרטון נוסף לפיד');
  } else {
    toast('הסרטון כבר נמצא בפיד');
  }
  await refresh(video.id);
  $('sheet').close();
});

async function refresh(startId) {
  const failed = await loadVideos();
  build(startId);
  if (!videos.length) {
    feed.replaceChildren(failed
      ? notice('אין חיבור', 'רשימת הסרטונים לא נטענה. בדוק שיש אינטרנט, סגור את האפליקציה ופתח אותה שוב.')
      : notice('הפיד ריק', 'לחץ על הפלוס למעלה והדבק קישור לסרטון.'));
  }
}
