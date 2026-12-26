/** A precondition is not met, so nothing was changed. */
export class Refusal extends Error {
  override name = "Refusal";
}
