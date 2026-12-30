import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, loadEnv, normalizePath } from "vite";
import { CELL, named } from "./cell.ts";

const root = normalizePath(join(import.meta.dirname, ".."));
/** Vite serves everything in this repository to who knows the path, and the folders called data hold keys. One above it, such as a disk's, is fine. */
export const server = { fs: { allow: [root], deny: [".env", ".env.*", "*.{crt,pem,key}", "**/.git/**", `${root.replace(/[\\$^*+?()[\]{}|!@]/g, "\\$&")}/**/data/**`, "**/keys.json"] } };

/** A page carries code and fonts of others, whose licences have to go along. */
export const license = { fileName: "licenses.txt" };

/** Link previews need the picture's full address. */
export const pictured = (html: string, at = "") => html.replace(/content="(\/social\.\w+)"/, `content="${at}$1"`);

/** In the order of the site's own list: each app's foot leads to the one after it, and the last one's to the first. */
export const APPS: [name: string, title: string, port: number, about: string][] = [
  ["tapline", "Tapline", 5173, "Tap where Bitcoin's price will go"],
  ["holdfast", "Holdfast", 5181, "A shooter that needs a mouse"],
  ["exchange", "Exchange", 5175, "An order book for XLM"],
  ["budget", "Budget", 5179, "Give a bot money, with limits"],
  ["stream", "Stream", 5171, "Pay someone by the second"],
  ["auction", "Sealed bids", 5177, "An auction with hidden bids"],
  ["predict", "Up or down", 5178, "Guess Bitcoin in 10 seconds"],
  ["outgrow", CELL, 5184, "Sixteen cells eat each other"],
  ["roulette", "Roulette", 5182, "One table for everyone"],
  ["coinflip", "Coin flip", 5183, "Double or nothing"],
  ["dice", "Dice", 5176, "Bank your pot before a one"],
];
const addressOf = ([name, , port]: (typeof APPS)[number], names: Record<string, string>) => names[`VITE_${name.toUpperCase()}`] ?? `http://localhost:${port}`;
const isAt = (at: string) => ([name]: (typeof APPS)[number]) => at === `VITE_${name.toUpperCase()}`;
const BUILT = '<a href="http://localhost:5172">Built on Flyby</a>';
const LOOK = `<style>
      :is(nav, footer):has(> .flyby) { flex-wrap: wrap; }
      .flyby { display: flex; justify-content: flex-end; gap: 1.5em; margin-left: auto; font-size: 0.8125rem; color: var(--soft, var(--faint)); }
      nav > .flyby { padding-right: 1rem; }
      .flyby a { display: block; margin: 0; padding: 0; line-height: 2.75rem; white-space: pre; color: inherit; text-decoration: none; }
      .flyby a:hover { text-decoration: underline; }
      .flyby svg { height: 0.95em; margin: 0 0.25em 0 0.1em; vertical-align: -0.14em; }
    </style>`;

/** Puts the next app beside the link to Flyby. An app that is not ours has none. */
export function footed(html: string, at: string, names: Record<string, string> = {}) {
  const i = APPS.findIndex(isAt(at));
  if (i < 0 || !html.includes(BUILT)) return html;
  const next = APPS[(i + 1) % APPS.length]!;
  return html.replace(BUILT, `<span class="flyby">${BUILT} <a href="${addressOf(next, names)}">Next app: ${next[1]}</a></span>`).replace("</head>", `  ${LOOK}
  </head>`);
}

/** The colour of our mark on each app's tab. */
export const COLOURS: Record<string, string> = {
  tapline: "#ffdc3d",
  holdfast: "#dcab55",
  budget: "#5fe0b7",
  stream: "#fdda24",
  exchange: "#45b082",
  auction: "#5fe0b7",
  outgrow: "#7df07a",
  predict: "#8fd3ff",
  roulette: "#fdda24",
  coinflip: "#6fd3ff",
  dice: "#6fd3ff",
};

