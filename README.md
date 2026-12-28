# CubicWorld

A **2D, side-view, block-based, realtime multiplayer MMO** that runs in the browser,
inspired by **Growtopia** (enter named worlds, break/place blocks across foreground +
background layers, farm & splice seeds, World Locks, trade) with a dash of **Cubic
Castles** (double-jump/flight, crafting). Node.js backend, Canvas-2D front end,
WebSocket networking. No external art assets — every block texture, icon and avatar
is generated procedurally at runtime.

## Run it

```bash
npm install
npm start            # -> http://localhost:3000
```

Open the URL and press **Play**: you start as a guest in the Wilderness, without an account.
**Save my progress** turns a guest into an account and keeps everything. Guests can't own
or give away anything until then (`shared/guests.js`). Later, make your own world, or type a name to visit one. On your own machine the **first account created becomes an admin**; others can
be promoted with `/setrole`, or with `/admin <code>` (the server prints the code when
it starts, or set your own with `ADMIN_CODE`).

To put it on a server for real players, see [DEPLOY.md](DEPLOY.md). `npm test` runs
the tests.

Share the link on your LAN and others can join the same world by typing the same
world name.

## Controls

| Input | Action |
|---|---|
| **A / D** (or ← →) | Move left / right |
| **W / ↑** | Jump, or enter the door you stand in. Signs show their text when you walk on them |
| **Space** | Jump — equip **Wings** for a mid-air double-jump + glide |
| **Mouse** | Aim at a tile |
| **Left click (hold)** | With the Fist: break the targeted block. With a block or seed: place, plant or splice |
| **Touch** | On-screen buttons to move, jump and switch to the background layer; tap the world to act, pinch it with two fingers to zoom |
| **Shift** (held) | Target the **background** layer for break/place |
| **1–8** / scroll | Select a hotbar slot. 1 is always the Fist and 2 the Wrench; fill the other six from the backpack (**Put in hotbar**, or press 3–8 with an item selected) |
| **B / P / C / G** | Backpack / Store / Craft & Splice / Wardrobe |
| **Wrench** (always carried) | Click a lock, door, sign, machine or player to set it up. Small, Big and Huge Locks have an access list, public building and a "blocks only" mode, and also decide who may use the doors inside them |
| **Fishing Rod** | Click water to cast, then click again when it bites |
| **Enter** | Chat (and `/commands`, see `/help`) |
| **M** | Sound on or off |
| **Esc** | Close what is open, or open the game menu (sound, display, password, friends, quests…) |

## What's in it

- **The Wilderness** — where everyone starts: one endless world shared by all players,
  with plains, forests, autumn woods, blossom groves, swamps, snow, deserts, badlands, giant
  mushrooms, mountains and lakes. The rock below changes too: moss, ice, sand, mushroom,
  crystal and ember caves (`shared/terrain.js`). Ruins, pyramids, dungeons, camps, geodes,
  sunken ships and islands in the sky hide treasure chests. Signs at the edge of the screen
  lead to your base and your friends. Day and night take 20 minutes, the same for everyone. The earth stays behind
  whatever you dig; walls can be built over it. Trees are solid and drops float, as in every world; one cut at the trunk fells a tree, and it grows back. The further from the Main Door, the richer the ores and chests (`shared/wild.js`).
  Around the Main Door stands the lobby, with boards that explain the game and arrows that lead out (`server/lobby/`;
  `LOBBY=hotel`, `royal`, `village` or `skyport` picks its look). It covers 60 blocks in every direction: only mods and admins
  can change anything in it, and only in ghost mode (`/ghost`), so nobody breaks it by accident. To put it back as it was
  designed, raise `RESET` in `server/openworld.js`. No lock may reach closer than 10 blocks to its edge.
  Anyone can build and break in the rest. World Locks don't work in it; up to five Small, Big or
  Huge Locks per player protect a base (`/base` takes you to the last one). You come back to
  where you left, until you use `/respawn` or die, which takes you to the Main Door.
