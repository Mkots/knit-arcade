import { type GameDocument, gameDocumentSchema, type Reason } from "@knit-arcade/contracts";
import {
  gameManifestSchema,
  grantCapabilities,
  negotiateVersion,
  SUPPORTED_VERSIONS,
} from "@knit-arcade/game-protocol";

import type { GameOrigins } from "./offered.ts";

/** The form of a document. The address follows the manifest of a game, which the package for contracts does not know. */
export const gameSchema = gameDocumentSchema.extend({
  entryUrl: gameManifestSchema.shape.entryUrl,
});

interface Surroundings {
  readonly origins: GameOrigins;
  readonly categoryExists: boolean;
}

/** Everything that is wrong with a document whose form is right. No reason hides another one. */
// [impl:game-catalog/fr-001#2]
export function checkGame(
  { gameId, categoryId, protocolVersions, capabilities, entryUrl, module, state }: GameDocument,
  { origins, categoryExists }: Surroundings,
): Reason[] {
  const reasons: Reason[] = [];
  const refuse = (field: string, code: string, message: string): void => {
    reasons.push({ field, code, message });
  };

  if (!categoryExists) {
    refuse("categoryId", "unknown_reference", `The category ${categoryId} was not accepted`);
  }
  if (negotiateVersion(protocolVersions, SUPPORTED_VERSIONS) === undefined) {
    const supported = SUPPORTED_VERSIONS.join(", ");
    refuse("protocolVersions", "unsupported_protocol", `The platform supports ${supported}`);
  }
  const known: readonly string[] = grantCapabilities(capabilities, capabilities);
  for (const [index, capability] of capabilities.entries()) {
    if (known.includes(capability)) continue;
    refuse(`capabilities.${index}`, "not_in_list", `The capability ${capability} does not exist`);
  }
  // The Game Server refuses the tickets of such a game, so each paid session would be charged and refunded.
  if (module.id !== gameId) {
    refuse("module.id", "other_game", `The rules have to be those of ${gameId}`);
  }
  if (state === "published") {
    const { origin } = new URL(entryUrl);
    if (!origins.trusted.includes(origin)) {
      refuse("entryUrl", "origin_not_trusted", `The origin ${origin} is not trusted`);
    }
    if (origin === origins.platform) {
      refuse("entryUrl", "origin_of_platform", `The origin ${origin} belongs to the platform`);
    }
  }
  return reasons;
}
