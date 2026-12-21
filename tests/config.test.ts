import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectConfig } from "../lib/config";
const configured = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "example-secret",
  RESEND_API_KEY: "example-mail-key",
  EMAIL_FROM: "Student Platform <onboarding@resend.dev>",
  APP_ORIGIN: "https://students.example.com",
  OTP_SECRET: "x".repeat(32),
};
test("no credentials selects demo, partial credentials never silently select demo", () => {
  assert.equal(inspectConfig({}).mode, "demo");
  assert.equal(
    inspectConfig({ SUPABASE_URL: configured.SUPABASE_URL }).mode,
    "incomplete",
  );
  assert.equal(inspectConfig(configured).mode, "live");
});
test("production rejects HTTP and configuration rejects URL credentials and short secrets", () => {
  assert.equal(
    inspectConfig({ ...configured, APP_ORIGIN: "http://localhost:3000" }).mode,
    "live",
  );
  assert.equal(
    inspectConfig({
      ...configured,
      APP_ORIGIN: "http://localhost:3000",
      NODE_ENV: "production",
    }).mode,
    "incomplete",
  );
  assert.equal(
    inspectConfig({
      ...configured,
      SUPABASE_URL: "https://user:password@example.com",
      OTP_SECRET: "short",
    }).mode,
    "incomplete",
  );
  assert.equal(
    inspectConfig({
      ...configured,
      EMAIL_FROM: "Student <noreply@your-verified-domain.com>",
    }).mode,
    "incomplete",
  );
});
test("validation messages do not reveal credential values", () => {
  const result = inspectConfig({
    ...configured,
    SUPABASE_URL: "https://user:secret-value@example.com",
    OTP_SECRET: "private-value",
  });
  assert.ok(!JSON.stringify(result).includes("secret-value"));
  assert.ok(!JSON.stringify(result).includes("private-value"));
});
