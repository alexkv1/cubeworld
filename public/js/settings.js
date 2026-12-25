// What the player picked in the game menu, remembered on this device.
import { setVolume } from '/js/sound.js';

const KEY = 'cw_settings';
export const settings = { sfx: 70, lessMotion: false, names: true, ways: true };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem(KEY)));
  if (localStorage.getItem('cw_muted') === '1') { settings.sfx = 0; localStorage.removeItem('cw_muted'); } // the old mute button
} catch { /* private mode: start from the defaults */ }

function apply() {
  setVolume(settings.sfx / 100);
  document.body.classList.toggle('calm', settings.lessMotion);
}
export function changeSettings(changes) {
  Object.assign(settings, changes);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode: lasts until the page closes */ }
  apply();
}
apply();

// True when the player or their device asked for less movement.
const system = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = { get matches() { return settings.lessMotion || system.matches; } };
