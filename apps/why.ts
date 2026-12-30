import { FaucetEmpty, needsTokens, NoAnswer, NotTaken, refusal } from "@flyby/sdk";
import { crowdedOut } from "./closing.ts";
import { Told } from "./money.ts";
import { whyNoGift } from "./patient.ts";

/** Whether a call to the session that failed changed nothing for sure. */
export const isSure = (e: unknown) => e instanceof NotTaken || refusal(e);

const CROWDED = "Too many calls from your network, so nothing was sent. Wait a few seconds and try again.";
/** Of an account that XLM is sent to. */
export const TOO_SMALL = "There's no account at that address yet. Check it, or send at least 1 XLM, which opens it.";
const ALONE = "You didn't approve it, so nothing was sent.";
/** What the session, Stellar or a wallet may say, and what that means for whoever pressed. */
const MEANS: [said: RegExp, means: string][] = [
  [/Too many cash-outs/, "Many people are withdrawing, so nothing was sent. Try again in half a minute."],
  [/run out of room/, "The session is nearly full and only lets money out for now. Nothing was sent."],
  [/no more deposits/, "The session is about to end and takes no more deposits. Withdraw what you have here."],
  [/Another session/, "A new session has started. Reload the page to join it."],
  [/pays nobody out/, "The session has paused withdrawals, so it takes no deposits either. Try again later."],
  [/OverCap/, "The session holds as much of this token as it may, so it can't take more. Try again later."],
  [/needs a memo/, "Your account needs a note with each payment, and we can't add one. Log in with another account."],
  [/account is locked/, "That account is locked: no key can move money out of it any more. Nothing was sent. Use another address."],
  [/no account at this address/, "There's no account at that address yet, so nothing was sent. Use another address."],
  [/takes 1 XLM or more to open/, TOO_SMALL],
  [/did not say who can spend/, "Stellar didn't answer, so we couldn't check that address. Nothing was sent. Try again in a moment."],
  [/did not sign this transaction/, "Your wallet signed for another account or network, so nothing was sent. Set it to testnet and the account you logged in with."],
  [/did not (confirm|approve) it/, ALONE],
  [/whether this address can be paid/, "Stellar didn't answer, so we couldn't check that address. Nothing was sent. Try again in a moment."],
  [/has not arrived/, "Your test XLM hasn't arrived yet. Try again in a moment."],
  [/[Ff]riendbot/, "Stellar's test faucet didn't answer. Try again in a minute."],
  [/fee of over/, "Stellar is very busy and asks for a high fee, so nothing was sent. Try again later."],
  [/did not land in time|did not take the transaction/, "Stellar is busy and didn't take it in time, so nothing was sent. Try again."],
  [/Transaction failed!|refused the transaction/, "Stellar took it, but it failed, so nothing changed. Try again."],
  [/cannot say whether/, "We don't know yet whether it went through. Look at what you have before you try again."],
  [/balance is too low/, "Your account on Stellar has too little for that. Try a smaller amount."],
  [/no trustline/, "Your account on Stellar can't hold this token yet. Try again, and approve it in your wallet."],
];

const isReplaced = (e: unknown) => !refusal(e) && /Another session/.test(String(e));
/** What to say of a call without an answer, where a page has words of its own for it. After the session was replaced, what it did never shows. */
export const unanswered = (e: unknown, own: string) => (isReplaced(e) ? whyNot(e) : own);

/** What to say of something that failed, in plain words: what came from elsewhere is for the console. `refused` has what a contract's
 * refusals mean, by name, and `otherwise` is for what nobody knows. Whoever presses again after a call that did land pays twice. */
export function whyNot(e: unknown, refused: Record<string, string> = {}, otherwise = "That didn't work. Check your connection, and look at what you have before you try again.") {
  if (e instanceof Told) return e.message;
  console.warn(e);
  const text = e instanceof Error ? e.message : String(e);
  if (Object.hasOwn(refused, text)) return refused[text]!;
  if (refusal(e)) return "The session refused that, so nothing changed. Reload the page to see what you have now.";
  if (crowdedOut(e)) return CROWDED;
  if (e instanceof FaucetEmpty) {
    const [why, again] = whyNoGift(e);
    return `${why}. Try again ${again}.`;
  }
  if (needsTokens(e)) return `Your account has run out of session tokens, which pay for calls. ${e instanceof NotTaken ? "Nothing was sent." : "Look before you try again."}`;
  const isOff = navigator.onLine === false;
  if (isOff && e instanceof NotTaken) return "You're offline, so nothing was sent. Connect and try again.";
  const known = MEANS.find(([said]) => said.test(text));
  // Whatever Stellar said of it before the connection went is still so.
  if (isOff && !(known && /did not land in time|(did not take|refused) the transaction/.test(text))) return "You're offline. It may still have gone through, so connect and look before you try again.";
  if (e instanceof NoAnswer && isReplaced(e)) return "A new session has started. Your last press may still have counted in the one before. Reload the page to join the new one.";
  if (e instanceof NoAnswer) return "No answer yet. It may still have gone through, so wait a few seconds and look before you try again.";
  if (known) return known[1];
  const again = /clock .* set back, so it takes calls again in (\d+ \w+)/.exec(text)?.[1];
  if (again) return `The clock of the session's computer was set back, so nothing was sent. You can still withdraw. Try the rest again in ${again}.`;
  if (/too much at once|^Too many/.test(text)) return CROWDED;
  if (e instanceof NotTaken) return "The session didn't take that, so nothing was sent. Try again in a moment.";
  return otherwise;
}
