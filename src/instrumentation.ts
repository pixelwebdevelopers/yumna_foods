export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureDatabaseReady } = await import("./lib/migrate");
    try {
      await ensureDatabaseReady();
    } catch (err) {
      console.error("[Instrumentation] Failed to initialize database:", err);
    }
  }
}
