import { publishSharedGames } from "./games.ts";
import { resetRegistry } from "./registry.ts";

export default async function prepare(): Promise<void> {
  await resetRegistry();
  await publishSharedGames();
}
