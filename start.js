'use strict';

// First of all: when an older version was chosen, the app opens it.
// liortv-run: the chosen version. liortv-try: it is being opened. The old version itself erases it,
// so if it is still here, that version did not open last time, and the newest one opens instead.
try {
  const chosen = localStorage.getItem('liortv-run');
  if (chosen && /^\d+$/.test(chosen) && !localStorage.getItem('liortv-try')) {
    localStorage.setItem('liortv-try', '1');
    location.replace(`v${chosen}.html`);
    document.write('<plaintext style="display:none">'); // nothing else of this page runs meanwhile
  } else {
    localStorage.removeItem('liortv-run');
    localStorage.removeItem('liortv-try');
  }
} catch { /* storage is blocked: the newest version */ }
