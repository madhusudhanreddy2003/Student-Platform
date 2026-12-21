export const requiredSettings = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "APP_ORIGIN",
  "OTP_SECRET",
] as const;

export function inspectConfig(env: Record<string, string | undefined>) {
  const issues: string[] = [];
  const liveRequested = Boolean(
    env.SUPABASE_URL || env.SUPABASE_SERVICE_ROLE_KEY || env.RESEND_API_KEY,
  );
  if (!liveRequested) return { mode: "demo" as const, issues };
  for (const key of requiredSettings)
    if (!env[key]?.trim()) issues.push(`${key} is missing`);
  for (const key of ["SUPABASE_URL", "APP_ORIGIN"]) {
    if (!env[key]) continue;
    try {
      const url = new URL(env[key]);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (url.protocol !== "https:" && !(local && url.protocol === "http:"))
        issues.push(`${key} must use HTTPS (HTTP is allowed on localhost)`);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        url.pathname !== "/"
      )
        issues.push(
          `${key} must be an origin without credentials, path, query, or fragment`,
        );
      if (
        key === "APP_ORIGIN" &&
        env.NODE_ENV === "production" &&
        url.protocol !== "https:"
      )
        issues.push(
          "APP_ORIGIN must use HTTPS in production for Secure session cookies",
        );
    } catch {
      issues.push(`${key} must be a valid URL`);
    }
  }
  if (env.OTP_SECRET && env.OTP_SECRET.length < 32)
    issues.push("OTP_SECRET must contain at least 32 characters");
  if (
    env.EMAIL_FROM &&
    !/^[^<>\s]+@[^<>\s]+\.[^<>\s]+$/.test(env.EMAIL_FROM) &&
    !/^[^<>]+<[^<>\s]+@[^<>\s]+\.[^<>\s]+>$/.test(env.EMAIL_FROM)
  )
    issues.push("EMAIL_FROM must be an email address or Name <email@domain>");
  if (env.EMAIL_FROM?.includes("your-verified-domain.com"))
    issues.push("EMAIL_FROM still contains the example sender domain");
  return {
    mode: issues.length ? ("incomplete" as const) : ("live" as const),
    issues,
  };
}
