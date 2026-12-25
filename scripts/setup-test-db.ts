import { config } from "dotenv";
import { appendFileSync, readFileSync } from "node:fs";
import pg from "pg";

config({ path: ".env.local" });

const TEST_DB_NAME = "storehand_test";

function requireValue(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing ${name}.`);
  }
  return value;
}

function withDatabaseName(connectionString: string, databaseName: string): string {
  const url = new URL(connectionString);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function envFileHasKey(contents: string, key: string): boolean {
  return contents.split(/\r?\n/).some((line) => line.startsWith(`${key}=`));
}

async function main() {
  const directUrl = requireValue("DATABASE_URL_DIRECT");
  const pooledUrl = requireValue("DATABASE_URL");
  const admin = new pg.Client({ connectionString: directUrl });

  try {
    await admin.connect();
    const existing = await admin.query<{ exists: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = $1) AS exists",
      [TEST_DB_NAME],
    );

    if (!existing.rows[0]?.exists) {
      await admin.query(`CREATE DATABASE ${TEST_DB_NAME}`);
      console.log(`Created database ${TEST_DB_NAME}.`);
    } else {
      console.log(`Database ${TEST_DB_NAME} already exists.`);
    }
  } finally {
    await admin.end().catch(() => undefined);
  }

  const envPath = ".env.local";
  const current = readFileSync(envPath, "utf8");
  if (envFileHasKey(current, "TEST_DATABASE_URL")) {
    console.log("TEST_DATABASE_URL is already set. Existing values were left unchanged.");
    return;
  }

  const testUrl = withDatabaseName(pooledUrl, TEST_DB_NAME);
  const prefix = current.endsWith("\n") || current.length === 0 ? "" : "\n";
  appendFileSync(envPath, `${prefix}TEST_DATABASE_URL=${testUrl}\n`, "utf8");
  console.log("Added TEST_DATABASE_URL to .env.local.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(message.replace(/postgresql:\/\/\S+/gi, "[redacted]"));
  process.exitCode = 1;
});
