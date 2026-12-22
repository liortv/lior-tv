'use strict';

const STORE = 'liortv.added';
const SITE = 'https://www.tiktok.com';
const PLAYER = SITE;
const $ = (id) => document.getElementById(id);
const feed = $('feed');

let videos = [];      // [{ id, url }]
let slides = [];      // one entry per video: { video, el, frame, ready, state, muted }
let current = -1;
let soundOn = false;
let userPaused = false;
let soundTimer = 0;
let readyTimer = 0;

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
  slides = videos.map((video) => {
    const el = document.createElement('section');
    el.className = 'slide';
    el.innerHTML = '<div class="touch"></div><div class="play"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div><div class="hint">הקש על הסרטון. להמשך, החלק כאן למעלה</div>';
    const slide = { video, el, frame: null, alive: false, ready: false, state: -1, muted: true };
    el.querySelector('.touch').addEventListener('click', () => togglePlay(slide));
    feed.append(el);
    return slide;
  });
  const start = Math.max(0, videos.findIndex((v) => v.id === startId));
  if (slides.length) {
    feed.scrollTop = start * feed.clientHeight;
    show(start);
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
  slide.el.prepend(frame);
}

function unmount(slide) {
  if (slide.frame) slide.frame.remove();
  slide.el.querySelector('.notice')?.remove();
  slide.el.classList.remove('direct', 'paused');
  Object.assign(slide, { frame: null, alive: false, ready: false, state: -1, muted: true });
}

function send(slide, type) {
  if (slide.ready) slide.frame.contentWindow.postMessage({ 'x-tiktok-player': true, type }, PLAYER);
}

function start(slide) {
  send(slide, soundOn ? 'unMute' : 'mute');
  send(slide, 'play');
  if (soundOn) checkSound(slide);
}

// Only the current video plays. The next one is loaded and waiting, and the previous one is kept.
// TikTok limits how many players a site may load, so nothing else is loaded.
function show(index) {
  if (index === current || !slides[index]) return;
  current = index;
  userPaused = false;
  clearTimeout(soundTimer);
  watchLoading(slides[index]);
  slides.forEach((slide, i) => {
    if (Math.abs(i - index) > 1) return unmount(slide);
    if (i === index && slide.el.querySelector('.notice')) unmount(slide); // failed while waiting, try again
    if (i >= index) mount(slide);
    slide.el.classList.remove('direct', 'paused');
    if (i === index) start(slide);
    else send(slide, 'pause');
  });
}

// A player that says nothing never loaded: offer a retry. One that is alive but not ready wants a tap.
function watchLoading(slide) {
  clearTimeout(readyTimer);
  readyTimer = setTimeout(() => {
    if (slide !== slides[current] || slide.ready || slide.el.querySelector('.notice')) return;
    if (slide.alive) slide.el.classList.add('direct');
    else showError(slide, 2000);
  }, 8000);
}

function togglePlay(slide) {
  if (slide !== slides[current] || !slide.ready) return;
  userPaused = slide.state === 1;
  send(slide, userPaused ? 'pause' : 'play');
}

// iPhones may refuse sound unless the finger touches the player itself.
// If that happens, uncover the player so it can be tapped directly.
function checkSound(slide) {
  clearTimeout(soundTimer);
  soundTimer = setTimeout(() => {
    if (slide !== slides[current] || userPaused || !soundOn) return;
    if (slide.state !== 1 || slide.muted) slide.el.classList.add('direct');
  }, 1800);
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
    slide.el.classList.remove('direct');
    slide.el.querySelector('.notice')?.remove(); // it was only slow
    if (isCurrent) start(slide); else send(slide, 'mute');
  } else if (data.type === 'onStateChange') {
    slide.state = data.value;
    if (data.value === 1 && !isCurrent) send(slide, 'pause');
    slide.el.classList.toggle('paused', isCurrent && data.value === 2);
    if (data.value === 1 && isCurrent && (!soundOn || !slide.muted)) slide.el.classList.remove('direct');
  } else if (data.type === 'onMute') {
    slide.muted = Boolean(data.value);
    if (isCurrent && !slide.muted && slide.state === 1) slide.el.classList.remove('direct');
  } else if (data.type === 'onPlayerError') {
    if (data.value?.errorCode === 3002) {
      if (isCurrent) slide.el.classList.add('direct');
    } else {
      showError(slide, data.value?.errorCode);
    }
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
  retry.addEventListener('click', () => { unmount(slide); mount(slide); watchLoading(slide); });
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
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => show(Math.round(feed.scrollTop / feed.clientHeight)), 90);
}, { passive: true });

window.addEventListener('resize', () => {
  if (current >= 0) feed.scrollTop = current * feed.clientHeight;
});

document.addEventListener('keydown', (event) => {
  if ($('sheet').open) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = Math.min(slides.length - 1, Math.max(0, current + step));
  feed.scrollTo({ top: next * feed.clientHeight, behavior: 'smooth' });
});

document.addEventListener('visibilitychange', () => {
  const slide = slides[current];
  if (!slide) return;
  if (document.hidden) send(slide, 'pause');
  else if (!userPaused) start(slide);
});

/* ---------- buttons ---------- */

let toastTimer = 0;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2600);
}

$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  document.body.classList.toggle('sound-on', soundOn);
  $('sound').setAttribute('aria-label', soundOn ? 'השתקה' : 'הפעלת קול');
  const slide = slides[current];
  if (!slide) return;
  slide.el.classList.remove('direct');
  userPaused = false;
  start(slide);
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
  if (slides[current] && !userPaused) start(slides[current]);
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

refresh();
