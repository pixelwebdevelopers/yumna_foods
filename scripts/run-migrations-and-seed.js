const { execSync } = require("child_process");
const path = require("path");

const allowFail = process.argv.includes("--allow-fail");
const projectDir = path.resolve(__dirname, "..");

try {
  const { loadEnvConfig } = require("@next/env");
  loadEnvConfig(projectDir);
} catch {
  // Fallback to dotenv / process.env
}

console.log("--- Starting Database Migration & Seeding Hook ---");

try {
  const tsxBin = path.join(projectDir, "node_modules", "tsx", "dist", "cli.mjs");
  const migrateScript = path.join(projectDir, "scripts", "migrate.ts");

  execSync(`"${process.execPath}" "${tsxBin}" "${migrateScript}"`, {
    stdio: "inherit",
    cwd: projectDir,
    env: process.env,
  });

  console.log("--- Database Migration & Seeding Hook Finished Successfully ---");
} catch (error) {
  if (allowFail) {
    console.warn(
      "Warning: Database migration/seeding did not complete during build:",
      error.message
    );
    console.warn("Proceeding with build anyway (will retry on server startup)...");
    process.exit(0);
  }
  console.error("CRITICAL: Database migration/seeding failed:", error.message);
  process.exit(1);
}
