'use strict';

// Flash cards. They are kept inside their exam: exam.cards = [{ id, q, a, level }]
// level: missing = never asked, 0 = didn't know last time, 1 to 4 = known that many times in a row.
let deck = '';        // the exam whose cards are open
let asked = [];       // ids of the last cards that were shown
let editingCard = null;

const cardsOf = (id) => exams.find((exam) => exam.id === id)?.cards || [];
const cardsText = (count) => (count === 0 ? 'עוד אין כרטיסיות' : count === 1 ? 'כרטיסייה אחת' : `${count} כרטיסיות`);
const saveCards = (id, cards) => saveExam(id, { cards });

function decks() {
  const past = exams.filter((exam) => !upcoming().includes(exam) && (!exam.done || exam.cards?.length)).sort(byDate).reverse();
  return [...upcoming(), ...past];
}
function allCardsText() { return cardsText(exams.reduce((sum, exam) => sum + (exam.cards?.length || 0), 0)); }
function openCards(id) {
  deck = id;
  go('cards');
}

/* ---------- which card comes next ---------- */

// What wasn't known comes back much more often than what was.
const WEIGHTS = [10, 3, 1.5, 0.8, 0.4];
const weight = (card) => (card.level === undefined ? 4 : WEIGHTS[Math.min(card.level, 4)]);

// Some of the cards, without repeats. What wasn't known has a much better chance to be in, and to be early.
function pickCards(cards, count) {
  return cards.map((card) => ({ card, luck: Math.random() ** (1 / weight(card)) })).sort((a, b) => b.luck - a.luck).slice(0, count).map(({ card }) => card);
}

function nextCard(cards) {
  const rest = Math.min(2, cards.length - 1); // the last ones wait a little, so a card doesn't return at once
  const waiting = rest ? asked.slice(-rest) : [];
  const options = cards.filter((card) => !waiting.includes(card.id));
  let point = Math.random() * options.reduce((sum, card) => sum + weight(card), 0);
  return options.find((card) => (point -= weight(card)) < 0) || options[options.length - 1];
}

/* ---------- the screen ---------- */

function renderCards() {
  const list = decks();
  if (!list.some((exam) => exam.id === deck)) deck = list[0]?.id || '';
  $('deck-names').replaceChildren(...list.map((exam) => {
    const button = paint(make('button', '', exam.subject), exam.subject);
    button.type = 'button';
    button.setAttribute('aria-pressed', exam.id === deck);
    button.addEventListener('click', () => { deck = exam.id; renderCards(); });
    return button;
  }));
  $('deck-tools').hidden = !deck;
  if (!deck) {
    $('deck-play').replaceChildren(emptyCard('אין מבחנים בלוח', 'כרטיסיות שייכות למבחן. קודם הוסף מבחן בלוח המבחנים.'));
    $('deck-list').replaceChildren();
    $('known').hidden = true;
    return;
  }
  asked = [];
  showCard();
  drawDeckList();
}

function showCard() {
  const cards = cardsOf(deck);
  if (!cards.length) {
    $('deck-play').replaceChildren(emptyCard('עוד אין כרטיסיות', 'הוסף אחת, או הדבק הרבה בבת אחת.'));
    return;
  }
  const { subject } = exams.find((exam) => exam.id === deck);
  const card = nextCard(cards);
  asked = [...asked, card.id].slice(-2);

  const known = cards.filter((c) => c.level > 0).length;
  const bar = progressBar();
  bar.firstChild.style.width = `${(known / cards.length) * 100}%`;

  $('deck-play').replaceChildren(make('p', 'deck-known', `ידעת ${known} מתוך ${cards.length}`), bar, ...flipCard(subject, card, (knew) => {
    if (!answerCard(deck, card.id, knew)) return;
    showCard();
    drawDeckList();
  }));
}

// Everything that has to be written down after an answer: the level of the card, the diary and the study plan.
function answerCard(id, cardId, knew) {
  const exam = exams.find((e) => e.id === id);
  if (!exam) return false;
  if (!saveCards(id, cardsOf(id).map((c) => (c.id === cardId ? { ...c, level: knew ? Math.min((c.level || 0) + 1, 4) : 0 } : c)))) return false;
  logCard(exam.subject, knew);
  planMark(id, `c:${cardId}`);
  return true;
}

