// Live integration checks: creates isolated fixtures and removes them afterward.
// Uses server-created test sessions; does not test email delivery or password login.
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash, createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
const db = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const users = [],
  ids = [],
  files = [],
  records = [];
const institutes = [];
let institute;
const tag = `workflow-${randomUUID()}`;
const ok = (result) => {
  if (result.error) throw new Error(result.error.message);
  return result.data;
};
async function call(user, path, method = "GET", body, status = 200) {
  const response = await fetch(`${base}/api/${path}`, {
    method,
    headers: {
      Origin: process.env.APP_ORIGIN,
      ...(user ? { Cookie: `sp_session=${user.token}` } : {}),
      ...(body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
    },
    body:
      body instanceof FormData
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  assert.equal(
    response.status,
    status,
    `${method} ${path}: ${data.error ?? response.status}`,
  );
  return data;
}
async function user(role, institute_id = institute) {
  const email = `${tag}-${role}-${users.length}@example.invalid`;
  const created = ok(
    await db.auth.admin.createUser({
      email,
      password: randomBytes(24).toString("hex"),
      email_confirm: true,
    }),
  ).user;
  users.push(created.id);
  const platform = `${tag}-${users.length}`;
  ids.push(platform);
  ok(
    await db
      .from("platform_ids")
      .insert({ id: platform, email, claimed_by: created.id, institute_id }),
  );
  ok(
    await db.from("profiles").insert({
      id: created.id,
      institute_id,
      email,
      name: "Workflow test",
      platform_id: platform,
      role,
      status: "active",
    }),
  );
  const token = randomBytes(32).toString("hex");
  ok(
    await db.from("sessions").insert({
      user_id: created.id,
      institute_id,
      token_hash: createHash("sha256").update(token).digest("hex"),
      expires_at: new Date(Date.now() + 600000).toISOString(),
    }),
  );
  return { id: created.id, token };
}
try {
  for (let i = 0; i < 2; i++)
    institutes.push(
      ok(
        await db
          .from("institutes")
          .insert({ name: tag + "-" + i })
          .select("id")
          .single(),
      ).id,
    );
  institute = institutes[0];
  for (const id of institutes)
    ok(
      await db.from("categories").insert({ name: "Testing", institute_id: id }),
    );
  const outsider = await user("admin", institutes[1]);
  const admin = await user("admin"),
    student = await user("student"),
    other = await user("student");
  await call(null, "owner/dashboard", "GET", undefined, 401);
  for (const actor of [admin, student, outsider])
    await call(actor, "owner/dashboard", "GET", undefined, 403);
  await call(
    admin,
    "owner/admins",
    "POST",
    {
      institute_id: institute,
      name: "Escalation",
      email: `${tag}-denied@example.invalid`,
    },
    403,
  );
  const owner = await user("owner");
  ok(await db.from("platform_owners").insert({ user_id: owner.id }));
  await call(owner, "admin/students", "GET", undefined, 403);
  assert.equal((await call(owner, "catalog")).projects.length, 0);
  await call(
    admin,
    "admin/students",
    "PATCH",
    { id: owner.id, name: "Denied", phone: "", status: "inactive" },
    403,
  );
  await call(admin, "admin/students", "DELETE", { id: owner.id }, 403);
  await call(owner, "owner/dashboard");
  const onboardBody = {
    request_id: randomUUID(),
    name: tag + "-onboard",
    admin_name: "New Admin",
    email: tag + "-onboard@example.invalid",
    plan_type: "trial",
    storage_limit_bytes: 300000000,
    student_limit: 100,
    upload_limit_bytes: 20000000,
    subscription_expires_at: new Date(Date.now() + 86400000).toISOString(),
  };
  const onboarded = await call(owner, "owner/onboarding", "POST", onboardBody);
  institutes.push(onboarded.institute_id);
  ids.push(onboarded.platform_id);
  assert.deepEqual(
    await call(owner, "owner/onboarding", "POST", onboardBody),
    onboarded,
  );
  assert(new URL(onboarded.signup_url).searchParams.get("platform_id"));
  console.log(
    "PASS owner-only workspace and atomic retry-safe client onboarding",
  );
  const newInstitute = await call(owner, "owner/institutes", "POST", {
    name: tag + "-created",
    active: false,
    storage_limit_bytes: 300000000,
    student_limit: 100,
    upload_limit_bytes: 20000000,
    subscription_expires_at: null,
  });
  institutes.push(newInstitute.institute.id);
  assert.equal(newInstitute.institute.active, false);
  assert(
    ok(
      await db
        .from("categories")
        .select("name")
        .eq("institute_id", newInstitute.institute.id),
    ).length > 0,
  );
  const invitation = await call(owner, "owner/admins", "POST", {
    institute_id: institute,
    name: "Invited administrator",
    email: `${tag}-invited@example.invalid`,
  });
  ids.push(invitation.platform_id);
  const invited = ok(
    await db
      .from("platform_ids")
      .select("role,admin_name")
      .eq("id", invitation.platform_id)
      .single(),
  );
  assert.equal(invited.role, "admin");
  assert.equal(invited.admin_name, "Invited administrator");
  const payment = {
    institute_id: institute,
    amount_minor: 12345,
    currency: "INR",
    paid_at: new Date().toISOString(),
    reference: tag,
  };
  await call(owner, "owner/payments", "POST", payment);
  await call(owner, "owner/payments", "POST", payment, 409);
  const limits = {
    id: institutes[1],
    name: tag + "-second",
    active: true,
    storage_limit_bytes: 300000000,
    student_limit: 100,
    upload_limit_bytes: 20000000,
    subscription_expires_at: "2020-01-01T00:00:00Z",
  };
  await call(owner, "owner/institutes", "PATCH", limits);
  await call(outsider, "catalog", "GET", undefined, 403);
  await call(owner, "owner/institutes", "PATCH", {
    ...limits,
    subscription_expires_at: null,
  });
  console.log(
    "PASS owner role enforcement, admin invitations, duplicate-payment prevention, and subscription expiry",
  );
  for (const table of [
    "projects",
    "materials",
    "students",
    "banners",
    "categories",
    "technologies",
    "events",
  ]) {
    await call(null, `admin/${table}`, "GET", undefined, 401);
    await call(student, `admin/${table}`, "GET", undefined, 403);
  }
  console.log("PASS admin routes deny signed-out and student access");
  const project = {
    title: tag,
    summary: "Temporary integration check",
    category: "Testing",
    technologies: [],
    problem: "",
    introduction: "",
    requirements: "",
    architecture: "",
    published: false,
  };
  await call(admin, "admin/projects", "POST", project);
  const row = ok(
    await db.from("projects").select("id").eq("title", tag).single(),
  );
  records.push(["projects", row.id]);
  assert(
    !(await call(student, "catalog")).projects.some((p) => p.id === row.id),
  );
  await call(admin, "admin/projects", "PATCH", {
    ...project,
    id: row.id,
    published: true,
  });
  assert(
    (await call(student, "catalog")).projects.some((p) => p.id === row.id),
  );
  assert(
    !(await call(outsider, "catalog")).projects.some((p) => p.id === row.id),
  );
  await call(outsider, "admin/projects", "DELETE", { id: row.id });
  assert(ok(await db.from("projects").select("id").eq("id", row.id).single()));
  await call(outsider, "admin/students", "DELETE", { id: student.id }, 404);
  console.log("PASS cross-institute catalog and admin mutations are isolated");
  await call(student, "favorites", "POST", {
    item_id: row.id,
    kind: "project",
    saved: true,
  });
  assert(
    (await call(student, "catalog")).favorites.includes(`project:${row.id}`),
  );
  assert(
    !(await call(other, "catalog")).favorites.includes(`project:${row.id}`),
  );
  console.log("PASS project publish visibility and isolated favorites");
  const form = new FormData();
  form.set("bucket", "study-materials");
  form.set("file", new Blob([tag]), "check.txt");
  await call(student, "uploads", "POST", form, 403);
  const upload = await call(admin, "uploads", "POST", form);
  files.push(["study-materials", upload.path]);
  await call(admin, "admin/materials", "POST", {
    title: tag,
    description: "Temporary check",
    technology: "Testing",
    format: "TXT",
    file_path: upload.path,
    published: true,
  });
  const material = ok(
    await db.from("materials").select("id").eq("title", tag).single(),
  );
  records.push(["materials", material.id]);
  await call(
    outsider,
    "materials/download",
    "POST",
    { item_id: material.id },
    404,
  );
  await call(
    outsider,
    "images",
    "POST",
    { bucket: "project-images", path: upload.path },
    403,
  );
  await call(
    outsider,
    "admin/materials",
    "POST",
    {
      title: tag,
      description: "",
      technology: "Testing",
      format: "TXT",
      file_path: upload.path,
      published: true,
    },
    403,
  );
  const link = await call(student, "materials/download", "POST", {
    item_id: material.id,
  });
  assert.equal(await (await fetch(link.url)).text(), tag);
  console.log("PASS private material upload and signed download");
  const zipPath = `${institute}/${admin.id}/${tag}.zip`;
  ok(
    await db.from("institute_files").insert({
      institute_id: institute,
      bucket: "project-files",
      path: zipPath,
      size_bytes: 22,
    }),
  );
  files.push(["project-files", zipPath]);
  ok(
    await db.storage
      .from("project-files")
      .upload(
        zipPath,
        new Uint8Array([80, 75, 5, 6, ...new Array(18).fill(0)]),
        { contentType: "application/zip" },
      ),
  );
  ok(await db.from("projects").update({ file_path: zipPath }).eq("id", row.id));
  const challenge = randomUUID(),
    code = "836291";
  ok(
    await db.from("otp_challenges").insert({
      id: challenge,
      institute_id: institute,
      user_id: student.id,
      purpose: "download",
      item_id: row.id,
      code_hash: createHmac("sha256", process.env.OTP_SECRET)
        .update(`${challenge}:${code}`)
        .digest("hex"),
      expires_at: new Date(Date.now() + 300000).toISOString(),
    }),
  );
  await call(
    other,
    "downloads/verify",
    "POST",
    { challenge_id: challenge, code },
    400,
  );
  const download = await call(student, "downloads/verify", "POST", {
    challenge_id: challenge,
    code,
  });
  assert.equal((await fetch(download.url)).status, 200);
  await call(
    student,
    "downloads/verify",
    "POST",
    { challenge_id: challenge, code },
    400,
  );
  console.log(
    "PASS download code ownership, signed file access, and single use",
  );
  await call(admin, "admin/students", "PATCH", {
    id: student.id,
    name: "Workflow test",
    phone: "",
    status: "inactive",
  });
  await call(student, "catalog", "GET", undefined, 401);
  await call(admin, "admin/students", "DELETE", { id: admin.id }, 400);
  console.log("PASS deactivation revokes access and admin cannot delete self");
  ok(
    await db
      .from("institutes")
      .update({ storage_limit_bytes: 1 })
      .eq("id", institute),
  );
  await call(admin, "uploads", "POST", form, 409);
  ok(
    await db
      .from("institutes")
      .update({ active: false })
      .eq("id", institutes[1]),
  );
  await call(outsider, "catalog", "GET", undefined, 403);
  console.log("PASS storage quota enforcement and disabled institute denial");
} finally {
  for (const [table, id] of records.reverse())
    ok(await db.from(table).delete().eq("id", id));
  for (const [bucket, path] of files)
    ok(await db.storage.from(bucket).remove([path]));
  for (const id of users) {
    ok(await db.from("owner_events").delete().eq("actor_id", id));
    ok(await db.from("institute_payments").delete().eq("recorded_by", id));
    ok(await db.from("events").delete().eq("user_id", id));
    ok(await db.auth.admin.deleteUser(id));
  }
  for (const id of ids) ok(await db.from("platform_ids").delete().eq("id", id));
  for (const id of institutes) {
    ok(await db.from("institute_files").delete().eq("institute_id", id));
    ok(await db.from("categories").delete().eq("institute_id", id));
    ok(await db.from("technologies").delete().eq("institute_id", id));
    ok(await db.from("institutes").delete().eq("id", id));
  }
  console.log(
    "Temporary workflow accounts, institutes, content, and files removed.",
  );
}
