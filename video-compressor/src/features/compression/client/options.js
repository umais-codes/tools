import { $ } from '../../../shared/client/dom.js';
import { createSettings, showAmount } from '../../../shared/client/settings.js';
import { PRESETS } from './presets.js';

const CODECS = { mp4: 'h264', 'mp4-h265': 'h265', mov: 'h264', mkv: 'h264', webm: 'vp9' };

export function createVideoOptions(form) {
  let sourceSizes = []; // of the videos that are ready to start
  let gpuEncoders = null; // unknown until the server answers

  const settings = createSettings(form, {
    storageKey: 'compression-settings',
    fields: ['mode', 'quality', 'percent', 'maxMb', 'format', 'resolution', 'speed', 'sound'],
    presets: PRESETS,
    onRefresh(values) {
      const fast = !gpuEncoders || Boolean(gpuEncoders[CODECS[values.format]]);
      $('fastOption').disabled = !fast;
      $('fastOption').dataset.hint = fast
        ? 'Uses the graphics card. Bigger file.'
        : 'Not available for this format on this PC.';
      if (!fast) $('speed').value = 'best';
      $('formatHint').textContent = $('format').selectedOptions[0].dataset.hint;
      showAmount(form, values, { limit: Number(values.maxMb) * 1024 ** 2, sizes: sourceSizes, noun: 'video' });
    },
  });
  settings.refresh();

  return {
    // Only the amount that belongs to the chosen mode is sent.
    selected() {
      const { mode, quality, percent, maxMb, ...rest } = settings.read();
      const amount = { quality: { quality }, percent: { percent }, size: { maxMb } }[mode];
      return { mode, ...amount, ...rest };
    },
    setSourceSizes(sizes) {
      sourceSizes = sizes;
      settings.refresh();
    },
    setGpuEncoders(encoders) {
      gpuEncoders = encoders;
      settings.refresh();
    },
  };
}
