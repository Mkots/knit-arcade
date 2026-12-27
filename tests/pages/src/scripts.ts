import { glob, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { gzip } from "node:zlib";

import { PAGES, type PageType, ROUTES_WITHOUT_TYPE } from "@knit-arcade/web/page-type";
import { z } from "zod";

import { SCRIPT_BUDGETS } from "./budgets.ts";

const ROOT = "__root__";
const compress = promisify(gzip);

/** The part of the build that tells the server which scripts belong to a route. */
const manifestSchema = z.object({
  routes: z.record(
    z.string(),
    z.object({
      children: z.array(z.string()).optional(),
      preloads: z.array(z.string()).optional(),
    }),
  ),
});
type Routes = z.infer<typeof manifestSchema>["routes"];

const moduleSchema = z.object({ tsrStartManifest: z.custom<() => unknown>() });

interface PageScripts {
  readonly route: string;
  readonly type: PageType;
  readonly bytes: number;
  readonly budget: number;
}

// [impl:platform-quality/fr-013#1]
/** Adds up the scripts that each page needs for its first view. `build` is the directory with the parts for client and server. */
export async function measureScripts(build: string): Promise<PageScripts[]> {
  const routes = await readRoutes(join(build, "server/assets"));
  const sizes = new Map<string, Promise<number>>();
  const measure = (script: string): Promise<number> => {
    const size = sizes.get(script) ?? compressedSize(join(build, "client", script));
    sizes.set(script, size);
    return size;
  };
  const pages = Object.keys(routes).filter(
    (route) => route !== ROOT && !ROUTES_WITHOUT_TYPE.includes(route),
  );
  return Promise.all(
    pages.map(async (route) => {
      const type = findType(route);
      const parts = await Promise.all([...findScripts(route, routes)].map(measure));
      const bytes = parts.reduce((sum, size) => sum + size, 0);
      return { route, type, bytes, budget: SCRIPT_BUDGETS[type] };
    }),
  );
}

function findType(route: string): PageType {
  const page = PAGES.find(({ routes }) => routes.includes(route));
  if (page === undefined) throw new Error(`The page ${route} has no type`);
  return page.type;
}

async function readRoutes(directory: string): Promise<Routes> {
  const [file, ...others] = await Array.fromAsync(
    glob("_tanstack-start-manifest_*.js", { cwd: directory }),
  );
  if (file === undefined || others.length > 0) {
    throw new Error(`Expected one manifest in ${directory}. Run pnpm build first`);
  }
  const { tsrStartManifest } = moduleSchema.parse(
    await import(pathToFileURL(join(directory, file)).href),
  );
  return manifestSchema.parse(tsrStartManifest()).routes;
}

/** The scripts of a route and of all routes around it. A page loads all of them before it reacts. */
function findScripts(route: string, routes: Routes): Set<string> {
  const scripts = new Set(routes[route]?.preloads);
  const around = Object.keys(routes).find((id) => routes[id]?.children?.includes(route));
  return around === undefined ? scripts : scripts.union(findScripts(around, routes));
}

async function compressedSize(path: string): Promise<number> {
  return (await compress(await readFile(path))).byteLength;
}
