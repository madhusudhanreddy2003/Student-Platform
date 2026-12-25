import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  currentOwner,
  db,
  sameOrigin,
  rate,
  assertResult,
  HttpError,
} from "@/lib/server";
import {
  instituteInput,
  adminInvitation,
  paymentInput,
  onboardingInput,
} from "@/lib/owner-validation";
export const runtime = "nodejs";
type Context = { params: Promise<{ path: string[] }> };
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
async function handler(req: Request, context: Context) {
  try {
    if (req.method !== "GET") sameOrigin(req);
    const owner = await currentOwner(),
      client = db();
    const path = (await context.params).path.join("/");
    const audit = async (action: string, institute_id: string) => {
      assertResult(
        (
          await client
            .from("owner_events")
            .insert({ actor_id: owner.id, action, institute_id })
        ).error,
      );
    };
    if (path === "dashboard" && req.method === "GET") {
      const results = await Promise.all([
        client.from("institutes").select("*").order("created_at"),
        client
          .from("profiles")
          .select("id,name,email,institute_id,status")
          .eq("role", "admin"),
        client
          .from("institute_payments")
          .select("*")
          .order("paid_at", { ascending: false })
          .limit(100),
        client
          .from("platform_ids")
          .select("id,email,admin_name,institute_id,claimed_by")
          .eq("role", "admin"),
        client
          .from("owner_events")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      results.forEach((result) => assertResult(result.error));
      return json({
        email_test_mode:
          !process.env.EMAIL_FROM ||
          process.env.EMAIL_FROM.includes("@resend.dev"),
        institutes: results[0].data,
        admins: results[1].data,
        payments: results[2].data,
        invitations: results[3].data,
        events: results[4].data,
      });
    }
    await rate(`owner:${owner.id}`, 60, 600);
    if (path === "onboarding" && req.method === "POST") {
      const input = onboardingInput.parse(await req.json());
      const result = await client.rpc("onboard_institute", {
        actor: owner.id,
        request: input,
      });
      if (result.error?.code === "23505")
        throw new HttpError(
          409,
          "This email already has an invitation. Review its existing institute assignment.",
        );
      assertResult(result.error);
      const url = new URL("/signup", process.env.APP_ORIGIN);
      url.searchParams.set("email", result.data.email);
      url.searchParams.set("platform_id", result.data.platform_id);
      url.searchParams.set("name", input.admin_name);
      return json({ ...result.data, signup_url: url.toString() });
    }
    if (path === "institutes" && req.method === "POST") {
      const input = instituteInput.parse(await req.json());
      const created = await client
        .from("institutes")
        .insert(input)
        .select()
        .single();
      assertResult(created.error);
      for (const [table, names] of Object.entries({
        categories: ["Frontend", "Backend", "Database", "Full Stack", "UI/UX"],
        technologies: ["HTML", "CSS", "JavaScript", "React", "Python", "Java"],
      }))
        assertResult(
          (
            await client
              .from(table)
              .insert(
                names.map((name) => ({ name, institute_id: created.data.id })),
              )
          ).error,
        );
      await audit("institute.created", created.data.id);
      return json({ institute: created.data });
    }
    if (path === "institutes" && req.method === "PATCH") {
      const input = instituteInput
        .extend({ id: z.uuid() })
        .parse(await req.json());
      const { id, ...values } = input;
      const changed = await client
        .from("institutes")
        .update(values)
        .eq("id", id)
        .select("id")
        .maybeSingle();
      assertResult(changed.error);
      if (!changed.data) throw new HttpError(404, "Institute not found.");
      await audit("institute.updated", id);
      return json({ ok: true });
    }
    if (path === "admins" && req.method === "POST") {
      const input = adminInvitation.parse(await req.json());
      const id = `ADMIN-${randomUUID()}`;
      const created = await client.from("platform_ids").insert({
        id,
        institute_id: input.institute_id,
        email: input.email,
        admin_name: input.name,
        role: "admin",
      });
      if (created.error?.code === "23505")
        throw new HttpError(
          409,
          "This email already has an account or invitation. Review its existing assignment.",
        );
      if (created.error?.code === "P0001")
        throw new HttpError(
          409,
          "Activate the institute and check its account limit before inviting an admin.",
        );
      assertResult(created.error);
      await audit("admin.invited", input.institute_id);
      return json({
        platform_id: id,
        signup_url: new URL("/signup", process.env.APP_ORIGIN).toString(),
        email: input.email,
      });
    }
    if (path === "payments" && req.method === "POST") {
      const input = paymentInput.parse(await req.json());
      const result = await client
        .from("institute_payments")
        .insert({ ...input, recorded_by: owner.id });
      if (result.error?.code === "23505")
        throw new HttpError(
          409,
          "That payment reference has already been recorded for this institute.",
        );
      assertResult(result.error);
      await audit("payment.recorded", input.institute_id);
      return json({ ok: true });
    }
    throw new HttpError(404, "Owner endpoint not found.");
  } catch (error) {
    if (error instanceof z.ZodError)
      return json({ error: error.issues[0]?.message ?? "Invalid input." }, 400);
    if (error instanceof HttpError)
      return json({ error: error.message }, error.status);
    console.error("Owner operation failed");
    return json({ error: "Unable to complete this operation." }, 500);
  }
}
export { handler as GET, handler as POST, handler as PATCH };
