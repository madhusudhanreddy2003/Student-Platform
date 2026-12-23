import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { inspectConfig } from "../lib/config";

// Node preserves already-set environment variables. Never print secret values.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const config = inspectConfig(process.env);
if (config.mode !== "live") {
  console.error(
    config.mode === "demo"
      ? "Live services are not configured. The app is in demo mode."
      : "Live configuration needs attention:",
  );
  for (const issue of config.issues) console.error(`- ${issue}`);
  process.exit(1);
}
async function main() {
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
      },
    },
  );
  let failed = false;
  for (const table of [
    "institutes",
    "platform_owners",
    "institute_payments",
    "owner_events",
    "institute_files",
    "platform_ids",
    "profiles",
    "categories",
    "technologies",
    "projects",
    "materials",
    "banners",
    "favorites",
    "sessions",
    "otp_challenges",
    "events",
    "rate_limits",
  ]) {
    const { error } = await client
      .from(table)
      .select("*", { head: true })
      .limit(1);
    console.log(`${error ? "FAIL" : "PASS"} database: ${table}`);
    if (error) failed = true;
  }
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) {
    console.error("FAIL storage access");
    failed = true;
  } else
    for (const id of [
      "project-files",
      "study-materials",
      "project-images",
      "avatars",
    ]) {
      const bucket = buckets.find((b) => b.id === id),
        ok = !!bucket && !bucket.public;
      console.log(`${ok ? "PASS" : "FAIL"} private storage: ${id}`);
      if (!ok) failed = true;
    }
  console.log(
    "Email configuration is present. No email was sent; delivery still needs an end-to-end OTP test.",
  );
  if (process.env.EMAIL_FROM?.includes("@resend.dev"))
    console.log(
      "TEST SENDER: Resend limits delivery to the Resend account email. This is not ready for student rollout.",
    );
  if (failed) process.exitCode = 1;
}
main().catch(() => {
  console.error(
    "Live-service checks failed. Check configuration and network access. No credentials were printed.",
  );
  process.exitCode = 1;
});
