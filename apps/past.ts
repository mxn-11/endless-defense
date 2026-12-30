import type { Flyby } from "@flyby/sdk";

type Client = Flyby["client"];

type Asked = Parameters<Client["getEvents"]>[0];
type Answer = Awaited<ReturnType<Client["getEvents"]>>;

/** The most that the engine gives at once. Unasked it gives 50, and each page is a trip there and back. */
const PER_PAGE = 200;

/** When a block began, in milliseconds on the session. */
export async function beganAt(client: Pick<Client, "getBlockByHeight">, blockHeight: bigint) {
  const block = await client.getBlockByHeight({ blockHeight });
  if (!block) throw new Error(`The session has no block ${blockHeight} any more`);
  return Number(BigInt(block.blockTimepoint) / 1_000_000n);
}

/** The newest events `filters` let through, newest first, until `enough` or `most` pages. With `from` those since that block, oldest
 * first. The engine looks through a thousand events for one page, and a contract can have millions. */
export async function past<T>(
  client: Pick<Client, "getEvents">,
  filters: Asked["filters"],
  read: (event: Answer["events"][number]["event"], block: bigint) => T | undefined,
  enough: (seen: T[]) => boolean,
  most = 20,
  /** Told if there was more to look through. */
  cut = () => {},
  from?: bigint,
  /** Told if it looked through all that is left, and the session has let go of what was before `oldest`. */
  gone: (oldest: bigint) => void = () => {},
) {
  const start = from === undefined ? { order: "descending", anchor: { kind: "atEnd" } } as const
    : { order: "ascending", anchor: { kind: "atHeight", blockHeight: from } } as const;
  const seen: T[] = [];
  let cursor: string | null = null, oldest = 0n;
  do {
    const page: Answer = await client.getEvents(cursor ? { filters, limit: PER_PAGE, cursor } : { filters, limit: PER_PAGE, start });
    for (const { event, blockHeight } of page.events) {
      const one = read(event, blockHeight);
      if (one) seen.push(one);
    }
    [cursor, oldest] = [page.nextCursor, page.oldestIndexedBlockHeight];
    // A page can be empty and not the last.
    if (seen.length && enough(seen)) return seen;
  } while (cursor && --most > 0);
  if (cursor) cut();
  // The first block is 1.
  else if (from === undefined && oldest > 1n) gone(oldest);
  return seen;
}
