import { tenantTables } from "@/lib/tenant";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import {
  db,
  currentUser,
  HttpError,
  assertResult,
  rate,
  event,
  sendOtp,
  consume,
  issueSession,
  tokenDigest,
  sameOrigin,
} from "@/lib/server";
import {
  credentials,
  registration,
  verification,
  profileInput,
  projectInput,
  materialInput,
  bannerInput,
} from "@/lib/validation";
import type { Profile } from "@/lib/types";
export const runtime = "nodejs";
type Context = { params: Promise<{ path: string[] }> };
const json = (v: unknown, status = 200) =>
  NextResponse.json(v, { status, headers: { "Cache-Control": "no-store" } });
async function handler(req: Request, ctx: Context) {
  try {
    const path = (await ctx.params).path.join("/"),
      method = req.method,
      s = db();
    if (method !== "GET") sameOrigin(req);
    if (path === "auth/reset-password" && method === "POST") {
      const input = z
        .object({
          token: z.string().min(20).max(512),
          password: credentials.shape.password,
        })
        .parse(await req.json());
      await rate(`recovery:${input.token}`, 5, 900);
      const recovery = db();
      const { data, error } = await recovery.auth.verifyOtp({
        token_hash: input.token,
        type: "recovery",
      });
      if (error || !data.user || !data.session)
        throw new HttpError(
          400,
          "This reset link is invalid or expired. Request a new link.",
        );
      const updated = await recovery.auth.updateUser({
        password: input.password,
      });
      if (updated.error)
        throw new HttpError(
          400,
          "Could not update the password. Request a fresh link and choose a different password.",
        );
      const sessions = await s
        .from("sessions")
        .delete()
        .eq("user_id", data.user.id);
      assertResult(sessions.error);
      const challenges = await s
        .from("otp_challenges")
        .delete()
        .eq("user_id", data.user.id);
      assertResult(challenges.error);
      await recovery.auth.signOut({ scope: "global" });
      (await cookies()).delete("sp_session");
      await event("auth.password_reset", data.user.id);
      return json({ ok: true });
    }
    if (path === "auth/login" && method === "POST") {
      const input = credentials.parse(await req.json());
      await rate(`login:${input.email}`, 10, 900);
      // Signing in changes this client's authorization to the user's session.
      // Keep it separate from the server client used for protected tables.
      const { data, error } = await db().auth.signInWithPassword(input);
      if (error || !data.user) {
        await event("login.rejected", null, "warning");
        throw new HttpError(400, "Invalid credentials or unverified account.");
      }
      const { data: p, error: profileError } = await s
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .eq("status", "active")
        .maybeSingle();
      assertResult(profileError);
      if (!p) throw new HttpError(403, "This account is not active.");
      return json({
        challenge_id: await sendOtp(p as Profile, "login"),
        purpose: "login",
      });
    }
    if (path === "auth/register" && method === "POST") {
      const input = registration.parse(await req.json());
      await rate(`register:${input.email}`, 5, 3600);
      const { data: invite, error } = await s
        .from("platform_ids")
        .select("*")
        .eq("id", input.platform_id)
        .eq("email", input.email)
        .is("claimed_by", null)
        .maybeSingle();
      assertResult(error);
      if (!invite)
        throw new HttpError(
          400,
          "Registration is unavailable for these details. Contact your administrator.",
        );
      const { data: u, error: e } = await s.auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: false,
      });
      if (e || !u.user)
        throw new HttpError(
          400,
          "Could not register. An existing account may need verification.",
        );
      const { data: claimed, error: ce } = await s
        .from("platform_ids")
        .update({ claimed_by: u.user.id })
        .eq("id", input.platform_id)
        .is("claimed_by", null)
        .select();
      if (ce || !claimed?.length) {
        await s.auth.admin.deleteUser(u.user.id);
        throw new HttpError(409, "Platform ID already claimed.");
      }
      const { data: p, error: pe } = await s
        .from("profiles")
        .insert({
          id: u.user.id,
          name: invite.admin_name ?? input.name,
          email: input.email,
          phone: input.phone,
          platform_id: input.platform_id,
          institute_id: invite.institute_id,
          role: invite.role,
        })
        .select()
        .single();
      if (pe) {
        await s.auth.admin.deleteUser(u.user.id);
        assertResult(pe);
      }
      try {
        return json({
          challenge_id: await sendOtp(p as Profile, "signup"),
          purpose: "signup",
        });
      } catch (e) {
        await s.auth.admin.deleteUser(u.user.id);
        throw e;
      }
    }
    if (path === "auth/verify" && method === "POST") {
      const input = verification
        .extend({ purpose: z.enum(["signup", "login"]) })
        .parse(await req.json());
      const uid = await consume(input.challenge_id, input.code, input.purpose);
      if (input.purpose === "signup") {
        const { error } = await s.auth.admin.updateUserById(uid, {
          email_confirm: true,
        });
        assertResult(error);
        const { error: e } = await s
          .from("profiles")
          .update({ status: "active" })
          .eq("id", uid)
          .eq("status", "pending");
        assertResult(e);
      }
      const { data: p } = await s
        .from("profiles")
        .select("status,role")
        .eq("id", uid)
        .single();
      if (p?.status !== "active")
        throw new HttpError(403, "This account is not active.");
      await issueSession(uid);
      await event("auth.verified", uid);
      return json({
        ok: true,
        next:
          p.role === "owner"
            ? "/owner"
            : p.role === "admin"
              ? "/admin"
              : "/projects",
      });
    }
    if (path === "auth/resend" && method === "POST") {
      const { challenge_id } = z
        .object({ challenge_id: z.uuid() })
        .parse(await req.json());
      const { data: c } = await s
        .from("otp_challenges")
        .select("*")
        .eq("id", challenge_id)
        .eq("consumed", false)
        .gt("created_at", new Date(Date.now() - 3600000).toISOString())
        .maybeSingle();
      if (!c || c.purpose === "download")
        throw new HttpError(400, "Please start verification again.");
      const { data: p } = await s
        .from("profiles")
        .select("*")
        .eq("id", c.user_id)
        .single();
      if (!p || p.status === "inactive")
        throw new HttpError(403, "Account unavailable.");
      const next = await sendOtp(p as Profile, c.purpose);
      await s.from("otp_challenges").update({ consumed: true }).eq("id", c.id);
      return json({ challenge_id: next });
    }
    if (path === "auth/logout" && method === "POST") {
      const jar = await cookies(),
        t = jar.get("sp_session")?.value;
      if (t) {
        const { error } = await s
          .from("sessions")
          .delete()
          .eq("token_hash", tokenDigest(t));
        assertResult(error);
      }
      jar.delete("sp_session");
      return json({ ok: true });
    }
    const user = await currentUser(path.startsWith("admin/"));
    const tenant = tenantTables(s, user.institute_id!);
    async function ownedFile(bucket: string, path: string) {
      const result = await tenant
        .from("institute_files")
        .select("path")
        .eq("bucket", bucket)
        .eq("path", path)
        .maybeSingle();
      assertResult(result.error);
      if (!result.data) throw new HttpError(403, "File access denied.");
    }
    async function removeOwnedFile(bucket: string, path: string) {
      await ownedFile(bucket, path);
      const removed = await s.storage.from(bucket).remove([path]);
      if (!removed.error) {
        const result = await tenant
          .from("institute_files")
          .delete()
          .eq("bucket", bucket)
          .eq("path", path);
        assertResult(result.error);
      }
    }
    if (path === "admin/institute" && method === "GET") {
      const institute = await s
        .from("institutes")
        .select("*")
        .eq("id", user.institute_id)
        .single();
      const files = await tenant.from("institute_files").select("size_bytes");
      const accounts = await tenant
        .from("platform_ids")
        .select("id", { count: "exact", head: true });
      assertResult(institute.error);
      assertResult(files.error);
      assertResult(accounts.error);
      return json({
        ...institute.data,
        storage_used_bytes: (files.data ?? []).reduce(
          (total, file) => total + Number(file.size_bytes),
          0,
        ),
        accounts_used: accounts.count ?? 0,
      });
    }

    if (user.role === "owner") {
      if (path === "catalog" && method === "GET")
        return json({
          profile: user,
          projects: [],
          materials: [],
          banners: [],
          categories: [],
          technologies: [],
          favorites: [],
        });
      throw new HttpError(
        403,
        "Use the Super Admin workspace to manage institutes.",
      );
    }

    if (path === "catalog" && method === "GET") {
      const results = await Promise.all([
        tenant
          .from("projects")
          .select("*")
          .eq("published", true)
          .order("created_at", { ascending: false }),
        tenant.from("materials").select("*").eq("published", true),
        tenant.from("banners").select("*").eq("published", true),
        tenant.from("categories").select("name"),
        tenant.from("technologies").select("name"),
        tenant.from("favorites").select("item_id,kind").eq("user_id", user.id),
      ]);
      results.forEach((r) => assertResult(r.error));
      const [p, m, b, c, t, f] = results.map((r) => r.data ?? []);
      const now = new Date().toISOString();
      return json({
        profile: user,
        projects: p.map(({ file_path, ...rest }) => ({
          ...rest,
          has_file: !!file_path,
        })),
        materials: m.map(({ file_path, ...rest }) => ({
          ...rest,
          has_file: !!file_path,
        })),
        banners: b.filter(
          (x) =>
            (!x.starts_at || x.starts_at <= now) &&
            (!x.ends_at || x.ends_at >= now),
        ),
        categories: c.map((x) => x.name),
        technologies: t.map((x) => x.name),
        favorites: f.map((x) => `${x.kind}:${x.item_id}`),
      });
    }
    if (path === "favorites" && method === "POST") {
      const i = z
        .object({
          item_id: z.uuid(),
          kind: z.enum(["project", "material"]),
          saved: z.boolean(),
        })
        .parse(await req.json());
      const { data: target } = await tenant
        .from(i.kind === "project" ? "projects" : "materials")
        .select("id")
        .eq("id", i.item_id)
        .eq("published", true)
        .maybeSingle();
      if (!target) throw new HttpError(404, "Item not found.");
      const result = i.saved
        ? await tenant
            .from("favorites")
            .upsert({ user_id: user.id, item_id: i.item_id, kind: i.kind })
        : await tenant
            .from("favorites")
            .delete()
            .eq("user_id", user.id)
            .eq("item_id", i.item_id)
            .eq("kind", i.kind);
      assertResult(result.error);
      return json({ ok: true });
    }
    if (path === "profile" && method === "PATCH") {
      const data = profileInput.parse(await req.json());
      const { error } = await tenant
        .from("profiles")
        .update(data)
        .eq("id", user.id);
      assertResult(error);
      return json({ ok: true });
    }
    if (path === "profile/photo" && method === "DELETE") {
      const { error } = await tenant
        .from("profiles")
        .update({ photo_path: null })
        .eq("id", user.id);
      assertResult(error);
      if (user.photo_path) await removeOwnedFile("avatars", user.photo_path);
      return json({ ok: true });
    }
    if (path === "downloads/request" && method === "POST") {
      const { item_id } = z
        .object({ item_id: z.uuid() })
        .parse(await req.json());
      const { data: p } = await tenant
        .from("projects")
        .select("file_path")
        .eq("id", item_id)
        .eq("published", true)
        .maybeSingle();
      if (!p?.file_path)
        throw new HttpError(404, "No project file is available.");
      return json({ challenge_id: await sendOtp(user, "download", item_id) });
    }
    if (path === "downloads/verify" && method === "POST") {
      const i = verification.parse(await req.json());
      await consume(i.challenge_id, i.code, "download", user.id);
      const { data: c } = await tenant
        .from("otp_challenges")
        .select("item_id")
        .eq("id", i.challenge_id)
        .single();
      const { data: p } = await tenant
        .from("projects")
        .select("file_path")
        .eq("id", c?.item_id)
        .eq("published", true)
        .single();
      if (!p?.file_path) throw new HttpError(404, "File unavailable.");
      await ownedFile("project-files", p.file_path);
      const { data, error } = await s.storage
        .from("project-files")
        .createSignedUrl(p.file_path, 60, { download: true });
      assertResult(error);
      await event("download.authorized", user.id);
      return json({ url: data?.signedUrl });
    }
    if (path === "materials/download" && method === "POST") {
      const { item_id } = z
        .object({ item_id: z.uuid() })
        .parse(await req.json());
      const { data: m } = await tenant
        .from("materials")
        .select("file_path")
        .eq("id", item_id)
        .eq("published", true)
        .maybeSingle();
      if (!m?.file_path) throw new HttpError(404, "File unavailable.");
      await ownedFile("study-materials", m.file_path);
      const { data, error } = await s.storage
        .from("study-materials")
        .createSignedUrl(m.file_path, 60, { download: true });
      assertResult(error);
      await event("material.downloaded", user.id);
      return json({ url: data?.signedUrl });
    }
    if (path === "images" && method === "POST") {
      const i = z
        .object({
          bucket: z.enum(["avatars", "project-images"]),
          path: z.string().max(500),
        })
        .parse(await req.json());
      await ownedFile(i.bucket, i.path);
      if (
        i.bucket === "avatars" &&
        i.path !== user.photo_path &&
        user.role !== "admin"
      )
        throw new HttpError(403, "Image access denied.");
      if (i.bucket === "project-images" && user.role !== "admin") {
        const { data: p } = await tenant
          .from("projects")
          .select("id")
          .eq("published", true)
          .contains("image_paths", [i.path])
          .limit(1);
        if (!p?.length) throw new HttpError(403, "Image access denied.");
      }
      const { data, error } = await s.storage
        .from(i.bucket)
        .createSignedUrl(i.path, 300);
      assertResult(error);
      return json({ url: data?.signedUrl });
    }
    if (path === "uploads" && method === "POST") {
      await rate(`upload:${user.id}`, 30, 600);
      const form = await req.formData(),
        file = form.get("file"),
        bucket = String(form.get("bucket"));
      if (
        !(file instanceof File) ||
        ![
          "avatars",
          "project-images",
          "project-files",
          "study-materials",
        ].includes(bucket)
      )
        throw new HttpError(400, "Choose a valid file and destination.");
      if (bucket !== "avatars" && user.role !== "admin")
        throw new HttpError(403, "Administrator access required.");
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      const allowed =
        bucket === "avatars" || bucket === "project-images"
          ? ["png", "jpg", "jpeg", "webp"]
          : bucket === "project-files"
            ? ["zip"]
            : ["pdf", "doc", "docx", "ppt", "pptx", "txt", "zip"];
      const max =
        bucket === "avatars"
          ? 2
          : bucket === "project-images"
            ? 5
            : bucket === "project-files"
              ? 20
              : 20;
      if (!allowed.includes(ext) || file.size > max * 1024 * 1024 || !file.size)
        throw new HttpError(
          400,
          `Allowed: ${allowed.join(", ")}. Maximum ${max} MB.`,
        );
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bucket === "avatars" || bucket === "project-images") {
        const valid =
          (ext === "png" &&
            bytes[0] === 137 &&
            bytes[1] === 80 &&
            bytes[2] === 78 &&
            bytes[3] === 71) ||
          (["jpg", "jpeg"].includes(ext) &&
            bytes[0] === 255 &&
            bytes[1] === 216 &&
            bytes[2] === 255) ||
          (ext === "webp" &&
            Buffer.from(bytes.slice(0, 4)).toString() === "RIFF" &&
            Buffer.from(bytes.slice(8, 12)).toString() === "WEBP");
        if (!valid)
          throw new HttpError(
            400,
            "Image content does not match its file type.",
          );
      }
      const path = `${user.institute_id}/${user.id}/${randomUUID()}.${ext}`;
      const mime: Record<string, string> = {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        pdf: "application/pdf",
        zip: "application/zip",
        txt: "text/plain",
      };
      const reservation = await tenant
        .from("institute_files")
        .insert({ bucket, path, size_bytes: file.size });
      if (reservation.error?.code === "P0001")
        throw new HttpError(
          409,
          "Your institute's storage or upload limit has been reached.",
        );
      assertResult(reservation.error);
      const { error } = await s.storage.from(bucket).upload(path, bytes, {
        contentType: mime[ext] ?? "application/octet-stream",
        upsert: false,
      });
      if (error) {
        await tenant
          .from("institute_files")
          .delete()
          .eq("bucket", bucket)
          .eq("path", path);
        assertResult(error);
      }
      if (bucket === "avatars") {
        const { error: e } = await tenant
          .from("profiles")
          .update({ photo_path: path })
          .eq("id", user.id);
        assertResult(e);
        if (user.photo_path) await removeOwnedFile("avatars", user.photo_path);
      }
      await event("file.uploaded", user.id);
      return json({ path });
    }
    if (path === "admin/students" && method === "GET") {
      const { data, error } = await tenant
        .from("profiles")
        .select("*")
        .neq("role", "owner")
        .order("created_at", { ascending: false });
      assertResult(error);
      const { data: ids, error: e } = await tenant
        .from("platform_ids")
        .select("*");
      assertResult(e);
      return json({ students: data, platform_ids: ids });
    }
    if (path === "admin/students" && method === "POST") {
      const i = z
        .object({
          id: z.string().trim().min(1).max(64),
          email: z.email().transform((x) => x.toLowerCase()),
        })
        .parse(await req.json());
      const { error } = await tenant.from("platform_ids").insert(i);
      if (error?.code === "P0001")
        throw new HttpError(
          409,
          "Your institute's assigned-account limit has been reached.",
        );
      if (error)
        throw new HttpError(409, "Platform ID or email already assigned.");
      await event("platform_id.assigned", user.id);
      return json({ ok: true });
    }
    if (path === "admin/students" && method === "PATCH") {
      const i = z
        .object({
          id: z.uuid(),
          name: z.string().min(2).max(100),
          phone: z.string().max(30),
          status: z.enum(["active", "inactive"]),
        })
        .parse(await req.json());
      if (i.id === user.id && i.status !== "active")
        throw new HttpError(400, "You cannot deactivate yourself.");
      const { data: target } = await tenant
        .from("profiles")
        .select("status,role")
        .eq("id", i.id)
        .single();
      if (target && target.role !== "student" && i.id !== user.id)
        throw new HttpError(
          403,
          "An institute administrator cannot modify another administrator.",
        );
      if (!target || target.status === "pending")
        throw new HttpError(
          400,
          "Pending accounts must complete email verification.",
        );
      const { id, ...values } = i;
      const { error } = await tenant
        .from("profiles")
        .update(values)
        .eq("id", id);
      assertResult(error);
      if (i.status === "inactive")
        await tenant.from("sessions").delete().eq("user_id", id);
      await event("student.updated", user.id);
      return json({ ok: true });
    }
    if (path === "admin/students" && method === "DELETE") {
      const { id } = z.object({ id: z.uuid() }).parse(await req.json());
      if (id === user.id)
        throw new HttpError(400, "You cannot delete yourself.");
      const target = await tenant
        .from("profiles")
        .select("id,role")
        .eq("id", id)
        .maybeSingle();
      assertResult(target.error);
      if (!target.data) throw new HttpError(404, "Account not found.");
      if (target.data.role !== "student")
        throw new HttpError(
          403,
          "An institute administrator cannot delete another administrator.",
        );
      const { error } = await s.auth.admin.deleteUser(id);
      assertResult(error);
      await event("student.deleted", user.id);
      return json({ ok: true });
    }
    if (path === "admin/events" && method === "GET") {
      const { data, error } = await tenant
        .from("events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      assertResult(error);
      return json({ items: data });
    }
    const table = path.split("/")[1];
    if (
      path.startsWith("admin/") &&
      [
        "projects",
        "materials",
        "banners",
        "categories",
        "technologies",
      ].includes(table)
    ) {
      if (method === "GET") {
        const { data, error } = await tenant.from(table).select("*");
        assertResult(error);
        if (table === "categories" || table === "technologies") {
          const projects = await tenant
            .from("projects")
            .select("category,technologies");
          const materials = await tenant.from("materials").select("technology");
          assertResult(projects.error);
          assertResult(materials.error);
          return json({
            items: (data ?? []).map((row) => ({
              ...row,
              usage_count:
                (projects.data ?? []).filter((p) =>
                  table === "categories"
                    ? p.category === row.name
                    : p.technologies.includes(row.name),
                ).length +
                (table === "technologies"
                  ? (materials.data ?? []).filter(
                      (m) => m.technology === row.name,
                    ).length
                  : 0),
            })),
          });
        }
        return json({ items: data });
      }
      const input = await req.json(),
        taxonomy = ["categories", "technologies"].includes(table);
      if (method === "DELETE") {
        const field = taxonomy ? "name" : "id",
          value = (taxonomy ? z.string().min(1).max(60) : z.uuid()).parse(
            input[field],
          );
        const { error } = await tenant.from(table).delete().eq(field, value);
        if (error?.code === "23503")
          throw new HttpError(
            409,
            "This filter is still in use. Update the affected projects or materials before deleting it.",
          );
        assertResult(error);
        await event(`${table}.deleted`, user.id);
        return json({ ok: true });
      }
      let values: Record<string, unknown> = taxonomy
        ? z.object({ name: z.string().trim().min(1).max(60) }).parse(input)
        : (table === "projects"
            ? projectInput
            : table === "materials"
              ? materialInput
              : bannerInput
          ).parse(input);
      if (table === "banners")
        values = {
          ...values,
          html: sanitizeHtml(String(values.html ?? ""), {
            allowedTags: [
              "p",
              "br",
              "strong",
              "em",
              "ul",
              "ol",
              "li",
              "h2",
              "h3",
              "a",
            ],
            allowedAttributes: { a: ["href", "title"] },
            allowedSchemes: ["https", "mailto"],
          }),
        };
      if (typeof values.file_path === "string" && values.file_path)
        await ownedFile(
          table === "projects" ? "project-files" : "study-materials",
          values.file_path,
        );
      if (Array.isArray(values.image_paths))
        for (const image of values.image_paths)
          await ownedFile("project-images", String(image));
      if (method !== "POST" && method !== "PATCH")
        throw new HttpError(405, "Method not allowed.");
      const result =
        method === "PATCH"
          ? await tenant
              .from(table)
              .update(values)
              .eq(
                taxonomy ? "name" : "id",
                taxonomy
                  ? z.string().parse(input.original_name)
                  : z.uuid().parse(input.id),
              )
          : await tenant.from(table).insert(values);
      if (result.error?.code === "23505")
        throw new HttpError(409, "A filter with this name already exists.");
      assertResult(result.error);
      await event(`${table}.saved`, user.id);
      return json({ ok: true });
    }
    throw new HttpError(404, "Endpoint not found.");
  } catch (e) {
    if (e instanceof z.ZodError)
      return json({ error: e.issues[0]?.message ?? "Invalid input." }, 400);
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json(
      { error: "An unexpected error occurred. Please try again." },
      500,
    );
  }
}
export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
