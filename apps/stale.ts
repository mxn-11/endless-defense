import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Whether an app's own contracts were changed after they were built. Without git there is no telling. */
export function isStale(root: URL, name: string) {
  const ask = (command: string, ...args: string[]) => execFileSync(command, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try {
    ask("git", "rev-parse", "--git-dir");
    const built = readFileSync(new URL("contracts/sources.txt", root), "utf8").split("\n");
    return ask("sh", "contracts/sources.sh", `apps/${name}/contract`, `apps/${name}/stellar`).trim().split("\n").some((line) => !built.includes(line));
  } catch {
    return false;
  }
}
