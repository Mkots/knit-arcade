import { z } from "zod";

import { type Answer, send as sendRequest } from "./send.ts";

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
const metricsSchema = z.object({
  memory_total: z.number(),
  memory_used: z.number(),
  disks: z.array(z.object({ mount: z.string(), total: z.number(), available: z.number() })),
});
const usageSchema = z.object({
  volumes: z.array(z.object({ name: z.string(), size: z.number() })),
});
const healthSchema = z.object({ version: z.string(), docker: z.boolean() });
const domainSchema = z.object({
  id: z.string(),
  domain: z.string(),
  service_id: z.string(),
  compose_service: z.string().nullable(),
  is_active: z.boolean(),
});
const createdSchema = z.object({ id: z.string() });
const sourceSchema = z.object({
  git_repo_url: z.string().nullable(),
  build_strategy: z.string().nullable(),
  root_path: z.string().nullable(),
  compose_path: z.string().nullable(),
  deploy_strategy: z.string(),
  git_tag_pattern: z.string().nullable(),
  last_deployed_tag: z.string().nullable(),
});
const startedSchema = z.object({ deployment_id: z.string() });
const deploymentSchema = z.object({ status: z.string(), build_log: z.string().nullable() });

type Stack = z.infer<typeof stackSchema>;
type Container = z.infer<typeof containerSchema>;
type Metrics = z.infer<typeof metricsSchema>;
type Usage = z.infer<typeof usageSchema>;
type Health = z.infer<typeof healthSchema>;
type Domain = z.infer<typeof domainSchema>;
type Source = z.infer<typeof sourceSchema>;
type TagDeployment = z.infer<typeof deploymentSchema>;

/** Pier refused a request, or could not be reached. The message never contains the request. */
export class PierError extends Error {
  override readonly name = "PierError";
  readonly status: number | undefined;

  constructor(message: string, status?: number, options?: ErrorOptions) {
    super(message, options);
    this.status = status;
  }
}

/** The part of the API of Pier 1.10.0 that Knit Arcade uses, see the contract of the operations. */
export interface Pier {
  readonly findStack: (name: string) => Promise<Stack | undefined>;
  /** Starts in the background. The stack has the status `deploying` until it ended. */
  readonly createStack: (name: string, yaml: string) => Promise<string>;
  /** Waits until Compose ended, and throws if a service that others depend on failed. */
  readonly replaceStack: (id: string, yaml: string) => Promise<void>;
  /** Only changes what Pier remembers, and no container. */
  readonly storeStack: (id: string, yaml: string) => Promise<void>;
  /** The connection of a stack to a Git repository. Its fields are empty if there is none. */
  readonly readSource: (id: string) => Promise<Source>;
  readonly writeSource: (id: string, source: Omit<Source, "last_deployed_tag">) => Promise<void>;
  /** After this, a push to the repository does not deploy the stack. */
  readonly disableAutomaticDeployment: (id: string) => Promise<void>;
  /** Starts in the background, and returns the name of the deployment. */
  readonly startDeployment: (id: string, tag: string) => Promise<string>;
  readonly readDeployment: (id: string, deployment: string) => Promise<TagDeployment>;
  readonly readEnvironment: (id: string) => Promise<Record<string, string>>;
  readonly writeEnvironment: (
    id: string,
    environment: Readonly<Record<string, string>>,
  ) => Promise<void>;
  /** Running containers only. Pier leaves out those that ended. */
  readonly listContainers: () => Promise<Container[]>;
  /** Also works for a container that ended. */
  readonly readLogs: (container: string, lines: number) => Promise<string[]>;
  readonly readMetrics: () => Promise<Metrics>;
  /** Measures every volume, so it takes a moment. */
  readonly readUsage: () => Promise<Usage>;
  readonly readHealth: () => Promise<Health>;
  readonly listDomains: () => Promise<Domain[]>;
  /** The name has no route until it is activated. */
  readonly createDomain: (domain: string, stackId: string, service: string) => Promise<string>;
  /** Adds the route, and orders the certificate. */
  readonly activateDomain: (id: string) => Promise<void>;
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
  ): Promise<Answer>;
}

interface PierOptions {
  readonly url: string;
  readonly token: string;
  readonly fetch?: Send;
}

// Pulling images and waiting for a migration are part of one request. The jobs in GitHub have 30 minutes and more.
const TIMEOUT = 25 * 60_000;

export function createPier({ url, token, fetch: send = sendRequest }: PierOptions): Pier {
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
    async storeStack(id, yaml) {
      await request("PUT", `/stacks/${id}`, z.unknown(), { yaml, redeploy: false });
    },
    readSource: (id) => request("GET", `/resources/${id}/git`, sourceSchema),
    async writeSource(id, source) {
      await request("PUT", `/resources/${id}/git`, z.unknown(), source);
    },
    async disableAutomaticDeployment(id) {
      await request("PUT", `/resources/${id}/settings`, z.unknown(), { auto_deploy: false });
    },
    async startDeployment(id, tag) {
      const path = `/services/${id}/deploy`;
      return (await request("POST", path, startedSchema, { tag, message: "Release" }))
        .deployment_id;
    },
    readDeployment: (id, deployment) =>
      request("GET", `/resources/${id}/deployments/${deployment}`, deploymentSchema),
    readEnvironment: (id) => request("GET", `/resources/${id}/env`, environmentSchema),
    async writeEnvironment(id, environment) {
      const body = { env: environment, redeploy: false };
      await request("PUT", `/resources/${id}/env`, z.unknown(), body);
    },
    listContainers: () => request("GET", "/containers", z.array(containerSchema)),
    readLogs: (container, lines) =>
      request("GET", `/containers/${container}/logs?tail=${lines}`, z.array(z.string())),
    readMetrics: () => request("GET", "/system/metrics", metricsSchema),
    readUsage: () => request("GET", "/system/disk-usage", usageSchema),
    readHealth: () => request("GET", "/health", healthSchema),
    listDomains: () => request("GET", "/domains", z.array(domainSchema)),
    async createDomain(domain, stackId, service) {
      const body = { domain, service_id: stackId, compose_service: service };
      return (await request("POST", "/domains", createdSchema, body)).id;
    },
    async activateDomain(id) {
      await request("POST", `/domains/${id}/activate`, z.unknown(), {});
    },
  };
}
