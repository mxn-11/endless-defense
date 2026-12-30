// Puts the counter on Stellar and on a session. Usage: see ../launch.ts

import { gas } from "@flyby/sdk";
import { Counter } from "./src/endlessdefense.ts";
import { Client as Home } from "@flyby/sdk/bindings/stellar/endlessdefense/index.js";
import { launch } from "../launch.ts";

await launch({
  stellar: "flyby_endlessdefense",
  engine: "endlessdefense.rv32a",
  Home,
  initialize: (at, { port, home, tasks, random }) =>
    Counter.v0_1.initialize.invocation(at, gas(), { config: { port, home, tasks, random } }),
  join: (home, session) => home.set_session(session),
});
