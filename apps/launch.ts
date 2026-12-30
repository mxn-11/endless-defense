// Puts an app on Stellar and on a session: once per session, and again when its contracts change.
// Usage, in the app's folder: node deploy.ts [--gateway http://127.0.0.1:8787] [--dir data/dev] [--out public/app.json]
//
//   What it asks first      Who says so                                  What follows
//   Whose is the app?       Stellar names the session. If it names       Another's: nothing changes here, nor in the page's file. Only
//                           none, `moved` in the app's file              --keep-stellar moves an app. Nobody's: only a first setup and one that is
//                                                                        told to lend the record
//   Is it stopped?          `stopped` or `replacing` in the file         Its record comes home, and no new bets until --go-on or a new contract
//   Did the code change?    Stellar's hash of the one there, and the     Both stay in use, unless a flag below says otherwise
//                           file's of the one on the session
//   Is a record lent?       The hub counts them for each session         Both stay in use, and on the page, unless --leave-open says so
//   Is money inside?        owes.ts, asked on the session                Neither is replaced or left behind, unless --leave-open says so
//                           Both are asked of the contracts that are replaced here, and of others that the page shows until now. What
//                           stays there is told, and where. A session that has ended can't be asked, and holds up only --keep-stellar
//   Does the page fit?      `old` in the page's file: the contracts are  start.ts builds the page again, unless it's `old`. Then the page that
//                           from before this code, and nobody kept one   is up stays, if it's for that contract
//
//   --replace        both contracts are new, or only the one on the session if --keep-stellar was used before, or if the record is lent and
//                    only its page can bring it home. With --leave-open both are, also then
//   --keep-stellar   the one on Stellar stays, and another session's app comes here
//   --stop, --go-on  for apps with bets. Open bets still end and are paid. --stop leaves a page alone that shows other contracts
//
// It ends with 3 if the app stays where it is and trying again changes nothing. `npm run dev` then opens the page that is there.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadEnv } from "vite";
import { setTimeout as sleep } from "node:timers/promises";
import { clientOptions, deploy, engineAddress, type Flyby, lasting, openFlyby, openHub, openRpc, type run, type StellarNetwork, toEngine, TOKEN, uploadCode } from "@flyby/sdk";
import { Asset, type contract, Keypair, scValToNative, xdr } from "@stellar/stellar-sdk";
import { type ContractAddress, toBase58 } from "@thruputchain/client";
import { instanceOf, recordOf } from "./lent.ts";
import { answersFor, bringHome, minutes } from "./recall.ts";
import { leftIn, type Owing } from "./owed.ts";
import { renew, renewed } from "./renew.ts";
import { load, save, topUp } from "./saved.ts";
import { isStale } from "./stale.ts";

interface Saved {
  stellar: string;
  engine: string;
  /** Of both contracts that are deployed, or of the one on the session if the other stayed and is an older one. */
  hash?: string;
  /** Of the one on the session. Files from before have only `hash`. */
  code?: string;
  funded?: boolean;
  home?: string;
  app?: string;
  /** Which session this is, and where a setup last reached it. */
  operator?: number;
  gateway?: string;
  /** Whether --keep-stellar kept the contract on Stellar. */
  kept?: boolean;
  /** Is to take no new bets, until it's told to go on. */
  stopped?: boolean;
  /** Nor while it waits to be replaced. */
  replacing?: boolean;
  /** Since when another session has the app. Stellar says who has it, and this counts only while it names nobody. */
  moved?: number;
  /** Whether its record was lent before, or is another session's to lend. A setup lends it again only when it's told to, as nobody can
   * tell who had it last once it's home. Files from before have `joined`. */
  lent?: boolean;
  joined?: boolean;
  /** The contracts that were replaced, where someone may still have something. */
  before?: { hash?: string; home?: string; app?: string; /** Its session, if that was another one. */ operator?: number;
    /** The passphrase of its network, if that was another one. */ network?: string; /** Stellar doesn't know it, which was said. */ isGone?: boolean }[];
}

/** What a contract on the session is told about where it runs. */
export interface Place {
  port: ContractAddress;
  tasks: ContractAddress;
  random: ContractAddress;
  /** XLM on the session, and its price. */
  xlm: ContractAddress;
  feed: ContractAddress;
  /** Another of its tokens. */
  token: (symbol: string) => ContractAddress;
  /** The app's contract on Stellar. */
  home: ReturnType<typeof toEngine>;
}

type Options = ReturnType<typeof clientOptions> & { wasmHash: Uint8Array };
type Made = Promise<contract.AssembledTransaction<unknown>>;

/** Our own contracts' constructors take these two. One with other arguments, or none, says in `deploy` how it's made. */
interface Taken {
  hub: string;
  owner: string;
}
type Maker<Home, More> =
  /** `made` is what else its contract on Stellar is made with. */
  | { Home: { new (options: contract.ClientOptions): Home; deploy(args: Taken & More, options: Options): Made }; made?: (network: StellarNetwork, owner: Keypair) => Promise<More>; deploy?: undefined }
  | { Home: new (options: contract.ClientOptions) => Home; deploy(args: Taken, options: Options): Made };

