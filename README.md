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

Open the URL, **Register** a name + password (or **Log In**), pick a world name, and
play. On your own machine the **first account created becomes an admin**; others can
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
| **W / ↑** | Jump, or enter the door / read the sign you stand in |
| **Space** | Jump — equip **Wings** for a mid-air double-jump + glide |
| **Mouse** | Aim at a tile |
| **Left click (hold)** | With the Fist: break the targeted block. With a block or seed: place, plant or splice |
| **Touch** | On-screen buttons to move, jump and switch to the background layer; tap the world to act |
| **Shift** (held) | Target the **background** layer for break/place |
| **1–0** / scroll | Select hotbar slot |
| **B / P / C / G** | Backpack / Store / Craft & Splice / Wardrobe |
| **Enter** | Chat (and `/commands`) |

## What's in it

- **World building** — 100×52 side-view worlds you enter **by name**, with separate
  **foreground** (solid) and **background** (walk-through wallpaper) layers. Terrain is
  procedurally generated (rolling hills, dirt/stone strata, caves, buried ores & gem
  rocks, trees) and **persists to disk**.
- **133 blocks** — grass/stone/wood/glass/wool, ores, gems, 16 concretes, stained
  glass, neon/glow blocks, stone & brick & plank variants, special blocks
  (World Lock, Bounce Pad, Lava, Ice, Gem Rock, Door, Sign…).
- **Breaking & drops** — blocks take multiple hits based on hardness (faster with
  better **pickaxes**), show a crack animation + particle burst, and drop floating,
  collectible items you grab by walking over them.
- **Farming** — plant **seeds** on soil; they grow through visible stages into
  harvestable trees that yield blocks, seeds and gems.
- **Splicing** (Growtopia-style) — plant a *different* seed onto a growing tree to
  discover a new one (e.g. Red + Blue Wool → Purple; Stone + Lava → Obsidian).
- **Crafting** — 16 recipes (logs→planks, pickaxe tiers, World Lock, etc.).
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
- **Chat, roles & moderation** — `player` / `mod` / `admin` with coloured name tags.
  Commands: `/help /who /gems /pay /warp /me /access` and staff tools
  `/kick /mute /ban /tp /bring /ghost /give /grant /setrole /resetpw /broadcast`.
- **Anti-cheat** — the server checks speed, jumps, walls and reach against the client's
  own physics, limits how fast anyone can act, and allows one session per account.

## Project layout

```
server/        Node game server (authoritative)
  index.js       express host + ws protocol + rooms + all game logic
  world.js       2D fg/bg tile storage, generation, (de)serialization
  profiles.js    accounts, passwords, sessions, inventory, gems, roles
  movement.js    anti-cheat: is this move physically possible?
  limits.js      rate limits
  moderation.js  bans + mutes
  storage.js     data folders, crash-safe JSON files
shared/          code shared by server + browser (served at /shared)
  blocks.js      the 133-block registry (+ procedural-texture descriptors)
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
  js/ui.js         Register/Login, HUD, chat, hotbar, Store/Backpack/Craft/Wardrobe
  js/sound.js      sound effects, made in code
  js/net.js        websocket client
  js/main.js       bootstrap, input, mouse-to-tile interaction, render loop
worlds/          saved worlds (created at runtime)
data/            saved player profiles (created at runtime)
```

Worlds and accounts are written to `worlds/` and `data/` (git-ignored).

## Not yet included

Combat/mobs, lava damage/health, a formal trade window (item trading currently works
via public drops + `/pay` for gems), and in-world sign/door editing are intentionally
left out of this first build — the sandbox, economy, farming/splicing, cosmetics and
multiplayer loops are the focus.