- **Browsers** — played in Chromium, Firefox and WebKitGTK (the engine family behind Safari), at computer and
  phone sizes. Every menu works with the keyboard alone; digging and building need a mouse or a finger.
- **Scenery** — each landscape has its own sky, mountains and woods behind it (`public/js/art/sky.js`), and
  its own things in the air: petals, leaves, snow, butterflies, fireflies (`public/js/ambience.js`). Caves are dark away
  from the player, and lava, crystals and mushrooms light them. A slow device gets fewer of these by itself.
- **Music** — quiet original tunes for day, night and underground, made in code. Music and effects
  have their own sliders in the menu, and **M** turns all sound off or on.
- **First goals** — after the tips, a new player is led out of the lobby, then from the first log to a pickaxe, a
  Furnace, iron gear and a locked base, with gems for each step (`shared/goals.js`).
- **Worlds of your own** — 100×52 side-view worlds you enter **by name**, with separate
  **foreground** (solid) and **background** (walk-through wallpaper) layers. Terrain is
  procedurally generated (rolling hills, dirt/stone strata, caves, buried ores & gem
  rocks, trees) and **persists to disk**.
- **More than 150 blocks** — grass/stone/wood/glass/wool, ores, gems, 16 concretes, stained
  glass, neon/glow blocks, stone & brick & plank variants, special blocks
  (World Lock, Bounce Pad, Lava, Ice, Gem Rock, Door, Sign…).
- **Breaking & drops** — blocks take multiple hits based on hardness (better
  **pickaxes** dig ore and stone faster, in two hits at best; other blocks always break as by hand), show a crack animation + particle burst, and drop floating,
  collectible items you grab by walking over them. They lie there until somebody does, also after a restart. The rarer the block, the more gems
  it drops (`gemDrop` in `shared/rewards.js`); ore pays only when dug out of the ground.
- **Farming** — plant **seeds** on soil; they grow through visible stages into
  harvestable trees that yield blocks, seeds and gems.
- **Splicing** (Growtopia-style) — 121 recipes, so every growable block can be bred; plant a *different* seed onto a growing tree to
  discover the result (e.g. Red + Blue Wool → Purple; Stone + Lava → Obsidian).
- **Crafting** — logs into planks, pickaxes, a Furnace and more. The Furnace smelts ore into
  bars and bars into gear. A better tool or piece of gear goes into use by itself.
  Pickaxes are never sold or found. Iron and Diamond Pickaxes take 3 and 10 sapphires: sapphires, black opals and pink diamonds lie
  alone, 84 blocks down or deeper (`GEMS` in `server/openworld.js`).
- **Economy** — a **Gems** currency earned from breaking/harvesting, a **Store** with
  blocks, seeds, tools, wearables, and **randomized packs** (Clothes Pack, Rare Seed
  Pack, Pixel Pack, Gem Pack…), plus `/pay` player-to-player transfers.
- **36 wearables** across 6 slots (hat / face / back / hand / feet / body) that render
  live on your blocky avatar. **Wings** (Angel, Bat, Dragon, Fairy, Jetpack) are
  functional — they grant a double-jump and gliding.
- **Animated avatars** — 2D blocky characters with walking leg/arm swing, punch/mining
  swing, facing flip, and a follow camera; everyone sees everyone's movement.
- **World ownership** — place a **World Lock** to claim a world (Growtopia model):
  your name turns green, only you (+ staff) can build until you remove it.
- **Trading** — a two-sided trade window; both players accept, then confirm. Any change
  clears both accepts. World owners can also sell the whole world this way.
- **Machines** — vending machines, display blocks, storage, donation boxes, mailboxes,
  bulletin boards, password doors, dice, music notes, signal jammers, animals and gem
  machines that produce over time, and weather machines (night, rain, snow, sunset, space).
