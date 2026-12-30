/** What people read as the cell game's name. */
export const CELL = "Outgrow";

/** Pages have it as %CELL%. */
export const named = (html: string) => html.replaceAll("%CELL%", CELL);
