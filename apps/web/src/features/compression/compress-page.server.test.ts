import { gunzipSync } from "node:zlib";

import { describe, expect, it, vi } from "vitest";

import { compressPage } from "./compress-page.server.ts";

const PAGE = `<!DOCTYPE html>${"<p>A row of stitches</p>".repeat(500)}`;
const HTML = { "content-type": "text/html; charset=utf-8" };

const ask = (accepted?: string): Request =>
  new Request("https://knit-arcade.example/", {
    headers: accepted === undefined ? {} : { "accept-encoding": accepted },
  });

describe("The HTML of a page", () => {
  it.each(["gzip", "br, gzip;q=0.8, *", "deflate,GZIP"])(
    "is compressed for %s",
    async (accepted) => {
      const headers = { ...HTML, "content-length": String(PAGE.length), vary: "Cookie" };
      const answer = compressPage(ask(accepted), new Response(PAGE, { status: 404, headers }));
      expect(answer.status).toBe(404);
      expect(answer.headers.get("content-encoding")).toBe("gzip");
      expect(answer.headers.get("content-length")).toBeNull();
      expect(answer.headers.get("vary")).toBe("Cookie, Accept-Encoding");
      const sent = Buffer.from(await answer.arrayBuffer());
      expect(sent.length).toBeLessThan(PAGE.length / 10);
      expect(gunzipSync(sent).toString()).toBe(PAGE);
    },
  );

  it.each([undefined, "br", "gzip;q=0", "gzip; q=0.0, br"])(
    "stays as it is for %s",
    async (accepted) => {
      const answer = compressPage(ask(accepted), new Response(PAGE, { headers: HTML }));
      expect(answer.headers.get("content-encoding")).toBeNull();
      expect(answer.headers.get("vary")).toBe("Accept-Encoding");
      expect(await answer.text()).toBe(PAGE);
    },
  );

  it("does not wait for its last part, and stops with its reader", async () => {
    const stop = vi.fn<() => void>();
    // This page never ends.
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => controller.enqueue(new TextEncoder().encode(PAGE)),
      cancel: stop,
    });
    const answer = compressPage(ask("gzip"), new Response(body, { headers: HTML }));
    const reader = answer.body?.pipeThrough(new DecompressionStream("gzip")).getReader();
    const first = await reader?.read();
    expect(new TextDecoder().decode(first?.value)).toMatch(/^<!DOCTYPE html>/);
    await reader?.cancel();
    await vi.waitFor(() => expect(stop).toHaveBeenCalledOnce());
  });

  it("is complete when its parts come one by one, and some are empty", async () => {
    const parts = ["<p>", "", "Knit", "", "</p>"].map((part) => new TextEncoder().encode(part));
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        const part = parts.shift();
        if (part === undefined) controller.close();
        else controller.enqueue(part);
      },
    });
    const answer = compressPage(ask("gzip"), new Response(body, { headers: HTML }));
    expect(gunzipSync(Buffer.from(await answer.arrayBuffer())).toString()).toBe("<p>Knit</p>");
  });

  it("fails when the page fails", async () => {
    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.error(new Error("The page broke")),
    });
    const answer = compressPage(ask("gzip"), new Response(body, { headers: HTML }));
    await expect(answer.text()).rejects.toThrow("The page broke");
  });
});

it("Other answers are not touched", () => {
  const data = Response.json({ beads: 5 });
  expect(compressPage(ask("gzip"), data)).toBe(data);
});