export type App<Home, More = unknown> = Maker<Home, More> & {
  /** Its name in contracts/stellar, without the ending, and its file in contracts/engine. */
  stellar: string;
  engine: string;
  initialize: (at: ContractAddress, place: Place) => Parameters<typeof run>[1];
  /** What players have in it: owes.ts beside its deploy.ts. Without this it holds no money, and is replaced unasked. */
  owes?: Owing;
  /** Its two contracts work only as they were built together. */
  isPair?: boolean;
  /** Calls of its contract on the session that bring players' money out. They go on while the session is nearly out of room. */
  waysOut?: { entrypoint: Uint8Array }[];
  /** Other contracts in contracts/stellar whose code the page opens copies of. */
  also?: string[];
  /** Tells the contract on Stellar where its records go, unless it hears that with each record. */
  join?: (home: Home, session: { operator: number; engine_app: Buffer }) => Made;
  /** The only record of its contract, which `join` lends to the session and `close` brings home. Without it the contract there takes no bets.
   * `rollback` takes it back from a session that is gone.
   * One without these is lent and brought home on its page. `hub` says where it is, for a contract that is told of a hub with each loan. */
  lends?: { key: string; close: (home: Home) => Made; rollback: (home: Home) => Made }
    | { key: string; close?: undefined; hub?: (network: StellarNetwork, home: string) => Promise<string | undefined> };
};

const seed = () => randomBytes(32).toString("hex");

const hashOf = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest("hex");

/** A contract as the page's file names it. */
interface Shown { network?: StellarNetwork; hub?: string; operator?: number; home?: string; app?: string; gateway?: string }
interface Session { operator: number; engine_app: Uint8Array }
/** What Stellar has of a contract: the hash of its code, what it keeps for all of its records, and the session it was told of, if it keeps
 * that as our contracts' `set_session` does. Nothing if it isn't there any more. */
async function onStellar(network: StellarNetwork, home: string) {
  const held = await instanceOf(network, home);
  const session = held?.storage?.find(({ key }) => key.toXdr("base64") === SESSION)?.val;
  const [operator, engine_app] = session ? (scValToNative(session) as [number, Uint8Array]) : [];
  return held && {
    wasm: held.executable.type === "contractExecutableWasm" ? xdr.encodeBytes(held.executable.wasmHash.toBytes(), "hex") : undefined,
    keeps: held.storage?.map(({ val }) => val.toXdr("base64")) ?? [],
    session: operator === undefined ? undefined : { operator, engine_app } as Session,
  };
}
const SESSION = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Session")]).toXdr("base64");
/** As our contracts' `set_session` keeps it. One that keeps it in another way is told at each start. */
const sessionOf = (operator: number, app: ContractAddress) => xdr.ScVal.scvVec([xdr.ScVal.scvU32(operator), xdr.ScVal.scvBytes(app)]).toXdr("base64");

const root = new URL("..", import.meta.url);
/** How a setup ends that leaves the app where it is. Trying again changes nothing: start.ts goes on without it, and `npm run dev` opens its page. */
const NOT_HERE = 3;
function fail(why: string, code = 1): never {
  console.error(why);
  process.exit(code);
}
const ONE_EACH = "An app's folder belongs to one session at a time, and one beside it needs a copy of the project";
const SILENT = "Nobody can tell what players still have there: its session doesn't answer";

/** How long a session may take to let go of a record. */
const RELEASE_MS = 120_000;
/** In seconds, for a setup that waits for Stellar. */
const HELD_S = 600;

/** One setup at a time for each file, as the one that start.ts repeats would undo what an operator's does. The system lets go of it when
 * the process ends. */
async function hold(file: string) {
  // It would print each time that this part of Node.js is new.
  const { emitWarning } = process;
  process.emitWarning = () => {};
  const { DatabaseSync } = await import("node:sqlite").finally(() => { process.emitWarning = emitWarning; });
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const lock = new DatabaseSync(`${file}.lock`), BUSY = 5;
  for (let tries = 0; ; tries++) {
    try {
      lock.exec("BEGIN EXCLUSIVE");
      return () => lock.close();
    } catch (e) {
      const isBusy = (e as { errcode?: number }).errcode === BUSY;
      if (!isBusy || tries === HELD_S) {
        lock.close();
        throw isBusy ? new Error("Another setup of this app still runs. Run this again once it's over") : e;
      }
      if (!tries) console.log("Another setup of this app runs. This one waits for it");
      await sleep(1000);
    }
  }
}

export async function launch<Home, More>(given: App<Home, More>) {
  const held: (() => void)[] = [];
  await setUp(given, (free) => held.push(free)).finally(() => held.forEach((free) => free()));
}

