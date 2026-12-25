import { config } from "dotenv";
import { migrateAndClose } from "../src/server/db/migrate";
import { getTestMigrationUrl } from "../src/server/db/test-database";

config({ path: ".env.local" });

function requireDirectUrl(): string {
  const value = process.env.DATABASE_URL_DIRECT?.trim();
  if (!value) {
    throw new Error("Missing DATABASE_URL_DIRECT.");
  }
  return value;
}

async function main() {
  const useTestDatabase = process.argv.includes("--test");
  const connectionString = useTestDatabase
    ? getTestMigrationUrl()
    : requireDirectUrl();

  await migrateAndClose(connectionString);
  console.log(
    useTestDatabase
      ? "Migrated the test database."
      : "Migrated the development database.",
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(message.replace(/postgresql:\/\/\S+/gi, "[redacted]"));
  process.exitCode = 1;
});
