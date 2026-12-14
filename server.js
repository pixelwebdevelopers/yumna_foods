const { execSync, spawn } = require("child_process");
const path = require("path");

console.log("--- Starting Hostinger Node.js Server (server.js) ---");

// 1. Run migrations and seeders synchronously before booting Next.js
try {
  console.log("Running automatic database migrations and seed...");
  execSync(`"${process.execPath}" "${path.join(__dirname, "scripts", "run-migrations-and-seed.js")}"`, {
    stdio: "inherit",
    cwd: __dirname,
    env: process.env,
  });
  console.log("Database synchronization completed.");
} catch (error) {
  console.error("CRITICAL: Database migration/seeding failed.", error.message);
  process.exit(1);
}

// 2. Start the Next.js production server
console.log("Starting Next.js production server...");
const nextBin = path.join(__dirname, "node_modules", "next", "dist", "bin", "next");

const nextServer = spawn(process.execPath, [nextBin, "start"], {
  stdio: "inherit",
  cwd: __dirname,
  env: process.env,
});

const signals = ["SIGINT", "SIGTERM", "SIGQUIT"];
signals.forEach((signal) => {
  process.on(signal, () => {
    nextServer.kill(signal);
  });
});

nextServer.on("close", (code) => {
  console.log(`Next.js server exited with code ${code}`);
  process.exit(code || 0);
});

nextServer.on("error", (err) => {
  console.error("Failed to start Next.js server:", err);
  process.exit(1);
});
