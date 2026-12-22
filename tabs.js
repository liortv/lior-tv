'use strict';

// The tabs above the feed. The ready-made ones come from videos.txt. What the user changes is saved on the phone:
// ADDED: videos, as [{ url, tab, title }] (a plain link in lists saved by older versions).
// TABS: { order: [id], removed: [id], mine: [{ id, name }], pages: { id: [link] } }.
const ADDED = 'liortv.added';
const TABS = 'liortv.tabs';
const ALL = 'all';

let ready = [];        // from the file: [{ id, name, pages, videos }]
let loose = [];        // videos from the file that belong to no tab
let discoverPool = []; // videos from other channels, for the Discover screen: a video also has a topic
let fileFailed = false;
let activeTab = ALL;
let playlist = null;   // { name, items } while playing saved videos or search results instead of a tab
let loadedAt = 0;

/* ---------- saved on the phone ---------- */

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function loadAdded() {
  const list = read(ADDED, []);
  return (Array.isArray(list) ? list : []).map((entry) => {
    const video = parseLink(entry.url || entry);
    return video?.kind === 'video' ? { ...video, tab: entry.tab || '', title: entry.title || '', at: timeOf(video) } : null;
  }).filter(Boolean);
}
const saveAdded = (list) => write(ADDED, list.map(({ url, tab, title }) => ({ url, tab, title })));
const loadTabs = () => ({ order: [], removed: [], mine: [], pages: {}, ...read(TABS, {}) });

/* ---------- the list ---------- */

// A line is a link, and for a video also its time and title: link | 2026-12-22T14:25Z | title
function readList(text) {
  const tabs = [];
  const others = [];
  let tab = null;
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    const start = line.match(/^\[([\w-]*)\]\s*(.*)$/);
    if (start) {
      tab = start[1] ? { id: start[1], name: start[2] || start[1], pages: [], videos: [] } : null;
      if (tab) tabs.push(tab);
    } else if (line && !line.startsWith('#')) {
      const [address, when = '', ...title] = line.split(' | ');
      const item = parseLink(address);
      if (item?.kind === 'page') tab?.pages.push(item);
      else if (item) {
        const channel = tab?.id.startsWith('new-') ? title.pop() : '';
        if (channel) item.topic = tab.name;
        Object.assign(item, { title: title.join(' '), at: Date.parse(when) || timeOf(item), from: channel || tab?.name || '' });
        (tab ? tab.videos : others).push(item);
      }
    }
  }
  return { tabs, others };
}

// Fresh YouTube Shorts, collected every few hours by the GitHub action "Update shorts".
// Read straight from the repository, because the site isn't rebuilt when the action saves the file.
const SHORTS = 'https://raw.githubusercontent.com/liortv/lior-tv/main/shorts.txt';
async function loadShorts() {
  try {
    const res = await fetch(SHORTS, { signal: AbortSignal.timeout(3000) });
    return res.ok ? readList(await res.text()).tabs : [];
  } catch { return []; } // the ones in videos.txt are used instead
}

async function loadFile() {
  const shorts = loadShorts();
  try {
    const res = await fetch('videos.txt', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(res.status);
    const list = readList(await res.text());
    const shortsTabs = await shorts;
    const strangers = shortsTabs.filter((tab) => tab.id.startsWith('new-')).flatMap((tab) => tab.videos);
    if (strangers.length) discoverPool = strangers;
    for (const { id, videos: fresh } of shortsTabs) {
      const tab = list.tabs.find((t) => t.id === id);
      if (!tab || !fresh.length) continue;
      fresh.forEach((video) => { video.from = tab.name; });
      tab.videos = [...tab.videos.filter((v) => v.net !== 'youtube'), ...fresh];
    }
    ready = list.tabs;
    loose = list.others;
    loadedAt = Date.now();
    fileFailed = false;
    seedPast();
  } catch { fileFailed = !ready.length; }
}

// Loads the list when there is none yet, or when it is old enough for new videos to have come out.
let loading = null;
function freshList() {
  if (Date.now() - loadedAt < 10 * 60e3) return null;
  loading ||= loadFile().finally(() => { loading = null; });
  return loading;
}

// Every tab, in the user's order. Tabs that are new in the file come last.
function everyTab() {
  const saved = loadTabs();
  const place = (id) => (saved.order.includes(id) ? saved.order.indexOf(id) : saved.order.length);
  return [...ready, ...saved.mine.map((tab) => ({ ...tab, mine: true, pages: [], videos: [] }))]
    .map((tab) => ({
      ...tab,
      extra: (saved.pages[tab.id] || []).map(parseLink).filter((page) => page?.kind === 'page'),
      removed: saved.removed.includes(tab.id),
    }))
    .sort((a, b) => place(a.id) - place(b.id));
}
const shownTabs = () => everyTab().filter((tab) => !tab.removed);
const pagesOf = (tab) => [...tab.pages, ...tab.extra];

// One from each list in turn.
function takeTurns(lists) {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, i) => lists.map((list) => list[i])).flat().filter(Boolean);
}
function unique(list) {
  const seen = new Set();
  return list.filter((video) => !seen.has(video.key) && seen.add(video.key));
}

