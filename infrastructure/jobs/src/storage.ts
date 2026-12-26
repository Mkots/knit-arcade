import { z } from "zod";

import { run } from "./run.ts";

const listSchema = z.object({
  items: z.array(z.object({ key: z.string(), size_bytes: z.number().default(0) })),
  truncated: z.literal(false, "The object storage has more objects than one answer can name"),
});

interface StoredObject {
  readonly key: string;
  readonly bytes: number;
}

/** One bucket. */
export interface Storage {
  readonly list: () => Promise<StoredObject[]>;
  readonly upload: (file: string, key: string) => Promise<void>;
  readonly download: (key: string, file: string) => Promise<void>;
  /** Removes an object, or everything below a key that ends with a slash. */
  readonly remove: (key: string) => Promise<void>;
  readonly uploadAll: (directory: string) => Promise<void>;
  /** Creates no directory if the bucket is empty. */
  readonly downloadAll: (directory: string) => Promise<void>;
}

interface StorageOptions {
  readonly url: string;
  readonly bucket: string;
  readonly user: string;
  readonly password: string;
}

export function createStorage({ url, bucket, user, password }: StorageOptions): Storage {
  const address = new URL(url);
  address.username = encodeURIComponent(user);
  address.password = encodeURIComponent(password);
  const environment = { RC_HOST_storage: address.href.replace(/\/$/, "") };
  const root = `storage/${bucket}/`;
  const rc = (...options: string[]) => run("rc", ["object", ...options], environment);
  // The client refuses to copy a directory with its other formats.
  const copyAll = ["copy", "--recursive", "--format", "human", "--no-progress"];

  return {
    async list() {
      const answer = listSchema.parse(JSON.parse(await rc("list", "--recursive", "--json", root)));
      return answer.items.map(({ key, size_bytes }) => ({ key, bytes: size_bytes }));
    },
    async upload(file, key) {
      await rc("copy", "--quiet", file, root + key);
    },
    async download(key, file) {
      await rc("copy", "--quiet", root + key, file);
    },
    async remove(key) {
      await rc("remove", "--quiet", "--recursive", "--force", root + key);
    },
    async uploadAll(directory) {
      await rc(...copyAll, `${directory}/`, root);
    },
    async downloadAll(directory) {
      await rc(...copyAll, root, `${directory}/`);
    },
  };
}
