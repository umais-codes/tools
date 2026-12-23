// Files can be dropped anywhere in the window. The box of the open tool lights up.
// Calls onFiles(files, problem), with a problem only if something could not be added.
export function initDropZone(onFiles) {
  const highlight = (on) => {
    for (const box of document.querySelectorAll('.drop')) box.classList.toggle('over', on);
  };
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    highlight(true);
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) highlight(false); // left the window
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    highlight(false);
    const items = [...e.dataTransfer.items].filter((item) => item.kind === 'file');
    const files = items.filter((item) => !item.webkitGetAsEntry()?.isDirectory).map((item) => item.getAsFile());
    if (!items.length) return;
    onFiles(files, files.length < items.length
      ? 'Folders cannot be added. Open the folder and drop the files themselves.'
      : undefined);
  });
}
