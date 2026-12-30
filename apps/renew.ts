// Keeps contracts on Stellar, which archives one after 30 days without that. The operator can't pay for it with an app's commit, which may
// cost 1 XLM at most, so each app's own account does.

import { existsSync, renameSync, writeFileSync } from "node:fs";
import { checkFee, lateBy, openRpc, sendSurely, type StellarNetwork } from "@flyby/sdk";
import { Address, Contract, type Keypair, Operation, SorobanDataBuilder, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { type Signs, silent } from "./alive.ts";

const DAY_LEDGERS = 17_280;
const HOUR_MS = 3_600_000;
const GUARD = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Guard")]).toXdr("base64");

/** Under this many days left, one is renewed: a run every seven days then does it each time, also if ledgers take a bit longer than usual. */
const LEAST_DAYS = 24;

/** Pays for 30 days again for each of these contracts that is due, and brings back one that was archived. The price guard that one asks is
 * renewed with it, as only a commit asks that. It throws only at the end, so one that can't be renewed holds up no other. */
export async function renew(net: StellarNetwork, payer: Keypair, contracts: string[], server = openRpc(net)) {
  const all = [...new Set(contracts)], failed: string[] = [];
  for (const contract of all) await one(contract).catch((e) => failed.push(reasonOf(e)));
  if (failed.length) throw new Error(failed.join(". "));

  async function one(contract: string) {
    const instance = new Contract(contract).getFootprint();
    const { entries: [held] } = await server.getLedgerEntries(instance);
    const its = held?.val.type === "contractData" && held.val.contractData.val.type === "scvContractInstance" ? held.val.contractData.val.instance : undefined;
    if (its?.executable.type !== "contractExecutableWasm") throw new Error(`Stellar's server doesn't have ${contract}`);
    const guard = its.storage?.find(({ key }) => key.toXdr("base64") === GUARD)?.val;
    if (guard?.type === "scvAddress") all.push(Address.fromScVal(guard).toString());
    const code = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: its.executable.wasmHash.toBytes() }));
    const left = async () => {
      const { entries, latestLedger } = await server.getLedgerEntries(instance, code);
      if (entries.length < 2) throw new Error(`Stellar's server doesn't have ${contract}`);
      return Math.min(...entries.map((entry) => entry.liveUntilLedgerSeq ?? 0)) - latestLedger;
    };
    const send = async (operation: xdr.Operation, footprint: SorobanDataBuilder) => {
      let kept: string | undefined;
      await sendSurely(net, async () => {
        const tx = new TransactionBuilder(await server.getAccount(payer.publicKey()), { fee: "100000", networkPassphrase: net.passphrase })
          .addOperation(operation)
          .setSorobanData(footprint.build())
          .setTimeout(60 + (await lateBy(server)))
          .build();
        const ready = await server.prepareTransaction(tx);
        checkFee(ready);
        ready.sign(payer);
        return ready;
      }, { get: () => kept, set: (tx) => void (kept = tx) }, server);
    };
    if ((await left()) < 0) await send(Operation.restoreFootprint({}), new SorobanDataBuilder().setReadWrite([instance, code]));
    if ((await left()) > LEAST_DAYS * DAY_LEDGERS) return;
    await send(Operation.extendFootprintTtl({ extendTo: 30 * DAY_LEDGERS }), new SorobanDataBuilder().setReadOnly([instance, code]));
  }
}

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A job for a program that renews its contracts with `work`, to be called at any time. It looks once an hour, and gives false once that
 * failed twice in a row: they last for weeks without it. */
export function renewer(work: () => Promise<void>, report: (event: Record<string, unknown>) => void) {
  let next = 0, missed = 0;
  return async () => {
    if (Date.now() >= next) {
      next = Date.now() + HOUR_MS;
      // Counted until it went well, as one that never ends is a miss too.
      missed++;
      await work().then(() => { missed = 0; }, (e) => report({ kind: "retrying", job: "renew", why: reasonOf(e) }));
    }
    return missed < 2;
  };
}

/** The same with a clock of its own, for a program that sends nothing else to Stellar meanwhile. */
export function keepRenewed(work: () => Promise<void>, report: (event: Record<string, unknown>) => void, signs: Signs = silent) {
  const look = renewer(work, report);
  const turn = async () => signs.went("renew", await look());
  void turn();
  const timer = setInterval(turn, 60_000);
  return () => clearInterval(timer);
}

/** For a setup that runs again and again: renews them, and notes beside each of a page's `files` when that last went well. live/room.sh reads
 * it, and that nothing else is to be looked after if the page `isAlone`, without a program. The app goes on without it for weeks, so it
 * doesn't throw. */
export async function renewed(work: () => Promise<void>, files: string[], isAlone: boolean) {
  const isDone = await work().then(() => true, (e) => {
    console.error(`What this app has on Stellar could not be renewed. The next setup tries again. The reason: ${reasonOf(e)}`);
    return false;
  });
  for (const file of files.filter(existsSync)) {
    const note = file.replace(/\.json$/, "-kept.json");
    if (!isDone && existsSync(note)) continue;
    writeFileSync(`${note}.new`, JSON.stringify({ at: Date.now(), alone: isAlone }));
    renameSync(`${note}.new`, note);
  }
}