const newestFirst = (list) => [...list].sort((a, b) => (b.at || 0) - (a.at || 0));

// All the tabs together: the newest day first, and within each day one video from each page in turn.
function mixTabs(tabs) {
  const now = Date.now();
  const days = {};
  tabs.forEach((tab, i) => newestFirst(tab.videos).forEach((video) => {
    const day = Math.floor((now - (video.at || 0)) / 864e5);
    ((days[day] ||= [])[i] ||= []).push(video);
  }));
  return Object.keys(days).sort((a, b) => a - b).flatMap((day) => takeTurns(days[day].filter(Boolean)));
}

// Every video of a tab, also the ones already watched.
function wholeTab(id) {
  const added = loadAdded();
  const tabs = shownTabs();
  if (id === ALL) {
    return unique([...added.filter((v) => !v.tab || tabs.some((tab) => tab.id === v.tab)), ...mixTabs(tabs), ...newestFirst(loose)]);
  }
  const tab = tabs.find((t) => t.id === id);
  return tab ? unique([...added.filter((v) => v.tab === id), ...newestFirst(tab.videos)]) : [];
}

// What the feed shows: without the watched ones, except the one being kept on screen.
function itemsOf(id, keepKey) {
  const list = wholeTab(id).filter((v) => showWatched || v.key === keepKey || !isWatched(v.key));
  const tab = shownTabs().find((t) => t.id === id);
  // Pages the user added always get a slide. At the end, the networks' own windows with the latest videos.
  const widgets = tab ? tab.pages.filter((page) => NETS[page.net].widget) : [];
  const end = wholeTab(id).length ? [{ kind: 'end', key: 'end' }] : [];
  return unique([...list, ...(tab?.extra || []), ...end, ...widgets]);
}

/* ---------- the row of tabs ---------- */

