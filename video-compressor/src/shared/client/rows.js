import { $ } from './dom.js';

function setText(element, text = '') {
  if (element.textContent !== text) element.textContent = text;
}

function createButton(element, { label, href, primary, about }, index) {
  const button = document.createElement(href ? 'a' : 'button');
  if (href) {
    button.href = href;
    button.download = '';
  } else {
    button.type = 'button';
    button.addEventListener('click', () => element.actions[index].onClick());
  }
  button.className = primary ? 'button small' : 'button small secondary';
  button.textContent = label;
  button.setAttribute('aria-label', `${label} ${about}`);
  return button;
}

function update(element, row) {
  const part = (name) => element.querySelector(`.row-${name}`);
  element.dataset.tone = row.tone ?? '';
  setText(part('type'), row.name.split('.').pop().slice(0, 4).toUpperCase());
  setText(part('name'), row.name);
  part('name').title = row.name;
  setText(part('detail'), row.detail);
  setText(part('note'), row.note);
  part('progress').hidden = row.percent === undefined;
  part('progress').value = row.percent ?? 0;

  // Buttons are replaced only when they change, so the one in use keeps its focus.
  const actions = row.actions.map((action) => ({ ...action, about: row.name }));
  const signature = JSON.stringify(actions);
  element.actions = actions;
  if (element.signature === signature) return;
  element.signature = signature;
  part('actions').replaceChildren(...actions.map((action, i) => createButton(element, action, i)));
}

// Shows one line per video. A row is { key, name, detail, note, tone, percent, actions }.
// An action is { label, primary, onClick } or, for a download, { label, primary, href }.
export function renderRows(list, rows) {
  const keys = new Set(rows.map((row) => row.key));
  const existing = new Map([...list.children].map((element) => [element.dataset.key, element]));
  // Removed first, so the others are already in place: moving an element would lose its focus.
  for (const [key, element] of existing) if (!keys.has(key)) element.remove();
  rows.forEach((row, i) => {
    let element = existing.get(row.key);
    if (!element) {
      element = $('rowTemplate').content.firstElementChild.cloneNode(true);
      element.dataset.key = row.key;
    }
    update(element, row);
    if (list.children[i] !== element) list.insertBefore(element, list.children[i] ?? null);
  });
}
