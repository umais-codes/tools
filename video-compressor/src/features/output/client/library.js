import { $ } from '../../../shared/client/dom.js';
import { formatSize } from '../../../shared/client/format.js';
import { renderRows } from '../../../shared/client/rows.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

let toRow; // gives the buttons, and for a picture the image, of a finished file

export const isPicture = (name) => /\.(jpg|png|webp|avif)$/.test(name);

// The version makes the browser load the file again when another one has taken its name.
export const outputUrl = (name, version) => `/api/outputs/${encodeURIComponent(name)}?v=${version}`;

// The buttons for a finished file, also used in the lists of the tools.
export function outputActions(name) {
  const url = `/api/outputs/${encodeURIComponent(name)}`;
  return [
    { label: 'Download', primary: true, href: url },
    { label: 'Show in folder', onClick: () => fetch(`${url}/show`, { method: 'POST' }) },
  ];
}

export async function refreshLibrary() {
  const files = await fetch('/api/outputs').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!files) return;
  $('finishedCount').textContent = files.length || '';
  $('finishedEmpty').hidden = files.length > 0;
  $('finishedTotal').textContent = files.length
    ? `${formatSize(files.reduce((sum, file) => sum + file.size, 0))} in total`
    : '';
  renderRows($('finishedList'), files.map((file) => ({
    key: file.name,
    name: file.name,
    detail: `${formatSize(file.size)}, ${dateFormat.format(file.finishedAt)}`,
    ...toRow(file),
  })));
}

// The folder may be changed in Explorer, so the page also refreshes the list when its window is opened again.
export function initLibrary(createRow) {
  toRow = createRow;
  $('openFolder').addEventListener('click', () => fetch('/api/outputs/open-folder', { method: 'POST' }));
}
