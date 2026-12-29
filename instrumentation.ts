export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { startMaintenance } = await import("@/lib/app/maintenance");
    startMaintenance();
  }
}