- **Player cards** — wrench a player to see their name, level and country. Lock owners can summon and
  blacklist people in their area; world owners can also kill, kick and ban. Mods and admins have a
  world owner's rights in every world
- **World tools** — wrench a World Lock for public building, a minimum level, music speed
  and the access list. Owners and helpers can `/pull`, `/kick`, `/ban` and `/unban`.
- **Social** — player cards, friends, private messages, ignoring, guilds with their own chat
  and levels, megaphones, speech bubbles and 14 emotes (`/emotes`).
- **Progress** — a daily bonus, three daily quests, 36 achievements with titles, a token
  store, fishing, growth sprays, food, fireworks and backpack upgrades.
- **Minigames** — race flags with a best-times list, and a Battle Block where fighters have
  three hearts. The server keeps the clock and decides every hit.
- **Fights between players** — swords, a spear and a hammer to swing; bows, a pistol, a blunderbuss, a rifle, a
  Star Blaster and a Slime Launcher that shoot; and eight more that fire fast, from a Repeater Crossbow to a Comet
  Minigun (`shared/weapons.js`). Wear one, pick the Fist, and click a player, or
  the way to shoot. There is no ammunition. Everyone sees the shots, and the server flies them and decides every hit
  (`server/features/fights.js`). A knock-out takes you back to the Main Door or your checkpoint; you lose nothing. The
  lobby is peaceful, and in the wilderness players below level 5 are safe until they attack someone. Owners can turn
  fighting off in the World Lock of a world, or in the lock of an area.
- **Armor and health** — suits, helmets and boots add up to at most 60% less damage (`shared/armor.js`). Players have
  100 health at level 1 and 5 more for every level up to 41, then 1 more (`maxHealth` in `shared/mobs.js`).
- **Monsters** — slimes, bats, shroomlings and rattlebones appear in caves, and slimes under
  a night sky. A room with a built wall is safe. Swords, armor and potions help. The Slime
  Crown wakes a boss. The server moves monsters and decides every hit. Owned worlds start
  with monsters off; the owner switches them on in the World Lock.
- **Jobs** — treat patients at a Clinic Bed, or cook from memory at a Stove. Each job has
  levels, and pays in full ten times a day.
- **Pets** — ten companions that follow you, each with a small perk. The Pet Egg holds one.
- **Seasonal events** — five a year (`shared/events.js`). Gifts land near active players;
  opening enough of them earns tokens, a hat and a pet. `/event` shows your progress.
- **Wands** — ten kinds: freeze, fire, curse, snail, slime, shrink, wind, swap and heart work on a player, and
  lightning strikes a place with five bolts that hurt every player and monster there (`shared/wands.js`). They are
  ordinary items: they stack, can be traded and dropped, and each use takes one. Only mods and admins bring them into
  the game, with `/wand`, the Event menu or a player's card. They don't work in the lobby, and fire and lightning
  spare players wherever fighting is off. The server decides every effect and keeps players to it.
- **Auras for admins** — `/aura` puts a circle of light around an admin that acts on everyone who comes close: Force
  throws them back, Flame burns, Frost slows, Storm strikes, Life heals and Royal only shines (`shared/auras.js`).
  `/aura off` ends it. The server decides whom it reaches (`server/features/auras.js`).
- **More blocks and items** — mannequins, the Item Magnet and world makeovers.
- **Coloured chat** — a backtick and a digit, such as `` `4 `` for red. `` `0 `` goes back.
- **Chat, roles & moderation** — `player` / `mod` / `admin` with coloured name tags.
  Commands: `/help /who /gems /pay /warp /me /access` and staff tools
  `/kick /mute /ban /tp /bring /ghost /wand /items /aura /give /grant /setrole /resetpw /broadcast`.
- **Teleport by distance** — admins can type `/tp right 100` (or `left`, `up`, `down`) to move that many blocks.
- **Item menu for admins** — `/items` (or `/creative`) opens a menu with every item in the game, to search and
  add to your own inventory for free. The server checks the role for each item.
