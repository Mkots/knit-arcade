import { randomBytes } from "node:crypto";

import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeOperationHook,
  type CollectionConfig,
} from "payload";
import { z } from "zod";

import { actorOf, noForm, requires, signedIn } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import { inspectPicture } from "./inspect.ts";
import { findUsage } from "./usage.ts";

export const MAX_PICTURE_BYTES = 5_000_000;
const MAX_SIDE = 4096;

/** The version for small screens. A picture that is narrower gets none. */
// [impl:content-management/fr-022#1]
export const SMALL_PICTURE = {
  name: "small",
  width: 640,
  formatOptions: { format: "webp", options: { quality: 75 } },
} as const;

const storedSchema = z.object({ prefix: z.string(), _objectKey: z.string(), filename: z.string() });

/** The place of a file in the bucket of published media. */
export function storedPath({ prefix, _objectKey, filename }: z.infer<typeof storedSchema>): string {
  return `${prefix}/${_objectKey}/${filename}`;
}

function publicUrl(picture: unknown, mediaUrl: string): string | null {
  // A request can leave out the fields that the address needs.
  const { data } = storedSchema.safeParse(picture);
  return data === undefined ? null : `${mediaUrl}/${storedPath(data)}`;
}

const descriptionSchema = z.object({ alt: z.unknown(), decorative: z.unknown() }).partial();

const editsContent = requires("content.edit");

interface PicturesOptions {
  readonly clock: () => Date;
  /** The public address of the bucket. */
  readonly mediaUrl: string;
}

export function createPictures({ clock, mediaUrl }: PicturesOptions): CollectionConfig {
  return {
    slug: "pictures",
    admin: {
      group: "Content",
      defaultColumns: ["filename", "alt", "width", "height"],
      description:
        "JPEG, PNG, WebP or AVIF of at most 5 MB and 4096 pixels on each side. A picture is not secret: whoever has its address can open it, also before a publication.",
    },
    versions: false,
    lockDocuments: false,
    upload: {
      mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/avif"],
      // The file never changes, and it only comes from the computer of the administrator.
      crop: false,
      focalPoint: false,
      pasteURL: false,
    },
    access: {
      read: signedIn,
      create: editsContent,
      update: editsContent,
      delete: editsContent,
    },
    hooks: {
      beforeOperation: [checkUpload, keepFacts],
      beforeChange: [refuseUsedKey],
      afterChange: [auditUpload(clock)],
      beforeDelete: [refuseUsedPicture(clock)],
    },
    fields: [
      {
        name: "alt",
        type: "text",
        localized: true,
        label: "Text alternative",
        admin: { description: "What the picture shows, for people who do not see it" },
      },
      {
        name: "decorative",
        type: "checkbox",
        label: "Only decoration, without a meaning",
        defaultValue: false,
      },
      {
        // Chosen by a program for each upload, which finds the picture with it if the answer was lost.
        name: "uploadKey",
        type: "text",
        unique: true,
        access: { update: noForm },
        admin: { hidden: true },
        hooks: { beforeDuplicate: [() => null], beforeValidate: [toLowerCase] },
        validate: checkKey,
      },
      {
        // `url` of Payload needs a sign-in. This is the address that players load.
        name: "publicUrl",
        type: "text",
        virtual: true,
        access: { create: noForm, update: noForm },
        admin: { hidden: true },
        hooks: { afterRead: [({ siblingData }) => publicUrl(siblingData, mediaUrl)] },
      },
    ],
  };
}

/** Looks at the file before anything is stored, and gives it a name that nobody can guess. */
// [impl:content-management/fr-019#1]
const checkUpload: CollectionBeforeOperationHook = ({ operation, req }) => {
  const { file } = req;
  if (file === undefined || (operation !== "create" && operation !== "update")) return;
  if (operation === "update")
    throw new APIError("Upload another picture instead of changing this one", 400, null, true);
  const facts = inspectPicture(file.data);
  if (facts === undefined)
    throw new APIError("The file is no JPEG, PNG, WebP or AVIF picture", 400, null, true);
  if (facts.width > MAX_SIDE || facts.height > MAX_SIDE)
    throw new APIError("A picture has at most 4096 pixels on each side", 400, null, true);
  file.name = `${randomBytes(16).toString("hex")}.${facts.ending}`;
  file.mimetype = facts.type;
};

/** The database compares the letters, so one key would have several spellings. */
const toLowerCase = ({ value }: { readonly value?: unknown }): unknown =>
  typeof value === "string" ? value.toLowerCase() : value;

/** The size and the place of a file come from the file, and published documents repeat them. A request only changes the description. */
const keepFacts: CollectionBeforeOperationHook = ({ args, operation }) =>
  operation === "update" ? { ...args, data: descriptionSchema.parse(args.data) } : args;

function checkKey(value: unknown): true | string {
  if (value === undefined || value === null) return true;
  return z.uuid().safeParse(value).success || "A key of an upload is a UUID";
}

/** Before the file is stored. Two requests at the same moment are left to the index, which undoes the second one. */
const refuseUsedKey: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  const key = z.object({ uploadKey: z.uuid() }).safeParse(data);
  if (operation !== "create" || !key.success) return;
  const { totalDocs } = await req.payload.count({
    overrideAccess: true,
    collection: "pictures",
    where: { uploadKey: { equals: key.data.uploadKey } },
    req,
  });
  if (totalDocs > 0)
    throw new APIError("A picture was uploaded with this key already", 409, null, true);
};

function auditUpload(clock: () => Date): CollectionAfterChangeHook {
  return async ({ doc, operation, req }) => {
    if (operation !== "create") return;
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: "picture.upload",
        targetType: "picture",
        targetId: z.object({ id: z.uuid() }).parse(doc).id,
        result: "done",
      },
    );
  };
}

function refuseUsedPicture(clock: () => Date): CollectionBeforeDeleteHook {
  return async ({ id, req }) => {
    const stored = await req.payload.findByID({
      overrideAccess: true,
      collection: "pictures",
      id,
      depth: 0,
      req,
    });
    const usage = await findUsage(req, storedPath(storedSchema.parse(stored)));
    if (usage.length > 0)
      throw new APIError(`Players see this picture in: ${usage.join(", ")}`, 409, { usage }, true);
    await writeAuditEntry(
      { payload: req.payload, req },
      {
        at: clock(),
        administrator: actorOf(req),
        action: "picture.delete",
        targetType: "picture",
        targetId: String(id),
        result: "done",
      },
    );
  };
}
