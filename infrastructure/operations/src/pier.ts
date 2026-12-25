import { z } from "zod";

const stackSummarySchema = z.object({ id: z.string(), name: z.string(), status: z.string() });
const stackSchema = stackSummarySchema.extend({ yaml: z.string() });
const containerSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string(),
  state: z.string(),
  status: z.string(),
  labels: z.record(z.string(), z.string()),
});
const environmentSchema = z.record(z.string(), z.string());
const createdSchema = z.object({ id: z.string() });

type Stack = z.infer<typeof stackSchema>;
type Container = z.infer<typeof containerSchema>;

/** Pier refused a request, or could not be reached. The message never contains the request. */
export class PierError extends Error {
  override readonly name = "PierError";
  readonly status: number | undefined;

  constructor(message: string, status?: number, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
  }
}

/** The part of the API of Pier 1.9.0 that Knit Arcade uses, see the contract of the operations. */
export interface Pier {
  readonly findStack: (name: string) => Promise<Stack | undefined>;
  /** Starts in the background. The stack has the status `deploying` until it ended. */
  readonly createStack: (name: string, yaml: string) => Promise<string>;
  /** Waits until Compose ended, and throws if a service that others depend on failed. */
  readonly replaceStack: (id: string, yaml: string) => Promise<void>;
  readonly readEnvironment: (id: string) => Promise<Record<string, string>>;
  readonly writeEnvironment: (
    id: string,
    environment: Readonly<Record<string, string>>,
  ) => Promise<void>;
  /** Running containers only. Pier leaves out those that ended. */
  readonly listContainers: () => Promise<Container[]>;
}

interface Send {
  (
    url: URL,
    options: {
      readonly method: string;
      readonly headers: Record<string, string>;
      readonly body?: string;
      readonly signal: AbortSignal;
    },
  ): Promise<Pick<Response, "json" | "ok" | "status">>;
}

interface PierOptions {
  readonly url: string;
  readonly token: string;
  readonly fetch?: Send;
}

// Pulling images and waiting for a migration are part of one request.
const TIMEOUT = 15 * 60_000;

export function createPier({ url, token, fetch: send = fetch }: PierOptions): Pier {
  async function request<T>(
    method: "GET" | "POST" | "PUT",
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    const response = await send(new URL(`/api/v1${path}`, url), {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT),
    }).catch((error: unknown) => {
      throw new PierError("Pier does not answer", undefined, { cause: error });
    });
    if (response.status === 401) throw new PierError("Pier refused the token", 401);
    if (!response.ok) {
      throw new PierError(`Pier answered ${response.status} to ${method} ${path}`, response.status);
    }
    const answer = schema.safeParse(await response.json());
    // The answer can contain secrets, so the error only names the fields.
    if (!answer.success) {
      const fields = answer.error.issues.map((issue) => issue.path.join(".")).join(", ");
      throw new PierError(`Pier gave an unexpected answer to ${method} ${path}: ${fields}`);
    }
    return answer.data;
  }

  return {
    async findStack(name) {
      const stacks = await request("GET", "/stacks", z.array(stackSummarySchema));
      const found = stacks.find((stack) => stack.name === name);
      return found && request("GET", `/stacks/${found.id}`, stackSchema);
    },
    async createStack(name, yaml) {
      const body = { catalog_id: "docker-compose", name, config: { yaml } };
      return (await request("POST", "/resources", createdSchema, body)).id;
    },
    async replaceStack(id, yaml) {
      await request("PUT", `/stacks/${id}`, z.unknown(), { yaml, redeploy: true });
    },
    readEnvironment: (id) => request("GET", `/resources/${id}/env`, environmentSchema),
    async writeEnvironment(id, environment) {
      const body = { env: environment, redeploy: false };
      await request("PUT", `/resources/${id}/env`, z.unknown(), body);
    },
    listContainers: () => request("GET", "/containers", z.array(containerSchema)),
  };
}
