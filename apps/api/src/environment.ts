/** Who sends a request, as its sign-in session proves. */
export interface Player {
  readonly accountId: string;
  /** Identifies the sign-in session of this browser. */
  readonly tokenHash: Buffer;
}

/** What every handler below `/v1` knows about its request. A request without a player is that of a guest. */
export interface ApiEnvironment {
  Variables: { requestId: string; player: Player | undefined };
}
