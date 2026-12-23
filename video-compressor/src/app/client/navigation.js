import { $ } from '../../shared/client/dom.js';

const VIEWS = ['compress', 'images', 'background', 'finished'];

export const currentView = () => VIEWS.find((name) => location.hash === `#/${name}`) ?? VIEWS[0];
export const openView = (name) => { location.hash = `#/${name}`; };

export function initNavigation() {
  function show() {
    const view = currentView();
    for (const name of VIEWS) {
      $(`${name}View`).hidden = name !== view;
      if (name === view) $(`${name}Link`).setAttribute('aria-current', 'page');
      else $(`${name}Link`).removeAttribute('aria-current');
    }
  }
  window.addEventListener('hashchange', show);
  show();
}
