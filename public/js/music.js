// Plays the background music (js/songs.js). Notes are handed to the browser's
// audio thread a moment ahead by a slow timer, so drawing a frame never waits.
import { studio } from '/js/sound.js';
import { playThrough } from '/js/songs.js';

const TICK_MS = 500, AHEAD = 1.6, FADE = 2.5; // seconds
let wanted = () => 'day'; // which song suits what the player is doing; null = none
let now = null;           // the song playing: { mood, out, notes, seconds, next, start, pass }

const VOICES = {
  //        wave        attack  how it rings
  pluck: { wave: 'triangle', attack: 0.006, ring: 0.9 },
  bell: { wave: 'sine', attack: 0.01, ring: 2.6, over: 3 },
  drip: { wave: 'sine', attack: 0.004, ring: 1.5, over: 2, echo: true },
  bass: { wave: 'sine', attack: 0.05, ring: 0 },
  pad: { wave: 'triangle', attack: 0.9, ring: 0 },
};

function strike(ac, song, n, t) {
  const v = VOICES[n.voice], g = ac.createGain(), end = t + (v.ring ? v.ring : n.len + 0.5), hz = 261.63 * 2 ** (n.pitch / 12);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(n.vol, t + v.attack);
  if (v.ring) g.gain.exponentialRampToValueAtTime(0.0001, end); else { g.gain.setValueAtTime(n.vol, t + Math.max(v.attack, n.len - 0.4)); g.gain.linearRampToValueAtTime(0.0001, end); }
  g.connect(v.echo ? song.echo : song.out);
  const tone = (f, into) => { const o = ac.createOscillator(); o.type = v.wave; o.frequency.value = f; o.connect(into); o.start(t); o.stop(end); return o; };
  tone(hz, g).onended = () => g.disconnect();
  if (v.over) { const h = ac.createGain(); h.gain.value = 0.16; h.connect(g); tone(hz * v.over, h); }
}

function begin(ac, bus, mood) {
  const out = ac.createGain(), t = ac.currentTime; out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + FADE); out.connect(bus);
  const song = { mood, out, start: t + 0.6, pass: 0, next: 0, ...playThrough(mood) };
  if (mood === 'underground') { // the walls answer
    const echo = song.echo = ac.createGain(), delay = ac.createDelay(1), back = ac.createGain(); delay.delayTime.value = 0.46; back.gain.value = 0.38;
    echo.connect(out); echo.connect(delay); delay.connect(back); back.connect(delay); back.connect(out);
  }
  return song;
}
function end(ac) {
  const { out } = now, t = ac.currentTime; now = null;
  out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, FADE / 4); setTimeout(() => out.disconnect(), FADE * 1000 + 500);
}

function tick() {
  const s = studio(); if (!s) return; // no sound yet, turned off, or the page is hidden
  const { ac, bus } = s, mood = wanted(now && now.mood);
  if (now && now.mood !== mood) end(ac);
  if (!mood) return;
  now ||= begin(ac, bus, mood);
  for (;;) {
    const n = now.notes[now.next];
    if (!n) { // round again
      if (now.start + now.seconds > ac.currentTime + AHEAD) return;
      Object.assign(now, { start: now.start + now.seconds, next: 0, pass: now.pass + 1 }, playThrough(mood, now.pass + 1)); continue;
    }
    const t = now.start + n.at; if (t > ac.currentTime + AHEAD) return;
    now.next++; if (t >= ac.currentTime) strike(ac, now, n, t); // a slow computer skips a note instead of piling them up
  }
}

// `mood(playing)` is asked twice a second for 'day', 'night', 'underground' or null.
export function startMusic(mood) { wanted = mood; setInterval(tick, TICK_MS); }
