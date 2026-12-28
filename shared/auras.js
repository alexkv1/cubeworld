// Auras: a circle of light around an admin that does something to everyone who comes
// close. Admins put one on with /aura. What it does is decided in server/features/auras.js.
//   reach: tiles from the middle of the admin to the middle of the other player (0: looks only)
export const AURAS = [
  { k: 'force', name: 'Force', reach: 3.5, color: '#8f7bff', info: 'Throws back every player who comes close.' },
  { k: 'flame', name: 'Flame', reach: 3, color: '#ff7a2a', info: 'Burns players who come close.' },
  { k: 'frost', name: 'Frost', reach: 4, color: '#7fdcff', info: 'Slows down players who come close.' },
  { k: 'storm', name: 'Storm', reach: 5, color: '#ffe14a', info: 'Strikes up to three players at a time with lightning.' },
  { k: 'life', name: 'Life', reach: 4, color: '#5fe08a', info: 'Heals you and everyone near you.' },
  { k: 'royal', name: 'Royal', reach: 0, color: '#ffc93a', info: 'Golden light. It does nothing to anyone.' },
];
export const AURA_BY_K = Object.fromEntries(AURAS.map((a) => [a.k, a]));
export const FROST_PACE = 0.5;    // of the normal walking speed
