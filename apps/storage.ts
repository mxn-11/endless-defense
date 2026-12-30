import { type Flyby, TOKEN } from "@flyby/sdk";
import type { ContractAddress } from "@thruputchain/client";

/** Session tokens to ask the faucet for. A call needs more than five at hand and uses hardly any, and one who asks for few
 * leaves more for others behind the same address. */
export const STORAGE = 6;
/** Whether the session takes no deposits any more, as it's about to end or has no room. */
export async function isEnding({ url }: Pick<Flyby, "url">) {
  const { closing, full } = (await (await fetch(`${url}/status`)).json()) as Flyby["status"];
  return !!(closing || full);
}

/** One who holds this much needs no more for a long time. */
export const ENOUGH = (11n * TOKEN) / 2n;

/** Has the faucet give a player what a call needs, unless they have it, and with it their account on `stellar`. */
export async function fund(flyby: Flyby, player: ContractAddress, stellar?: string) {
  // Asked for all the same if nobody says what they hold.
  const held = await flyby.client.getBalance({ address: player }).then((b) => b.rawBalance, () => 0n);
  if (held < ENOUGH) await flyby.faucet(player, stellar, STORAGE);
}
