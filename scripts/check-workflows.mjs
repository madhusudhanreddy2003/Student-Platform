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
async function user(role) {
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
      .insert({ id: platform, email, claimed_by: created.id }),
  );
  ok(
    await db.from("profiles").insert({
      id: created.id,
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
      token_hash: createHash("sha256").update(token).digest("hex"),
      expires_at: new Date(Date.now() + 600000).toISOString(),
    }),
  );
  return { id: created.id, token };
}
try {
  const admin = await user("admin"),
    student = await user("student"),
    other = await user("student");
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
    category: ok(await db.from("categories").select("name").limit(1).single())
      .name,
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
  const link = await call(student, "materials/download", "POST", {
    item_id: material.id,
  });
  assert.equal(await (await fetch(link.url)).text(), tag);
  console.log("PASS private material upload and signed download");
  const zipPath = `${admin.id}/${tag}.zip`;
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
} finally {
  for (const [table, id] of records.reverse())
    ok(await db.from(table).delete().eq("id", id));
  for (const [bucket, path] of files)
    ok(await db.storage.from(bucket).remove([path]));
  for (const id of users) {
    ok(await db.from("events").delete().eq("user_id", id));
    ok(await db.auth.admin.deleteUser(id));
  }
  for (const id of ids) ok(await db.from("platform_ids").delete().eq("id", id));
  console.log("Temporary workflow accounts, content, and files removed.");
}
