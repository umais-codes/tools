import { formatSize } from './format.js';

// The settings form of one tool. It remembers the last choices, shows only the panel of the chosen mode,
// and marks the preset that matches. Fields are found by their name or id inside the form.
// onRefresh(values) runs after every change, to update hints and options that depend on each other.
export function createSettings(form, { storageKey, fields, presets = {}, onRefresh }) {
  const field = (name) => form.elements.namedItem(name);
  const read = () => Object.fromEntries(fields.map((name) => [name, field(name).value]));

  function write(values) {
    for (const name of fields) {
      if (values[name] === undefined) continue;
      const before = field(name).value;
      field(name).value = values[name];
      if (!field(name).value) field(name).value = before; // empty, or no longer an option
    }
  }

  function refresh() {
    onRefresh(read());
    const values = read(); // onRefresh may have changed some
    for (const panel of form.querySelectorAll('.mode-panel')) {
      panel.hidden = panel.dataset.mode !== values.mode;
      // A hidden field must not block the form.
      for (const input of panel.querySelectorAll('input, select')) input.disabled = panel.hidden;
    }
    for (const button of form.querySelectorAll('[data-preset]')) {
      const matches = Object.entries(presets[button.dataset.preset]).every(([name, value]) => values[name] === value);
      button.setAttribute('aria-pressed', String(matches));
    }
  }

  // Only after a choice in this window, so it does not undo a choice made in another one.
  function refreshAndSave() {
    refresh();
    localStorage.setItem(storageKey, JSON.stringify(read()));
  }

  try {
    write(JSON.parse(localStorage.getItem(storageKey)) ?? {});
  } catch { /* unreadable settings are replaced by the defaults */ }
  form.addEventListener('input', refreshAndSave);
  for (const button of form.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => {
      write(presets[button.dataset.preset]);
      refreshAndSave();
    });
  }
  return { read, refresh };
}

// Fills in the texts of "How much to compress". limit is in bytes, sizes are those of the files that are ready.
export function showAmount(form, { mode, percent }, { limit, sizes, noun }) {
  form.querySelector('.percent-value').textContent = `${percent}%`;
  form.querySelector('.amount-hint').textContent = amountHint(mode, percent, limit, sizes, noun);
}

function amountHint(mode, percent, limit, [first, ...others], noun) {
  if (mode === 'quality') return `The final size depends on the ${noun}.`;
  if (mode === 'percent') {
    if (!first) return 'Compared with the size of each original.';
    const total = others.reduce((sum, size) => sum + size, first);
    return `${formatSize(total)} becomes ${formatSize(total * (1 - percent / 100))} or less${others.length ? ' in total' : ''}.`;
  }
  if (!first || others.length || !limit) return `The limit for each ${noun}.`;
  if (limit >= first) return `The original is already smaller (${formatSize(first)}).`;
  return `At least ${Math.floor((1 - limit / first) * 100)}% smaller than ${formatSize(first)}.`;
}
