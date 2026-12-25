import { config } from "dotenv";
import { closeDbPools, createDb } from "../src/server/db/client";
import { seedNorthlineStore } from "../src/server/db/seed";

config({ path: ".env.local" });

async function main() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL.");
  }

  const db = createDb(connectionString);
  const result = await seedNorthlineStore(db);
  console.log(
    `Seeded ${result.productCount} products, ${result.variantCount} variants and ${result.orderCount} orders.`,
  );
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(message.replace(/postgresql:\/\/\S+/gi, "[redacted]"));
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPools();
  });
