import type { SupabaseClient } from "@supabase/supabase-js";

// Only this allowlisted table interface is exposed to institute-scoped handlers.
// Predicates are applied before caller filters; payloads cannot choose a tenant.
const tables = new Set([
  "profiles",
  "platform_ids",
  "projects",
  "materials",
  "banners",
  "categories",
  "technologies",
  "favorites",
  "sessions",
  "otp_challenges",
  "events",
  "institute_files",
]);
export function tenantTables(client: SupabaseClient, institute: string) {
  if (!institute) throw new Error("Institute context is required");
  return {
    from(table: string): ReturnType<SupabaseClient["from"]> {
      if (!tables.has(table)) throw new Error("Table is not institute scoped");
      const source = client.from(table);
      const payload = (
        value: Record<string, unknown> | Record<string, unknown>[],
      ) =>
        Array.isArray(value)
          ? value.map((row) => ({ ...row, institute_id: institute }))
          : { ...value, institute_id: institute };
      return {
        select: (...args: Parameters<typeof source.select>) =>
          source.select(...args).eq("institute_id", institute),
        insert: (value: Record<string, unknown> | Record<string, unknown>[]) =>
          source.insert(payload(value)),
        upsert: (value: Record<string, unknown> | Record<string, unknown>[]) =>
          source.upsert(payload(value)),
        update: (value: Record<string, unknown>) =>
          source.update(payload(value)).eq("institute_id", institute),
        delete: () => source.delete().eq("institute_id", institute),
      } as unknown as ReturnType<SupabaseClient["from"]>;
    },
  };
}
