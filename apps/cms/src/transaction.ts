import { commitTransaction, initTransaction, killTransaction, type PayloadRequest } from "payload";

/** Runs everything that uses this request in one transaction, or in the one that is already open. */
export async function inTransaction<Result>(
  req: PayloadRequest,
  work: () => Promise<Result>,
): Promise<Result> {
  const isOwner = await initTransaction(req);
  try {
    const result = await work();
    if (isOwner) await commitTransaction(req);
    return result;
  } catch (error) {
    await killTransaction(req);
    throw error;
  }
}
