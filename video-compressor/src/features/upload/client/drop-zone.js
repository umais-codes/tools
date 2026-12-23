import { $ } from '../../../shared/client/dom.js';

// Videos can be chosen in the box or dropped anywhere in the window.
// Calls onFiles(files, problem), with a problem only if something could not be added.
export function initDropZone(onFiles) {
  $('file').addEventListener('change', (e) => {
    onFiles([...e.target.files]);
    e.target.value = ''; // so the same video can be chosen again
  });
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    $('drop').classList.add('over');
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) $('drop').classList.remove('over'); // left the window
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    $('drop').classList.remove('over');
    const items = [...e.dataTransfer.items].filter((item) => item.kind === 'file');
    const files = items.filter((item) => !item.webkitGetAsEntry()?.isDirectory).map((item) => item.getAsFile());
    if (!items.length) return;
    onFiles(files, files.length < items.length
      ? 'Folders cannot be added. Open the folder and drop the videos themselves.'
      : undefined);
  });
}