async function setUp<Home, More>(given: App<Home, More>, keep: (free: () => void) => void) {
  const { stellar, engine, Home, initialize, owes, waysOut, also = [], join: joinSession } = given;
  const [lends, onPage] = given.lends?.close ? [given.lends, undefined] : [undefined, given.lends];
  const [, script, ...args] = process.argv;
  const { values } = parseArgs({
    args,
    options: {
      gateway: { type: "string", default: loadEnv("development", process.cwd(), "VITE_").VITE_GATEWAY ?? "https://session.flyby.network" },
      dir: { type: "string", default: "data/dev" },
      out: { type: "string", default: "public/app.json" },
      replace: { type: "boolean", default: false },
      "keep-stellar": { type: "boolean", default: false },
      "leave-open": { type: "boolean", default: false },
      stop: { type: "boolean", default: false },
      "go-on": { type: "boolean", default: false },
    },
  });
  const files = [`contracts/engine/${engine}`, `contracts/stellar/${stellar}.wasm`].map((path) => new URL(path, root));
  const name = engine.replace(".rv32a", "");
  const ours = existsSync(new URL(`apps/${name}/contract`, root));
  const build = `Build them first: npm run contracts${ours ? ` -- ${name}` : ""}`;
  if (!files.every((file) => existsSync(file))) fail(`The contracts of ${name} are not built. ${build}`);
  const [code, wasm] = files.map((file) => readFileSync(file)) as [Buffer, Buffer];

  const flyby = await openFlyby(values.gateway, { background: true }).catch((e) => {
    if ((e as { cause?: { code?: string } }).cause?.code !== "ECONNREFUSED") throw e;
    return fail(`No session answers at ${values.gateway}. npm run dev uses ours, unless VITE_GATEWAY names another`);
  });
  const { network, hub, operator, port, tasks, random, tokens, feeds } = flyby.status;
  const file = join(values.dir, `app-${port}.json`);
  keep(await hold(file));
  const saved = load<Saved>(file, () => ({ stellar: seed(), engine: seed() }));
  Object.assign(saved, { operator, gateway: flyby.url });
  const store = () => save(file, saved);
  const [takes, leaves] = [values["keep-stellar"], values["leave-open"]];
  const keeps = takes || (values.replace && !!saved.kept && !leaves);
  const [both, ofCode, ofWasm] = [hashOf(code, wasm), hashOf(code), hashOf(wasm)];
  if (saved.hash === both) saved.code = ofCode;
  if (values.stop && !(lends && saved.app)) fail(`${name} has no --stop: ${lends ? "nothing is deployed" : "it takes no bets"}`);
  if (ours && isStale(root, name)) {
    const why = `The contracts of ${name} were changed after they were built.`;
    if (values.replace || takes || !saved.app) fail(`${why} ${build}`);
    console.log(`${why} The session goes on with the ones it has.`);
  }
  const placeFor = (home: string) => ({
    port: engineAddress(port),
    tasks: engineAddress(tasks),
    random: engineAddress(random),
    xlm: engineAddress(tokens[0]!.engine),
    feed: engineAddress(feeds[0]!.engine),
    token: (symbol: string) => {
      const found = tokens.find((token) => token.symbol === symbol);
      return found ? engineAddress(found.engine) : fail(`This session has no ${symbol}`);
    },
    home: toEngine(home),
  });
  // Only to hear now if the session has no such token, before anything is kept, asked back or deployed.
  if (!saved.app || values.replace || takes) initialize(engineAddress(port), placeFor(hub));
  const wallet = flyby.wallet(Buffer.from(saved.engine, "hex"));
  let owner = Keypair.fromRawEd25519Seed(Buffer.from(saved.stellar, "hex"));

  /** Its record while the hub has it as lent. */
  const lent = async () => (await openHub(network, hub, owner).record({ app: saved.home!, key: Buffer.from(lends!.key) })).result;
  const contract = () => new Home({ ...clientOptions(network, owner), contractId: saved.home! });
  /** The session and the contract on it that Stellar names. Nothing while its record is home, or if it was told of none. */
  const named = async (): Promise<Session | null | undefined> => (lends ? lent() : joinSession && (await onStellar(network, saved.home!))?.session);
  const theirs = `Another session has ${name} now, and this one leaves it there. To take it back, run deploy.ts here with --keep-stellar`;
  /** Whether a session is gone, as nobody answers where it said that it runs. One that said nothing had the hour to let go. */
  async function isGone(other: number) {
    if (other === operator) return false;
    for (let tries = 0; tries < 3; tries++) {
      if ((await answersFor(openHub(network, hub), other)) === other) return false;
      await sleep(2000);
    }
    return true;
  }
  /** Has its record brought home, also from another session if that is asked for. */
  const goHome = () => bringHome(network, {
    record: lent,
    // This throws if Stellar took it and it then failed.
    close: async (now) => {
      if (now.operator !== operator && !takes) throw new Error(`Another session took ${name} meanwhile`);
      return (await (await lends!.close(contract())).signAndSend()).result;
    },
    rollback: async () => (await (await lends!.rollback(contract())).signAndSend()).result,
    isGone,
  }, RELEASE_MS).catch((e: Error) => (console.error(e.message), 1));
  /** Why its record isn't home, and what to do. */
  async function away(left: number) {
    const now = await lent();
    return now && (await isGone(now.operator)) ? `The session that has its record doesn't answer. Run this again in ${minutes(left)} ${minutes(left) === 1 ? "minute" : "minutes"}, which takes it back`
      : "The session that has its record hasn't let go of it yet. Run this again in a minute";
  }
  const told = (at: string) => (existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : {}) as Shown & { stopped?: boolean };
  const builtPage = fileURLToPath(new URL(`dist/${basename(process.cwd())}/${basename(values.out)}`, root));
  const tell = (isOld: boolean, isShut: boolean) => {
    mkdirSync(dirname(values.out), { recursive: true });
    // A page that is up was built with this one's contracts, so it hears of no others before it's built again.
    for (const at of [values.out, ...(told(builtPage).app === saved.app ? [builtPage] : [])]) {
      // At once, as a visitor may be reading it.
      writeFileSync(`${at}.new`, JSON.stringify({ network, hub, operator, tokens, home: saved.home, app: saved.app, waysOut: waysOut?.map((call) => toBase58(call.entrypoint)), ...(isOld && { old: true }), ...(isShut && { stopped: true }) }), { flush: true });
      renameSync(`${at}.new`, at);
    }
  };

  /** What players still have in the contract on a session, which may be another one. */
  async function leftOn({ network: at = network, hub: by = hub, operator: other, app, gateway }: Shown) {
    if (by === hub && other === operator) return leftIn(flyby, owes!, app!);
    const said = other === undefined ? undefined : (await openHub(at, by).url({ operator: other })).result;
    for (let tries = 0; tries < 3; tries++) {
      for (const url of [said, gateway]) {
        const there = url && (await openFlyby(url.replace(/\/+$/, ""), { background: true }).catch(() => undefined));
        if (there && there.status.hub === by && (other ?? there.status.operator) === there.status.operator) return leftIn(there, owes!, app!);
      }
      await sleep(2000);
    }
    return SILENT;
  }
  /** What to run instead, with the folder, session and page's file that this one was given. */
  const command = (without: string[], ...flags: string[]) =>
    `run this in ${relative(fileURLToPath(root), process.cwd()) || "this folder"}: node ${relative(process.cwd(), script!)} ${[...new Set([...args.filter((one) => !without.includes(one)), ...flags])].join(" ")}`;
  const anew = `To deploy both contracts anew and leave what is there, ${command(["--keep-stellar", "--stop", "--go-on"], "--replace", "--leave-open")}`;
  /** What users still have in a contract: the records they lent, as the hub counts them, and their money. Asked where that contract is, which
   * may be another session, or a network that began anew. Another contract's page would neither show it nor bring it home. The hub counts
   * records for each of the sessions `on`. */
  async function leftBy(one: Shown, on = [one.operator]): Promise<{ lent?: string; money?: string; /** What the contract on Stellar holds itself, as the offer does for its seller. */ xlm?: string }> {
    const isSame = one.network?.passphrase === network.passphrase, at = isSame ? network : one.network!;
    /** Each by itself, so that what is known is told. */
    async function ask<T>(look: () => Promise<T>) {
      for (let tries = 1; ; await sleep(2000)) try {
        return await look();
      } catch (e) {
        if (++tries <= 3) continue;
        if (isSame && !leaves) throw e;
        return void console.warn(`Nobody can tell all that users still have in ${one.home} on Stellar and ${one.app} on session ${one.operator}: ${e}`);
      }
    }
    if (await ask(async () => !(await instanceOf(at, one.home!)))) return {};
    const through = onPage?.hub ? await ask(() => onPage.hub!(at, one.home!)) : one.hub, lent: string[] = [];
    const count = (records = 0, operator = 0) => { if (records) lent.push(`${records === 1 ? "A record" : `${records} records`} of ${one.home} ${records === 1 ? "is" : "are"} still on session ${operator}`); };
    if (onPage && through) {
      const record = await ask(() => recordOf({ network: at, hub: through }, one.home!, Buffer.from(onPage.key)));
      count(record ? 1 : 0, record?.operator);
    } else if (!lends && through) {
      for (const operator of new Set(on)) if (operator !== undefined) count(await ask(async () => (await openHub(at, through).held({ operator, app: one.home! })).result.records), operator);
    }
    const balance = await ask(() => openRpc(at).getSACBalance(one.home!, Asset.native(), at.passphrase)), amount = Number(balance?.balanceEntry?.amount ?? 0);
    return {
      xlm: !balance ? `Nobody can tell what ${one.home} on Stellar holds` : amount ? `${one.home} on Stellar holds ${(amount / 1e7).toLocaleString("en", { maximumFractionDigits: 7 })} XLM` : undefined,
      lent: lent.join(". ") || undefined,
      money: owes && one.app ? await ask(() => leftOn({ ...one, network: at })) : undefined,
    };
  }
  const bringHomeFirst = "so that contract stays. Bring what you lent home first, on its page, in the browser that lent it, and run this again";
  /** Asks what is left in another contract that the page shows, before it shows this one. */
  async function staysOnPage() {
    const page = told(values.out);
    if (!page.home || page.home === saved.home || (takes && !saved.home)) return;
    const { lent, money, xlm } = await leftBy({ ...page, gateway: othersOf(page.home).find((one) => one.saved.app === page.app)?.saved.gateway }, [page.operator, ...sessionsOf(page.home)]);
    const has = [xlm, money, lent].filter(Boolean).join(". ");
    // A session that has ended gives no answer later either.
    if (!leaves && ((money && money !== SILENT) || lent)) {
      const own = saved.app ? `Until then nobody pays for what this session's own contracts store, ${saved.home} on Stellar and ${saved.app} on the session, and a restart doesn't start their program. ` : "";
      const why = owes ? `Not replacing ${page.home} on Stellar and ${page.app} on session ${page.operator}, which the page shows. ${has}. ${lends ? "It takes bets until deploy.ts is run with --stop for that session. Do that, and run this again once those have ended" : "Wait until nothing is left"}. ${own}${ONE_EACH}. ${anyway()}` : `${has}, ${bringHomeFirst}. ${own}${ONE_EACH}. ${anyway()}`;
      fail(owes || !values.replace ? why : `${why}. This is its page.`, takes || (owes && values.replace) ? 1 : NOT_HERE);
    }
    if (has) {
      console.log(`${has}. That stays there. The page showed ${page.home} on Stellar and ${page.app} on session ${page.operator} until now.`);
      if (!saved.before?.some(({ app }) => app === page.app)) (saved.before ??= []).push({ home: page.home, app: page.app, operator: page.operator, ...(page.network && page.network.passphrase !== network.passphrase && { network: page.network.passphrase }) });
    }
  }
  const anyway = () => `To leave it to them there, ${keeps ? command(["--replace"], "--keep-stellar", "--leave-open") : command([], "--leave-open")}`;

  const filesOf = () => readdirSync(values.dir).filter((one) => /^app-\w+\.json$/.test(one)).map((one) => join(values.dir, one)).filter((one) => one !== file)
    .map((at) => ({ at, saved: JSON.parse(readFileSync(at, "utf8")) as Saved }));
  /** What other sessions' files say of the contract on Stellar. The one that has it, or had it last, comes first. */
  const othersOf = (home = saved.home) => filesOf().filter((one) => one.saved.home === home)
    .sort((a, b) => (b.saved.moved ?? Infinity) - (a.saved.moved ?? Infinity) || statSync(b.at).mtimeMs - statSync(a.at).mtimeMs);
  /** The sessions that a contract on Stellar was on. A move leaves records behind there, which its page still brings home. */
  const sessionsOf = (home: string) => [saved, ...filesOf().map((one) => one.saved)].flatMap((one) => [
    ...(one.home === home ? [one.operator] : []), ...(one.before ?? []).filter((it) => it.home === home).map((it) => it.operator ?? one.operator),
  ]);
  async function tellOthers(what: (now: Saved, i: number) => Partial<Saved>) {
    for (const [i, { at }] of othersOf().entries()) {
      const letGo = await hold(at);
      const now = JSON.parse(readFileSync(at, "utf8")) as Saved;
      const { atime, mtime } = statSync(at);
      if (now.home === saved.home) save(at, { ...now, ...what(now, i) });
      // Their order says which one had it last.
      utimesSync(at, atime, mtime);
      letGo();
    }
  }
  /** Looks once more into the contract that a move left, as it can't be closed and somebody may have used it meanwhile. */
  let lookBack: (() => Promise<string | undefined>) | undefined;
  /** Moves the app here from the session that has it, with its contract on Stellar. If it's refused nothing is written here, and
   * the other one lends its record again when it's told to go on. */
  async function move(home: string) {
    // The one that has it, or had it last, comes first.
    const others = othersOf(home);
    if (!saved.home) {
      if (!others.length) fail(`No file in ${values.dir} has the key of ${home}`);
      Object.assign(saved, { stellar: others[0]!.saved.stellar, home });
      owner = Keypair.fromRawEd25519Seed(Buffer.from(saved.stellar, "hex"));
    }
    // Also waits for a setup there that may just be lending it.
    await tellOthers(() => ({ lent: true }));
    // Only now, as a setup there may just have lent it.
    const [record, page] = [await named(), told(values.out)];
    const by = (app?: string) => app && othersOf(home).find((one) => one.saved.app === app)?.saved;
    const app = record ? toBase58(record.engine_app) : others.find((one) => one.saved.app)?.saved.app ?? (page.home === home ? page.app : undefined);
    const last = by(app) || undefined;
    // A stop goes along, whichever of them was told.
    saved.stopped ||= othersOf(home).some((one) => one.saved.stopped);
    const from = record?.operator ?? last?.operator ?? (page.app === app ? page.operator : undefined), there = from === undefined ? "the session before" : `session ${from}`;
    const { lent: lentThere } = await leftBy({ network, hub, operator: from, home }, [from, ...sessionsOf(home)]);
    if (lentThere && onPage && !leaves) fail(`${lentThere}, ${bringHomeFirst}. ${anew}`);
    const left = record && lends ? await goHome() : 0;
    if (app && app !== saved.app) {
      const look = async () => owes && leftOn({ app, operator: from, gateway: last?.gateway });
      const has = left ? `It may still take bets there. ${await away(left)}` : await look();
      if (!lends) lookBack = async () => { const now = await look(); return now && now !== has ? `In ${app}, on ${there}: ${now}` : undefined; };
      if (has && !leaves) fail(`Not moving ${name} here from ${app} on ${there}. ${has}.${left ? "" : ` ${lends ? "It takes no new bets there now. " : ""}Run this again once nothing is left.`} ${anyway()}`);
      if (has) console.log(`${has}.`);
      console.log(`What users left in ${app} on ${there} stays there.${lentThere ? ` ${lentThere}.` : ""}`);
      (saved.before ??= []).push({ hash: last?.hash, home, app, operator: from });
    }
    Object.assign(saved, { moved: undefined, lent: false, joined: undefined, kept: true });
    store();
    return true;
  }
  if (keeps && given.isPair) {
    const home = saved.home ?? told(values.out).home;
    if (home && (await onStellar(network, home))?.wasm !== ofWasm) fail(`The contract of ${name} on Stellar is from before this code, and works only with the one on the session that it came with. So both have to be replaced. ${anew}`);
  }
  let hasMoved = false;
  if (takes) {
    await staysOnPage();
    const page = told(values.out);
    const home = saved.home ?? page.home ?? fail(`${values.out} says which contract to keep on Stellar, and isn't there`);
    // Where a contract is joined, it was made for one hub.
    if (!saved.home && joinSession && page.hub !== hub) fail(`${home} on Stellar goes by the hub ${page.hub}, and this session by ${hub}. Without --keep-stellar both contracts are new`);
    const now = saved.home ? await named() : undefined;
    // One that says nothing of a move may have had it last too.
    if (now ? now.operator !== operator : !saved.home || saved.moved || othersOf().some((one) => one.saved.app && !one.saved.moved)) hasMoved = await move(home);
    Object.assign(saved, { kept: true, lent: false, joined: undefined, moved: undefined });
    store();
  }
  if (values["go-on"] && saved.home) {
    const now = await named();
    if (now ? now.operator !== operator : saved.moved) fail(`Another session has ${name} now, so it doesn't go on here. To take it back, run deploy.ts here with --keep-stellar`);
    await tellOthers(() => ({ lent: true }));
    Object.assign(saved, { lent: false, joined: undefined });
  }
  if (values.stop || values["go-on"]) {
    Object.assign(saved, { stopped: values.stop, replacing: undefined });
    store();
  }

  const there = saved.home ? await onStellar(network, saved.home).catch((e) => {
    if (!saved.app || values.stop || values["go-on"] || (saved.hash !== both && (values.replace || keeps))) throw e;
    // Its page can start all the same.
    console.warn(`Stellar doesn't say what it has of ${saved.home}, so it stays as it was: ${e}`);
    return { wasm: saved.hash === both ? ofWasm : undefined, keeps: undefined, session: undefined };
  }) : undefined;
  const isSilent = !!there && !there.keeps;
  /** The replaced ones on this network. A network that began anew doesn't have them, which is no trouble for the app. */
  async function replaced() {
    const homes: string[] = [];
    for (const one of saved.before ?? []) {
      if (!one.home || one.network) continue;
      if (await onStellar(network, one.home).catch(() => true)) homes.push(one.home);
      else if (!one.isGone) {
        console.log(`Stellar doesn't know ${one.home}, which this app had before, so it isn't renewed.`);
        one.isGone = true;
      }
    }
    return homes;
  }
  if (there && !isSilent) await renewed(async () => renew(network, owner, [saved.home!, ...(await replaced())]), [values.out, builtPage], !["house", "shop", "table"].some((folder) => existsSync(folder)));
  /** The contract on Stellar goes on with a new one on the session. Also after a try that ended before there was one. */
  const stays = keeps || (!!saved.kept && !!saved.home && !saved.app && !values.replace);
  const isNew = saved.code === ofCode && (stays || there?.wasm === ofWasm);
  const old = !isNew && saved.app && `${saved.home} on Stellar and ${saved.app} on the session`;
  const has = isSilent || !saved.home ? undefined : lends ? await lent() : there?.session;
  if (has && !takes) saved.moved = has.operator === operator ? undefined : saved.moved ?? Date.now();
  /** Whether another session has the app. Only --keep-stellar brings it back, and until then this one leaves the page's file alone. */
  const isElsewhere = !takes && !!saved.moved;
  const onlyStops = values.stop && !values.replace && !takes;
  if (isElsewhere) {
    store();
    const isShown = existsSync(values.out);
    if (values.replace || !isShown || !saved.app) fail(theirs, values.replace && !isShown ? 1 : NOT_HERE);
    console.log(theirs);
  } else if (!takes && !isSilent && !onlyStops) await staysOnPage();
  const [oldApp, isLeft] = [saved.app, !!old && (isElsewhere || (!values.replace && !keeps))];
  const isOld = isLeft || (stays && there?.wasm !== ofWasm);
  if (isLeft && !isElsewhere) {
    console.log(`The contracts have changed. Still using ${old}, since they may hold what users left there. Add --replace${saved.kept ? " --leave-open" : ""} to deploy the new ones, or --keep-stellar for a new one on the session only.`);
  } else if (!isNew && !isElsewhere) {
    const { lent: lentOnes, xlm } = saved.home ? await leftBy({ network, hub, operator, home: saved.home }, stays ? undefined : [operator, ...sessionsOf(saved.home)]) : {};
    const isKept = !!lentOnes && !leaves && (!takes || !!onPage);
    if (isKept && !owes) {
      store();
      if (values.replace && saved.app && told(values.out).app !== saved.app) tell(true, false);
      fail(`${lentOnes}, ${bringHomeFirst}. ${keeps && !onPage ? anyway() : anew}${values.replace ? ". This is its page." : ""}`, takes ? 1 : NOT_HERE);
    }
    if (old) {
      let has: string | undefined, left = 0;
      if (lends) {
        // Written down, so that a setup meanwhile doesn't open it again.
        saved.replacing = true;
        const record = await lent(), isOurs = record?.operator === operator;
        // Then the one that takes its place gets the record.
        if (isOurs) Object.assign(saved, { lent: false, joined: undefined });
        store();
        // On another session it takes its bets with another contract.
        if (record && (isOurs || takes)) left = await goHome();
        if (left) has = `It may still take bets. ${await away(left)}`;
      }
      has ??= owes && (await leftIn(flyby, owes, oldApp!));
      const isInside = !!has || isKept;
      has = [has, lentOnes].filter(Boolean).join(". ");
      if (isInside && !leaves) {
        store();
        // Otherwise Stellar still names the other session.
        if (!hasMoved || lends) tell(true, !!lends && !left);
        const next = left ? "" : ` ${lends ? "It takes no new bets now. Run this again once those have ended, or with --go-on instead of --replace to let new ones in again" : "Wait until nothing is left"}.`;
        fail(`Not replacing ${old}. ${has}.${next} ${anyway()}`);
      }
      if (has) console.log(`${has}.`);
      if (saved.kept && !keeps) console.log(`${saved.home} on Stellar was kept until now, and gets a new one too. Only --keep-stellar --leave-open keeps it`);
      console.log(`Replacing ${keeps ? `${saved.app} on the session` : old}. What users left there stays there.${xlm && !stays ? ` ${xlm}.` : ""}`);
      (saved.before ??= []).push({ hash: saved.hash, home: saved.home, app: saved.app });
      Object.assign(saved, { replacing: undefined, ...(!keeps && { stopped: values.stop, moved: undefined, lent: false, joined: undefined }) });
    } else if (!stays && (lentOnes || xlm)) {
      console.log(`${[xlm, lentOnes].filter(Boolean).join(". ")}. That stays there, as ${saved.home} is replaced.`);
      (saved.before ??= []).push({ home: saved.home });
    }
    Object.assign(saved, { code: ofCode, hash: isOld ? ofCode : both, home: stays ? saved.home : undefined, app: undefined, kept: stays && saved.kept });
    store();
  }
  if (!isLeft && (isOld || (stays && !isNew))) console.log(`${saved.home} stays on Stellar${isOld ? ", with its older code" : ""}. ${anew}`);
  if (!saved.app) console.log(`Deploying ${name} to the session${saved.home ? "" : " and Stellar"}, which takes about 20 seconds`);
  if (!saved.funded) {
    await flyby.faucet(wallet.account.address, saved.home ? undefined : owner.publicKey());
    await lasting(flyby);
    saved.funded = true;
    store();
  }
  // Each contract it deploys takes 10 of its tokens along.
  await topUp(flyby, wallet.account.address);
  if (!saved.home) {
    const wasmHash = await uploadCode(network, owner, wasm);
    const args = { hub, owner: owner.publicKey() };
    const options = { ...clientOptions(network, owner), wasmHash };
    const made = await (given.deploy ? given.deploy(args, options) : given.Home.deploy({ ...args, ...((await given.made?.(network, owner)) as More) }, options));
    saved.home = ((await made.signAndSend()).result as contract.Client).options.contractId;
    store();
  }
  if (!saved.app) {
    const place = placeFor(saved.home);
    const app = await deploy(wallet, code, 10n * TOKEN, (at) => initialize(at, place));
    await lasting(flyby);
    saved.app = toBase58(app);
    store();
  }
  // One caller can make a contract store about 300 tokens' worth in an hour.
  await topUp(flyby, engineAddress(saved.app), 400n * TOKEN);
  const session = { operator, engine_app: Buffer.from(engineAddress(saved.app)) };
  const hand = async () => void (await (await joinSession!(contract(), session)).signAndSend()).result;
  const isIts = (now?: Session | null) => now?.operator === operator && session.engine_app.equals(now.engine_app);
  /** Lends its record. Gives whether the session has it, as one that is full sends it back. */
  async function handOver() {
    await hand();
    const { delegation } = (await lent()) ?? {};
    return delegation !== undefined && flyby.arrived(delegation, async () => (await lent())?.delegation !== delegation);
  }
  let isShut = false, trouble: string | undefined;
  if (isSilent) {
    const page = told(values.out);
    isShut = page.app === saved.app && !!page.stopped;
  } else if (isElsewhere) {
    if (values.stop) saved.stopped = true;
  } else if (lends) {
    const record = await lent();
    const isHere = isIts(record) && !record!.rollback_from;
    if (saved.stopped || saved.replacing) {
      const left = record ? await goHome() : 0;
      isShut = !left;
      if (left) trouble = `${name} was asked to stop, but bets may still be taken. ${await away(left)}`;
      else console.log(`${name} takes no new bets, until deploy.ts is run with --go-on`);
    } else if (!isHere && !flyby.status.closing && (saved.lent ?? saved.joined)) {
      // One that was asked back takes bets until its session lets go of it.
      isShut = !isIts(record);
      console.log(`${name} takes no new bets, as its record is home or on its way there, and another session may have had it last. To take bets here, run deploy.ts with --go-on`);
    } else if (!isHere) {
      // It was asked back, or another contract on a session has it. Until it's home it can't be lent again.
      const full = flyby.status.closing ? "this session is about to end" : await flyby.hasRoom().then(() => undefined, (e: Error) => e.message);
      const left = full ? 1 : record ? await goHome() : 0;
      const arrived = left ? undefined : await handOver();
      // One that was sent back is lent again by the next setup.
      isShut = left ? !isIts(record) : !arrived;
      if (arrived) saved.lent = true;
      else console.log(`${name} can't go on here: ${full ?? (left ? await away(left) : "the session sent its record back. The next setup tries again")}`);
    } else saved.lent = true;
  } else if (joinSession && !there?.keeps?.includes(sessionOf(operator, session.engine_app as Uint8Array as ContractAddress))) {
    // It may have been told of another one since.
    const now = await named();
    if (now && now.operator !== operator && !takes) console.log(theirs);
    else await hand();
  }
  if (hasMoved) {
    await tellOthers((now, i) => ({ moved: now.moved ?? Date.now() - i, lent: true, stopped: undefined }));
    // A setup that was on its way there may have told it of that session after all.
    if (joinSession && !lends) {
      const now = await named();
      if (now && !isIts(now)) await hand();
    }
  }

  for (const one of isSilent || isElsewhere ? [] : also) {
    const wasm = readFileSync(new URL(`contracts/stellar/${one}.wasm`, root));
    const code = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: createHash("sha256").update(wasm).digest() }));
    if (!(await openRpc(network).getLedgerEntries(code)).entries.length) await uploadCode(network, owner, wasm);
  }
  store();
  // A page that shows another contract stays as it is after --stop, and while Stellar can't say whose the app is.
  if (!isElsewhere && ((!isSilent && !onlyStops) || [undefined, saved.app].includes(told(values.out).app))) tell(isLeft && (saved.code !== ofCode || !saved.kept || !!given.isPair), isShut);
  // Those can't be closed, so somebody may have used the old one meanwhile.
  const since = old && !isLeft && owes && !lends ? await leftIn(flyby, owes, oldApp!) : undefined;
  if (since) console.log(`In ${oldApp}, which was just replaced: ${since}`);
  const came = await lookBack?.();
  if (came) console.log(came);
  console.log(`Contracts: ${saved.home} on Stellar, ${saved.app} on the session`);
  if (trouble) (values.stop ? fail : console.log)(trouble);
}
