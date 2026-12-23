import { $ } from '../../../shared/client/dom.js';
import { createSettings } from '../../../shared/client/settings.js';

export function createBackgroundOptions(form) {
  const settings = createSettings(form, {
    storageKey: 'background-removal-settings',
    fields: ['detail', 'background', 'colour', 'crop', 'format'],
    onRefresh({ background }) {
      $('colourField').hidden = background !== 'colour';
      const transparent = background === 'transparent';
      $('jpegOption').disabled = transparent;
      $('jpegOption').dataset.hint = transparent
        ? 'Not possible with a transparent background.'
        : 'Opens everywhere. Small file.';
      if (transparent && $('backgroundFormat').value === 'jpeg') $('backgroundFormat').value = 'png';
    },
  });
  settings.refresh();
  return { selected: settings.read };
}
