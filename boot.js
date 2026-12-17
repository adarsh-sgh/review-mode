// ?review=<key> turns review mode on for this browser; the overlay chunk loads only then.
/** @param {import('./boot').ReviewOptions} [opts] */
export function boot({ prefix = 'rv', ...opts } = {}) {
  const store = `${prefix}-review`;
  const key = new URLSearchParams(location.search).get('review');
  if (key) localStorage.setItem(store, key);
  const stored = localStorage.getItem(store);
  if (stored) import('./client.js').then((m) => m.start({ ...opts, prefix, key: stored }));
}