let shownRow = '';
function renderTabs() {
  const tabs = shownTabs();
  if (activeTab !== ALL && !tabs.some((tab) => tab.id === activeTab)) activeTab = ALL;
  const row = [{ id: ALL, name: 'הכול' }, ...tabs.map(({ id, name }) => ({ id, name }))];
  if (playlist) row.unshift({ id: 'list', name: playlist.name });
  // The buttons are replaced only when the row really changes, so a tap is never lost in the middle.
  if (shownRow !== JSON.stringify(row)) {
    shownRow = JSON.stringify(row);
    const buttons = row.map((tab) => {
      const button = make('button', 'tab', tab.name);
      button.type = 'button';
      button.dataset.tab = tab.id;
      button.dataset.tip = tab.id === ALL ? 'כל העמודים' : tab.id === 'list' ? 'מה שבחרת' : 'רק מכאן';
      button.addEventListener('click', () => {
        unlockSound(); // this tap may also allow sound
        if (button.getAttribute('aria-pressed') === 'true') return;
        playlist = null;
        openTab(tab.id);
      });
      return button;
    });
    const plus = make('button', 'tab tab-add');
    plus.type = 'button';
    plus.setAttribute('aria-label', 'הוספת עמוד או סרטון');
    plus.dataset.tip = 'הוספה';
    plus.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
    plus.addEventListener('click', openAdd);
    $('tabs').replaceChildren(make('i', 'tab-light'), ...buttons, plus);
  }
  const chosen = playlist ? 'list' : activeTab;
  for (const button of $('tabs').querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', button.dataset.tab === chosen);
  lightTab();
}

// Slides the colored glass to the chosen tab, and brings that tab to the middle.
// (Not with scrollIntoView: on iPhones it can move the whole page, and then taps miss the buttons.)
function lightTab() {
  const strip = $('tabs');
  const button = strip.querySelector('[aria-pressed=true]');
  if (!button || !button.offsetWidth) return;
  const light = strip.querySelector('.tab-light');
  light.style.width = `${button.offsetWidth}px`;
  light.style.transform = `translateX(${button.offsetLeft}px)`;
  const box = button.getBoundingClientRect();
  const middle = strip.getBoundingClientRect();
  strip.scrollBy({ left: box.left + box.width / 2 - middle.left - middle.width / 2, behavior: 'smooth' });
}

function openTab(id, startKey) {
  stopFeed();
  if (!playlist) activeTab = id;
  renderTabs();
  videos = playlist ? playlist.items : itemsOf(activeTab, startKey);
  build(startKey);
  if (videos.length) return;
  feed.replaceChildren(fileFailed
    ? notice('אין חיבור', 'רשימת הסרטונים לא נטענה. בדוק שיש אינטרנט, חזור למסך הבית והיכנס שוב.')
    : notice('אין כאן סרטונים', 'לחץ על הפלוס בסוף שורת הלשוניות והוסף עמוד או סרטון.'));
}

// Opens the feed on the first new video, or, after only a short break, on the one that was on screen.
async function loadFeed() {
  const keep = playlist?.start || (Date.now() - leftAt < 3 * 60e3 ? videos[current]?.key : undefined);
  renderTabs();
  const waiting = freshList();
  if (waiting) {
    if (!slides.length) feed.replaceChildren(make('div', 'spinner wait'));
    await waiting;
  }
  if (view === 'videos') openTab(activeTab, keep);
}

/* ---------- adding a page or a video ---------- */

function dialogOpened() {
  const slide = slides[current];
  if (!slide) return;
  if (usesApi(slide)) send(slide, 'pause');
  else { unmount(slide); mount(slide); } // no other way to stop it
}
function dialogClosed() {
  if (view === 'videos' && slides[current] && !userPaused && !document.querySelector('dialog[open]')) play(slides[current]);
}
for (const id of ['sheet', 'pages-sheet']) {
  $(id).addEventListener('click', (event) => { if (event.target === $(id)) $(id).close(); });
  $(id).querySelector('.plain').addEventListener('click', () => $(id).close());
  $(id).addEventListener('close', dialogClosed);
}

function openAdd() {
  dialogOpened();
  $('add-form').reset();
  $('form-msg').textContent = '';
  recognize();
  $('sheet').showModal();
}

const chosenNet = () => $('add-form').elements.net.value;

// What is written in the box: a video, a page, a short link, or nothing yet.
function typed() {
  const text = $('link').value.trim();
  const short = hiddenLink(text);
  if (short) return { short };
  const item = parseLink(text);
  if (item) return { item };
  return chosenNet() ? { item: parseName(text, chosenNet()) } : {};
}

let shownKind = '';
function recognize() {
  const { item, short } = typed();
  const kind = short ? 'video' : item?.kind || '';
  $('found').textContent = item ? `זיהיתי: ${kind === 'page' ? 'עמוד' : 'סרטון'} ב${NETS[item.net].name}` : '';
  $('target-box').hidden = !kind;
  if (kind !== shownKind || !kind) fillTargets(kind);
  $('name-box').hidden = kind !== 'page' || $('target').value !== '';
}
function fillTargets(kind) {
  shownKind = kind;
  const options = [new Option(kind === 'page' ? 'לשונית חדשה' : 'לבחור לבד לפי העמוד', ''),
    ...shownTabs().map((tab) => new Option(tab.name, tab.id))];
  if (kind === 'video') options.push(new Option('רק ב"הכול"', '-'));
  $('target').replaceChildren(...options);
}
$('add-form').addEventListener('input', recognize);

function fail(text) {
  $('form-msg').textContent = text;
  return false;
}
const NO_ROOM = 'הטלפון לא מאפשר לשמור. בדוק שאתה לא בגלישה פרטית.';

function addPage(page) {
  const target = $('target').value;
  const owner = everyTab().find((tab) => pagesOf(tab).some((p) => p.key === page.key));
  if (owner && !owner.removed) return fail(`העמוד הזה כבר נמצא בלשונית "${owner.name}".`);
  const saved = loadTabs();
  let id = target;
  if (owner) {
    id = owner.id;
    saved.removed = saved.removed.filter((other) => other !== id);
  } else {
    if (!id) {
      id = `my-${Date.now().toString(36)}`;
      saved.mine.push({ id, name: $('page-name').value.trim() || page.handle.replace(/^@/, '') });
    }
    saved.pages[id] = [...(saved.pages[id] || []), page.url];
  }
  if (!write(TABS, saved)) return fail(NO_ROOM);
  toast('העמוד נוסף');
  playlist = null;
  openTab(id, target ? page.key : undefined);
  return true;
}

async function addVideo(video) {
  let tab = $('target').value;
  const info = await lookUp(video);
  if (!tab) {
    const author = info.author.toLowerCase();
    tab = author && shownTabs().find((t) => pagesOf(t).some((p) => p.net === video.net && p.handle.toLowerCase() === author))?.id;
  }
  if (!tab || tab === '-') tab = '';
  const others = loadAdded().filter((v) => v.key !== video.key);
  if (!saveAdded([{ ...video, tab, title: info.title }, ...others])) return fail(NO_ROOM);
  toast('הסרטון נוסף');
  playlist = null;
  openTab(tab || ALL, video.key);
  return true;
}

$('add-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('form-msg').textContent = '';
  let { item, short } = typed();
  if (short || item?.kind === 'video') {
    $('submit').disabled = true;
    $('submit').textContent = 'בודק את הקישור…';
  }
  if (short) item = await resolveShort(short);
  let done = false;
  if (item) done = item.kind === 'page' ? addPage(item) : await addVideo(item);
  else if (short?.net === 'tiktok') fail('לא הצלחתי לפענח את הקישור המקוצר. צריך קישור מלא, כזה שכתוב בו video ומספר ארוך.');
  else if (short) fail(`זה קישור מקוצר של ${NETS[short.net].name}, ואי אפשר לדעת ממנו איזה סרטון זה. פתח אותו בספארי, והעתק את הכתובת המלאה מלמעלה.`);
  else if (!$('link').value.trim()) fail('הדבק כאן קישור, או כתוב שם של עמוד.');
  else if (chosenNet() || /[/.]/.test($('link').value)) fail('לא זיהיתי את זה. נסה להדביק קישור לעמוד או לסרטון.');
  else fail('זה נראה כמו שם של עמוד. בחר למטה באיזו רשת הוא.');
  $('submit').disabled = false;
  $('submit').textContent = 'הוספה';
  if (done) $('sheet').close();
});

