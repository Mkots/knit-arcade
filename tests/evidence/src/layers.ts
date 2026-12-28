/** The layers that leave a file, because their complete runs are too long for each commit. Only the owner starts them, and no release needs them. */
export const HEAVY_LAYERS = ["property", "pages", "simulation", "load"] as const;
export type HeavyLayer = (typeof HEAVY_LAYERS)[number];

type Layer =
  /** The workflow CI runs this command for each commit. */
  | { readonly title: string; readonly command: string }
  /** A result counts until one of the paths changes. They are patterns of Git. */
  | { readonly title: string; readonly name: HeavyLayer; readonly paths: readonly string[] };

/** All layers, in the order of the specification. */
export const LAYERS: readonly Layer[] = [
  { title: "Unit", command: "test:unit" },
  {
    title: "Property",
    name: "property",
    paths: [
      "apps/api",
      "apps/game-server",
      "games/*/server/**",
      "packages",
      "tests/integration",
      "tests/services",
      "pnpm-lock.yaml",
    ],
  },
  { title: "Contract", command: "test:contract" },
  { title: "Integration", command: "test:integration" },
  { title: "End to end", command: "test:e2e" },
  { title: "Script size", command: "quality:scripts" },
  {
    title: "Page laboratory",
    name: "pages",
    paths: ["apps/web", "packages", "tests/pages", "pnpm-lock.yaml"],
  },
  {
    title: "Simulation",
    name: "simulation",
    paths: [
      "apps/api/src/modules",
      "apps/api/src/rules.ts",
      "games/*/server/**",
      "packages/game-module",
      "tests/simulation",
    ],
  },
  {
    title: "Load",
    name: "load",
    paths: [
      "apps/api",
      "apps/web",
      "apps/game-server",
      "games/*/server/**",
      "packages",
      "infrastructure/stacks",
      "tests/load",
      "pnpm-lock.yaml",
    ],
  },
];
