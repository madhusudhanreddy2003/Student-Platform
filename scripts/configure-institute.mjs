// Operator-only pilot setup. Run with --env-file=.env.local --use-env-proxy.
// Does not send email, create a password, or activate an unverified account.
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
const [id, name, adminEmail] = process.argv.slice(2);
if (!id || !name || !adminEmail?.includes("@"))
  throw new Error(
    "Usage: configure-institute.mjs INSTITUTE_ID NAME ADMIN_EMAIL",
  );
const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false } },
);
const target = await db.from("institutes").select("id").eq("id", id).single();
if (target.error) throw new Error("Institute not found");
const invitation = `ADMIN-${randomUUID()}`;
const assigned = await db
  .from("platform_ids")
  .select("id,role")
  .eq("institute_id", id)
  .eq("email", adminEmail.toLowerCase())
  .maybeSingle();
if (assigned.error || (assigned.data && assigned.data.role !== "admin"))
  throw new Error(
    "Review existing account assignment before provisioning an administrator",
  );
// Temporarily inactive institutes must be enabled before their capacity trigger accepts invitations.
const updated = await db
  .from("institutes")
  .update({ name, active: true })
  .eq("id", id);
if (updated.error) throw new Error("Could not configure institute");
if (!assigned.data) {
  const result = await db.from("platform_ids").insert({
    id: invitation,
    institute_id: id,
    email: adminEmail.toLowerCase(),
    role: "admin",
  });
  if (result.error)
    throw new Error(
      "Could not create administrator invitation; check whether the email is already assigned",
    );
}
for (const [table, names] of Object.entries({
  categories: ["Frontend", "Backend", "Database", "Full Stack", "UI/UX"],
  technologies: ["HTML", "CSS", "JavaScript", "React", "Python", "Java"],
})) {
  const result = await db.from(table).upsert(
    names.map((name) => ({ institute_id: id, name })),
    { onConflict: "institute_id,name", ignoreDuplicates: true },
  );
  if (result.error) throw new Error("Could not seed institute filters");
}
console.log(
  "Institute configured. Administrator Platform ID:",
  assigned.data?.id ?? invitation,
);
console.log(
  "The administrator must register and verify their email before receiving access.",
);
