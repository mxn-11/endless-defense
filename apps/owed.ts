// Compares what a contract holds with what it owes. Each app that holds players' money says in its owes.ts what that is.

import { setTimeout as sleep } from "node:timers/promises";
import { engineAddress, type Flyby } from "@flyby/sdk";
import { ERC20, thruput_erc20_if } from "@flyby/sdk/bindings/flyby_token.ts";
import { type ContractAddress, type ContractViewRequest, derivePubkeyAccountAddress, pubkeyAccountPreimage, toBase58 } from "@thruputchain/client";
import { CryptographicScheme, ed25519PublicKey } from "@thruputchain/protocol";
import { past } from "./past.ts";

/** One thing a contract is asked, and what it owes by the answer, by token. */
type Part = { ask: ContractViewRequest; owes: (answer: any) => Record<string, bigint>; stays?: boolean; /** Whether `says` counts it. */ isDue?: boolean };
type Kind = { decode: (event: any) => { topics: any; fields: any } | null; filter: (options: any) => any };
/** `loose` says whether more than it owes is no more than rounding, or what a game sets aside. */
export type Owes = { parts: Part[]; loose?: (more: bigint) => string | undefined; /** What the contract itself says that the parts with `isDue` come to. */ says?: ContractViewRequest; /** Open bets aren't in that. */ isPart?: boolean; /** Whether no player can have dollars in it. */ isXlmOnly?: boolean };
/** What there is to ask: every event of a kind that the contract sent, and the answers to any number of questions. */
interface Look {
  client: Flyby["client"];
  all: (address: ContractAddress, name: string, kind: Kind, topics?: object) => Promise<any[]>;
  each: (calls: ContractViewRequest[]) => Promise<any[]>;
}
export type Owing = (address: ContractAddress, look: Look) => Promise<Owes>;

/** So long the session's list of events may take to come up to its newest block. */
const LIST_MS = 10_000;
/** What the faucet gives of its dollars each time: GIFT in gateway/src/session.ts. */
const GIFT = 1000n * 10n ** 7n;
/** So many requests are on their way at once. */
const ABREAST = 8;

export const once = <T>(list: T[], key: (one: T) => unknown = (one) => one) => [...new Map(list.map((one) => [key(one), one])).values()];
export const dollars = (amount: bigint) => ({ TESTUSD: amount });
export const lumens = (amount: bigint) => ({ XLM: amount });
export const total = (list: bigint[]) => list.reduce((sum, one) => sum + one, 0n);
export const money = (amount: bigint) => (Number(amount) / 1e7).toLocaleString("en", { minimumFractionDigits: 7 });

