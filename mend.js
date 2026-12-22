'use strict';

// Looks at everything that is saved before the app reads it. One broken line must not stop the whole app.
// A broken thing is repaired. If something had to be changed, the original is first copied aside
// under liortv-broken..., so nothing is ever lost. Healthy data is not touched at all.
const mended = []; // the names of what was repaired now

(() => {
  let bad = 0;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const isText = (value) => typeof value === 'string';
  const maybeText = (value) => value === undefined || isText(value);
  const isThing = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
  const isNumber = (from, to) => (value) => Number.isFinite(value) && value >= from && value <= to;
  const isTime = isNumber(0, 8e15);
  const isDay = (value) => {
    if (!isText(value) || !/^\d{4}-\d\d-\d\d$/.test(value) || value < '1900') return false;
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.getMonth() === m - 1 && date.getDate() === d;
  };
  const maybe = (check) => (value) => value === undefined || check(value);
  const freshId = () => `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

  // Puts a sensible value where there is a wrong one.
  const fix = (thing, name, check, value) => {
    if (check(thing[name])) return;
    bad++;
    thing[name] = typeof thing[name] === 'number' && isText(value) && check(`${thing[name]}`) ? `${thing[name]}` : value;
  };
  const list = (each) => (value) => {
    if (!Array.isArray(value)) { bad++; return []; }
    return value.filter((entry) => {
      const good = each(entry);
      if (!good) bad++;
      return good;
    });
  };
  // { name: something }: a line that can't be repaired is left out.
  const map = (each) => (value) => {
    if (!isThing(value)) { bad++; return {}; }
    for (const [name, entry] of Object.entries(value)) if (!each(entry, name)) { bad++; delete value[name]; }
    return value;
  };
  const thing = (repair) => (value) => {
    if (!isThing(value)) { bad++; value = {}; }
    repair(value);
    return value;
  };
  const single = (check) => (value) => (check(value) ? value : undefined);
  // An entry of a list: it has an id, a subject and maybe a date.
  const entry = (repair) => (value) => {
    if (!isThing(value)) return false;
    fix(value, 'id', (id) => isText(id) && id !== '', freshId());
    repair(value);
    return true;
  };
  const subject = (value) => fix(value, 'subject', (name) => isText(name) && name.trim() !== '', 'בלי שם');
  const day = (value) => fix(value, 'date', isDay, today());
  const inside = (value, name, check) => { if (value[name] !== undefined) value[name] = check(value[name]); };

  const parts = list(entry((part) => { fix(part, 'text', isText, 'בלי שם'); }));
  const cards = list(entry((card) => {
    fix(card, 'q', isText, '?');
    fix(card, 'a', isText, '?');
    if (card.level !== undefined && !isNumber(0, 4)(card.level)) { bad++; delete card.level; }
  }));
  const goodPlan = (plan) => isThing(plan) && isDay(plan.date) && Array.isArray(plan.done) && plan.done.every(isText)
    && isThing(plan.days) && Object.entries(plan.days).every(([key, keys]) => isDay(key) && Array.isArray(keys) && keys.every(isText));

  const RULES = {
    exams: list(entry((exam) => {
      subject(exam); day(exam);
      fix(exam, 'kind', (kind) => isText(kind) && kind !== '', 'מבחן');
      fix(exam, 'note', maybeText, '');
      inside(exam, 'parts', parts);
      inside(exam, 'cards', cards);
      if (exam.plan !== undefined && !goodPlan(exam.plan)) { bad++; delete exam.plan; }
    })),
    grades: list(entry((grade) => { subject(grade); day(grade); if (!isNumber(0, 100)(grade.score)) { bad++; grade.score = Math.min(100, Math.max(0, parseFloat(grade.score) || 0)); } })),
    homework: list(entry((work) => { subject(work); day(work); fix(work, 'text', isText, ''); })),
    notes: list(entry((note) => { subject(note); day(note); fix(note, 'text', isText, ''); })),
    terms: list(entry((term) => { subject(term); fix(term, 'word', isText, '?'); fix(term, 'text', isText, ''); })),
    photos: list(entry((photo) => { subject(photo); day(photo); fix(photo, 'text', maybeText, ''); })),
    requests: list(entry((request) => { fix(request, 'text', isText, ''); fix(request, 'at', isTime, Date.now()); })),
    quizzes: list((quiz) => isThing(quiz) && isDay(quiz.day) && isText(quiz.subject) && isNumber(0, 100)(quiz.score)),
    schedule: map((lessons, name) => /^[0-6]$/.test(name) && Array.isArray(lessons) && lessons.every((lesson) => isThing(lesson) && isText(lesson.id) && isText(lesson.subject))),
    goals: map((goal) => isThing(goal) && isText(goal.subject) && goal.subject !== '' && isNumber(0, 100)(goal.goal)),
    hues: map((hue) => isThing(hue) && isText(hue.c) && /^#[\da-f]{6}$/i.test(hue.c)),
    badges: map((when) => isDay(when)),
    rounds: map((count, name) => isDay(name) && isNumber(0, 200)(count)),
    diary: map((log, name) => {
      if (!isDay(name) || !isThing(log)) return false;
      for (const count of ['min', 'cards', 'known']) fix(log, count, maybe(isNumber(0, 1e6)), 0);
      for (const names of ['subjects', 'done']) inside(log, names, list(isText));
      inside(log, 'marks', list((mark) => isThing(mark) && isText(mark.text)));
      return true;
    }),
    days: list(isDay),
    studydays: list(isDay),
    timer: thing((timer) => {
      fix(timer, 'exam', maybeText, '');
      for (const name of ['since', 'step', 'counted', 'saved']) fix(timer, name, maybe(isTime), 0);
      fix(timer, 'before', maybe(isNumber(0, 24 * 36e5)), 0);
    }),
    draft: thing((draft) => { for (const name of ['id', 'subject', 'date', 'text']) fix(draft, name, maybeText, ''); }),
    look: thing((look) => { for (const name of ['bg', 'accent']) fix(look, name, maybeText, 'original'); }),
    alerts: thing((alerts) => fix(alerts, 'key', maybeText, '')),
    backup: thing((backup) => { for (const name of ['at', 'later']) fix(backup, name, maybe(isTime), 0); }),
    visits: single((seen) => isThing(seen) && isTime(seen.others) && isTime(seen.at)),
    level: single(isNumber(0, 1e5)),
    weektarget: single(isNumber(0, 2400)),
    daily: single(isText),
    weekseen: single(isText),
  };

  const keep = (key, text) => {
    try {
      const first = `liortv-broken.${key}`;
      const before = localStorage.getItem(first);
      if (before !== text) localStorage.setItem(before === null ? first : `${first}.${Date.now()}`, text);
      return true;
    } catch { return false; } // no room for a copy
  };
  for (const [name, rule] of Object.entries(RULES)) {
    try {
      const key = `liortv.${name}`;
      const text = localStorage.getItem(key);
      if (text === null) continue;
      let value;
      try { value = JSON.parse(text); } catch {
        if (keep(key, text)) { localStorage.removeItem(key); mended.push(name); }
        continue;
      }
      if (value === null) continue; // the same as nothing
      bad = 0;
      value = rule(value);
      if (value !== undefined && !bad) continue;
      keep(key, text);
      if (value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
      mended.push(name);
    } catch { /* storage is blocked, or no room: the app itself tells about it when something is saved */ }
  }
})();