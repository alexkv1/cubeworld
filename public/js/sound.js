// Sound effects, made in code like the art. Browsers only allow sound after the
// first click or key press, so the audio context is created on the first play.
let ac = null, out = null, bus = null, noise = null, level = 1;
const LOUDEST = 0.32, MUSIC_LOUDEST = 0.075;
let volume = 0.7, musicVolume = 0.4; // 0 to 1

export function setVolumes(effects, music) {
  volume = effects; musicVolume = music; if (!ac) return;
  out.gain.value = effects * LOUDEST; bus.gain.setTargetAtTime(music * MUSIC_LOUDEST, ac.currentTime, 0.05);
}
// For js/music.js: where to play, or null while there should be no music.
export function studio() { return musicVolume && !document.hidden && ready() ? { ac, bus } : null; }
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });

function ready() {
  if (!ac) {
    if (!navigator.userActivation?.hasBeenActive && navigator.userActivation) return false;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC(); out = ac.createGain(); out.gain.value = volume * LOUDEST; 
    bus = ac.createGain(); bus.gain.value = musicVolume * MUSIC_LOUDEST;
    // holds back the peaks when a lot happens at once
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.15;
    out.connect(limit); bus.connect(limit); limit.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume(); // Safari also has 'interrupted', after a phone call
  return true;
}
function env(t, dur, vol) { const g = ac.createGain(); g.gain.setValueAtTime(vol * level, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(out); return g; }
function tone(type, from, to, dur, vol, delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); o.connect(env(t, dur, vol)); o.start(t); o.stop(t + dur);
}
function hiss(freq, dur, vol) {
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq * (0.9 + Math.random() * 0.2); f.Q.value = 0.8;
  s.connect(f); f.connect(env(t, dur, vol)); s.start(t); s.stop(t + dur);
}
const SOUNDS = {
  jump: () => tone('square', 260, 520, 0.12, 0.16),
  flap: () => { hiss(700, 0.16, 0.5); tone('sine', 340, 620, 0.14, 0.25); },
  bounce: () => tone('sine', 180, 760, 0.22, 0.5),
  hurt: () => tone('sawtooth', 320, 110, 0.18, 0.3),
  die: () => tone('sawtooth', 420, 60, 0.45, 0.35),
  hit: () => { hiss(900, 0.07, 0.6); tone('triangle', 170, 90, 0.07, 0.5); },
  swing: () => hiss(1900, 0.09, 0.35),
  smack: () => { hiss(500, 0.08, 0.8); tone('square', 210, 90, 0.08, 0.2); },
  shot: () => { hiss(1300, 0.13, 1); tone('square', 190, 60, 0.12, 0.35); },
  bow: () => { tone('triangle', 520, 190, 0.09, 0.5); hiss(2600, 0.14, 0.3); },
  laser: () => tone('square', 1500, 420, 0.11, 0.16),
  crack: () => { hiss(1700, 0.06, 0.8); tone('square', 240, 90, 0.05, 0.2); },
  chime: () => { hiss(4200, 0.06, 0.3); tone('triangle', 1900, 1250, 0.07, 0.3); },
  zip: () => tone('sawtooth', 1250, 260, 0.08, 0.16),
  splat: () => { tone('sine', 300, 130, 0.14, 0.6); hiss(700, 0.12, 0.4); },
  thud: () => tone('triangle', 110, 60, 0.09, 0.6),
  break: () => { hiss(600, 0.2, 0.9); tone('triangle', 220, 70, 0.16, 0.5); },
  place: () => { tone('triangle', 190, 260, 0.07, 0.6); hiss(1400, 0.04, 0.3); },
  item: () => { tone('sine', 620, 640, 0.07, 0.35); tone('sine', 930, 940, 0.1, 0.3, 0.05); },
  gem: () => { tone('sine', 1180, 1190, 0.07, 0.3); tone('sine', 1760, 1770, 0.16, 0.26, 0.06); },
  dice: () => [0, 0.09, 0.2, 0.34].forEach((d) => tone('triangle', 240, 150, 0.05, 0.5, d)),
  splash: () => { hiss(1100, 0.22, 0.7); tone('sine', 420, 160, 0.16, 0.3); },
  bite: () => [0, 0.12].forEach((d) => tone('square', 740, 760, 0.08, 0.2, d)),
  message: () => { tone('sine', 780, 785, 0.09, 0.3); tone('sine', 1170, 1175, 0.14, 0.26, 0.08); },
  pop: () => { hiss(1500, 0.1, 0.9); tone('sine', 300, 900, 0.09, 0.4); },
  launch: () => tone('sine', 300, 1500, 0.7, 0.14),
  boom: () => { hiss(260, 0.4, 1); tone('sine', 120, 40, 0.35, 0.7); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f * 1.01, 0.18, 0.16, i * 0.09)),
  craft: () => { [0, 0.11].forEach((d) => tone('triangle', 330, 180, 0.07, 0.5, d)); tone('sine', 700, 705, 0.14, 0.3, 0.22); },
  forge: () => { hiss(2400, 0.35, 0.4); tone('triangle', 1240, 1235, 0.4, 0.3, 0.1); tone('sine', 1870, 1865, 0.3, 0.14, 0.1); },
  coins: () => [1320, 1660, 1980].forEach((f, i) => tone('sine', f, f * 1.01, 0.1, 0.28, i * 0.05)),
  lock: () => { tone('square', 150, 110, 0.05, 0.3); tone('triangle', 520, 500, 0.12, 0.45, 0.07); },
  zap: () => { tone('sine', 420, 1680, 0.18, 0.34); tone('triangle', 1260, 620, 0.2, 0.2, 0.05); },
  freeze: () => { hiss(3600, 0.22, 0.5); [1980, 2640, 3300].forEach((f, i) => tone('sine', f, f * 0.98, 0.14, 0.14, i * 0.04)); },
  goal: () => [587, 740, 880].forEach((f, i) => tone('triangle', f, f * 1.005, 0.24, 0.35, i * 0.1)),
};
// Evens the sounds out, from measuring how loud each one is to the ear: quiet
// for what repeats all the time, a little louder for news, loudest for a boss.
const LEVEL = {
  jump: 1.2, swing: 1.94, flap: 0.93, thud: 0.82, hit: 1.2, smack: 1.59, dice: 1.08, hurt: 1.88, place: 1.16,
  item: 1.11, gem: 1.0, pop: 1.06, splash: 1.02, bounce: 0.68, launch: 1.28, message: 1.27, bite: 1.63, lock: 1.18,
  coins: 0.94, craft: 1.08, forge: 0.87, die: 1.29, goal: 0.99, level: 1.35, boom: 0.7, break: 0.87, shot: 0.8, bow: 1.1, laser: 1.1, crack: 0.75, chime: 0.9, zip: 0.9, splat: 1, zap: 0.95, freeze: 1,
};
const NOTE_LEVEL = [0.79, 2.22, 0.42, 0.84, 0.87];
const NOTES = [ // one voice per instrument of a Music Note block
  (f) => tone('triangle', f, f, 0.5, 0.5), (f) => tone('square', f, f, 0.22, 0.16), (f) => tone('sine', f / 4, f / 4, 0.45, 0.8),
  (f) => { tone('sine', f * 2, f * 2, 0.8, 0.3); tone('sine', f * 5.4, f * 5.4, 0.25, 0.08); }, (f) => { hiss(f * 3, 0.09, 0.7); tone('sine', f / 2, f / 5, 0.12, 0.7); },
];
// semitones above C4, played by instrument number
export function note(n, instrument) {
  if (!volume || document.hidden || !ready()) return;
  const i = NOTES[instrument] ? instrument : 0; level = NOTE_LEVEL[i]; NOTES[i](261.63 * 2 ** (n / 12)); level = 1;
}
const last = {};
export function play(name) {
  if (!volume || document.hidden || !Object.hasOwn(SOUNDS, name)) return;
  const now = performance.now(); if (now - (last[name] || 0) < 45) return; // a big batch makes one sound
  last[name] = now;
  if (ready()) { level = LEVEL[name] ?? 1; SOUNDS[name](); level = 1; }
}
