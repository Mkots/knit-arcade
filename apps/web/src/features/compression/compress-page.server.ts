import { constants, createGzip } from "node:zlib";

const ACCEPTS_GZIP = /(^|,)\s*gzip\s*(?!;\s*q=0(\.0*)?\s*(,|$))(;|,|$)/i;

/** Compresses the HTML of a page. The files of the build are compressed by the server that hands them out. */
export function compressPage(request: Request, response: Response): Response {
  const { body, status, statusText } = response;
  const headers = new Headers(response.headers);
  const isPage = headers.get("content-type")?.startsWith("text/html") === true;
  if (!isPage || headers.has("content-encoding")) return response;
  headers.append("vary", "Accept-Encoding");
  if (body === null || !ACCEPTS_GZIP.test(request.headers.get("accept-encoding") ?? "")) {
    return new Response(body, { status, statusText, headers });
  }
  headers.set("content-encoding", "gzip");
  headers.delete("content-length");
  return new Response(compress(body), { status, statusText, headers });
}

function compress(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array<ArrayBuffer>> {
  const reader = body.getReader();
  // Without a flush, the first part of a page would wait for its slowest one.
  const gzip = createGzip({ flush: constants.Z_SYNC_FLUSH });
  const pull = async (): Promise<void> => {
    const { value } = await reader.read();
    // Nothing comes out for an empty part, and then nobody would ask for the next one.
    if (value?.length === 0) return pull();
    if (value !== undefined) gzip.write(value);
    else if (!gzip.writableEnded) gzip.end();
  };
  return new ReadableStream({
    start: (controller) => {
      gzip.on("data", (part: Buffer) => controller.enqueue(new Uint8Array(part)));
      gzip.on("end", () => controller.close());
      gzip.on("error", (error) => controller.error(error));
    },
    pull,
    cancel: async (reason) => {
      gzip.destroy();
      await reader.cancel(reason);
    },
  });
}
