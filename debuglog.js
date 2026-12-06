// Small rolling log of what the player does, kept on the phone so a bug can be
// traced after the fact. "Send debug log" (Add music screen) uploads it to the private inbox.
const KEY = 'tape.debuglog';
const MAX = 500;
let lines = [];
try { lines = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}

let saveTimer;
export function dlog(...parts) {
  const text = parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ');
  lines.push(`${new Date().toISOString().slice(5, 23)} ${text}`);
  if (lines.length > MAX) lines = lines.slice(-MAX);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch {} }, 400);
}

export const logText = () => `${navigator.userAgent}\nstandalone=${matchMedia('(display-mode: standalone)').matches}\n\n${lines.join('\n')}`;

window.addEventListener('error', (e) => dlog('ERROR', e.message, `${(e.filename || '').split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => dlog('REJECTED', String(e.reason)));
document.addEventListener('visibilitychange', () => dlog('app', document.visibilityState));
dlog('--- app started');
