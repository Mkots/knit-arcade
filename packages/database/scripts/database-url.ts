import { z } from "zod";

const environmentSchema = z.object({ DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }) });

export function readDatabaseUrl(): string {
  const environment = environmentSchema.safeParse(process.env);
  if (!environment.success) {
    throw new Error(`Invalid configuration\n${z.prettifyError(environment.error)}`);
  }
  return environment.data.DATABASE_URL;
}
