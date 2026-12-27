import { Refusal } from "./refusal.ts";

/** For a page, a part that an administrator switched off is no failure. */
export async function isPartOpen(requirePartOpen: () => Promise<void>): Promise<boolean> {
  try {
    await requirePartOpen();
    return true;
  } catch (error) {
    if (error instanceof Refusal && error.code === "part_closed") return false;
    throw error;
  }
}
