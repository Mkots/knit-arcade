import { z } from "zod";

/** The row of a picture as Payload answers it. */
export const rowSchema = z.object({
  id: z.string(),
  /** The one of Payload, `url`, needs a sign-in. */
  publicUrl: z.url(),
  width: z.number(),
  height: z.number(),
  filesize: z.number(),
  mimeType: z.string(),
  alt: z.string().nullish(),
  decorative: z.boolean().nullish(),
});

/** What the tool says about a picture. */
export interface Picture {
  readonly id: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly type: string;
  readonly alt: string | null;
  readonly decorative: boolean;
}

/** Either a text or the mark. */
export type Description =
  | { readonly alt: string; readonly decorative?: undefined }
  | { readonly decorative: true; readonly alt?: undefined };

export function readPicture(row: z.infer<typeof rowSchema>): Picture {
  return {
    id: row.id,
    url: row.publicUrl,
    width: row.width,
    height: row.height,
    bytes: row.filesize,
    type: row.mimeType,
    alt: row.alt ?? null,
    decorative: row.decorative ?? false,
  };
}
