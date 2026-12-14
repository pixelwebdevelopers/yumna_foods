import "dotenv/config";
import { runMigrationsAndSeed } from "../src/lib/migrate";

async function main() {
  try {
    await runMigrationsAndSeed();
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

main();
