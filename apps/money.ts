import { TOKEN } from "@flyby/sdk";

/** Said by a page itself for whoever reads it, in whole sentences. */
export class Told extends Error {}
/** What to do about a full storage. Whoever clears this site's data loses the keys to what they have on the session. */
export const MAKE_ROOM = "Free some space on this device, or delete other sites' data in the browser's settings, but not this site's: the keys to your money here are in it. Then try again.";
/** An amount of XLM as a person reads it, rounded down: nobody is shown more than they have. */
export const xlm = (amount: bigint) =>
  (Number(amount / (TOKEN / 100n)) / 100).toLocaleString("en", { maximumFractionDigits: 2 });

/** All of an amount of XLM, for a rate or a remainder that can be less than 0.01. */
export const exact = (amount: bigint) => (Number(amount) / Number(TOKEN)).toLocaleString("en", { maximumFractionDigits: 7 });

/** All of an amount as `typed` reads it: with a point, and nothing between the thousands. */
export const plain = (amount: bigint) => `${amount / TOKEN}.${String(amount % TOKEN).padStart(7, "0")}`.replace(/\.?0+$/, "");

/** What a person typed, in the smallest unit. A comma is a point, but for one that may as well be part of a thousand. A page that
 * then shows it with `xlm` takes two `places` at most, so that it is what they see. */
export function typed(text: string, places: 2 | 7 = 7) {
  if (/,\d{3}\s*$|,.*[.,]|\..*,/.test(text)) throw new Told("Write it without a comma, like 1000 or 1.5.");
  const [, whole = "", part = ""] = /^\s*(\d*)[.,]?(\d*)\s*$/.exec(text) ?? [];
  if (part.length > places) throw new Told(`Use at most ${places === 2 ? "two" : "seven"} decimal places.`);
  const amount = BigInt(whole || "0") * TOKEN + BigInt(part.padEnd(7, "0"));
  if (amount <= 0n || amount > 1_000_000_000n * TOKEN) throw new Told("Enter an amount above zero.");
  return amount;
}
