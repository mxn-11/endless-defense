import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const EVERY_MS = 10_000;

/** What a program tells of its jobs. */
export interface Signs {
  /** A job went well, or didn't. One that waits to be tried again didn't yet. */
  went(job: string, well: boolean): void;
  /** There is nothing left to do for it. */
  over(job: string): void;
  /** Called after each look at the jobs. */
  alive(): void;
}
export const silent: Signs = { went() {}, over() {}, alive() {} };

/** For a program that players' money waits for: `alive.json` beside its page says since when a job of it goes wrong, or that none does now.
 * live/room.sh reads that. */
export function signs(log: (event: object) => void, page = "public", served = join("../../dist", basename(process.cwd()))): Signs {
  /** Since when each goes wrong. */
  const wrong = new Map<string, number>();
  let wrote = -Infinity;
  function write(said: object) {
    try {
      mkdirSync(page, { recursive: true });
      // The second is there once a live page was built.
      for (const file of [page, served].filter((folder) => existsSync(folder)).map((folder) => join(folder, "alive.json"))) {
        writeFileSync(`${file}.new`, JSON.stringify(said));
        renameSync(`${file}.new`, file);
      }
    } catch (e) {
      // The jobs matter more. The file gets old meanwhile, which is noticed.
      log({ kind: "retrying", job: "alive", why: String(e) });
    }
  }
  // After an update there is none, and its jobs can take minutes at first. Later starts leave it to get old.
  if (!existsSync(join(page, "alive.json"))) write({ at: Date.now(), starts: true });
  return {
    went(job, well) {
      if (well) wrong.set(job, Infinity);
      // One that never went well since the start may go wrong for longer than that. The file then stays as it was.
      else if ((wrong.get(job) ?? Infinity) === Infinity) wrong.set(job, wrong.has(job) ? Date.now() : 0);
    },
    over: (job) => void wrong.delete(job),
    alive() {
      const now = Date.now(), at = Math.min(now, ...wrong.values());
      if (!at || now - wrote < EVERY_MS) return;
      wrote = now;
      write({ at });
    },
  };
}