/** Puts our mark on the page's tab and before our name in its foot. An app that is not ours has neither. */
export function marked(html: string, at: string) {
  const colour = COLOURS[at.slice("VITE_".length).toLowerCase()];
  if (!colour) return html;
  // A project made with npx has no site.
  const white = "#f7f8f8", svg = readFileSync(join(import.meta.dirname, "../site/public/favicon.svg"), "utf8").trim();
  const mark = `<svg viewBox="9 5 48 56" aria-hidden="true">${/<circle.*(?=<\/g>)/.exec(svg)![0].replaceAll(white, "currentColor")}</svg>`;
  const icon = svg.replaceAll(white, colour).replaceAll('"', "'").replaceAll("#", "%23");
  return html
    .replace('<link rel="icon" href="data:," />', `<link rel="icon" href="data:image/svg+xml,${icon}" />\n    <link rel="apple-touch-icon" href="http://localhost:5172/apple-touch-icon.png" />`)
    .replace("Built on Flyby</a>", `Built on ${mark}Flyby</a>`);
}

/** Makes the app's name a button for the list of them all. An app that is not ours keeps its name alone. */
export function switched(html: string, at: string, names: Record<string, string> = {}, path = "/") {
  const own = APPS.find(isAt(at)), title = own?.[1];
  const name = new RegExp(`<h1>(?:<a href="([^"]+)"[^>]*>)?${title}(?:</a>)?|<a class="(\\w+)" href="([^"]+)">${title}</a>|<template id="name">${title}`).exec(html);
  if (!own || !name) return html;
  const button = `<button type="button" data-apps popovertarget="apps-list" title="Other apps"><span>${title}</span><svg viewBox="1 1 8 8" aria-hidden="true"><path d="M2 3.5l3 3 3-3" /></svg></button>`;
  const [all, , look] = name, home = name[1] ?? name[3];
  // What the name led to before.
  const back = home && home !== path.replace(/index\.html$/, "") ? `<a class="home" href="${home}">${home === "/" ? `Open ${title}` : `How ${title} works`}</a>` : "";
  const rows = APPS.map((app) => {
    const row = `<b>${app[1]}</b> <span>${app[3]}</span>`;
    return app === own ? `<p aria-current="true">${row}</p>` : `<a href="${addressOf(app, names)}">${row}</a>`;
  });
  const list = `<div id="apps-list" popover tabindex="-1" role="navigation" aria-label="Apps">${back}${rows.join("")}<a href="http://localhost:5172"><b>Flyby</b> <span>What they all run on</span></a></div>`.replace("<a ", "<a autofocus ");
  return html
    .replace(all, look ? `<span class="${look}">${button}</span>` : `${/^<[^>]+>/.exec(all)![0]}${button}`)
    // Before the app's own script, which may wait for the session.
    .replace("</head>", `  <script type="module" src="${SWITCHER}"></script>\n  </head>`)
    .replace("</body>", `  ${list}\n  </body>`);
}
const SWITCHER = "/switcher.ts";

/** An app's build settings. `at` names the variable with its public address. */
export const preview = (at: string, pages = ["index.html"]) =>
  defineConfig(({ mode }) => ({
    server,
    build: { license, rolldownOptions: { input: pages } },
    plugins: [
      {
        name: "switcher",
        resolveId: (id) => (id === SWITCHER ? join(import.meta.dirname, "switcher.ts") : undefined),
        // Before the build looks for the page's scripts.
        transformIndexHtml: { order: "pre", handler: (html, { path }) => switched(named(html), at, loadEnv(mode, process.cwd(), "VITE_"), path) },
      },
      {
        name: "addresses",
        transformIndexHtml: (html) => {
          const names = loadEnv(mode, process.cwd(), "VITE_");
          return marked(footed(pictured(html, names[at]), at, names), at).replaceAll("http://localhost:5172", names.VITE_FLYBY ?? "http://localhost:5172");
        },
      },
    ],
  }));
