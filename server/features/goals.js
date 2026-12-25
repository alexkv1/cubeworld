// Walks a new player through the goals in shared/goals.js. profile.goal is the
// one they are at. Accounts from before there were goals have none, and get none.
import { GOALS } from '../../shared/goals.js';
import { addGems } from '../profiles.js';

export function makeGoals(g) {
  // Called just before a player is sent their profile. Returns what to show.
  return function goal(ws) {
    const p = ws.profile;
    if (!Number.isInteger(p.goal)) return null;
    while (p.goal < GOALS.length && GOALS[p.goal].done(p)) {
      const { title, gems } = GOALS[p.goal++]; addGems(p, gems);
      g.send(ws, { t: 'system', sound: 'goal', text: `✔ ${title}: done! +${gems} gems${p.goal === GOALS.length ? '. You know the basics now. Explore further out for better ore!' : ''}` });
    }
    if (p.goal >= GOALS.length) { delete p.goal; return null; }
    const { have } = GOALS[p.goal];
    return { at: p.goal, ...(have ? { have: have(p) } : {}) };
  };
}
