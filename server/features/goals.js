// Walks a new player through the goals in shared/goals.js. profile.step is the
// one they are at. Accounts from before there were goals have none, and get none.
import { GOALS, wayOut } from '../../shared/goals.js';
import { addGems } from '../profiles.js';
import { safeArea } from '../start.js';

export function makeGoals(g) {
  const outside = (ws) => !!ws.roomRef && !!ws.roomRef.world.open && !wayOut(safeArea(ws.roomRef.world), ...ws.player.pos).left;
  // Called just before a player is sent their profile. Returns what to show.
  function goal(ws) {
    const p = ws.profile;
    if (Number.isInteger(p.goal)) { p.step = p.goal + 1; delete p.goal; } // from before 'Leave the lobby' came first
    if (!Number.isInteger(p.step)) return null;
    while (p.step < GOALS.length && GOALS[p.step].done(p, outside(ws))) {
      const { title, gems } = GOALS[p.step++]; addGems(p, gems);
      g.send(ws, { t: 'system', sound: 'goal', text: `✔ ${title}: done! +${gems} gems${p.step === GOALS.length ? '. You know the basics now. Explore further out for better ore!' : ''}` });
    }
    if (p.step >= GOALS.length) { delete p.step; return null; }
    const { have } = GOALS[p.step];
    return { at: p.step, ...(have ? { have: have(p) } : {}) };
  }
  // Walking out changes nothing else that would send the profile.
  function moved(ws) { if (ws.profile.step === 0 && outside(ws)) g.refresh(ws); }
  return { goal, moved };
}
