import { once } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";

import {
  sessionFailureReportSchema,
  sessionLeaseReportSchema,
  sessionResultReportSchema,
  sessionStartReportSchema,
} from "@knit-arcade/contracts";
import { z } from "zod";

const reportSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("start"), id: z.uuid(), body: sessionStartReportSchema }),
  z.object({ kind: z.literal("lease"), id: z.uuid(), body: sessionLeaseReportSchema }),
  z.object({ kind: z.literal("result"), id: z.uuid(), body: sessionResultReportSchema }),
  z.object({ kind: z.literal("failure"), id: z.uuid(), body: sessionFailureReportSchema }),
]);

type Report = z.infer<typeof reportSchema>;
type Kind = Report["kind"];

export interface PlatformStandIn extends AsyncDisposable {
  readonly url: string;
  /** The reports of this kind, in their order. A report that breaks the contract ends the test. */
  readonly ofKind: <Wanted extends Kind>(kind: Wanted) => Extract<Report, { kind: Wanted }>[];
  /** From now on, no request gets an answer. */
  readonly fallSilent: () => void;
}

function answer(report: Report): object {
  switch (report.kind) {
    case "start":
      return {
        remainingSeconds: 870,
        offerSeconds: 780,
        leaseSeconds: 60,
        renewEverySeconds: 10,
        disconnectSeconds: 60,
        maxContinues: 2,
      };
    case "lease": {
      const { body } = report;
      const offer = body.phase === "awaiting_continue" ? body.offer : undefined;
      return {
        leaseSeconds: 60,
        offer: offer === undefined ? null : { ...offer, buySeconds: 30, holdSeconds: 35 },
      };
    }
    case "result":
      return { state: "settled" };
    case "failure":
      return { state: "refunded" };
  }
}

/** The internal listener of the Platform API. It records the reports and accepts all of them. */
export async function startPlatformStandIn(credential: string): Promise<PlatformStandIn> {
  const reports: Report[] = [];
  let isSilent = false;

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const [, id, kind] =
      /^\/internal\/v1\/game-sessions\/([^/]+)\/([^/]+)$/.exec(request.url ?? "") ?? [];
    const isKnown = request.headers.authorization === `Bearer ${credential}`;
    const body: unknown = JSON.parse(await text(request));
    const report = reportSchema.parse({ kind, id, body });
    reports.push(report);
    if (isSilent) return;
    response.writeHead(isKnown ? 200 : 401, { "content-type": "application/json" });
    response.end(
      JSON.stringify(
        isKnown
          ? answer(report)
          : { error: { code: "invalid_credential", message: "Refused", requestId: "1" } },
      ),
    );
  }

  const server = createServer((request, response) => void handle(request, response));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    ofKind: <Wanted extends Kind>(kind: Wanted) =>
      reports.filter((report): report is Extract<Report, { kind: Wanted }> => report.kind === kind),
    fallSilent: () => {
      isSilent = true;
    },
    [Symbol.asyncDispose]: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}
