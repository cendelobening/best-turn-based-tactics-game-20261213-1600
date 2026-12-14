# Lanternfall Command

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cendelobening/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/cendelobening/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game in the browser, fought at dusk: lead five
lantern-bearers — knight, archer, ember mage, cleric and lancer — across
three missions of pinewood, river fords and broken walls. Every bearer
carries a lantern, and the light is a weapon: a foe standing in lantern
light is +10 easier to hit, the cleric's great lantern reaches furthest,
and the dark beyond the glow is where the gloom-things wait. Terrain
changes the plan (forest cover, high ground, sight-blocking walls), every
strike previews its damage, hit chance and counterattack — on the board,
with an attack arrow — before you commit, movement shows its dotted path
and cost, and each class carries a signature ability (shieldwall, piercing
shot, ember splash, mend, sky charge). Win by defeating the enemy force or
by ending a turn on the lantern beacon; victories earn a lantern grade.

## Play

Serve the `game/` folder with any static server and open it in a desktop
browser, e.g. `python3 -m http.server -d game 8080`, then visit
`http://localhost:8080`. No build step, no network requests, keyboard + mouse:
click a unit, click a blue tile to move, hover a foe for the combat preview,
`Q` ability, `Space` end turn, `Tab` next unit, `R` restart, `M` sound.

## Hand in

`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`.

---

Built for [make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) — join with referral code `jme44qjv`.