// The card that turns over, and under it the two answers.
function flipCard(subject, card, answered) {
  const button = paint(make('button', 'flip-card'), subject);
  button.type = 'button';
  const inner = make('span', 'flip');
  const face = (side, name, text) => {
    const box = make('span', `face ${side}`);
    const words = make('span', text.length > 90 ? 'face-text long' : 'face-text', text);
    words.dir = 'auto';
    box.append(make('small', '', name), words);
    return box;
  };
  const front = face('front', 'שאלה', card.q);
  const back = face('back', 'תשובה', card.a);
  back.setAttribute('aria-hidden', 'true');
  inner.append(front, back);
  button.append(inner);

  const hint = make('p', 'flip-hint', 'נסה לענות, ואז גע בכרטיס');
  const answers = make('div', 'answers');
  const answer = (name, text, knew, hint) => {
    const choice = tip(make('button', name, text), hint);
    choice.type = 'button';
    choice.addEventListener('click', () => answered(knew));
    return choice;
  };
  answers.append(answer('knew', 'ידעתי', true, 'יחזור פחות'), answer('missed', 'לא ידעתי', false, 'יחזור יותר'));
  answers.hidden = true;
  button.addEventListener('click', () => {
    const turned = button.classList.toggle('turned');
    front.setAttribute('aria-hidden', turned);
    back.setAttribute('aria-hidden', !turned);
    answers.hidden = false; // after the answer was seen once, the buttons stay
    hint.hidden = true;
  });
  return [button, hint, answers];
}

// How much of every subject is already known: the cards whose last answer was right, out of all its cards.
function renderKnown() {
  const subjects = new Map();
  exams.forEach((exam) => { if (exam.cards?.length && !subjects.has(sameName(exam.subject))) subjects.set(sameName(exam.subject), exam.subject); });
  const list = [...subjects.values()].map((name) => {
    const cards = cardsAbout(name);
    return { name, cards, known: cards.filter((card) => card.level > 0).length };
  }).sort((a, b) => a.name.localeCompare(b.name, 'he'));
  $('known').hidden = !list.length;
  $('known-list').replaceChildren(...list.map(({ name, cards, known }) => {
    const li = paint(make('li'), name);
    const top = make('div', 'known-top');
    top.append(subjectName('b', name), make('strong', '', `${Math.round((known / cards.length) * 100)}%`));
    const bar = make('span', 'goal-bar');
    const fill = make('i');
    fill.style.width = `${(known / cards.length) * 100}%`;
    bar.append(fill);
    const fresh = cards.filter((card) => card.level === undefined).length;
    li.append(top, bar, make('small', '', `ידעת ${known} מתוך ${cardsText(cards.length)}${fresh ? `, ${fresh === 1 ? 'אחת עוד לא נשאלה' : `${fresh} עוד לא נשאלו`}` : ''}`));
    return li;
  }));
}

function drawDeckList() {
  renderKnown();
  const cards = cardsOf(deck);
  const id = deck;
  $('deck-count').textContent = cards.length ? cardsText(cards.length) : '';
  const rows = make('ul', 'cards');
  rows.append(...cards.map((card) => {
    const li = make('li', 'glass card card-row');
    const words = make('div', 'card-words');
    const question = make('strong', '', card.q);
    const reply = make('p', '', card.a);
    question.dir = reply.dir = 'auto';
    words.append(question, reply);
    const state = card.level === undefined ? '' : card.level ? 'ידעתי' : 'לא ידעתי';
    const foot = make('div', 'work-foot');
    foot.append(make('span', state ? 'left' : 'left empty-left', state), textButton('עריכה', `עריכה: ${card.q}`, () => openCard(card)),
      textButton('מחיקה', `מחיקה: ${card.q}`, () => {
        const at = cardsOf(id).findIndex((c) => c.id === card.id);
        const gone = cardsOf(id)[at];
        if (!gone || !saveCards(id, cardsOf(id).filter((c) => c.id !== card.id))) return;
        refreshCards();
        toast('נמחק', () => {
          const back = [...cardsOf(id)];
          back.splice(at, 0, gone);
          if (saveCards(id, back)) refreshCards();
        });
      }));
    li.append(words, foot);
    return li;
  }));
  $('deck-list').replaceChildren(rows);
}
function refreshCards() { if (view === 'cards') renderCards(); }

/* ---------- one card ---------- */

