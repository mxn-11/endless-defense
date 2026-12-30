import { type Flyby, isCrowded, NotTaken } from "@flyby/sdk";

/** Whether a call failed only because this network asks for too much at once. */
export const crowdedOut = (e: unknown) => isCrowded(e) || (e instanceof NotTaken && /^Too many (calls|questions|requests)/.test(e.message));

/** What to say while a session cannot be opened, and is tried again: `down`, unless it answers and only turned this network away. */
export const silent = (e: unknown, down: string) => `${crowdedOut(e) ? "Too many calls from your network" : down}. Trying again.`;

/** What the session says of itself: `resting` as nobody was there, so that its programs sleep. It throws what `silent` can tell. */
export async function stateNow(url: string) {
  const answer = await fetch(`${url}/status`, { signal: AbortSignal.timeout(3000) });
  if (answer.status === 429) throw new NotTaken("Too many calls from your network. Trying again");
  if (!answer.ok) throw new Error(`The session's status: ${answer.status}`);
  return (await answer.json()) as { resting?: boolean; feeds?: { name: string; unsettled?: boolean }[] };
}

const CLOSING = "This session is about to end and takes no more deposits. Finish up and withdraw what you have here: what's left can't be paid out later.";
const AWAY = "The session isn't answering. This page keeps trying, and what it shows may be old.";
const CROWDED = "Too many calls from your network. Trying again.";
const NOT_LIVE = "Too many pages are open on this session, so this one doesn't update by itself. Trying again.";
const WAITS = "The clock of this session's computer was set back. Until that's over, the session only lets money out.";
const FULL = "This session is nearly full. For now it only lets money out: withdrawals, and in some apps a call like a refund.";

/** Says so on top of the page while the session does not answer, gives this network no stream or has no more room, and once it is
 * about to end, as what is left in it then stays there. `heard` is told whether it still takes money in.
 * What comes back looks at once. */
export function whenClosing({ url, onCrowded }: Pick<Flyby, "url" | "onCrowded">, heard = (_isOpen: boolean) => {}) {
  let bar: HTMLElement | undefined;
  let missed = 0;
  let next: ReturnType<typeof setTimeout> | undefined;
  /** What the last look at the session gave, and whether it refuses the page's stream. */
  let [state, refused] = ["", ""];
  const check = async () => {
    let away = AWAY;
    const now = await fetch(`${url}/status`, { signal: AbortSignal.timeout(10_000) })
      .then((r) => {
        if (r.status === 429) away = CROWDED;
        return r.json() as Promise<{ closing?: boolean; full?: boolean; waits?: number }>;
      })
      .catch(() => undefined);
    missed = now ? 0 : missed + 1;
    if (now) heard(!now.closing && !now.full && !now.waits);
    clearTimeout(next);
    next = setTimeout(check, now ? Math.min(60, (now.waits ?? 59) + 1) * 1000 : 5000);
    // One lost answer is no news.
    if (missed === 1) return;
    state = now ? [now.closing && CLOSING, now.full && FULL, now.waits && WAITS].filter(Boolean).join(" ") : away;
    tell();
  };
  function tell() {
    const text = refused && ![AWAY, CROWDED].includes(state) ? `${state} ${refused}`.trim() : state;
    if (text === (bar?.textContent ?? "")) return;
    bar?.remove();
    bar = undefined;
    if (!text) return;
    bar = document.createElement("p");
    bar.setAttribute("role", "alert");
    bar.textContent = text;
    // Every app looks different, so this brings its own look.
    Object.assign(bar.style, { margin: "0", padding: "0.75rem 1rem", background: "#14231f", color: "#fff", font: "600 1rem/1.4 system-ui, sans-serif", textAlign: "center", position: "relative", zIndex: "10" });
    document.body.prepend(bar);
  }
  onCrowded((is, full) => {
    refused = is ? (full === "session" ? NOT_LIVE : CROWDED) : "";
    tell();
  });
  void check();
  // Not only at the next look, up to a minute later: a press waits without a word meanwhile.
  addEventListener("offline", () => void check());
  return check;
}
