import { openFlyby } from "@flyby/sdk";
import { GATEWAY } from "../gateway.ts";
import { Trip } from "./src/trip.ts";
import assert from "node:assert";
import fs from "node:fs";
const contracts = JSON.parse(fs.readFileSync(new URL("./public/app.json", import.meta.url)));
const flyby = await openFlyby(GATEWAY, { expect: contracts });
const trip = new Trip(flyby, contracts);
await trip.prepare(); await trip.handOver();
console.log("delegation", String(trip.delegation));

// Bounds: a wave report far beyond the issued wave (11 on Normal
// wave 1) is clamped — leaks capped at the wave size, no kill credit.
await trip.start(1n);
await trip.waveClear(999n, 999n);
let r = await trip.record();
console.log("after over-report lives", String(r.lives), "gold", String(r.gold), "wave", String(r.wave), "kills", String(r.kills), "leaked", String(r.leaked));
assert.equal(r.lives, 9n); assert.equal(r.gold, 162n); assert.equal(r.wave, 2n);
assert.equal(r.kills, 0n); assert.equal(r.leaked, 11n);

// Spend validation: builds deduct exactly, an unaffordable build and
// upgrade are silently refused by the contract (gold unchanged) —
// the client verifies the record moved before showing a tower.
await trip.start(1n);
await trip.build(0n); await trip.build(2n);
r = await trip.record();
console.log("after builds gold", String(r.gold), "towers", String(r.towers), "wave", String(r.wave));
assert.equal(r.gold, 10n); assert.equal(r.towers, 2n); assert.equal(r.wave, 1n);
await trip.build(2n); await trip.upgrade();
r = await trip.record();
console.log("after refused spends gold", String(r.gold), "towers", String(r.towers));
assert.equal(r.gold, 10n); assert.equal(r.towers, 2n);

await trip.waveClear(11n, 0n);
r = await trip.record();
console.log("after wave1 score", String(r.total), "gold", String(r.gold), "lives", String(r.lives), "wave", String(r.wave), "kills", String(r.kills));
assert.equal(r.gold, 76n); assert.equal(r.lives, 20n); assert.equal(r.wave, 2n); assert.equal(r.kills, 11n);

const there = await trip.commit();
console.log("committed to Stellar:", String(there));
assert.equal(there, r.total);
console.log("brought home:", String(await trip.bringHome()));
console.log("TD CONTRACT OK");
process.exit(0);
