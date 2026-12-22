'use strict';

// The other two parts of the notebook: the dictionary and the pictures of the board.
// The pictures themselves are too big for the usual place, so they are in the phone's own database, by the same id.
const TERMS = 'liortv.terms';   // [{ id, subject, word, text }]
const PHOTOS = 'liortv.photos'; // [{ id, subject, date, text, w, h }]
const PHOTO_SIDE = 1800;        // the long side of a saved picture: small enough for the phone, and still easy to read
const THUMB_SIDE = 420;

let notebookPart = 'notes'; // notes, photos or terms

const ofSubject = (key, subject) => loadList(key).filter((entry) => sameName(entry.subject) === sameName(subject));
const photosText = (count) => (count === 1 ? 'תמונה אחת' : `${count} תמונות`);
const termsText = (count) => (count === 1 ? 'מושג אחד' : `${count} מושגים`);
function notebookText() {
  const [notes, photos, terms] = [NOTES, PHOTOS, TERMS].map((key) => loadList(key).length);
  return [notes ? notesText(notes) : '', photos ? photosText(photos) : '', terms ? termsText(terms) : ''].filter(Boolean).join(', ') || 'עוד ריקה';
}
function renderParts() {
  $('notebook-parts').replaceChildren(...[['notes', 'סיכומים', NOTES], ['photos', 'תמונות', PHOTOS], ['terms', 'מילון', TERMS]].map(([part, name, key]) => {
    const count = notebook ? ofSubject(key, notebook).length : 0;
    const button = make('button', '', count ? `${name} (${count})` : name);
    button.type = 'button';
    button.setAttribute('aria-pressed', part === notebookPart);
    button.addEventListener('click', () => { notebookPart = part; renderNotebook(); });
    return button;
  }));
  $('add-note').hidden = notebookPart === 'photos'; // there the two buttons are on the screen itself
  $('add-note').setAttribute('aria-label', notebookPart === 'terms' ? 'הוספת מושג' : 'הוספת סיכום');
  $('photo-tools').hidden = notebookPart !== 'photos';
}

/* ---------- the dictionary ---------- */

let editingTerm = {};

function drawTerms() {
  const terms = (notebook ? ofSubject(TERMS, notebook) : []).sort((a, b) => a.word.localeCompare(b.word, 'he'));
  if (!terms.length) {
    $('notebook-list').replaceChildren(emptyCard(notebook ? `אין עוד מושגים ב${notebook}` : 'המילון ריק', 'לחץ על הפלוס למעלה כדי להוסיף מילה והסבר.'));
    return;
  }
  const list = make('ul', 'cards');
  list.append(...terms.map((term) => {
    const li = paint(make('li', 'glass card tinted'), term.subject);
    const word = make('h3', '', term.word);
    const text = make('p', 'note-text', term.text);
    word.dir = text.dir = 'auto';
    const foot = make('div', 'work-foot');
    foot.append(textButton('עריכה', `עריכה: ${term.word}`, () => openTerm(term)),
      textButton('מחיקה', `מחיקה: ${term.word}`, () => {
        if (!saveList(TERMS, loadList(TERMS).filter((t) => t.id !== term.id), drawNotes)) return;
        toast('נמחק', () => saveList(TERMS, [...loadList(TERMS), term], drawNotes));
      }));
    li.append(word, text, foot);
    return li;
  }));
  $('notebook-list').replaceChildren(make('p', 'deck-known', termsText(terms.length)), list);
}
function openTerm(term = {}) {
  editingTerm = term;
  fillSubjects();
  $('term-title').textContent = term.id ? 'עריכת מושג' : 'מושג חדש';
  $('term-subject').value = term.subject ?? notebook;
  $('term-word').value = term.word || '';
  $('term-text').value = term.text || '';
  $('term-msg').textContent = '';
  $('term-sheet').showModal();
}
$('term-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const subject = cleanName($('term-subject').value);
  const word = cleanName($('term-word').value);
  const text = $('term-text').value.trim();
  if (!hasName(subject) || !word || !text) {
    $('term-msg').textContent = !hasName(subject) ? 'צריך לכתוב מקצוע.' : !word ? 'צריך לכתוב מילה.' : 'צריך לכתוב הסבר.';
    return;
  }
  const list = loadList(TERMS);
  const same = list.find((t) => t.id !== editingTerm.id && sameName(t.subject) === sameName(subject) && plainText(t.word) === plainText(word));
  if (same) {
    $('term-msg').textContent = 'המילה הזאת כבר נמצאת במילון של המקצוע.';
    return;
  }
  const term = { id: editingTerm.id || newId(), subject, word, text };
  const next = editingTerm.id ? list.map((t) => (t.id === term.id ? term : t)) : [...list, term];
  if (!saveList(TERMS, next, () => {})) {
    $('term-msg').textContent = 'השמירה לא הצליחה.';
    return;
  }
  notebook = subject;
  drawNotes();
  if (editingTerm.id) return $('term-sheet').close();
  // Stays open for the next word.
  $('term-word').value = $('term-text').value = $('term-msg').textContent = '';
  $('term-title').textContent = 'נוסף! אפשר להוסיף עוד';
  $('term-word').focus();
});
wireSheet('term');

