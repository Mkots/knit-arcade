import { randomUUID } from "node:crypto";

import { type APIRequestContext, type Browser, expect } from "@playwright/test";
import { z } from "zod";

import { emailOf, passwordOf } from "./administrators.ts";

const savedSchema = z.object({ doc: z.object({ id: z.string() }) });
const publicationSchema = z.object({ state: z.string(), reasons: z.json().optional() });

/** The value of the field for the text of a page, with one paragraph. */
export function writeText(text: string) {
  const common = { version: 1, format: "" };
  const node = { ...common, direction: null, indent: 0 };
  const words = { ...common, type: "text", text, format: 0, detail: 0, mode: "normal", style: "" };
  const paragraph = { ...node, type: "paragraph", children: [words] };
  return { root: { ...node, type: "root", children: [paragraph] } };
}

/** Mara, who works with the requests that the panel sends. */
export async function signInEditor(request: APIRequestContext, origin: string) {
  const headers = { origin };
  const send = async (path: string, data: object) => {
    const answer = await request.post(`${origin}/api${path}`, { headers, data });
    expect(answer.ok(), `${path}: ${await answer.text()}`).toBe(true);
    const body: unknown = await answer.json();
    return body;
  };
  await send("/administrators/login", { email: emailOf("Mara"), password: passwordOf("Mara") });

  return {
    /** Uploads a picture of one color, and returns its identifier. */
    upload: async (browser: Browser, width: number, height: number): Promise<string> => {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      const buffer = await page.screenshot();
      await page.close();
      const answer = await request.post(`${origin}/api/pictures?depth=0`, {
        headers,
        multipart: {
          file: { name: `${randomUUID()}.png`, mimeType: "image/png", buffer },
          _payload: JSON.stringify({ alt: "Something made of wool" }),
        },
      });
      expect(answer.ok(), await answer.text()).toBe(true);
      return savedSchema.parse(await answer.json()).doc.id;
    },
    create: async (collection: string, values: object): Promise<string> =>
      savedSchema.parse(await send(`/${collection}?depth=0`, values)).doc.id,
    save: async (collection: string, id: string, version: number, values: object) => {
      const answer = await request.patch(`${origin}/api/${collection}/${id}?depth=0`, {
        headers,
        data: { version, ...values },
      });
      expect(answer.ok(), await answer.text()).toBe(true);
    },
    publish: async (collection: string, id: string, version: number) => {
      const answer = await send(`/${collection}/${id}/publish`, { version });
      expect(publicationSchema.parse(answer)).toMatchObject({ state: "accepted" });
    },
  };
}
