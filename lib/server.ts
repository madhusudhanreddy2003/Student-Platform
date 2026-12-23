import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";
import type { Profile } from "./types";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function db() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new HttpError(
      503,
      "Live services are not configured. Use the demo workspace.",
    );
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function assertResult(error: unknown) {
  if (error) {
    console.error("Database operation failed", error);
    throw new HttpError(
      500,
      "The operation could not be completed. Please try again.",
    );
  }
}
export const tokenDigest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export function otpDigest(id: string, code: string) {
  const secret = process.env.OTP_SECRET;
  if (!secret || secret.length < 32)
    throw new HttpError(503, "Email verification is not configured.");
  return createHmac("sha256", secret).update(`${id}:${code}`).digest("hex");
}
export async function rate(key: string, max = 5, seconds = 600) {
  const { data, error } = await db().rpc("take_rate_limit", {
    bucket: tokenDigest(key),
    maximum: max,
    window_seconds: seconds,
  });
  assertResult(error);
  if (!data)
    throw new HttpError(429, "Too many attempts. Please try again later.");
}
export async function event(
  action: string,
  user_id: string | null = null,
  severity = "info",
  message = "",
) {
  const profile = user_id
    ? await db()
        .from("profiles")
        .select("institute_id")
        .eq("id", user_id)
        .maybeSingle()
    : null;
  const { error } = await db()
    .from("events")
    .insert({
      action,
      user_id,
      severity,
      message,
      institute_id: profile?.data?.institute_id ?? null,
    });
  if (error) console.error("Event recording failed", error.code);
}
export async function currentUser(admin = false): Promise<Profile> {
  const token = (await cookies()).get("sp_session")?.value;
  if (!token) throw new HttpError(401, "Please sign in.");
  const { data: s, error } = await db()
    .from("sessions")
    .select("user_id")
    .eq("token_hash", tokenDigest(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  assertResult(error);
  if (!s)
    throw new HttpError(401, "Your session has expired. Please sign in again.");
  const { data: p, error: e } = await db()
    .from("profiles")
    .select("*")
    .eq("id", s.user_id)
    .eq("status", "active")
    .maybeSingle();
  assertResult(e);
  if (!p) throw new HttpError(401, "This account is unavailable.");
  const owner = await db()
    .from("platform_owners")
    .select("user_id")
    .eq("user_id", p.id)
    .maybeSingle();
  assertResult(owner.error);
  p.is_owner = !!owner.data;
  const institute = await db()
    .from("institutes")
    .select("name,active,subscription_expires_at")
    .eq("id", p.institute_id)
    .maybeSingle();
  assertResult(institute.error);
  if (
    !p.is_owner &&
    (!institute.data?.active ||
      (institute.data.subscription_expires_at &&
        Date.parse(institute.data.subscription_expires_at) <= Date.now()))
  )
    throw new HttpError(403, "This institute is unavailable.");
  p.institute_name = institute.data?.name;
  if (admin && p.role !== "admin")
    throw new HttpError(403, "Administrator access required.");
  return p as Profile;
}
export async function currentOwner() {
  const profile = await currentUser();
  if (!profile.is_owner)
    throw new HttpError(403, "SaaS owner access required.");
  return profile;
}
export async function issueSession(user: string) {
  const profile = await db()
    .from("profiles")
    .select("institute_id")
    .eq("id", user)
    .single();
  assertResult(profile.error);
  const token = randomBytes(32).toString("hex");
  const { error } = await db()
    .from("sessions")
    .insert({
      token_hash: tokenDigest(token),
      user_id: user,
      institute_id: profile.data!.institute_id,
      expires_at: new Date(Date.now() + 8 * 3600000).toISOString(),
    });
  assertResult(error);
  (await cookies()).set("sp_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 3600,
  });
}
export async function sendOtp(
  profile: Profile,
  purpose: "signup" | "login" | "download",
  item_id: string | null = null,
) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)
    throw new HttpError(503, "Email delivery is not configured.");
  const institute = await db()
    .from("institutes")
    .select("active,subscription_expires_at")
    .eq("id", profile.institute_id)
    .maybeSingle();
  assertResult(institute.error);
  const owner = await db()
    .from("platform_owners")
    .select("user_id")
    .eq("user_id", profile.id)
    .maybeSingle();
  assertResult(owner.error);
  if (
    !owner.data &&
    (!institute.data?.active ||
      (institute.data.subscription_expires_at &&
        Date.parse(institute.data.subscription_expires_at) <= Date.now()))
  )
    throw new HttpError(403, "This institute is unavailable.");
  await rate(`otp:${profile.id}:${purpose}`, 5, 600);
  const id = randomUUID(),
    code = randomInt(0, 1000000).toString().padStart(6, "0");
  const { error } = await db()
    .from("otp_challenges")
    .insert({
      id,
      user_id: profile.id,
      institute_id: profile.institute_id,
      purpose,
      item_id,
      code_hash: otpDigest(id, code),
      expires_at: new Date(Date.now() + 5 * 60000).toISOString(),
    });
  assertResult(error);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: profile.email,
      subject: `Your Student Platform ${purpose} code`,
      text: `Your ${purpose} verification code is ${code}. It expires in 5 minutes. Do not share this code. If you did not request it, ignore this email.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await db().from("otp_challenges").delete().eq("id", id);
    await event("email.failed", profile.id, "critical");
    throw new HttpError(502, "Could not deliver the email. Please try again.");
  }
  return id;
}
export async function consume(
  id: string,
  code: string,
  purpose: string,
  user?: string,
) {
  const { data, error } = await db().rpc("consume_otp", {
    challenge: id,
    digest: otpDigest(id, code),
    expected_purpose: purpose,
    expected_user: user ?? null,
  });
  assertResult(error);
  if (!data) {
    await event("otp.rejected", user ?? null, "warning");
    throw new HttpError(
      400,
      "Invalid or expired code. Request a new code if needed.",
    );
  }
  return data as string;
}
export function sameOrigin(req: Request) {
  const allowed = process.env.APP_ORIGIN;
  if (!allowed) throw new HttpError(503, "APP_ORIGIN must be configured.");
  if (req.headers.get("origin") !== new URL(allowed).origin)
    throw new HttpError(403, "Request origin is not allowed.");
}
