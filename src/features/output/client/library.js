import { $ } from '../../../shared/client/dom.js';
import { formatSize } from '../../../shared/client/format.js';
import { renderRows } from '../../../shared/client/rows.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// The buttons for a finished video, also used in the list of videos being compressed.
export function outputActions(name) {
  const url = `/api/outputs/${encodeURIComponent(name)}`;
  return [
    { label: 'Download', primary: true, href: url },
    { label: 'Show in folder', onClick: () => fetch(`${url}/show`, { method: 'POST' }) },
  ];
}

export async function refreshLibrary() {
  const videos = await fetch('/api/outputs').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!videos) return;
  $('finishedCount').textContent = videos.length || '';
  $('finishedEmpty').hidden = videos.length > 0;
  $('finishedTotal').textContent = videos.length
    ? `${formatSize(videos.reduce((sum, video) => sum + video.size, 0))} in total`
    : '';
  renderRows($('finishedList'), videos.map(({ name, size, finishedAt }) => ({
    key: name,
    name,
    detail: `${formatSize(size)}, ${dateFormat.format(finishedAt)}`,
    actions: outputActions(name),
  })));
}

export function initLibrary() {
  $('openFolder').addEventListener('click', () => fetch('/api/outputs/open-folder', { method: 'POST' }));
  // The folder may have been changed in Explorer.
  window.addEventListener('focus', refreshLibrary);
}
