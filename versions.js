'use strict';

// All the versions, the newest first. Each one except the newest is kept as a file of its own: v21.html and so on.
// They all use the same saved data, so changing between them never moves or deletes anything.
const VERSIONS = [
  { v: 23, date: '2026-12-23', text: 'בדיקת אבטחה, כתב ברור יותר, והגנה מפני מידע פגום או טקסט ארוך מדי.' },
  { v: 22, date: '2026-12-23', text: 'מסך גרסאות: אפשר לעבור לגרסה קודמת ולחזור.' },
  { v: 21, date: '2026-12-23', text: 'תוכנית לימוד, חזרה של דקה, מילון, תמונות מהלוח וספירת ימי חופש.' },
  { v: 20, date: '2026-12-23', text: 'הסרטונים ירדו. נוספו תגים, מטרה שבועית, גרף ציונים ומידע על החגים.' },
  { v: 19, date: '2026-12-22', text: 'מייל אוטומטי כשיש תקלה באפליקציה.' },
  { v: 18, date: '2026-12-22', text: 'מה ללמוד עכשיו, שאלה של היום, מצב ריכוז וספירה לחגים.' },
  { v: 17, date: '2026-12-22', text: 'מסך בית מסודר, הסבר מתחת לכל כפתור, מבחן תרגול וסיכום שבועי.' },
  { v: 16, date: '2026-12-22', text: 'מערכת שעות, מחברת סיכומים, גרף לימוד ויעדים.' },
  { v: 15, date: '2026-12-22', text: 'גיבוי ושחזור, כרטיסיות וצבע לכל מקצוע.' },
  { v: 14, date: '2026-12-22', text: 'מסך סיסמה, ציונים ושיעורי בית.' },
  { v: 13, date: '2026-12-22', text: 'רשימת מה ללמוד לכל מבחן, טיימר לימוד ורצף ימי לימוד.' },
  { v: 12, date: '2026-12-22', text: 'מסך גלה, היסטוריה, צבעים לבחירה ורקע חי.' },
  { v: 11, date: '2026-12-22', text: 'מסך בקשות, רצף ימים עם אש וסיכום שבועי של סרטונים.' },
  { v: 10, date: '2026-12-22', text: 'מועדפים, חיפוש ותיקון היציאה מהסרטונים.' },
];
const LAST_WITH_VIDEOS = 19;
const isOld = () => Boolean(window.OLD_VERSION);

let changing = false;
async function runVersion(number) {
  if (changing) return;
  changing = true;
  try {
    const page = await fetch(`v${number}.html`, { cache: 'no-store' });
    if (!page.ok) throw new Error('missing');
    localStorage.setItem('liortv-run', number);
    location.replace(`v${number}.html`);
  } catch { toast('הגרסה לא נטענה. בדוק שיש אינטרנט ונסה שוב.'); }
  changing = false;
}

function renderVersions() {
  const top = make('div', 'glass card');
  top.append(make('h3', '', isOld() ? `אתה בגרסה ${VERSION}` : `אתה בגרסה הכי חדשה (${VERSION})`),
    make('p', '', 'המעבר לא מוחק ולא משנה את המידע שלך. דברים שנוספו אחרי הגרסה שבחרת לא יופיעו בה, אבל יחכו לך כשתחזור.'));
  if (isOld()) {
    const back = tip(make('button', 'primary', 'חזור לגרסה הכי חדשה'), 'המידע שלך נשאר כמו שהוא');
    back.type = 'button';
    back.addEventListener('click', () => window.toNewest());
    top.append(back);
  } else top.append(make('p', 'note', 'בגרסה ישנה יש למטה כפתור "חזור לגרסה הכי חדשה".'));
  const list = make('ul', 'cards');
  list.append(...VERSIONS.map(({ v, date, text }) => {
    const li = make('li', `glass card${v === VERSION ? ' version-now' : ''}`);
    li.append(make('h3', '', `גרסה ${v}`), make('p', '', dateText(date)), make('p', 'version-text', text));
    if (v === VERSION) li.append(make('b', '', '✓ הגרסה שפתוחה עכשיו'));
    else {
      const button = tip(make('button', 'quiet', `לעבור לגרסה ${v}`), v <= LAST_WITH_VIDEOS ? 'גרסה שעוד יש בה סרטונים' : 'פותח את הגרסה הזאת');
      button.type = 'button';
      button.addEventListener('click', () => runVersion(v));
      li.append(button);
    }
    return li;
  }));
  $('version-list').replaceChildren(top, make('h2', 'group', 'כל הגרסאות'), list);
}
