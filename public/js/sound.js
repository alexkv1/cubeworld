// Sound effects, made in code like the art. Browsers only allow sound after the
// first click or key press, so the audio context is created on the first play.
let ac = null, out = null, noise = null;
const LOUDEST = 0.32;
let volume = 0.7; // 0 to 1

export function setVolume(v) { volume = v; if (out) out.gain.value = v * LOUDEST; }

function ready() {
  if (!ac) {
    if (!navigator.userActivation?.hasBeenActive && navigator.userActivation) return false;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ac = new AC(); out = ac.createGain(); out.gain.value = volume * LOUDEST; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume(); // Safari also has 'interrupted', after a phone call
  return true;
}
function env(t, dur, vol) { const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); g.connect(out); return g; }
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
};
const NOTES = [ // one voice per instrument of a Music Note block
  (f) => tone('triangle', f, f, 0.5, 0.5), (f) => tone('square', f, f, 0.22, 0.16), (f) => tone('sine', f / 4, f / 4, 0.45, 0.8),
  (f) => { tone('sine', f * 2, f * 2, 0.8, 0.3); tone('sine', f * 5.4, f * 5.4, 0.25, 0.08); }, (f) => { hiss(f * 3, 0.09, 0.7); tone('sine', f / 2, f / 5, 0.12, 0.7); },
];
// semitones above C4, played by instrument number
export function note(n, instrument) { if (volume && !document.hidden && ready()) (NOTES[instrument] || NOTES[0])(261.63 * 2 ** (n / 12)); }
const last = {};
export function play(name) {
  if (!volume || document.hidden) return;
  const now = performance.now(); if (now - (last[name] || 0) < 45) return; // a big batch makes one sound
  last[name] = now;
  if (ready()) SOUNDS[name]();
}