/** Looks into the contracts of one session. */
export async function books({ client, status }: Pick<Flyby, "client" | "status">) {
  const { maxInvocations } = (await client.getServerLimits()).simulationBatch!;
  const faucet = derivePubkeyAccountAddress(pubkeyAccountPreimage({ scheme: CryptographicScheme.Ed25519, ed25519: ed25519PublicKey(engineAddress(status.account)) }));

  const read = new Map<string, { events: any[]; until: bigint }>();
  /** The first block that the session still has, for each contract whose older events are gone. */
  const cut = new Map<string, bigint>();
  /** Every event of a kind that a contract ever sent. Asked again, only the newer ones are read. */
  async function all(address: ContractAddress, name: string, kind: Kind, topics?: object): Promise<any[]> {
    const key = `${toBase58(address)} ${name} ${topics ? Object.values(topics).map(toBase58) : ""}`;
    const known = read.get(key) ?? { events: [], until: -1n };
    const newer = await past(
      client,
      [kind.filter({ addresses: [address], ...(topics && { topics }) })],
      (event, block) => ({ block, ...kind.decode(event)! }),
      (seen) => seen.at(-1)!.block <= known.until,
      Infinity,
      undefined,
      undefined,
      (oldest) => name !== "gifts" && known.until < 0n && cut.set(toBase58(address), oldest),
    );
    const events = newer.filter(({ block }) => block > known.until).map(({ topics, fields }) => ({ ...topics, ...fields }));
    read.set(key, { events: [...known.events, ...events], until: newer[0]?.block ?? known.until });
    return read.get(key)!.events;
  }

  /** Waits until the list has all events up to now. A bet that isn't in it yet would look like money that is nobody's. */
  async function listed() {
    const { blockHeight } = await client.getChainTip();
    const filters = [thruput_erc20_if.v0_1.events.TransferEvent.filter({ addresses: [engineAddress(status.tokens[0]!.engine)] })];
    for (const end = Date.now() + LIST_MS; ; await sleep(200)) {
      const { latestIndexedBlockHeight } = await client.getEvents({ filters, limit: 1, start: { order: "descending", anchor: { kind: "atEnd" } } });
      if (latestIndexedBlockHeight >= blockHeight) return;
      if (Date.now() > end) throw new Error("the session's list of events is behind, so open bets may be missing");
    }
  }

  /** The answers to any number of questions. Those that fit in one request are of the same block. */
  async function each(calls: ContractViewRequest[]) {
    const groups = Array.from({ length: Math.ceil(calls.length / maxInvocations) }, (_, i) => calls.slice(i * maxInvocations, (i + 1) * maxInvocations));
    const answers: any[] = [];
    for (let i = 0; i < groups.length; i += ABREAST) {
      const some = await Promise.all(groups.slice(i, i + ABREAST).map((group) => client.readViews({ calls: group })));
      for (const { results } of some) for (const one of results as any[]) {
        if (one.kind !== "return") throw new Error(`A contract did not answer: ${JSON.stringify(one, (_, v) => (typeof v === "bigint" ? String(v) : v)).slice(0, 200)}`);
        answers.push(one.value);
      }
    }
    return answers;
  }

  /** What a contract holds and owes of each token. The first look finds what is still open, so that the second is quick
   * enough to be of one block. When it is not, or something began in between, the two differ and it looks again. */
  async function check(owes: Owing, address: ContractAddress) {
    const tokens = status.tokens.map(({ symbol, engine }) => ({ symbol, engine: engineAddress(engine) }));
    const holds = tokens.map(({ engine }) => ERC20.v0_1.getBalanceOf.viewRequest({ address: engine, args: { addr: address } }));
    for (let tries = 1; ; tries++) {
      await listed();
      const { parts, loose, says, isPart, isXlmOnly } = await owes(address, { client, all, each });
      // A contract gets its storage from the faucet, which gives dollars with it. They are nobody's.
      const gifts = await Promise.all(tokens.map(async ({ engine }) => total((await all(engine, "gifts", thruput_erc20_if.v0_1.events.TransferEvent, { from: faucet })).filter((e) => toBase58(e.to) === toBase58(address)).map((e) => e.amount))));
      const first = await each(parts.map(({ ask }) => ask));
      const live = parts.filter(({ owes, stays }, i) => stays || Object.values(owes(first[i])).some((amount) => amount > 0n));
      const now = await each([...holds, ...live.map(({ ask }) => ask), ...(says ? [says] : [])]);
      const owed = live.map(({ owes }, i) => owes(now[tokens.length + i]));
      const oldest = cut.get(toBase58(address)), counted = says && (now.at(-1) as bigint);
      const rows = tokens.map(({ symbol }, i) => {
        const held = now[i] as bigint;
        const owes = total(owed.map((one) => one[symbol] ?? 0n));
        const rest = held - owes - gifts[i]!;
        // Of gifts whose events are gone only the size is known, so whole ones are taken for that. The rest has to be explained.
        const lost = isXlmOnly && oldest !== undefined && symbol === "TESTUSD" && rest > 0n ? rest - (rest % GIFT) : 0n;
        const more = rest - lost;
        return { symbol, held, owes, gift: gifts[i]! + lost, more, why: more ? loose?.(more) : "" };
      });
      const due = total(owed.flatMap((one, i) => (live[i]!.isDue ? Object.values(one) : [])));
      // It also counts what began in blocks that are gone.
      const off = counted !== undefined && (oldest === undefined ? counted !== due : counted < due) ? `says that it owes ${money(counted)}, and what is open comes to ${money(due)}` : undefined;
      if (tries < 20 && (off || rows.some(({ why }) => why === undefined))) continue;
      const mine = live.flatMap(({ stays }, i) => (stays ? [] : [owed[i]!]));
      const isMissed = counted !== undefined && counted > due;
      // If it counts all that it owes that is somebody's gift. Else it may be a player's.
      const other = rows.filter(({ more, why }) => why === undefined && (more < 0n || !says || isPart));
      return { rows, off, oldest, other, /** Whether it may owe what began in blocks that are gone. */ mayOwe: oldest !== undefined && (isMissed || other.length > 0), looked: parts.length, live: live.length, open: mine.length, left: tokens.map(({ symbol }) => ({ symbol, amount: total(mine.map((one) => one[symbol] ?? 0n)) })).filter(({ amount }) => amount) };
    }
  }
  return check;
}

/** What players still have in a contract that is to be replaced, or that nobody can tell. Nothing if it's empty. */
export async function leftIn(flyby: Pick<Flyby, "client" | "status">, owes: Owing, app: string) {
  const unknown = (why: string) => `Nobody can tell what players still have there: ${why}`;
  try {
    const { left, open, off, oldest, other, mayOwe } = await (await books(flyby))(owes, engineAddress(app));
    // The bank's part of an open bet is in it too.
    if (left.length) return `Players still have up to ${left.map(({ symbol, amount }) => `${money(amount)} ${symbol}`).join(" and ")} there, in ${open} ${open === 1 ? "place" : "places"}`;
    if (off) return unknown(`it ${off}`);
    if (mayOwe) return unknown(`the session has let go of the events from before block ${oldest}, and it may hold what began before`);
    if (other.length) return unknown(`it holds ${other.map(({ symbol, more }) => `${money(more < 0n ? -more : more)} ${symbol} ${more < 0n ? "less" : "more"}`).join(" and ")} than what is known to be in it`);
  } catch (e) {
    return unknown(e instanceof Error ? e.message : String(e));
  }
}