- **Anti-cheat** — the server checks speed, jumps, walls and reach against the client's
  own physics, limits how fast anyone can act, and allows one session per account.

## Project layout

```
server/        Node game server (authoritative)
  index.js       express host + ws protocol + rooms + all game logic
  world.js       2D fg/bg tile storage, generation, (de)serialization
  profiles.js    accounts, passwords, sessions, inventory, gems, roles
  openworld.js   the Wilderness: endless terrain, made and stored in columns 32 tiles wide
  lobby/         what stands around the Main Door: its looks, boards and signs
  ruins.js       the buildings that stand in it, drawn as text
  openroom.js    who sees which columns, and saving them a few at a time
  start.js       the areas around doors that nobody can change
  movement.js    anti-cheat: is this move physically possible?
  limits.js      rate limits
  moderation.js  bans + mutes
  storage.js     saving: MySQL on a server (db.js), JSON files otherwise
  features/      trading, machines, world locks, social, quests, guilds, fishing; every
                 dialog is described here and only drawn by the browser
shared/          code shared by server + browser (served at /shared)
  terrain.js     the shape of the wilderness: landscapes, and the rock below them
  blocks.js      the block registry (+ procedural-texture descriptors)
  items.js       every item: blocks, seeds, tools, wearables, packs, the shop
  recipes.js     splicing + crafting recipes
  economy.js     recycling values
public/          browser client (Canvas 2D)
  js/art/          all artwork, drawn in code: core (colour, outlines, joining), blocks,
                   items, wearables, sky
  js/textures.js   turns js/art into cached tiles + icons, and works out how blocks join
  js/world.js      2D tile store, painted into cached 8×8 chunks
  js/player.js     2D platformer physics, jump/flight, auto-step
  js/avatar.js     player drawing + animation (wearables come from js/art/wearables.js)
  js/remote.js     other players
  js/entities.js   dropped items + growing trees
  js/particles.js  break effects
  js/ui.js         Register/Login, world menu, HUD, chat, hotbar
  js/panels.js     Backpack, Store, Craft & Splice, Wardrobe
  js/dialogs.js    the game's own dialogs: drop, recycle, sign, door, menu, connection
  js/kit.js        the shared pieces every menu is built from
  js/welcome.js    first-visit pieces: signing in, going into a world, the first tips
  js/settings.js   music and effects volume, mute, less motion, player names (kept in the browser)
  js/portrait.js   small pictures of the player for the menus
  js/backdrop.js   the scene behind the login page and world menu
  js/wildscene.js  the landscape on the world menu's Wilderness card
  js/features.js   weather, bubbles, music, machines' contents, fishing, fireworks
  js/dialog.js     draws the dialogs the server sends
  js/mobs.js       shows monsters, damage numbers and the boss bar
  js/sound.js      sound effects, made in code, at levels measured to match
  js/music.js      plays the background music; js/songs.js is the music, written as numbers
  js/net.js        websocket client
  js/main.js       bootstrap, input, mouse-to-tile interaction, render loop
worlds/          saved worlds (created at runtime)
data/            saved player profiles (created at runtime)
```

Worlds and accounts are written to `worlds/` and `data/` (git-ignored). The Wilderness is
in `worlds/open/`, one small file for each column that somebody has changed; the rest is
made again when needed. That is why its terrain must stay the same once a server has
players: after a change to `generate` in `openworld.js`, old and new columns don't line up.

## Countries on player cards

The server looks an address up in its own table, `server/geo/countries.bin.gz`. Addresses are never sent to
another service or saved with an account, and players can hide their country on their own card.
`tools/build-countries.js` explains how to refresh the table. Behind a proxy, `TRUST_PROXY=1` must be set, or
everyone's country is unknown. Data: [ip-location-db](https://github.com/sapics/ip-location-db)
geo-whois-asn-country, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) by the [NRO](https://www.nro.net/).
