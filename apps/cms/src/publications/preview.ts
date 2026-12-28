import { DEFINITION_KINDS, definitionVersionSchema } from "@knit-arcade/contracts";
import { APIError, type Endpoint, Forbidden } from "payload";
import { z } from "zod";

import { actorOf } from "../administrators/permissions.ts";
import type { DocumentKind } from "../documents/kind.ts";
import { describeLatest, readLatest } from "../documents/version.ts";
import { describeReasons, refuse, respond } from "../platform/respond.ts";
import { inTransaction } from "../transaction.ts";
import type { Delivery } from "./deliver.ts";
import { readDraft } from "./publish.ts";

const savedSchema = z.object({ version: definitionVersionSchema });

/** Only the feature that shows banners, promo tiles and pages has a page for their drafts. */
export const hasPreview = ({ kind }: DocumentKind): boolean =>
  DEFINITION_KINDS[kind].path === "content";

/** `POST /<collection>/<id>/preview` with the version that the form shows. The answer has the address of a page. */
export function createPreviewEndpoints(kind: DocumentKind, { platform }: Delivery): Endpoint[] {
  if (!hasPreview(kind)) return [];
  const preview: Endpoint = {
    path: "/:id/preview",
    method: "post",
    handler: async (req) => {
      const actor = actorOf(req);
      if (!actor.permissions.includes(DEFINITION_KINDS[kind.kind].edit)) throw new Forbidden(req.t);
      const id = z.uuid().safeParse(req.routeParams?.["id"]);
      const body = savedSchema.safeParse(await req.json?.().catch(() => undefined));
      if (!id.success || !body.success) throw new APIError("Wrong request", 400, null, true);

      const { document, reasons, version } = await readDraft(req, kind, id.data);
      if (version !== body.data.version) {
        const latest = await inTransaction(req, async () => readLatest(req, kind, id.data));
        const data = { latest: describeLatest(latest) };
        throw new APIError(`Version ${version} is the latest one by now`, 409, data, true);
      }
      if (reasons.length > 0) return refuse(422, describeReasons(reasons));
      return respond(
        await platform.createPreview({ kind: kind.kind, id: id.data, version, document }, actor),
      );
    },
  };
  return [preview];
}
