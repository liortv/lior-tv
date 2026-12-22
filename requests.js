'use strict';

// Requests for changes in the app: [{ id, text, at, done }]. Kept only on the phone, until they are copied.
const REQUESTS = 'liortv.requests';

function loadRequests() {
  const list = read(REQUESTS, []);
  return Array.isArray(list) ? list : [];
}
const openRequests = () => loadRequests().filter((request) => !request.done);

function saveRequests(list) {
  if (!write(REQUESTS, list)) { toast(NO_ROOM); return false; }
  renderRequests();
  return true;
}

function requestCount() {
  const count = openRequests().length;
  return count === 0 ? 'מה לתקן או להוסיף' : count === 1 ? 'בקשה פתוחה אחת' : `${count} בקשות פתוחות`;
}

function dayText(at) {
  const date = new Date(at);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

function requestCard(request) {
  const li = make('li', `glass card${request.done ? ' done' : ''}`);
  const buttons = make('div', 'card-buttons');
  const add = (text, act) => {
    const button = make('button', '', text);
    button.type = 'button';
    wordTip(button, text);
    button.setAttribute('aria-label', `${text}: ${request.text}`);
    button.addEventListener('click', act);
    buttons.append(button);
  };
  add(request.done ? 'עוד לא בוצעה' : 'בוצעה', () => {
    saveRequests(loadRequests().map((r) => (r.id === request.id ? { ...r, done: !r.done } : r)));
  });
  add('מחיקה', () => {
    const before = loadRequests();
    if (saveRequests(before.filter((r) => r.id !== request.id))) toast('הבקשה נמחקה', () => saveRequests(before));
  });
  li.append(make('p', 'request-text', request.text), make('p', '', dayText(request.at)), buttons);
  return li;
}

function renderRequests() {
  const open = openRequests();
  const done = loadRequests().filter((request) => request.done);
  $('request-copy').hidden = !open.length;
  $('request-copy').textContent = open.length === 1 ? 'העתק את הבקשה' : `העתק הכול (${open.length})`;
  const parts = [];
  for (const [title, list] of [['בקשות פתוחות', open], ['בוצעו', done]]) {
    if (!list.length) continue;
    const ul = make('ul', 'cards');
    ul.append(...list.map(requestCard));
    parts.push(make('h2', 'group', title), ul);
  }
  if (!parts.length) parts.push(make('p', 'request-help', 'הבקשות נשמרות בטלפון. כשתרצה, תעתיק את כולן ותדביק אותן בשיחה עם Claude.'));
  $('request-list').replaceChildren(...parts);
}

$('request-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('request-text').value.trim();
  if (!text) {
    toast('כתוב קודם מה לתקן או להוסיף.');
    return;
  }
  if (!saveRequests([{ id: `${Date.now()}`, text, at: Date.now(), done: false }, ...loadRequests()])) return;
  $('request-text').value = '';
  $('request-text').blur(); // closes the keyboard
  toast('הבקשה נשמרה');
});

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // The old way, for when the new one is refused.
    const box = make('textarea');
    box.value = text;
    box.readOnly = true;
    box.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* reported below */ }
    box.remove();
    return copied;
  }
}

$('request-copy').addEventListener('click', async () => {
  const open = openRequests().reverse(); // oldest first
  const text = ['הבקשות שלי לאפליקציה Lior TV:', ...open.map((request, i) => `${i + 1}. ${request.text} (${dayText(request.at)})`)].join('\n');
  toast(await copyText(text) ? 'הועתק. עכשיו אפשר להדביק בשיחה.' : 'ההעתקה לא הצליחה. נסה שוב.');
});
