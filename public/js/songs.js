// The background music, written for this game as plain numbers: no recordings,
// so nothing to download or license. js/music.js plays it.
// A pitch is in semitones above middle C. A melody bar is [beat, pitch, beats].
const E = 0.5;
const CHORD = { // the notes of each chord, from the bass up
  G: [-17, -5, 2, 7, 11], Em: [-20, -8, -1, 4, 7], C: [-24, -12, -5, 0, 4], D: [-22, -10, -3, 2, 6], Am: [-15, -3, 4, 9, 12],
  F: [-19, -7, 0, 5, 9], Dm: [-22, -10, -3, 2, 5], E: [-20, -8, -1, 4, 8], Gm: [-17, -5, 2, 7, 10], Bb: [-14, -2, 2, 5, 10], A: [-15, -3, 1, 4, 9],
};

const DAY_A = [
  [[0, 11, 1.5], [1.5, 14, E], [2, 19, 1], [3, 16, 1]], [[0, 14, 2], [2, 11, 1], [3, 9, 1]],
  [[0, 7, 1.5], [1.5, 9, E], [2, 12, 1], [3, 16, 1]], [[0, 14, 3]],
];
const DAY_B = [
  [[0, 16, 1], [1, 19, 1], [2, 18, E], [2.5, 16, E], [3, 14, 1]], [[0, 16, 2], [2, 12, 2]],
  [[0, 12, 1], [1, 16, 1], [2, 14, E], [2.5, 12, E], [3, 9, 1]], [[0, 11, 1], [1, 9, 3]],
];
const DAY_END = [DAY_A[0], DAY_A[1], [[0, 12, 1], [1, 11, 1], [2, 9, 2]], [[0, 7, 4]]];

export const SONGS = {
  day: {
    bpm: 88, rest: 5, lead: 'pluck', chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D', 'Em', 'C', 'Am', 'D', 'G', 'Em', 'D', 'G'],
    melody: [...DAY_A, ...DAY_A, ...DAY_B, ...DAY_END], pattern: [1, 3, 2, 4, 3, 2, 4, 3], step: E, pad: 0.5,
  },
  night: {
    bpm: 60, rest: 3, lead: 'bell', chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E'],
    melody: [[[0, 16, 3]], [[0, 12, 2], [2, 9, 2]], [[0, 7, 2], [2, 12, 2]], [[0, 11, 4]], [[0, 9, 1], [1, 12, 1], [2, 16, 2]], [[0, 17, 3], [3, 16, 1]], [[0, 14, 2], [2, 9, 2]], [[0, 8, 4]]],
    pattern: [1, 2, 3, 2], step: 1, pad: 1,
  },
  underground: {
    bpm: 54, rest: 3, lead: 'drip', chords: ['Dm', 'Dm', 'Bb', 'Gm', 'Dm', 'C', 'Bb', 'A'],
    melody: [[[0, 2, 1], [1.5, 9, 1], [3, 5, 1]], [[2, 14, 2]], [[0, 10, 1], [1.5, 5, 2]], [[1, 7, 1], [2.5, 2, 1]], [[0, 14, 1], [1.5, 9, 1], [3, 12, 1]], [[1, 7, 2]], [[0, 5, 1], [2, 10, 1]], [[0, 9, 1], [1.5, 13, 2]]],
    pattern: null, step: 0, pad: 1,
  },
};

// One time through a song: { notes: [{ at, pitch, len, voice, vol }], seconds },
// with times in seconds, in order. Every second time the tune sits out for the
// first half, so it stays in the background when it plays for an hour.
export function playThrough(mood, pass = 0) {
  const song = SONGS[mood], beat = 60 / song.bpm, bars = song.chords.length, notes = [];
  const add = (bar, at, pitch, len, voice, vol) => notes.push({ at: (bar * 4 + at) * beat, pitch, len: len * beat, voice, vol });
  song.chords.forEach((name, bar) => {
    const chord = CHORD[name];
    add(bar, 0, chord[0], 3.8, 'bass', 0.26);
    for (const i of [2, 3, 4]) add(bar, 0, chord[i], 4, 'pad', 0.09 * song.pad);
    if (song.pattern) song.pattern.forEach((i, n) => add(bar, n * song.step, chord[i], song.step * 2, 'pluck', n ? 0.13 : 0.18));
    if (pass % 2 === 0 || bar >= bars / 2) for (const [at, pitch, len] of song.melody[bar]) add(bar, at, pitch, len, song.lead, 0.42);
  });
  return { notes: notes.sort((a, b) => a.at - b.at), seconds: (bars + song.rest) * 4 * beat };
}
