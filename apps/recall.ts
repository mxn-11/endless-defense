// Brings an app's record home from the session that has it, for the setups.

import { setTimeout as sleep } from "node:timers/promises";
import { openHub, openRpc, type StellarNetwork } from "@flyby/sdk";

/** How long requests may go on failing once the wait is over. */
const FAILING_MS = 10_000;
const LEDGER_S = 5;

interface Held { operator: number; rollback_from?: number | null }
interface Lent<Its> {
  record: () => Promise<Its | null | undefined>;
  /** Asks the session for it, unless it was asked. */
  close: (now: Its) => Promise<unknown>;
  /** Takes it back, which the hub allows from the ledger `rollback_from` on. */
  rollback: () => Promise<unknown>;
  /** Whether that is right then, as the session is gone. */
  isGone?: (operator: number) => Promise<boolean>;
}

/** Has the session that has a record let go of it, which one that runs does within moments. Returns 0 once it's home, and else in
 * how many ledgers it can be taken back, 1 if only its session can let go of it. */
export async function bringHome<Its extends Held>(network: StellarNetwork, { record, close, rollback, isGone = async () => true }: Lent<Its>, wait: number) {
  for (const end = Date.now() + wait; ; await sleep(1000)) {
    try {
      let now = await record();
      if (now && !now.rollback_from) {
        await close(now);
        now = await record();
      }
      if (!now) return 0;
      const { sequence } = await openRpc(network).getLatestLedger();
      const left = (now.rollback_from ?? Infinity) - sequence;
      if (left <= 0 && (await isGone(now.operator))) {
        await rollback();
        return 0;
      }
      if (Date.now() >= end) return Math.max(1, left);
    } catch (e) {
      // One of hundreds of requests, a commit with more in it that came between the estimate and the call, or a session that let go of it
      // just before it was taken back.
      if (Date.now() >= end + FAILING_MS) throw e;
    }
  }
}
export const minutes = (ledgers: number) => Math.ceil((ledgers * LEDGER_S) / 60);

/** Which operator's session answers where this one said on Stellar that it runs. Nothing if none does, or it said nothing. */
export async function answersFor(hub: Pick<ReturnType<typeof openHub>, "url">, operator: number) {
  const { result: url } = await hub.url({ operator });
  if (!url) return;
  return fetch(`${url.replace(/\/+$/, "")}/status`, { signal: AbortSignal.timeout(10_000) })
    .then(async (r) => ((await r.json()) as { operator?: number }).operator)
    .catch(() => undefined);
}