/* ---------- where the pictures are kept ---------- */

let photoBase = null;
function photoDb() {
  photoBase ||= new Promise((done, fail) => {
    const asked = indexedDB.open('liortv', 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore('photos', { keyPath: 'id' });
    asked.onsuccess = () => {
      asked.result.onclose = () => { photoBase = null; };
      done(asked.result);
    };
    asked.onerror = () => fail(asked.error);
  }).catch((error) => { photoBase = null; throw error; });
  return photoBase;
}
// One action on the pictures. Done only when it is really written.
async function photoAct(mode, act, again = true) {
  try {
    const db = await photoDb();
    return await new Promise((done, fail) => {
      const work = db.transaction('photos', mode);
      const asked = act(work.objectStore('photos'));
      work.oncomplete = () => done(asked.result);
      work.onerror = work.onabort = () => fail(work.error);
    });
  } catch (error) {
    // After a long time in the background the iPhone may close the database, and then it has to be opened again.
    if (!again || error?.name !== 'InvalidStateError') throw error;
    photoBase = null;
    return photoAct(mode, act, false);
  }
}
const getPhoto = (id) => photoAct('readonly', (store) => store.get(id));
const putPhoto = (photo) => photoAct('readwrite', (store) => store.put(photo));
const dropPhoto = (id) => photoAct('readwrite', (store) => store.delete(id));
const pictureUrl = (bytes) => URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));

// Pictures that no longer belong to anything, for example when the app was closed right after deleting.
async function sweepPhotos() {
  let list = null;
  try { list = JSON.parse(localStorage.getItem(PHOTOS)); } catch { /* not readable: nothing is deleted */ }
  if (!Array.isArray(list)) return;
  const keep = new Set(list.map((photo) => photo.id));
  const ids = await photoAct('readonly', (store) => store.getAllKeys());
  for (const id of ids) if (!keep.has(id) && Number(id.slice(0, 13)) < Date.now() - 60e3) await dropPhoto(id);
}

/* ---------- a new picture ---------- */

let newPhoto = null;     // { data, thumb, w, h } of a picture that wasn't saved yet
let editingPhoto = null; // the one whose details are being changed

// Drawing it again makes it small, and also leaves out the place where it was taken.
async function shrink(image, side) {
  const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = make('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
  const size = { w: canvas.width, h: canvas.height };
  canvas.width = canvas.height = 0; // gives the memory back at once
  if (!blob) throw new Error('no picture');
  return { bytes: await blob.arrayBuffer(), ...size };
}
async function takePhoto(file) {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const { bytes, w, h } = await shrink(image, PHOTO_SIDE);
    const small = await shrink(image, THUMB_SIDE);
    newPhoto = { data: bytes, thumb: small.bytes, w, h };
    openPhotoSheet();
  } catch { toast('לא הצלחתי לפתוח את התמונה. נסה תמונה אחרת.'); } finally { URL.revokeObjectURL(address); }
}
for (const id of ['photo-camera', 'photo-gallery']) {
  $(id).addEventListener('change', () => {
    const [file] = $(id).files;
    if (!file) return;
    toast('מכין את התמונה...');
    takePhoto(file).finally(() => { $(id).value = ''; });
  });
}
function openPhotoSheet(photo = null) {
  editingPhoto = photo;
  if (photo) newPhoto = null;
  fillSubjects();
  $('photo-title').textContent = photo ? 'פרטי התמונה' : 'שמירת התמונה';
  $('photo-preview').hidden = !newPhoto;
  if (newPhoto) $('photo-preview').src = pictureUrl(newPhoto.thumb);
  $('photo-subject').value = photo ? photo.subject : notebook;
  $('photo-date').value = photo ? photo.date : dayKey();
  $('photo-text').value = photo?.text || '';
  $('photo-msg').textContent = '';
  $('photo-sheet').showModal();
}
$('photo-preview').addEventListener('load', () => URL.revokeObjectURL($('photo-preview').src));
onSubmit('photo-form', 'photo-msg', async () => {
  const subject = cleanName($('photo-subject').value);
  const date = $('photo-date').value;
  if (!hasName(subject) || dateProblem(date)) return hasName(subject) ? dateProblem(date) : 'צריך לכתוב מקצוע.';
  const text = $('photo-text').value.trim();
  if (editingPhoto) {
    const { id } = editingPhoto;
    if (!saveList(PHOTOS, loadList(PHOTOS).map((p) => (p.id === id ? { ...p, subject, date, text } : p)), () => {})) return 'השמירה לא הצליחה.';
  } else {
    if (!newPhoto) return 'התמונה כבר לא כאן. סגור ונסה שוב.';
    const { data, thumb, w, h } = newPhoto;
    const id = newId();
    try { await putPhoto({ id, data, thumb }); } catch { return 'אין מספיק מקום בטלפון, או שהשמירה חסומה.'; }
    if (!saveList(PHOTOS, [...loadList(PHOTOS), { id, subject, date, text, w, h }], () => {})) {
      dropPhoto(id).catch(() => {});
      return 'השמירה לא הצליחה.';
    }
    newPhoto = null;
  }
  notebook = subject;
  notebookPart = 'photos';
  $('photo-sheet').close();
  drawNotes();
  toast('התמונה נשמרה');
  return '';
});
wireSheet('photo');

