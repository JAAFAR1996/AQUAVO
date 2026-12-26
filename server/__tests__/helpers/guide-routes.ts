import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Guide paths with a page in the app, read from the router itself. */
export const SITE_ROUTES_FOR_TEST = [
  ...readFileSync(resolve(process.cwd(), "client/src/App.tsx"), "utf8").matchAll(/<Route path="(\/guides\/[a-z0-9-]+)">/g),
].map((match) => match[1]);