/* ---------- order and removal ---------- */

function actionButton(text, label, act) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', act);
  return button;
}
function row(name, ...buttons) {
  const li = document.createElement('li');
  const span = document.createElement('span');
  span.textContent = name;
  li.append(span, ...buttons);
  return li;
}

function changeTabs(change) {
  const saved = loadTabs();
  saved.order = everyTab().map((tab) => tab.id);
  change(saved);
  if (!write(TABS, saved)) return toast(NO_ROOM);
  changed = true;
  renderManage();
}
function move(id, step) {
  const shown = shownTabs().map((tab) => tab.id);
  const other = shown[shown.indexOf(id) + step];
  if (!other) return;
  changeTabs((saved) => {
    const a = saved.order.indexOf(id);
    const b = saved.order.indexOf(other);
    [saved.order[a], saved.order[b]] = [saved.order[b], saved.order[a]];
  });
}

let changed = false;
function renderManage() {
  const tabs = everyTab();
  const shown = tabs.filter((tab) => !tab.removed);
  const removed = tabs.filter((tab) => tab.removed);
  $('pages-list').replaceChildren(...shown.map((tab, i) => {
    const up = actionButton('↑', `להזיז את ${tab.name} קדימה`, () => move(tab.id, -1));
    const down = actionButton('↓', `להזיז את ${tab.name} אחורה`, () => move(tab.id, 1));
    up.disabled = i === 0;
    down.disabled = i === shown.length - 1;
    return row(tab.name, up, down,
      actionButton('מחיקה', `מחיקת ${tab.name}`, () => changeTabs((saved) => saved.removed.push(tab.id))));
  }));
  $('removed').hidden = removed.length === 0;
  $('removed-list').replaceChildren(...removed.map((tab) => row(tab.name,
    actionButton('החזרה', `החזרת ${tab.name}`, () => changeTabs((saved) => { saved.removed = saved.removed.filter((id) => id !== tab.id); })))));

  const added = loadAdded();
  $('mine').hidden = added.length === 0;
  $('mine-list').replaceChildren(...added.map((video) => {
    const where = tabs.find((tab) => tab.id === video.tab)?.name;
    const li = row(`${NETS[video.net].name}${where ? ` · ${where}` : ''} · ${video.title || (video.author ? `@${video.author}` : video.id)}`,
      actionButton('מחיקה', 'מחיקת הסרטון', () => {
        saveAdded(loadAdded().filter((v) => v.key !== video.key));
        changed = true;
        renderManage();
      }));
    return li;
  }));
}

$('edit').addEventListener('click', () => {
  dialogOpened();
  changed = false;
  renderManage();
  $('pages-sheet').showModal();
});
$('pages-sheet').addEventListener('close', () => {
  if (changed && view === 'videos') openTab(shownTabs().some((tab) => tab.id === activeTab) ? activeTab : ALL, videos[current]?.key);
});
