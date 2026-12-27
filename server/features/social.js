// Player cards, friends, private messages, broadcasts and emotes.
import { SKIN_TONES, MEGAPHONE } from '../../shared/items.js';
import { isGuest } from '../../shared/guests.js';
import { removeItem, hasItem, slotsOf } from '../profiles.js';

export const EMOTES = { wave: '👋', dance: '🕺', laugh: '😂', cry: '😭', love: '❤️', sleep: '💤', angry: '😡', yes: '👍', no: '👎', shrug: '🤷', wow: '😮', cheer: '🎉', think: '🤔', cool: '😎' };
const MAX_FRIENDS = 100;

export function makeSocial(g) {
  const asked = new Map(); // "from>to" lower-case names -> time
  const list = (p, k) => (p[k] ||= []);
  const has = (arr, name) => arr.some((n) => n.toLowerCase() === name.toLowerCase());
  const without = (arr, name) => arr.filter((n) => n.toLowerCase() !== name.toLowerCase());

  // --- player card ---------------------------------------------------------
  function card(ws, other) {
    if (other === ws) return ownCard(ws);
    if (!other || other.roomRef !== ws.roomRef) return;
    const o = other.profile, friend = has(list(ws.profile, 'friends'), o.name), blocked = has(list(ws.profile, 'blocked'), o.name);
    const rows = [...about(other), { t: 'buttons', items: [
      ['trade', 'Trade', 'go'], ['msg', 'Message'], friend ? ['unfriend', 'Remove friend'] : ['friend', 'Add friend'],
      blocked ? ['unblock', 'Unblock'] : ['block', 'Ignore', 'red'],
    ] }];
    if (g.guilds.canInvite(ws, other)) rows.push({ t: 'buttons', items: [['guild', 'Invite to guild']] });
    const may = g.worlds.powers(ws, other);
    if (may.area) rows.push({ t: 'heading', text: may.area.owner === ws.profile.name ? 'In your area' : `In ${may.area.owner}’s area` }, { t: 'buttons', items: [...(may.world ? [] : [['summon', 'Summon']]), ['blacklist', 'Blacklist', 'red']] });
    if (may.world) rows.push({ t: 'heading', text: 'In this world' }, { t: 'buttons', items: [['pull', 'Summon'], ...(may.kill ? [['kill', 'Kill', 'red']] : []), ['kick', 'Kick', 'red'], ['ban', 'Ban for an hour', 'red']] });
    if (g.isStaff(ws.profile)) rows.push({ t: 'heading', text: 'Events' }, { t: 'buttons', items: [['wand', 'Give a wand']] });
    g.dialogs.open(ws, { title: o.name, icon: 'player', rows, cancel: 'Close' }, (b) => {
      if (other.readyState !== other.OPEN) return g.say(ws, 'That player left.');
      if (b === 'trade') g.trade.request(ws, other);
      else if (b === 'friend') addFriend(ws, other);
      else if (b === 'unfriend') { removeFriend(ws, o.name); }
      else if (b === 'block') setBlocked(ws, o.name, true);
      else if (b === 'unblock') setBlocked(ws, o.name, false);
      else if (b === 'msg') compose(ws, o.name);
      else if (b === 'wand') g.wands.open(ws, o.name);
      else if (b === 'guild') g.guilds.invite(ws, other);
      else if (['pull', 'kick', 'ban', 'kill', 'summon', 'blacklist'].includes(b)) g.worlds.moderate(ws, b, other);
    });
  }
  function about(other) {
    const p = other.profile, s = p.stats || {}, days = Math.max(1, Math.ceil((Date.now() - (p.created || Date.now())) / 86400000));
    const guild = g.guilds.of(p.name), from = p.hideCountry ? null : g.country(other);
    return [
      { t: 'text', text: `Level ${g.levelFor(p.xp || 0)}${p.title ? ` · ${p.title}` : ''}${guild ? ` · ${guild.name}` : ''}` },
      { t: 'text', text: p.hideCountry ? 'Keeps their country private' : from ? `Plays from ${from}` : 'Country unknown' },
      { t: 'note', text: `${s.break || 0} blocks broken · ${s.harvest || 0} trees harvested · ${g.progress.done(p)} achievements · playing for ${days} day${days === 1 ? '' : 's'}` },
    ];
  }
  function ownCard(ws) {
    const p = ws.profile;
    g.dialogs.open(ws, { title: p.name, icon: 'player', rows: [
      ...about(ws),
      { t: 'note', text: `Backpack: ${Object.keys(p.inventory).length} of ${slotsOf(p)} slots used · ${p.tokens || 0} tokens` },
      { t: 'buttons', items: [['quests', 'Daily quests', 'go'], ['achievements', 'Achievements'], ['tokens', 'Token store'], ['friends', 'Friends'], ['guild', 'Guild'], ['backpack', 'Bigger backpack']] },
      { t: 'choice', name: 'skin', label: 'Skin', value: Math.max(0, SKIN_TONES.findIndex((s) => s[1] === p.equipped.skin)), options: SKIN_TONES.map(([n], i) => [i, n]) },
      { t: 'check', name: 'country', label: 'Show my country on my card', value: !p.hideCountry },
    ], ok: 'Save', cancel: 'Close' }, (b, f) => {
      if (b === 'ok') { p.equipped.skin = SKIN_TONES[f.int('skin', 0, SKIN_TONES.length - 1)][1]; p.hideCountry = !f.bool('country'); g.refresh(ws); return; }
      g.menu(ws, b);
    });
  }

  // --- friends ---------------------------------------------------------------
  function addFriend(ws, other) {
    if (g.needsAccount(ws, 'make friends')) return;
    if (isGuest(other.profile.name)) return g.say(ws, `${other.profile.name} is a guest. You can be friends once they have an account.`);
    const me = ws.profile.name, them = other.profile.name;
    if (has(list(other.profile, 'blocked'), me)) return g.say(ws, `${them} isn't accepting requests.`);
    if (list(ws.profile, 'friends').length >= MAX_FRIENDS) return g.say(ws, 'Your friends list is full.');
    const back = `${them}>${me}`.toLowerCase(), key = `${me}>${them}`.toLowerCase();
    if (asked.has(back)) {
      asked.delete(back);
      for (const [a, b] of [[ws, them], [other, me]]) { if (!has(list(a.profile, 'friends'), b)) a.profile.friends.push(b); g.commit(a); g.say(a, `You and ${b} are now friends!`); g.track(a, 'friend', 1); }
      return;
    }
    if (asked.has(key)) return g.say(ws, 'You already asked. They can accept by adding you back.');
    asked.set(key, Date.now()); if (asked.size > 2000) asked.delete(asked.keys().next().value);
    g.say(ws, `Friend request sent to ${them}.`);
    g.say(other, `${me} wants to be friends. Wrench them and choose Add friend, or type /friend ${me}.`);
  }
  function removeFriend(ws, name) {
    ws.profile.friends = without(list(ws.profile, 'friends'), name); g.commit(ws);
    const o = g.findProfile(name); if (o) { o.friends = without(list(o, 'friends'), ws.profile.name); g.saveProfile(o); }
    g.say(ws, `${name} is no longer on your friends list.`);
  }
  function setBlocked(ws, name, on) {
    ws.profile.blocked = without(list(ws.profile, 'blocked'), name).slice(-199); if (on) ws.profile.blocked.push(name);
    g.commit(ws); g.say(ws, on ? `You won't see messages from ${name}.` : `You can see ${name}'s messages again.`);
  }
  function friends(ws) {
    const names = list(ws.profile, 'friends');
    // only show where a friend is while the friendship still runs both ways
    const rows = names.map((name) => { const o = g.find(name), on = !!(o && has(list(o.profile, 'friends'), ws.profile.name)); return { name, on, room: on && o.roomRef }; })
      .sort((a, b) => b.on - a.on || a.name.localeCompare(b.name))
      .map(({ name, on, room }) => ({ t: 'player', name, on, sub: !on ? 'Offline' : room ? `In ${room.world.open ? 'the wilderness' : room.world.name}` : 'Online', btns: on ? [...(room && (room !== ws.roomRef || room.world.open) ? [[`go:${name}`, 'Visit', 'go']] : []), [`msg:${name}`, 'Message']] : [[`del:${name}`, 'Remove', 'red']] }));
    g.dialogs.open(ws, { title: 'Friends', icon: 'friends', rows: rows.length ? rows : [{ t: 'note', text: 'No friends yet. Wrench a player and choose Add friend.' }], cancel: 'Close' }, (b) => {
      const [cmd, name] = b.split(':'); if (!has(names, name || '')) return;
      const o = g.find(name);
      if (cmd === 'go' && o && o.roomRef && has(list(o.profile, 'friends'), ws.profile.name)) {
        const { world } = o.roomRef; if (world.open && g.tooFast(ws, 'base', 4, 20000)) return g.say(ws, 'Wait a moment before you travel again.');
        g.enterWorld(ws, world.name); if (world.open && ws.roomRef === o.roomRef) { ws.profile.carried = true; g.teleport(ws, [...o.player.pos]); } // friends meet each other there
      }
      else if (cmd === 'msg') compose(ws, name);
      else if (cmd === 'del') { removeFriend(ws, name); friends(ws); }
    });
  }

  // --- messages ----------------------------------------------------------------
  function compose(ws, name) {
    g.dialogs.open(ws, { title: `Message ${name}`, icon: 'mail', rows: [{ t: 'input', name: 'text', label: 'Message', max: 160 }], ok: 'Send', cancel: 'Cancel', focus: 'text' }, (b, f) => { if (b === 'ok') tell(ws, name, f.str('text', 160)); });
  }
  function tell(ws, name, text) {
    if (!text || g.needsAccount(ws, 'send private messages')) return;
    if (g.isMuted(ws.profile)) return g.say(ws, 'You are muted.');
    if (g.tooFast(ws, 'msg', 6, 10000)) return g.say(ws, 'Slow down a little.');
    const o = g.find(name);
    if (!o || o === ws) return g.say(ws, `${name} isn't online.`);
    text = g.cleanChat(text);
    if (!has(list(o.profile, 'blocked'), ws.profile.name)) { g.send(o, { t: 'pm', from: ws.profile.name, text }); o.lastPm = ws.profile.name; }
    g.send(ws, { t: 'pm', to: o.profile.name, text }); ws.lastPm ||= o.profile.name;
  }
  function megaphone(ws) {
    g.dialogs.open(ws, { title: 'Megaphone', icon: 'megaphone', rows: [{ t: 'input', name: 'text', label: 'Message for everyone online', max: 120 }], ok: 'Broadcast', cancel: 'Cancel', focus: 'text' }, (b, f) => { if (b === 'ok') broadcast(ws, f.str('text', 120)); });
  }
  function broadcast(ws, text) {
    text = g.cleanChat(text); if (!text || g.needsAccount(ws, 'send a message to everyone')) return;
    if (g.isMuted(ws.profile)) return g.say(ws, 'You are muted.');
    if (!hasItem(ws.profile, MEGAPHONE)) return g.say(ws, 'You need a Megaphone from the Store.');
    if (g.tooFast(ws, 'sb', 1, 30000)) return g.say(ws, 'You can broadcast once every 30 seconds.');
    removeItem(ws.profile, MEGAPHONE, 1); g.refresh(ws);
    const w = ws.roomRef && !ws.roomRef.world.meta.jammed ? ws.roomRef.world.name : null;
    for (const c of g.online()) if (!has(list(c.profile, 'blocked'), ws.profile.name)) g.send(c, { t: 'shout', from: ws.profile.name, world: w, text });
  }

  function command(ws, cmd, parts, rest) {
    const who = parts[1];
    if (Object.hasOwn(EMOTES, cmd)) { if (ws.roomRef && !g.tooFast(ws, 'emote', 5, 5000)) g.broadcast(ws.roomRef, { t: 'emote', id: ws.player.id, icon: EMOTES[cmd] }); return true; }
    switch (cmd) {
      case 'emotes': g.say(ws, 'Emotes: ' + Object.keys(EMOTES).map((e) => '/' + e).join(' ')); return true;
      case 'msg': case 'm': case 'w': if (!who || parts.length < 3) g.say(ws, 'Usage: /msg <name> <message>'); else tell(ws, who, parts.slice(2).join(' ')); return true;
      case 'r': if (!ws.lastPm) g.say(ws, 'Nobody to reply to yet.'); else if (!rest) g.say(ws, 'Usage: /r <message>'); else tell(ws, ws.lastPm, rest); return true;
      case 'friends': friends(ws); return true;
      case 'friend': case 'trade': case 'unfriend': {
        if (cmd === 'unfriend' && who) { removeFriend(ws, who); return true; }
        const o = who && g.find(who);
        if (!o || o === ws) g.say(ws, who ? `${who} isn't online.` : `Usage: /${cmd} <name>`); else if (cmd === 'friend') addFriend(ws, o); else g.trade.request(ws, o);
        return true;
      }
      case 'ignore': case 'unignore': if (who) setBlocked(ws, who.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16), cmd === 'ignore'); return true;
      case 'shout': if (rest) broadcast(ws, rest.slice(0, 120)); else megaphone(ws); return true;
    }
    return false;
  }
  const hears = (to, fromName) => !has(list(to.profile, 'blocked'), fromName);
  return { card, friends, megaphone, command, hears };
}
