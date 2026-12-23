import { $ } from '../../shared/client/dom.js';

let originalUrl;

function setSplit() {
  $('compareStage').style.setProperty('--split', `${$('compareSlider').value}%`);
}

// Without an original, or with one the browser cannot show, only the result is visible.
function showOriginal(visible) {
  for (const element of document.querySelectorAll('.compare-original')) element.hidden = !visible;
}

// Shows a finished picture, with the original next to it behind a line that can be moved.
// image is its address. original is the File it was made from, if there is one.
export function openCompare({ name, image, original }) {
  $('compareName').textContent = name;
  $('compareAfter').src = image;
  showOriginal(false);
  if (original) {
    originalUrl = URL.createObjectURL(original);
    $('compareBefore').src = originalUrl;
  }
  $('compareSlider').value = 50;
  setSplit();
  $('compare').showModal();
}

export function initCompare() {
  $('compareBefore').addEventListener('load', () => showOriginal(true));
  $('compareSlider').addEventListener('input', setSplit);
  $('compareClose').addEventListener('click', () => $('compare').close());
  $('compare').addEventListener('click', (e) => {
    if (e.target === $('compare')) $('compare').close(); // the area around it
  });
  $('compare').addEventListener('close', () => {
    // Large pictures use a lot of memory while they are shown.
    $('compareAfter').removeAttribute('src');
    $('compareBefore').removeAttribute('src');
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    originalUrl = undefined;
  });
}
