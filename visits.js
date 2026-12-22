'use strict';

// How many times the app was opened, on this phone and on other devices.
// Abacus is a free counter without an account. It only gets "add one": no name, no list, nothing from the app.
const COUNTER = 'https://abacus.jasoncameron.dev';
const COUNTER_NAME = 'ltv-q7m2x9k4w8';
const MINE = 'liortv.mine';     // true: this phone belongs to the owner. 'skip': don't count at all (used for testing)
const VISITS = 'liortv.visits'; // what was seen the last time: { others, at }
const PAUSE = 30 * 60e3;        // coming back after this long is a new visit
let awayAt = 0;

// A phone that already used the app before the counter was added is the owner's phone.
if (read(MINE, null) === null && localStorage.getItem(MINE) === null) write(MINE, read(PASS_OK, false) === true && loadDays().length > 0);
const isMine = () => read(MINE, false) === true;

const askCounter = (what, key) => fetch(`${COUNTER}/${what}/${COUNTER_NAME}/${key}`, { referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
function countVisit() {
  if (location.hostname !== 'liortv.github.io' || read(MINE, false) === 'skip') return;
  askCounter('hit', isMine() ? 'mine' : 'others').catch(() => {}); // without internet the visit is simply not counted
}
async function readCounter(key) {
  const answer = await askCounter('get', key);
  if (answer.status === 404) return 0; // nobody was counted yet
  if (!answer.ok) throw new Error(`${answer.status}`);
  const { value } = await answer.json();
  if (!Number.isFinite(value)) throw new Error('no number');
  return value;
}

async function renderVisits() {
  $('visits-mine').setAttribute('aria-checked', isMine());
  $('visits-text').textContent = 'בודק...';
  try {
    const [mine, others] = await Promise.all([readCounter('mine'), readCounter('others')]);
    $('count-mine').textContent = mine;
    $('count-others').textContent = others;
    const before = read(VISITS, null);
    const fresh = before ? Math.max(0, others - before.others) : 0;
    $('visits-text').textContent = !before ? 'מעכשיו אראה לך כאן אם נוספו כניסות ממכשירים אחרים.'
      : fresh ? `מאז שבדקת ב-${dayText(before.at)} נוספו ממכשירים אחרים: ${fresh}.` : `אין כניסות חדשות ממכשירים אחרים מאז ${dayText(before.at)}.`;
    $('visits-text').classList.toggle('warn', fresh > 0);
    write(VISITS, { others, at: Date.now() });
  } catch {
    $('count-mine').textContent = $('count-others').textContent = '?';
    $('visits-text').classList.remove('warn');
    $('visits-text').textContent = 'אי אפשר לבדוק עכשיו. אולי אין אינטרנט, או שהשירות לא זמין. נסה שוב אחר כך.';
  }
}
$('visits-mine').addEventListener('click', () => {
  const mine = !isMine();
  if (!write(MINE, mine)) return toast(NO_ROOM);
  $('visits-mine').setAttribute('aria-checked', mine);
  toast(mine ? 'מהכניסה הבאה זה ייספר כטלפון שלך' : 'מהכניסה הבאה זה ייספר כמכשיר אחר');
});
$('visits-again').addEventListener('click', renderVisits);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) awayAt = Date.now();
  else if (awayAt && Date.now() - awayAt > PAUSE) countVisit();
});
countVisit();