/* ---------- looking at the pictures ---------- */

function drawPhotos() {
  const photos = (notebook ? ofSubject(PHOTOS, notebook) : []).sort(byDate).reverse();
  if (!photos.length) {
    $('notebook-list').replaceChildren(emptyCard(notebook ? `אין עוד תמונות ב${notebook}` : 'אין עוד תמונות', 'צלם את הלוח בכיתה, או בחר תמונה מהגלריה.'));
    return;
  }
  const list = tip(make('ul', 'photos'), 'לחיצה פותחת את התמונה בגדול');
  list.append(...photos.map((photo) => {
    const li = make('li');
    const button = paint(make('button', 'photo'), photo.subject);
    button.type = 'button';
    button.setAttribute('aria-label', `תמונה מ${dateText(photo.date)}${photo.text ? `: ${photo.text}` : ''}`);
    const image = make('img');
    image.alt = '';
    getPhoto(photo.id).then((saved) => {
      if (!saved) throw new Error('missing');
      image.src = pictureUrl(saved.thumb);
      image.addEventListener('load', () => URL.revokeObjectURL(image.src));
    }).catch(() => { image.replaceWith(make('span', 'photo-missing', 'התמונה לא נמצאה')); });
    const words = make('span', 'photo-words');
    words.append(make('b', '', dateText(photo.date)), ...(photo.text ? [make('span', '', photo.text)] : []));
    button.append(image, words);
    button.addEventListener('click', () => viewPhoto(photo));
    li.append(button);
    return li;
  }));
  $('notebook-list').replaceChildren(make('p', 'deck-known', photosText(photos.length)), list);
}

let viewed = null;
async function viewPhoto(photo) {
  viewed = photo;
  $('view-image').removeAttribute('src');
  $('view-image').classList.remove('big');
  $('view-image').alt = photo.text || 'תמונה של הלוח';
  $('view-text').textContent = [photo.subject, dateText(photo.date), photo.text].filter(Boolean).join(' · ');
  $('view-sheet').showModal();
  try {
    const saved = await getPhoto(photo.id);
    if (viewed === photo) $('view-image').src = pictureUrl(saved.data);
  } catch { $('view-text').textContent = 'התמונה לא נמצאה בטלפון.'; }
}
$('view-image').addEventListener('load', () => URL.revokeObjectURL($('view-image').src));
// A tap makes it big around the place that was touched.
$('view-image').addEventListener('click', (event) => {
  const image = $('view-image');
  const box = image.getBoundingClientRect();
  const [x, y] = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height];
  const room = $('view-room');
  if (!image.classList.toggle('big')) return;
  const now = image.getBoundingClientRect();
  const frame = room.getBoundingClientRect();
  room.scrollBy(now.left + x * now.width - (frame.left + frame.width / 2), now.top + y * now.height - (frame.top + frame.height / 2));
});
$('view-edit').addEventListener('click', () => {
  const photo = viewed;
  $('view-sheet').close();
  openPhotoSheet(photo);
});
$('view-delete').addEventListener('click', () => {
  const photo = viewed;
  if (!saveList(PHOTOS, loadList(PHOTOS).filter((p) => p.id !== photo.id), drawNotes)) return;
  $('view-sheet').close();
  // The picture itself goes only after it is too late for "undo".
  const gone = setTimeout(() => dropPhoto(photo.id).catch(() => {}), 8000);
  toast('התמונה נמחקה', () => {
    clearTimeout(gone);
    saveList(PHOTOS, [...loadList(PHOTOS), photo], drawNotes);
  });
});
$('view-sheet').addEventListener('close', () => { viewed = null; $('view-image').removeAttribute('src'); });
wireSheet('view');

$('add-note').addEventListener('click', () => (notebookPart === 'terms' ? openTerm() : openNote()));

/* ---------- the pictures in the backup ---------- */

const toText = (bytes) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(new Blob([bytes], { type: 'image/jpeg' }));
});
const toBytes = (text) => Uint8Array.from(atob(text.slice(text.indexOf(',') + 1)), (letter) => letter.charCodeAt(0)).buffer;

// The pictures as pieces of the file: "id":["picture","small picture"]
async function photosForBackup() {
  const parts = [];
  let missing = 0;
  for (const { id } of loadList(PHOTOS)) {
    try {
      const saved = await getPhoto(id);
      parts.push(`${parts.length ? ',' : ''}${JSON.stringify(id)}:${JSON.stringify([await toText(saved.data), await toText(saved.thumb)])}`);
    } catch { missing++; }
  }
  return { parts, missing };
}
async function restorePhotos(photos) {
  for (const [id, [data, thumb]] of photos) await putPhoto({ id, data: toBytes(data), thumb: toBytes(thumb) });
}
