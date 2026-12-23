import { $ } from '../../../shared/client/dom.js';
import { formatSize } from '../../../shared/client/format.js';
import { PRESETS } from './presets.js';

const STORAGE_KEY = 'compression-settings';
const FIELDS = ['quality', 'percent', 'maxMb', 'format', 'resolution', 'speed', 'sound'];
const CODECS = { mp4: 'h264', 'mp4-h265': 'h265', mov: 'h264', mkv: 'h264', webm: 'vp9' };

let sourceSizes = []; // of the videos that are ready to start
let gpuEncoders = null; // unknown until the server answers

const selectedMode = () => document.querySelector('input[name="mode"]:checked').value;

function readFields() {
  return { mode: selectedMode(), ...Object.fromEntries(FIELDS.map((id) => [id, $(id).value])) };
}

function writeFields({ mode, ...values }) {
  const radio = document.querySelector(`input[name="mode"][value="${CSS.escape(mode ?? '')}"]`);
  if (radio) radio.checked = true;
  for (const id of FIELDS) {
    if (values[id] === undefined) continue;
    const before = $(id).value;
    $(id).value = values[id];
    if ($(id).tagName === 'SELECT' && !$(id).value) $(id).value = before; // no longer an option
  }
}

function amountHint({ mode, percent, maxMb }) {
  if (mode === 'quality') return 'The final size depends on the video.';
  const [first, ...others] = sourceSizes;
  if (mode === 'percent') {
    if (!first) return 'Compared with the size of each original.';
    const total = sourceSizes.reduce((sum, size) => sum + size, 0);
    return `${formatSize(total)} becomes ${formatSize(total * (1 - percent / 100))} or less${others.length ? ' in total' : ''}.`;
  }
  const bytes = Number(maxMb) * 1024 ** 2;
  if (!first || others.length || !bytes) return 'The limit for each video.';
  if (bytes >= first) return `The original is already smaller (${formatSize(first)}).`;
  return `At least ${Math.floor((1 - bytes / first) * 100)}% smaller than ${formatSize(first)}.`;
}

function refresh() {
  const fast = !gpuEncoders || Boolean(gpuEncoders[CODECS[$('format').value]]);
  $('fastOption').disabled = !fast;
  $('fastOption').dataset.hint = fast
    ? 'Uses the graphics card. Bigger file.'
    : 'Not available for this format on this PC.';
  if (!fast) $('speed').value = 'best';
  $('formatHint').textContent = $('format').selectedOptions[0].dataset.hint;

  const values = readFields();
  for (const panel of document.querySelectorAll('.mode-panel')) {
    panel.hidden = panel.dataset.mode !== values.mode;
    // A hidden field must not block the form.
    for (const field of panel.querySelectorAll('input, select')) field.disabled = panel.hidden;
  }
  $('percentValue').textContent = `${values.percent}%`;
  $('amountHint').textContent = amountHint(values);
  for (const button of document.querySelectorAll('[data-preset]')) {
    const matches = Object.entries(PRESETS[button.dataset.preset]).every(([id, value]) => values[id] === value);
    button.setAttribute('aria-pressed', String(matches));
  }
}

// Only after a choice in this window, so it does not undo a choice made in another one.
function refreshAndSave() {
  refresh();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(readFields()));
}

export function initOptions() {
  try {
    writeFields(JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {});
  } catch { /* unreadable settings are replaced by the defaults */ }
  $('settings').addEventListener('input', refreshAndSave);
  for (const button of document.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => {
      writeFields(PRESETS[button.dataset.preset]);
      refreshAndSave();
    });
  }
  refresh();
}

// Only the amount that belongs to the chosen mode is sent.
export function selectedOptions() {
  const { mode, quality, percent, maxMb, ...rest } = readFields();
  const amount = { quality: { quality }, percent: { percent }, size: { maxMb } }[mode];
  return { mode, ...amount, ...rest };
}

export function setGpuEncoders(encoders) {
  gpuEncoders = encoders;
  refresh();
}

export function setSourceSizes(sizes) {
  sourceSizes = sizes;
  refresh();
}