function openCard(card = null) {
  editingCard = card;
  $('card-title').textContent = card ? 'עריכת כרטיסייה' : 'כרטיסייה חדשה';
  $('card-q').value = card?.q || '';
  $('card-a').value = card?.a || '';
  $('card-msg').textContent = '';
  $('card-sheet').showModal();
}
$('card-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const q = $('card-q').value.trim();
  const a = $('card-a').value.trim();
  if (!q || !a) {
    $('card-msg').textContent = q ? 'צריך לכתוב תשובה.' : 'צריך לכתוב שאלה.';
    return;
  }
  const cards = cardsOf(deck);
  const next = editingCard ? cards.map((c) => (c.id === editingCard.id ? { ...c, q, a } : c)) : [...cards, { id: newId(), q, a }];
  if (!saveCards(deck, next)) return;
  refreshCards();
  if (editingCard) return $('card-sheet').close();
  // Stays open for the next one.
  $('card-form').reset();
  $('card-msg').textContent = '';
  $('card-title').textContent = 'נוספה! אפשר להוסיף עוד';
  $('card-q').focus();
});
wireSheet('card');
$('card-add').addEventListener('click', () => openCard());

/* ---------- many cards at once ---------- */

// "question - answer". A dash with spaces around it wins, so 3-5 or תל-אביב stay whole.
const CARD_MOST = 500; // the longest question or answer
function readCards(text) {
  const cards = [];
  const unclear = [];
  const long = [];
  text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').split(/\r?\n/).forEach((raw) => {
    const line = raw.trim().replace(/^(?:[-*•–—]\s+|\d+[.)]\s+)/, '');
    if (!line) return;
    const match = line.match(/^(.+?)\s+[-–—־]+\s+(.+)$/) || line.match(/^([^\t]+)\t+(.+)$/) || line.match(/^(.+?)\s*[-–—]\s*(.+)$/);
    if (match && Math.max(match[1].length, match[2].length) > CARD_MOST) long.push(line);
    else if (match) cards.push({ q: match[1].trim(), a: match[2].trim() });
    else unclear.push(line);
  });
  return { cards, unclear, long };
}
function previewPaste() {
  const { cards, unclear, long } = readCards($('paste-text').value);
  const tooLong = !long.length ? '' : `${long.length === 1 ? 'שורה אחת ארוכה' : `${long.length} שורות ארוכות`} מדי: עד ${CARD_MOST} תווים בכל צד.`;
  const bad = !unclear.length ? '' : unclear.length === 1 ? 'בשורה אחת חסר מקף.' : `ב-${unclear.length} שורות חסר מקף.`;
  $('paste-found').textContent = [cards.length ? `מצאתי ${cardsText(cards.length)}.` : '', bad, tooLong].filter(Boolean).join(' ');
}
$('paste-open').addEventListener('click', () => {
  $('paste-text').value = '';
  $('paste-msg').textContent = '';
  previewPaste();
  $('paste-sheet').showModal();
});
$('paste-text').addEventListener('input', previewPaste);
$('paste-read').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) throw new Error('empty');
    $('paste-text').value = `${$('paste-text').value.trim()}\n${text}`.trim();
    $('paste-msg').textContent = '';
    previewPaste();
  } catch { $('paste-msg').textContent = 'לא הצלחתי לקרוא. לחץ לחיצה ארוכה בתוך התיבה ובחר "הדבק".'; }
});
$('paste-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const { cards, unclear, long } = readCards($('paste-text').value);
  const left = [...unclear, ...long];
  if (!cards.length) {
    $('paste-msg').textContent = long.length ? 'השורות ארוכות מדי. אפשר לקצר אותן או לחלק לכמה כרטיסיות.' : 'כל שורה צריכה להיות בצורה: שאלה - תשובה';
    return;
  }
  const have = new Set(cardsOf(deck).map((card) => `${card.q}\n${card.a}`));
  const fresh = cards.filter((card) => {
    const key = `${card.q}\n${card.a}`;
    return !have.has(key) && have.add(key);
  });
  if (!saveCards(deck, [...cardsOf(deck), ...fresh.map((card) => ({ id: newId(), ...card }))])) return;
  refreshCards();
  const same = cards.length - fresh.length;
  const text = `${fresh.length ? `נוספו: ${cardsText(fresh.length)}.` : 'לא נוסף כלום.'}${same ? ` כבר היו: ${same}.` : ''}`;
  if (!left.length) {
    $('paste-sheet').close();
    toast(text);
    return;
  }
  // What wasn't understood stays in the box, to be fixed.
  $('paste-text').value = left.join('\n');
  previewPaste();
  $('paste-msg').textContent = `${text} השורות שנשארו כאן צריכות תיקון: מקף בין השאלה לתשובה, או טקסט קצר יותר.`;
});
wireSheet('paste');
