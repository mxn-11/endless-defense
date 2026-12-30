// What pages do with a record that is lent to a session, whatever is in it.

import { type Flyby, openHub, openRpc, type StellarNetwork, until } from "@flyby/sdk";
import { Keypair, xdr } from "@stellar/stellar-sdk";
import { toBase58 } from "@thruputchain/client";
import { Told } from "./money.ts";

/** The test keys that this browser has for the contract `home`: an account on Stellar and a key on the session. Made once and kept, as only
 * they get back what was lent. */
export function keysFor(home: string) {
  const at = `test-keys ${home}`;
  try {
    // As the offer's page kept them first.
    const earlier: { seller: string; player: number[] } | null = JSON.parse(localStorage.getItem(`offer-${at}`) ?? "null");
    const kept: { owner: string; player: number[] } = JSON.parse(localStorage.getItem(at) ?? "null")
      ?? (earlier && { owner: earlier.seller, player: earlier.player })
      ?? { owner: Keypair.random().secret(), player: [...crypto.getRandomValues(new Uint8Array(32))] };
    localStorage.setItem(at, JSON.stringify(kept));
    // Or a browser that runs out of room may drop the only ones.
    void navigator.storage?.persist?.().catch(() => {});
    return { owner: Keypair.fromSecret(kept.owner), player: Uint8Array.from(kept.player) };
  } catch (e) {
    throw new Told("This browser doesn't keep the page's keys, and what you lend couldn't come home without them. Let the page store data, then reload it.", { cause: e });
  }
}

/** What Stellar has of a contract itself: its code, and what it keeps for all of its records. Nothing if it isn't there any more.
 * One that is archived still is: Stellar's servers send it all the same. */
export async function instanceOf(network: StellarNetwork, home: string) {
  const found = await openRpc(network).getContractData(home, xdr.ScVal.scvLedgerKeyContractInstance()).catch((e) => {
    if ((e as { code?: number }).code !== 404) throw e;
  });
  const held = found?.val.type === "contractData" ? found.val.contractData.val : undefined;
  return held?.type === "scvContractInstance" ? held.instance : undefined;
}

/** What the hub keeps of a record of `home` while it is lent, by whichever session. Needs nothing of one. */
export async function recordOf({ network, hub }: { network: StellarNetwork; hub: string }, home: string, key: Uint8Array) {
  return (await openHub(network, hub).record({ app: home, key })).result;
}
type Held = Awaited<ReturnType<typeof recordOf>> | undefined;

/** About how long a ledger takes. */
const LEDGER_S = 5;

/** Whether a record is lent, and as which loan, was asked to come home, whether its contract's `rollback` would work, and if not, in how
 * many seconds about. */
export async function standing(network: StellarNetwork, record: Held) {
  const from = record?.rollback_from;
  const ledgers = from ? from - (await openRpc(network).getLatestLedger()).sequence : 0;
  return { away: !!record, delegation: record?.delegation, asked: !!from, late: !!from && ledgers <= 0, wait: Math.max(0, ledgers) * LEDGER_S };
}

/** The number of a record that `app` still has on the session, to go on with. Nothing once it is home. */
export async function stillThere(flyby: Pick<Flyby, "arrived" | "status">, app: string, record: () => Promise<Held>) {
  const held = await record();
  if (!held) return;
  // Its number means nothing to this contract.
  if (held.operator !== flyby.status.operator || toBase58(held.engine_app) !== app) throw new Told("Another session or an older contract has it. Bring it home first.");
  const isHome = async () => (await record())?.delegation !== held.delegation;
  if (held.rollback_from) {
    // It was asked to come home, so the session lets go of it any moment.
    await until(500, isHome);
    return;
  }
  return (await flyby.arrived(held.delegation, isHome)) ? held.delegation : undefined;
}

/** Asks for a record and waits until it is home, or finds that it is. One that the session didn't give back in time is taken back, as it
 * last reached Stellar. `wasUp` if this page had it on the session. */
export async function bringHome(
  isAway: () => Promise<boolean>, wasUp: boolean, ask: () => Promise<unknown>,
  { loan, takeBack }: { loan: () => ReturnType<typeof standing>; takeBack: () => Promise<unknown> },
) {
  // A server of Stellar's that is behind may not know yet that it left.
  for (let looks = wasUp ? 3 : 1; looks-- > 0; ) {
    if (await isAway()) {
      if ((await loan()).late) return void (await takeBack());
      await ask();
      return until(1000, async () => !(await isAway())).catch(async (e) => {
        const { asked, wait } = await loan();
        throw asked ? new Told(`The session hasn't given it back yet. Try again in about ${Math.ceil(wait / 60)} min, and Stellar takes it back without the session.`) : e;
      });
    }
    if (looks) await new Promise((done) => setTimeout(done, 2000));
  }
}
