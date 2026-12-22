// Run with --env-file=.env.local --use-env-proxy. Never print the reset link.
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2];
if (!email || !email.includes("@"))
  throw new Error("Provide the account email.");
const client = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const { data, error } = await client.auth.admin.generateLink({
  type: "recovery",
  email,
});
if (error || !data.properties?.hashed_token)
  throw new Error("Could not generate the recovery link.");
const link = new URL("/reset-password", process.env.APP_ORIGIN);
link.hash = new URLSearchParams({
  token: data.properties.hashed_token,
}).toString();
const response = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: "Reset your Student Platform password",
    text: `You requested a password reset. Open this one-time link to choose a new password:\n\n${link}\n\nKeep this link private. If it expires, request another reset. If you did not request this, ignore this email.`,
  }),
  signal: AbortSignal.timeout(15000),
});
if (!response.ok)
  throw new Error(`Email submission failed (HTTP ${response.status}).`);
console.log(
  "Password-reset email accepted by Resend. No reset token or password was printed.",
);
