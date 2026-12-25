import type { ProtocolError } from "@knit-arcade/game-protocol";

type LocalErrorCode = "not_embedded" | "untrusted_host" | "timeout" | "closed" | "invalid_response";

/** Everything that can go wrong for a game. `code` is one of the local codes or a code of the protocol. */
export class GameSdkError extends Error {
  override readonly name = "GameSdkError";
  readonly code: string;
  /** Set if the platform supports none of the versions of this SDK. */
  readonly supportedVersions: readonly number[] | undefined;

  constructor(code: LocalErrorCode | (string & {}), message: string, versions?: readonly number[]) {
    super(message);
    this.code = code;
    this.supportedVersions = versions;
  }

  static fromProtocol(error: ProtocolError): GameSdkError {
    return new GameSdkError(error.code, error.message, error.supportedVersions);
  }
}
