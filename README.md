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
  Turrets track and recoil toward their target; Frost spreads its slow to
  unslowed enemies first. Balance is simulation-tuned so the wave-5 boss is
  the first real threat on Normal/Hard.
- Score is survival: kills, wave depth and flawless bonuses, shown per run.
  Game over when lives run out. Refreshing mid-run resumes the run with its
  towers (the field is kept in your browser; gold/lives/score on the session).
- If the session can't be reached, the game still runs in a clearly labelled
  practice mode whose score stays local.

## How Flyby is used

The field simulates in realtime in the browser, but the run itself lives in a
Flyby session contract (blocks about every 10 ms on Project Thruput's engine):
it holds gold, lives and score, validates every build and upgrade spend, and
settles every wave — bounding the reported kills/leaks to the wave it issued,
paying gold, taking lives, adding score and issuing the next wave. The client
verifies each spend actually moved the session record before showing a tower,
so a refused spend never becomes a free tower. Committing writes the score
to Stellar testnet, where a high score is kept. The field simulation itself
is client-side, so scores are honor-system within the contract's bounds —
fine for test money, not a leaderboard to trust with real stakes.

Unaudited prototype, test money only. Built with Flyby by Ash Francis.

## Run locally

```sh
npm run setup     # once: the session compiler
npm run contracts # build both contracts
npm run dev       # deploy to the public session + Stellar testnet, serve the page
```
