import { readFile } from "node:fs/promises";

/** The identifiers of all routes, as the router generated them from the files. Only tests need them. */
export async function readRoutes(): Promise<string[]> {
  const generated = await readFile(new URL("routeTree.gen.ts", import.meta.url), "utf8");
  const [, list = ""] = /interface FileRoutesById \{([^}]*)\}/.exec(generated) ?? [];
  return [...list.matchAll(/^ {2}'([^']+)'/gm)].map(([, id = ""]) => id);
}
