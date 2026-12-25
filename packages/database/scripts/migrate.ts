import { createDatabase, migrateToLatest } from "../src/index.ts";
import { readDatabaseUrl } from "./database-url.ts";

const database = createDatabase({
  url: readDatabaseUrl(),
  onError: (error) => console.error(error.message),
});

try {
  const applied = await migrateToLatest(database);
  console.log(applied.length === 0 ? "The schema is current" : `Applied ${applied.join(", ")}`);
} finally {
  await database.destroy();
}
