// One counter's trip: its owner on Stellar, its player on the session.

import { addressOf, type Flyby, clientOptions, engineAddress, friendbot, gas, openRpc, randomSeed, run, type StellarSigner, until } from "@flyby/sdk";
import { Counter } from "./endlessdefense.ts";
import { Client as StellarCounter } from "@flyby/sdk/bindings/stellar/endlessdefense/index.js";
import { Address, Keypair } from "@stellar/stellar-sdk";
import { bringHome, recordOf, standing, stillThere } from "../../lent.ts";
import { send } from "../../send.ts";
import { fund } from "../../storage.ts";

const { count, record, increment, countEvery, roll, commit, start, build, upgrade, waveClear } = Counter.v0_1;
export const TIMER = { ms: 50n, times: 20n };

export class Trip {
  delegation?: bigint;
  readonly flyby;
  readonly contracts;
  /** Whose counter it is. */
  readonly owner;
  /** Of its player on the session. */
  readonly key;
  readonly player;
  #funded?: Promise<void>;
  #ready?: Promise<void>;
  #user;
  #app;
  #home;

  constructor(
    flyby: Flyby,
    contracts: { home: string; app: string },
    /** A throwaway test account, unless a wallet signs. */
    owner: Keypair | StellarSigner = Keypair.random(),
    key = crypto.getRandomValues(new Uint8Array(32)),
  ) {
    this.flyby = flyby;
    this.contracts = contracts;
    this.owner = owner;
    this.key = key;
    const { network } = flyby.status;
    this.#user = addressOf(owner);
    this.player = flyby.wallet(key);
    this.#app = engineAddress(contracts.app);
    this.#home = new StellarCounter({
      ...clientOptions(network, owner),
      contractId: contracts.home,
    });
  }

  /** Gets the player what a call on the session needs. Stellar has no part in it, so it takes well under a second. */
  fund() {
    return (this.#funded ??= fund(this.flyby, this.player.account.address).catch((e) => {
      this.#funded = undefined;
      throw e;
    }));
  }

  /** Gets the owner's account and the session key ready, and the counter home. */
  prepare() {
    return (this.#ready ??= this.#prepare().catch((e) => {
      this.#ready = undefined;
      throw e;
    }));
  }

  async #prepare() {
    const { network } = this.flyby.status;
    const making = openRpc(network).getAccount(this.#user).then(() => true, () => friendbot(network, this.#user).then(() => false));
    const [exists] = await Promise.all([making, this.fund()]);
    // Left on the session by an earlier visit.
    if (exists) await this.bringHome();
  }

  async handOver() {
    // An earlier try may have worked without an answer.
    if (await this.resume()) return;
    const id = await this.#delegate();
    await this.flyby.arrived(id);
    this.delegation = id;
  }

  /** Goes on with a counter that is still on the session. False once it is home. */
  async resume() {
    const there = await stillThere(this.flyby, this.contracts.app, () => this.#record());
    if (there !== undefined) this.delegation = there;
    return there !== undefined;
  }

  add = () => this.#play(increment.invocation(this.#app, gas(), this.#which));
  start = (difficulty: bigint) => this.#play(start.invocation(this.#app, gas(), { ...this.#which, difficulty }));
  build = (kind: bigint) => this.#play(build.invocation(this.#app, gas(), { ...this.#which, kind }));
  upgrade = () => this.#play(upgrade.invocation(this.#app, gas(), this.#which));
  waveClear = (kills: bigint, leaked: bigint) => this.#play(waveClear.invocation(this.#app, gas(), { ...this.#which, kills, leaked }));
  count = () => this.#play(countEvery.invocation(this.#app, gas(), { ...this.#which, ...TIMER }));
  roll = () => this.#play(roll.invocation(this.#app, gas(), { ...this.#which, seed: randomSeed() }));

  /** What the counter says on the session, right now. */
  async here(client = this.flyby.client) {
    const ask = { client, address: this.#app, args: this.#which };
    return (await count.view(ask)).value;
  }

  /** The whole record on the session, with every field that record.rs gives it. */
  async record() {
    return (await record.view({ client: this.flyby.client, address: this.#app, args: this.#which })).value;
  }

  /** What Stellar says: the last committed count while the counter is away. */
  async there() {
    return (await this.#home.count({ user: this.#user })).result.unwrap();
  }

  /** Commits and returns the count Stellar then holds. */
  async commit() {
    const commits = async () => (await this.#record())?.commits;
    const before = await commits();
    await this.#play(commit.invocation(this.#app, gas(), this.#which));
    await until(1000, async () => (await commits()) !== before);
    return this.there();
  }

  async isAway() {
    return Boolean(await this.#record());
  }

  /** How it stands with the loan. */
  async loan() {
    return standing(this.flyby.status.network, await this.#record());
  }

  /** Needs nothing of the session. */
  async bringHome() {
    const ask = async () => send(await this.#home.request_undelegation({ user: this.#user }));
    await bringHome(() => this.isAway(), this.delegation !== undefined, ask, {
      loan: () => this.loan(),
      takeBack: async () => (await send(await this.#home.rollback({ user: this.#user }))).unwrap(),
    });
    return this.there();
  }

  async #delegate() {
    await this.flyby.hasRoom();
    const tx = await this.#home.delegate({
      user: this.#user,
      player: this.player.account.address,
    });
    return (await send(tx)).unwrap();
  }

  #record() {
    return recordOf(this.flyby.status, this.contracts.home, new Address(this.#user).toScVal().toXdr());
  }

  get #which() {
    if (this.delegation === undefined) throw new Error("The counter is not on the session");
    return { delegation: this.delegation };
  }

  #play(invocation: Parameters<typeof run>[1]) {
    return run(this.player, invocation);
  }
}
