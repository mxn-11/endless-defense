import { FaucetEmpty, needsTokens, NoAnswer, NotTaken } from "@flyby/sdk";
import { crowdedOut } from "./closing.ts";

const [TRIES, WAIT_S] = [15, 20];

/** Does things side by side. Once one of them failed, the others say nothing more, as that would hide why, and one that waits for the
 * faucet stops. */
export async function together(say: (text: string) => void, ...works: ((say: (text: string) => void) => Promise<unknown>)[]) {
  let isOver = false;
  const told = (text: string) => {
    if (isOver) throw new Error("Nobody waits for this any more");
    say(text);
  };
  try {
    await Promise.all(works.map((work) => work(told)));
  } finally {
    isOver = true;
  }
}

/** When the faucet has something for this network again, if it said that others here had it all. */
export const shareIsBack = (e: unknown) => (e instanceof FaucetEmpty ? /^Too many .*from your network.*Try again in (.*)$/.exec(e.message)?.[1] : undefined);

/** Why the test faucet gave nothing, and when to ask it again. */
export function whyNoGift(e: unknown): [why: string, again: string] {
  const wait = shareIsBack(e);
  if (wait) return ["Your network has had its share of test money", `in ${wait}`];
  if (crowdedOut(e)) return ["Too many calls come from your network", "in a few seconds"];
  if (e instanceof FaucetEmpty) return ["The test faucet is empty right now", "in a few minutes"];
  if (e instanceof NoAnswer) return ["The test faucet didn't answer", "in a moment"];
  if (!(e instanceof NotTaken)) return ["The session isn't answering", "in a moment"];
  if (/Another session/.test(e.message)) return ["A new session has started", "after you reload the page"];
  if (/run out of room/.test(e.message)) return ["The session is nearly full and gives nothing away for now", "later"];
  if (/Friendbot/.test(e.message)) return ["Stellar's test faucet made you no account", "in a minute"];
  return /gave no|faucet/.test(e.message) ? ["The test faucet gave nothing", "in a minute"] : ["Nothing was sent", "in a moment"];
}

/** Does what needs something from the test faucet. While that has nothing for this network, it says so and tries again by itself. */
export async function patient<T>(work: () => Promise<T>, say: (text: string) => void): Promise<T> {
  for (let i = 1; ; i++) {
    let why: string;
    try {
      return await work();
    } catch (e) {
      // Nothing was sent: the faucet refused, or an account it gave nothing to cannot send.
      if (!(e instanceof FaucetEmpty || needsTokens(e))) throw e;
      // Too few tokens is a call's word for a faucet that gave none.
      const empty = e instanceof FaucetEmpty ? e : new FaucetEmpty("The test faucet is still empty", { cause: e });
      if (i === TRIES) throw empty;
      const [what, again] = whyNoGift(empty);
      why = shareIsBack(e) ? `${what}. There is more ${again}` : what;
    }
    for (let left = WAIT_S; left > 0; left--) {
      say(`${why}. Trying again in ${left} s`);
      await new Promise((done) => setTimeout(done, 1000));
    }
    say("Asking the test faucet again");
  }
}
