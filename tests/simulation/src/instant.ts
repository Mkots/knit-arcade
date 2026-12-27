/**
 * A date that writes itself down only once. The rules ask the same sessions for their day again and again, which was half of the time of
 * a simulation.
 */
export class Instant extends Date {
  #text: string | undefined;

  override toISOString(): string {
    this.#text ??= super.toISOString();
    return this.#text;
  }
}
