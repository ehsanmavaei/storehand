import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

const migrationUrl = process.env.DATABASE_URL_DIRECT?.trim();

if (!migrationUrl) {
  throw new Error(
    "Missing DATABASE_URL_DIRECT. Migrations use the direct database address.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: migrationUrl,
  },
});
