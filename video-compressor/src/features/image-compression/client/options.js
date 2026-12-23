import { $ } from '../../../shared/client/dom.js';
import { createSettings, showAmount } from '../../../shared/client/settings.js';
import { PRESETS } from './presets.js';

export function createImageOptions(form) {
  let sourceSizes = []; // of the pictures that are ready to start

  const settings = createSettings(form, {
    storageKey: 'image-compression-settings',
    fields: ['mode', 'quality', 'percent', 'maxKb', 'format', 'maxSide', 'details'],
    presets: PRESETS,
    onRefresh(values) {
      $('imageFormatHint').textContent = $('imageFormat').selectedOptions[0].dataset.hint;
      showAmount(form, values, { limit: Number(values.maxKb) * 1024, sizes: sourceSizes, noun: 'picture' });
    },
  });
  settings.refresh();

  return {
    // Only the amount that belongs to the chosen mode is sent.
    selected() {
      const { mode, quality, percent, maxKb, ...rest } = settings.read();
      const amount = { quality: { quality }, percent: { percent }, size: { maxKb } }[mode];
      return { mode, ...amount, ...rest };
    },
    setSourceSizes(sizes) {
      sourceSizes = sizes;
      settings.refresh();
    },
  };
}
