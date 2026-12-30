import { whyNot } from "./why.ts";

export { whyNot };

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Disabling the button in focus would lose the keyboard its place, so that one only says that it is off. */
export function able(button: HTMLButtonElement, can: boolean) {
  button.disabled = !can && button !== document.activeElement;
  button.ariaDisabled = String(!can);
}

/** Where the keyboard goes when what it was on has gone. */
export function toNotice() {
  $("notice").tabIndex = -1;
  // Or a phone scrolls to it, away from what the button started.
  $("notice").focus({ preventScroll: true });
}

/** A row of choices, one of them on. As between any radio buttons, Tab goes to that one and the arrow keys to the others.
 * Returns what puts another one on. */
export function choices<T>(group: HTMLElement, all: readonly T[], first: T, name: (one: T) => string, take: (one: T) => void) {
  const row = all.map((one) => {
    const button = document.createElement("button");
    Object.assign(button, { type: "button", role: "radio", textContent: name(one) });
    button.onclick = () => {
      mark(one);
      take(one);
    };
    return button;
  });
  const mark = (on: T) => row.forEach((button, i) => {
    button.ariaChecked = String(all[i] === on);
    button.tabIndex = all[i] === on ? 0 : -1;
  });
  mark(first);
  group.append(...row);
  group.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    // With a key held it is the browser's: Alt and an arrow go back a page.
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const next = row[(row.indexOf(e.target as HTMLButtonElement) + step + row.length) % row.length]!;
    next.focus();
    next.click();
  });
  return mark;
}

/** What a template's page does with its buttons: one at a time, and each only while
 * `works` says it makes sense. `drawn` is called after each change of that, and told whether one is at work. For `refused` see `whyNot`. */
export function buttons(works: () => string[], drawn: (busy: boolean) => void, refused?: Record<string, string>) {
  /** Those at work. */
  const busy = new Set<string>();
  /** What may be pressed while another one is at work. */
  const beside = new Map<string, string[]>();
  const isFree = (id: string) => !busy.size || (busy.size === 1 && !!beside.get(id)?.some((other) => busy.has(other)));
  const say = (text: string) => { $("notice").textContent = text; };

  function draw() {
    const now = works().filter(isFree);
    for (const b of document.querySelectorAll<HTMLButtonElement>("button[id]:not(#mute, #account)")) able(b, now.includes(b.id));
    // A page that fails to draw itself does not take its buttons along.
    try {
      drawn(busy.size > 0);
    } catch (e) {
      console.error(e);
    }
  }

  /** `work` returns what to say once it is done, or nothing if its events say it. `during` has the other buttons that it need not wait for. */
  function on(id: string, doing: string, work: () => Promise<string>, during: string[] = []) {
    beside.set(id, during);
    const button = $<HTMLButtonElement>(id);
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      if (!isFree(id) || button.ariaDisabled === "true") return;
      const held = button === document.activeElement;
      if (!busy.size) say(doing);
      busy.add(id);
      draw();
      try {
        const done = await work();
        if (done || $("notice").textContent === doing) say(done);
      } catch (e) {
        say(whyNot(e, refused));
      } finally {
        busy.delete(id);
        draw();
        // The page may have put the button away, and the keyboard's place with it.
        if (held && !button.checkVisibility({ visibilityProperty: true })) {
          toNotice();
        } else if (held && document.activeElement === document.body) button.focus({ preventScroll: true });
      }
    });
  }
  return { on, say, draw };
}

/** For what a page shows before the session has answered. A read that began before the answer is older than the guess,
 * and is not to be shown. */
export function guesses() {
  let [open, changes] = [0, 0];
  const guess = {
    begin() {
      open++;
      changes++;
    },
    end() {
      open--;
      changes++;
    },
    /** To take before a read, and to ask `isOld` about after it. */
    get mark() {
      return changes;
    },
    isOld: (mark: number) => open > 0 || mark !== changes,
    /** `undo` takes back what the page shows already. It may have happened without an answer, so the truth is read by `again` in any case. */
    async until(call: () => Promise<unknown>, undo: () => void, again: () => Promise<unknown>) {
      guess.begin();
      try {
        await call();
      } catch (e) {
        guess.end();
        undo();
        again().catch(console.warn);
        throw e;
      }
      guess.end();
      await again();
    },
  };
  return guess;
}
export type Guesses = ReturnType<typeof guesses>;
