function readPreferences() {
  try { return JSON.parse(localStorage.getItem('userPreferences')) || {}; }
  catch { return {}; }
}

const system = window.matchMedia?.('(prefers-color-scheme: dark)');
export function applyAppearance(mode = readPreferences().theme) {
  const dark = mode === 'dark' || (mode === 'auto' && system?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#191720' : '#fcfaf6');
  window.dispatchEvent(new Event('appearancechange'));
}

export function toggleAppearance() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('userPreferences', JSON.stringify({ ...readPreferences(), theme })); }
  catch { /* The toggle still works when storage is unavailable. */ }
  applyAppearance(theme);
}

export function initializeAppearance() {
  applyAppearance();
  system?.addEventListener('change', () => { if (readPreferences().theme === 'auto') applyAppearance(); });
  window.addEventListener('storage', event => { if (event.key === 'userPreferences') applyAppearance(); });
}
