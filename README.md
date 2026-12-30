# Endless Defense 🛡️

Endless tower defense on [Flyby](https://flyby.network) — waves never stop, they only get bigger.

**Live:** https://endless-defense.vercel.app
**Code:** https://github.com/mxn-11/endless-defense

## How it plays

- Pick a difficulty (Easy / Normal / Hard) and start a run with 20 lives and 140 gold.
- Tap a glowing pad to build: 🔫 Blaster (40), ❄️ Frost (60, slows), 💥 Cannon (90, splash).
  Tap a tower to upgrade it for 60 gold, up to ★★★ (max level 3):
  damage ×1.8/×2.6, range +12%/+24%, faster fire, longer Frost slow,
  wider Cannon splash, bigger glowing sprite per star.
- Waves are endless: every wave is larger, faster and tougher, with a boss every fifth wave.
  An AI director adapts the composition — leak and runners come, go flawless and brutes come.
- Score is survival: kills, wave depth and flawless bonuses. Game over when lives run out.

## How Flyby is used

The field simulates in realtime in the browser, but the run itself lives in a
Flyby session contract (blocks about every 10 ms on Project Thruput's engine):
it holds gold, lives and score, validates every build and upgrade spend, and
settles every wave — bounding the reported kills/leaks to the wave it issued,
paying gold, taking lives, adding score and issuing the next wave. Committing
writes the score to Stellar testnet, where a high score is kept.

Unaudited prototype, test money only. Built with Flyby by Ash Francis.

## Run locally

```sh
npm run setup     # once: the session compiler
npm run contracts # build both contracts
npm run dev       # deploy to the public session + Stellar testnet, serve the page
```
