// What the player picked in the game menu, remembered on this device.
import { setVolumes } from '/js/sound.js';

const KEY = 'cw_settings';
export const settings = { sfx: 70, music: 40, muted: false, lessMotion: false, names: true, ways: true, goals: true, zoom: 1 };
try {
  const saved = JSON.parse(localStorage.getItem(KEY)) || {};
  if (saved.sfx === 0 && saved.music === undefined) Object.assign(saved, { sfx: 70, muted: true }); // turned off before there was music
  Object.assign(settings, saved);
  if (localStorage.getItem('cw_muted') === '1') { settings.muted = true; localStorage.removeItem('cw_muted'); } // the old mute button
} catch { /* private mode: start from the defaults */ }

function apply() {
  setVolumes(...(settings.muted ? [0, 0] : [settings.sfx / 100, settings.music / 100]));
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
