import { $ } from '../../shared/client/dom.js';

const VIEWS = ['compress', 'finished'];

export function initNavigation() {
  function show() {
    const view = VIEWS.find((name) => location.hash === `#/${name}`) ?? VIEWS[0];
    for (const name of VIEWS) {
      $(`${name}View`).hidden = name !== view;
      if (name === view) $(`${name}Link`).setAttribute('aria-current', 'page');
      else $(`${name}Link`).removeAttribute('aria-current');
    }
  }
  window.addEventListener('hashchange', show);
  show();
}
