import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { GenericContainer, getContainerRuntimeClient, ImageName } from "testcontainers";

import { measure } from "../phases.ts";

const directory = new URL(".", import.meta.url);

/** The name contains what the image is built from, so an earlier one is never taken for the present one. */
export async function nameImage(): Promise<string> {
  const files = ["Dockerfile", "start.sh"].map((name) => readFile(new URL(name, directory)));
  const hash = createHash("sha256");
  for (const content of await Promise.all(files)) hash.update(content).update("\0");
  return `knit-arcade-pier:${hash.digest("hex").slice(0, 16)}`;
}

/** Builds the image once, before the tests start their servers at the same time. */
export default async function buildImage(): Promise<void> {
  const name = await nameImage();
  const { image } = await getContainerRuntimeClient();
  if (await image.exists(ImageName.fromString(name))) return;
  const builder = GenericContainer.fromDockerfile(fileURLToPath(directory));
  await measure("build the image of Pier", () => builder.build(name, { deleteOnExit: false }));
}
