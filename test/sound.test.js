// The music is only numbers, and the server names sounds the browser must have.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SONGS, playThrough } from '../public/js/songs.js';

test('every song can be played through, twice in different ways', () => {
  assert.deepEqual(Object.keys(SONGS), ['day', 'night', 'underground']);
  for (const mood in SONGS) {
    assert.equal(SONGS[mood].melody.length, SONGS[mood].chords.length, `${mood}: a bar of tune for each chord`);
    const [first, second] = [playThrough(mood, 0), playThrough(mood, 1)];
    assert.ok(second.notes.length < first.notes.length, 'the tune rests every second time');
    let last = 0;
    for (const n of first.notes) {
      assert.ok(n.at >= last && n.at + n.len <= first.seconds, `${mood}: a note at ${n.at}`); last = n.at;
      assert.ok(Number.isFinite(n.pitch) && n.pitch >= -24 && n.pitch <= 24 && n.vol > 0 && n.vol < 0.5);
    }
  }
});

test('every sound that is asked for exists and has a level', () => {
  const read = (dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
  const source = fs.readFileSync('public/js/sound.js', 'utf8'), table = (name) => source.slice(source.indexOf(`const ${name} = {`)).split('\n};')[0];
  const sounds = [...table('SOUNDS').matchAll(/^ {2}(\w+): \(\)/gm)].map((m) => m[1]), levels = table('LEVEL');
  const asked = [...read('server').matchAll(/sound: '(\w+)'/g), ...read('public/js').matchAll(/\b(?:play|emit)\('(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(sounds.length > 20 && asked.length > 20);
  for (const name of asked) assert.ok(sounds.includes(name), `no sound called ${name}`);
  for (const name of sounds) assert.match(levels, new RegExp(`\\b${name}: [\\d.]+`), `${name} has no level`);
});
