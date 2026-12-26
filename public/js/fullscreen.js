// Playing without the browser's bars. Most browsers can do it when asked. Safari on an
// iPhone can't, so there the way is an icon on the Home Screen, which opens without them.
import { h, svg, note, dialog } from '/js/kit.js';

const root = document.documentElement, ask = root.requestFullscreen || root.webkitRequestFullscreen;
const able = !!ask && (document.fullscreenEnabled || document.webkitFullscreenEnabled || false);
const iPhone = /iPhone|iPod/.test(navigator.userAgent);
const isOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// opened from its icon: there are no bars
const installed = () => navigator.standalone === true || ['fullscreen', 'standalone'].some((mode) => matchMedia(`(display-mode: ${mode})`).matches);

// What the menu says, or null if there is nothing to gain. guest: { onSave } if they would lose what they have.
export function screenChoice(guest) {
  if (isOn()) return { label: 'Leave full screen', onClick: () => (document.exitFullscreen || document.webkitExitFullscreen).call(document) };
  if (installed()) return null;
  if (able) return { label: 'Full screen', onClick: () => Promise.resolve(ask.call(root, { navigationUI: 'hide' })).catch(() => {}) };
  return iPhone ? { label: 'Full screen', onClick: () => homeScreen(guest) } : null;
}

function homeScreen(guest) {
  const step = (n, ...what) => h('li', null, h('b.cw-count', null, String(n)), h('span', null, what));
  const d = dialog({
    title: 'Full screen on iPhone', icon: svg('full', 26),
    body: [
      h('p.cw-text', null, 'iPhones only hide the browser’s bars for games on the Home Screen. It takes a moment, once:'),
      h('ol.steps', null,
        step(1, 'Tap Share ', svg('share', 20), ' in your browser. If you don’t see it, look under •••.'),
        step(2, 'Choose “Add to Home Screen”, then “Add”.'),
        step(3, 'Open CubicWorld from its new icon.')),
      guest ? note('warn', 'You’re a guest, and the icon starts as a new player. Save your progress first, then log in there.') : note('info', 'Log in once more the first time you open it from there.'),
    ],
    foot: [guest && h('button.cw-btn.go', { onclick: () => { d.close(); guest.onSave(); } }, 'Save my progress'), h('button.cw-btn.sel', { onclick: () => d.close() }, 'Got it')].filter(Boolean),
  });
}
