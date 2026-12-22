'use strict';

// The small line under every button: what happens when it is pressed.
// It is kept in data-tip and drawn by style.css, so it stays also when the text of the button changes.
function tip(el, text) {
  el.dataset.tip = text;
  return el;
}
// Buttons that appear on many cards.
const WORD_TIPS = {
  'עריכה': 'לשנות פרטים', 'מחיקה': 'למחוק מכאן', 'עשיתי': 'מסמן שנגמר', 'עוד לא עשיתי': 'מחזיר ללוח', 'ציון': 'רושם ציון',
  'ללמוד': 'פותח טיימר', 'בוצעה': 'מסמן שנעשתה', 'עוד לא בוצעה': 'מחזיר לרשימה',
};
const wordTip = (button, text) => tip(button, WORD_TIPS[text] || WORD_TIPS[text.split(':')[0]] || '');

// Groups of small buttons that do the same thing have one line for all of them.
const TIPS = {
  '#back': 'למסך הקודם', '.actions [id^=add-]': 'הוספה',
  '#streak': 'הרצף שלך', '#gear': 'הגדרות',
  '#remind-go': 'שומר הכול', '#remind-later': 'מזכיר מחר',
  '#day-row': 'לחיצה פותחת את מערכת השעות', '#next-exam': 'לחיצה פותחת את לוח המבחנים', '#study-open': 'פותח שעון ללמידה',
  '#holiday-row': 'לחיצה פותחת את כל החגים וסוף השנה', '#now-close': 'חוזר למסך',
  '#target-less': 'חצי שעה פחות', '#target-more': 'חצי שעה יותר', '#target-close': 'המטרה כבר נשמרה',
  '#badge-all': 'פותח את כל התגים', '#badge-close': 'חוזר למסך הבית',
  '#week-open': 'פותח את כל הפרטים', '#week-close': 'מעלים עד השבוע הבא',
  '#study-go': 'מפעיל או עוצר את השעון', '#study-end': 'מסיים ושומר את הזמן', '#study-exams': 'בוחר מה לומדים עכשיו',
  '#schedule-days': 'מראה את השיעורים של היום הזה', '#lesson-go': 'שומר', '#lesson-quick': 'מוסיף את השיעור מיד',
  '#notebook-names': 'בוחר מקצוע', '#notebook-parts': 'בוחר מה להציג מהמחברת', '#deck-names': 'מראה את הכרטיסיות של המבחן',
  '#card-add': 'כותבים אחת בכל פעם', '#paste-open': 'מוסיף הרבה בבת אחת',
  '#request-form .primary': 'מוסיף לרשימה למטה', '#request-copy': 'מעתיק, כדי לשלוח לקלוד',
  '#week-chips': 'בוחר איזה שבוע להציג',
  fieldset: 'בוחרים אחד',
  '#look-pairs': 'מחליף את כל הצבעים של האפליקציה', '#look-bg': 'מחליף רק את הרקע', '#look-accent': 'מחליף רק את הכפתורים',
  '#color-list': 'לחיצה על מקצוע פותחת בחירת צבע', '#color-circles': 'לחיצה צובעת את המקצוע בכל האפליקציה',
  '#color-no': 'חוזר לבחירה', '#color-yes': 'שומר למרות הדמיון', '#color-auto': 'מבטל את הבחירה שלך',
  '#backup-go': 'שומר קובץ עם כל המידע', '#restore-file + span': 'בוחרים קובץ גיבוי ומחזירים ממנו הכול',
  '#alerts-app': 'פותח את האתר של השירות', '#alerts-test': 'שולח לך מייל לדוגמה',
  '#visits-again': 'מביא את המספרים העדכניים',
  '#restore-go': 'מחליף את מה ששמור במה שבקובץ',
  '#paste-read': 'מכניס לתיבה את מה שהעתקת', '#paste-form .primary': 'הופך כל שורה לכרטיסייה', '#card-form .primary': 'שומר, ואפשר להוסיף עוד',
  '#exam-form .primary': 'שומר בלוח המבחנים', '#grade-form .primary': 'שומר ומעדכן את הממוצע', '#homework-form .primary': 'שומר ברשימה',
  '#note-form .primary': 'שומר במחברת', '#goal-form .primary': 'שומר ומראה כמה חסר', '#goal-delete': 'מוחק רק את היעד, לא את הציונים',
  '#pass-form .primary': 'מחליף לסיסמה החדשה', '#done-form .primary': 'שומר ומדליק את רצף הלימוד', '#lock-form .primary': 'פותח את האפליקציה',
  '#photo-camera + span': 'פותח את המצלמה', '#photo-gallery + span': 'בוחרים תמונה קיימת', '#photo-form .primary': 'שומר בטלפון, במחברת של המקצוע',
  '#term-form .primary': 'שומר, ואפשר להוסיף עוד', '#view-edit': 'מקצוע ותאריך', '#view-delete': 'מהמחברת', '#view-close': 'חוזר למחברת',
  '#note-close': 'מה שכתבת יחכה לך', '#level-close': 'חוזר למסך הבית', '#streak-close, #color-close, #card-close, #paste-close, #term-close': 'חוזר למסך',
  '#restore-close, #exam-close, #grade-close, #homework-close, #goal-close, #pass-close, #done-close, #photo-close': 'סוגר בלי לשמור',
};
Object.entries(TIPS).forEach(([where, text]) => document.querySelectorAll(where).forEach((el) => tip(el, text)));
