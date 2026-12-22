// Prepare ignored local configuration without displaying or overwriting secrets.
import fs from "node:fs";
import { randomBytes } from "node:crypto";
const [supabaseUrl, appOrigin] = process.argv.slice(2);
if (!supabaseUrl || !appOrigin)
  throw new Error("Pass the Supabase URL and application origin.");
for (const value of [supabaseUrl, appOrigin])
  if (new URL(value).protocol !== "https:")
    throw new Error("HTTPS is required.");
const path = ".env.local";
const existing = fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "";
const defaults = {
  SUPABASE_URL: supabaseUrl,
  APP_ORIGIN: appOrigin,
  EMAIL_FROM: "Student Platform <onboarding@resend.dev>",
  OTP_SECRET: randomBytes(32).toString("hex"),
};
const additions = Object.entries(defaults).filter(
  ([key]) =>
    !process.env[key] && !new RegExp(`^\\s*${key}\\s*=`, "m").test(existing),
);
if (additions.length) {
  fs.writeFileSync(
    path,
    existing +
      (existing && !existing.endsWith("\n") ? "\n" : "") +
      additions
        .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
        .join("\n") +
      "\n",
    { mode: 0o600 },
  );
  fs.chmodSync(path, 0o600);
}
console.log(
  "Prepared local settings:",
  additions.map(([key]) => key).join(", ") || "already configured",
);
console.log("No secret values were printed.");
