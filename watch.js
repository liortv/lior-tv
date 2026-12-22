'use strict';

// Sends an email to the owner when the app has an error or was closed in the middle.
// It is loaded first and uses nothing from the other files, so it works also when one of them is broken.
// The message goes through web3forms.com, a free service. The owner gets a key from it by email and pastes it in the settings.
// The key is kept only on the phone, and the address is not in the app at all. Nothing is sent until the alerts are turned on.
const ALERTS = 'liortv.alerts';   // { on, key }
const UNSENT = 'liortv.unsent';   // messages that are waiting for internet
const ALIVE = 'liortv.alive';     // the screen that is open now. Still here at the next start: the app was closed in the middle
const REPORTED = 'liortv.reported'; // { day, list }: what was already reported today

const watcher = {
  read(key, empty) { try { return JSON.parse(localStorage.getItem(key)) ?? empty; } catch { return empty; } },
  write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* no room */ } },
  settings() { return this.read(ALERTS, {}); },
  // Returns the number the service answered with: 200 when it was sent, 0 without internet.
  async post(subject, message) {
    try {
      const answer = await fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: this.settings().key, subject, from_name: 'Lior TV', message }),
        keepalive: true, credentials: 'omit',
      });
      return answer.status;
    } catch { return 0; }
  },
  async send(message) { return await this.post('Lior TV: תקלה', message) === 200; },
  // Only where it happened and what kind it was. Words in quotes or in Hebrew may be something the user wrote, so they are left out.
  clean(text) { return String(text || '').replace(/(["'`“”]).*(["'`“”])/gs, '…').replace(/[\u0590-\u05ff]+/g, '…').slice(0, 160); },
  async report(what, where = '') {
    if (!this.settings().on || !this.settings().key) return;
    const day = new Date().toDateString();
    const before = this.read(REPORTED, {});
    const list = before.day === day && Array.isArray(before.list) ? before.list : [];
    const text = `${what}${where ? `\n${where}` : ''}`;
    if (list.includes(text) || list.length >= 5) return; // the same thing once a day, and never a flood
    this.write(REPORTED, { day, list: [...list, text] });
    const version = document.querySelector('script[src*="?v="]')?.src.split('v=')[1] || '';
    const message = `${text}\nגרסה ${version}, ${new Date().toLocaleString('he-IL')}`;
    if (!await this.send(message)) this.write(UNSENT, [...this.read(UNSENT, []), message].slice(-5));
  },
  async sendWaiting() {
    const waiting = this.read(UNSENT, []);
    if (!Array.isArray(waiting) || !waiting.length || !this.settings().on || !this.settings().key) return;
    localStorage.removeItem(UNSENT);
    const failed = [];
    for (const message of waiting) if (!await this.send(message)) failed.push(message);
    if (failed.length) this.write(UNSENT, [...failed, ...this.read(UNSENT, [])].slice(-5));
  },
  mark() {
    if (document.hidden) localStorage.removeItem(ALIVE);
    else this.write(ALIVE, document.body?.dataset.screen || 'home');
  },
};

window.addEventListener('error', (event) => {
  const el = event.target;
  if (el !== window && el?.tagName) {
    // One of the app's own files didn't load. Without internet that is expected.
    const file = el.tagName === 'SCRIPT' ? el.src : el.tagName === 'LINK' ? el.href : '';
    if (file.startsWith(location.origin) && navigator.onLine) watcher.report('קובץ של האפליקציה לא נטען', file.split('/').pop());
    return;
  }
  if (!event.filename?.startsWith(location.origin)) return; // not from this app
  watcher.report(`שגיאה: ${watcher.clean(event.message)}`, `${event.filename.split('/').pop().split('?')[0]}:${event.lineno}`);
}, true);
// An error that was caught, so that the rest of the app goes on. It is reported like any other.
function reportCaught(error) {
  console.error(error);
  watcher.report(`שגיאה: ${watcher.clean(`${error?.name}: ${error?.message}`)}`, String(error?.stack || '').match(/([\w-]+\.js)[^:\s]*:(\d+)/)?.slice(1, 3).join(':'));
}
window.addEventListener('unhandledrejection', ({ reason }) => {
  const stack = reason?.stack || '';
  if (!stack.includes(location.origin) || /load failed|fetch|network|abort|not ?allowed/i.test(`${reason.name} ${reason.message}`)) return;
  watcher.report(`שגיאה: ${watcher.clean(`${reason.name}: ${reason.message}`)}`, stack.match(/([\w-]+\.js)[^:\s]*:(\d+)/)?.slice(1, 3).join(':'));
});

const closedAt = watcher.read(ALIVE, '');
if (closedAt) watcher.report('האפליקציה נסגרה פתאום באמצע', `מסך: ${closedAt}`);
watcher.mark();
document.addEventListener('visibilitychange', () => { watcher.mark(); if (!document.hidden) watcher.sendWaiting(); });
window.addEventListener('pagehide', () => localStorage.removeItem(ALIVE));
window.addEventListener('pageshow', () => watcher.mark());
window.addEventListener('online', () => watcher.sendWaiting());
watcher.sendWaiting();
