import { randomUUID } from "node:crypto";
import { basename, extname } from "node:path";

import { z } from "zod";

import type { Client } from "../client.ts";
import { pageSchema } from "../command.ts";
import type { Time } from "../environment.ts";
import { CliError, LostAnswer } from "../errors.ts";
import { readLocalFile } from "../files.ts";
import { type Description, type Picture, readPicture, rowSchema } from "./picture.ts";

/** An upload can arrive a little after its connection broke. */
const PAUSES_MS = [500, 1500, 3000, 5000];

/** Only a hint. The CMS looks into the file. */
const TYPES: Readonly<Record<string, string>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

const foundSchema = pageSchema(rowSchema.extend({ uploadKey: z.string().nullish() }));

export interface PictureFile {
  readonly path: string;
  /** As the user wrote it. */
  readonly name: string;
  readonly description: Description;
}

/** The CMS was not there for the search either, so nothing else will arrive now. */
export class LostConnection extends LostAnswer {}

// [impl:cms-cli/fr-011#1]
export async function uploadPicture(
  client: Client,
  time: Time,
  { path, name, description }: PictureFile,
): Promise<Picture> {
  const content = await readLocalFile(path, name);
  const type = TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
  const uploadKey = randomUUID();
  const form = new FormData();
  form.set("file", new Blob([content], { type }), basename(path));
  form.set("_payload", JSON.stringify({ ...description, uploadKey }));
  try {
    const { doc } = await client.change({
      path: "/pictures?depth=0",
      body: form,
      schema: z.object({ doc: rowSchema }),
      look: "knit-cms picture list",
    });
    return readPicture(doc, client.origin);
  } catch (error) {
    if (error instanceof LostAnswer) return findUpload(client, time, uploadKey, name);
    throw error;
  }
}

/** Looks for the picture of this very upload. A second upload would leave two of them. */
// [impl:cms-cli/fr-013#1]
async function findUpload(
  client: Client,
  time: Time,
  uploadKey: string,
  name: string,
): Promise<Picture> {
  let wasAnswered = false;
  /* oxlint-disable eslint/no-await-in-loop -- each search comes after a pause */
  for (const pause of PAUSES_MS) {
    await time.pause(pause);
    try {
      const { docs } = await client.read(
        `/pictures?where[uploadKey][equals]=${uploadKey}&depth=0&limit=1`,
        foundSchema,
      );
      wasAnswered = true;
      const [row] = docs;
      // A CMS that does not know the key could answer with any picture.
      if (row !== undefined && row.uploadKey === uploadKey) return readPicture(row, client.origin);
    } catch (error) {
      if (!(error instanceof CliError)) throw error;
    }
  }
  /* oxlint-enable eslint/no-await-in-loop */
  const Failure = wasAnswered ? LostAnswer : LostConnection;
  throw new Failure(
    `The answer to the upload of ${name} was lost, and the picture was not found. It may still have arrived. Look before you repeat it: knit-cms picture list`,
  );
}
