import { NoAnswer, until } from "@flyby/sdk";
import { contract } from "@stellar/stellar-sdk";

/** Signs a call, sends it to Stellar and gives what it returned. */
export async function send<T>(tx: contract.AssembledTransaction<T>) {
  await tx.sign();
  return (await tx.send().catch(unsure)).result;
}

/** For what fails once a call was sent. Unless Stellar refused it, it may have gone through, and
 * whoever hears that it failed sends another one. */
export function unsure(e: unknown): never {
  if (e instanceof contract.SentTransaction.Errors.SendFailed) throw e;
  throw new NoAnswer("Stellar may have taken the call", { cause: e });
}

/** Waits until the session has ended what it was asked to end on Stellar, and gives how it stands then.
 * Gives nothing if that takes longer than a minute and a half. */
export async function ended<T extends { over: boolean }>(look: () => Promise<T | undefined>) {
  let seen: T | undefined;
  await until(500, async () => {
    seen = await look().catch(() => undefined);
    return !!seen?.over;
  }).catch(() => {});
  return seen?.over ? seen : undefined;
}
