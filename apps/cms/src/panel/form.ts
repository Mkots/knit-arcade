import { z } from "zod";

const textSchema = z.string().catch("");

/** The text of an input in a form that is sent. */
export function readInput(form: HTMLFormElement, name: string): string {
  return textSchema.parse(new FormData(form).get(name));
}
