import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { onboardingInput } from "../lib/owner-validation";
const input = {
  request_id: "11111111-1111-4111-8111-111111111111",
  name: "Test Institute",
  admin_name: "Admin User",
  email: "admin@example.com",
  plan_type: "trial",
  storage_limit_bytes: 300000000,
  student_limit: 100,
  upload_limit_bytes: 20000000,
  subscription_expires_at: "2099-01-01T00:00:00Z",
};
test("onboarding requires future expiry and received-payment details for paid plans", () => {
  assert(onboardingInput.safeParse(input).success);
  assert(
    !onboardingInput.safeParse({ ...input, subscription_expires_at: null })
      .success,
  );
  assert(!onboardingInput.safeParse({ ...input, plan_type: "paid" }).success);
});
test("onboarding is owner-only, atomic, and retry-safe", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);create table storage.objects(bucket_id text,name text,metadata jsonb);`,
    );
    for (const file of [
      "001_platform",
      "002_technology_references",
      "003_institute_pilot",
      "004_institute_admin_invites",
      "005_platform_owner",
      "006_project_sources",
      "007_client_onboarding",
    ])
      await db.exec(
        (
          await readFile(
            new URL(`../supabase/migrations/${file}.sql`, import.meta.url),
            "utf8",
          )
        ).replace("create extension if not exists pgcrypto;", ""),
      );
    const owner = "22222222-2222-4222-8222-222222222222";
    await assert.rejects(
      db.query("select onboard_institute($1,$2)", [owner, input]),
      /Owner access/,
    );
    await db.query("insert into auth.users values ($1)", [owner]);
    await db.query("insert into platform_owners(user_id) values ($1)", [owner]);
    const first = await db.query("select onboard_institute($1,$2) result", [
      owner,
      input,
    ]);
    const retry = await db.query("select onboard_institute($1,$2) result", [
      owner,
      input,
    ]);
    assert.deepEqual(retry.rows, first.rows);
    const count = await db.query("select count(*) from institutes");
    await assert.rejects(
      db.query("select onboard_institute($1,$2)", [
        owner,
        { ...input, request_id: "33333333-3333-4333-8333-333333333333" },
      ]),
    );
    assert.deepEqual(
      (await db.query("select count(*) from institutes")).rows,
      count.rows,
    );
  } finally {
    await db.close();
  }
});
