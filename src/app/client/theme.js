import { $ } from '../../shared/client/dom.js';

// index.html applies the saved theme before the page is drawn.
export function initTheme() {
  $('theme').value = document.documentElement.dataset.theme ?? 'system';
  $('theme').addEventListener('change', () => {
    const theme = $('theme').value;
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  });
}
