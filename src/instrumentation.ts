export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { loadEnvConfig } = await import("@next/env");
      loadEnvConfig(process.cwd());
    } catch {
      // ignore if @next/env is unavailable
    }
    const { ensureDatabaseReady } = await import("./lib/migrate");
    try {
      await ensureDatabaseReady();
    } catch (err) {
      console.error("[Instrumentation] Failed to initialize database:", err);
    }
  }
}
