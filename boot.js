// Turns review mode on: with `shortcut`, that key toggles it; otherwise ?review=<key> turns it on for this browser.
// The overlay chunk loads only once it's on.
/** @param {import('./boot').ReviewOptions} [opts] */
export function boot({ prefix = 'rv', shortcut, ...opts } = {}) {
  const store = `${prefix}-review`;
  let stop = null;
  let starting = null;
  const on = (key) =>
    (starting ??= import('./client.js').then((m) => {
      stop = m.start({ ...opts, prefix, key, onExit: off });
    }));
  function off() {
    stop?.();
    stop = starting = null;
    if (!shortcut) localStorage.removeItem(store);
  }

  if (shortcut) {
    addEventListener('keydown', (e) => {
      if (!e.repeat && !typing(e.target) && matches(e, shortcut)) {
        e.preventDefault();
        stop ? off() : on();
      }
    });
    return;
  }
  const key = new URLSearchParams(location.search).get('review');
  if (key) localStorage.setItem(store, key);
  const stored = localStorage.getItem(store);
  if (stored) on(stored);
}

const typing = (t) => t instanceof Element && !!t.closest('input, textarea, select, [contenteditable]');

const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);

// 'c', 'Shift+C', 'Mod+K' (Mod = Cmd on Mac, Ctrl elsewhere); unnamed modifiers must be up
function matches(e, shortcut) {
  const parts = shortcut.toLowerCase().split('+');
  const key = parts.pop();
  const want = new Set(parts.map((p) => (p === 'mod' ? (MAC ? 'meta' : 'ctrl') : p)));
  const code = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase(); // Alt+C types ç on Mac
  return code === key && ['ctrl', 'alt', 'shift', 'meta'].every((m) => e[`${m}Key`] === want.has(m));
}
