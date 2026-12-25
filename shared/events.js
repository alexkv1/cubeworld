// Seasonal events: which one is running on a given day (UTC), its gift, and
// what opening gifts leads to. Item ids are defined in items.js.
export const EVENTS = [
  { id: 'winter',    name: 'Winterfest',      from: [12, 10], to: [1, 6],   gift: 840, hat: 675, pet: 685, icon: '❄️' },
  { id: 'hearts',    name: 'Heart Week',      from: [2, 7],   to: [2, 16],  gift: 841, hat: 671, pet: 686, icon: '💗' },
  { id: 'spring',    name: 'Egg Hunt',        from: [3, 25],  to: [4, 25],  gift: 842, hat: 672, pet: 687, icon: '🥚' },
  { id: 'summer',    name: 'Summer Splash',   from: [7, 10],  to: [8, 10],  gift: 843, hat: 673, pet: 688, icon: '🏖️' },
  { id: 'spooky',    name: 'Spooky Nights',   from: [10, 20], to: [11, 5],  gift: 844, hat: 674, pet: 689, icon: '🎃' },
];
export const GIFT_GOALS = [[3, 'tokens'], [10, 'hat'], [25, 'pet']]; // gifts opened -> reward

// The event on this day with the year it began in, or null.
export function eventOn(time) {
  const d = new Date(time), day = (d.getUTCMonth() + 1) * 100 + d.getUTCDate(), y = d.getUTCFullYear();
  for (const e of EVENTS) {
    const a = e.from[0] * 100 + e.from[1], b = e.to[0] * 100 + e.to[1], over = a > b; // over new year
    if (over ? day >= a || day <= b : day >= a && day <= b) return { ...e, key: `${e.id}${over && day <= b ? y - 1 : y}`, ends: Date.UTC(over && day >= a ? y + 1 : y, e.to[0] - 1, e.to[1] + 1) };
  }
  return null;
}
