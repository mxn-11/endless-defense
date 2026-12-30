// What the programs that run our apps share: keys and progress in one private file, and funds.

import { createHash } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { engineAddress, type Flyby, friendbot, lateBy, openRpc, sendOnce, type StellarNetwork, TOKEN } from "@flyby/sdk";
import { type ContractAddress, derivePubkeyAccountAddress, pubkeyAccountPreimage } from "@thruputchain/client";
import { CryptographicScheme, ed25519PublicKey } from "@thruputchain/protocol";

/** What a file of an app's program says. */
export function read(file: string, whatToDo: string) {
  const text = readFileSync(file, "utf8");
  try {
    return JSON.parse(text);
  } catch {
    // What the parser says can have a piece of a key in it.
    throw new Error(`${file} is not complete. ${whatToDo}`);
  }
}

/** The keys and the progress in a file, or fresh ones if there's none. */
export function load<T>(file: string, fresh: () => T): T {
  if (existsSync(file)) return read(file, "It holds keys, so put it back from a copy");
  const value = fresh();
  save(file, value);
  return value;
}

/** The account that a session's faucet gives from: that of the operator's key. */
export const faucetOf = ({ status }: Pick<Flyby, "status">) =>
  derivePubkeyAccountAddress(pubkeyAccountPreimage({ scheme: CryptographicScheme.Ed25519, ed25519: ed25519PublicKey(engineAddress(status.account)) }));
/** What an app's players store is paid for from its own tokens, which run out. */
export async function topUp({ client, faucet }: Pick<Flyby, "client" | "faucet">, app: ContractAddress, least = 100n * TOKEN) {
  const { rawBalance } = await client.getBalance({ address: app });
  if (rawBalance < least) await faucet(app);
}

export function save(file: string, value: unknown) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  // Another process may be saving the same one.
  const next = `${file}.${process.pid}.new`;
  writeFileSync(next, JSON.stringify(value, null, 2), { mode: 0o600, flush: true });
  renameSync(next, file);
  // Or a power cut could still bring the old one back.
  const folder = openSync(dirname(file), "r");
  fsyncSync(folder);
  closeSync(folder);
}

/** Tells the session beside these apps which accounts are an app's bots, so that nobody takes them for people. `dir` is the app's own
 * folder, called as the session's is. For a session elsewhere there is no such folder, and its operator knows them. */
export function tellBots(dir: string, app: string, bots: string[], sessions = fileURLToPath(new URL("../gateway/data/", import.meta.url))) {
  const session = join(sessions, basename(dir));
  if (existsSync(session)) save(join(session, "accounts", `${app}.json`), { bots });
}

/** Notes what an app is made from, or reports that what runs was made from something else.
 * It stays, as it may hold what players left there. */
export function sameCode(
  saved: { home?: string; app?: string; hash?: string },
  code: Uint8Array[],
  report: (event: Record<string, unknown>) => void,
) {
  const sum = createHash("sha256");
  for (const part of code) sum.update(part);
  const hash = sum.digest("hex");
  const running = saved.app ?? saved.home;
  if (!running) saved.hash = hash;
  else if (saved.hash && saved.hash !== hash) {
    report({ kind: "old contract", app: running, note: "The contracts have changed since, so this program may not work with them. To use the new ones, move its data folder away." });
  }
}

/** Friendbot gives one account 10,000 XLM, so more takes more accounts. */
export async function gather(net: StellarNetwork, owner: Keypair, wanted: bigint) {
  // An account keeps a few XLM for itself, and fees come on top.
  const { balance } = await openRpc(net).getAccountEntry(owner.publicKey());
  if (balance >= wanted + 10n * TOKEN) return;
  const others = Array.from({ length: Number(wanted / (10_000n * TOKEN)) }, () => Keypair.random());
  await Promise.all(others.map(async (other) => {
    await friendbot(net, other.publicKey());
    await sendOnce(net, async () => {
      const server = openRpc(net);
      const account = await server.getAccount(other.publicKey());
      const tx = new TransactionBuilder(account, { fee: "100000", networkPassphrase: net.passphrase })
        .addOperation(Operation.accountMerge({ destination: owner.publicKey() }))
        .setTimeout(60 + (await lateBy(server)))
        .build();
      tx.sign(other);
      return tx;
    }, { get: () => undefined, set: () => {} });
  }));
}
