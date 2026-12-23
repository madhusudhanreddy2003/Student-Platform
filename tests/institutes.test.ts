import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { createClient } from "@supabase/supabase-js";
import { tenantTables } from "../lib/tenant";

test("tenant adapter scopes reads and writes and overrides submitted institute IDs", async () => {
  const requests: { url: string; body: any }[] = [];
  const client = createClient("https://example.supabase.co", "test-key", {
    global: {
      fetch: async (input, init) => {
        requests.push({
          url: String(input),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        return new Response("[]", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  });
  const scoped = tenantTables(client, "institute-a");
  await scoped.from("projects").select("*").eq("id", "foreign-id");
  await scoped
    .from("projects")
    .update({ title: "Changed", institute_id: "institute-b" })
    .eq("id", "foreign-id");
  await scoped.from("projects").delete().eq("id", "foreign-id");
  await scoped.from("projects").insert({ institute_id: "institute-b" });
  for (const request of requests.slice(0, 3))
    assert.equal(
      new URL(request.url).searchParams.get("institute_id"),
      "eq.institute-a",
    );
  assert.equal(requests[1].body.institute_id, "institute-a");
  assert.equal(requests[3].body.institute_id, "institute-a");
  assert.throws(() => scoped.from("institutes"));
  assert.throws(() => tenantTables(client, ""));
});

test("institute migration preserves data, scopes filters, and enforces capacity and relationships", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
      create table storage.objects(bucket_id text,name text,metadata jsonb);`);
    for (const file of ["001_platform.sql", "002_technology_references.sql"])
      await db.exec(
        (
          await readFile(
            new URL(`../supabase/migrations/${file}`, import.meta.url),
            "utf8",
          )
        ).replace("create extension if not exists pgcrypto;", ""),
      );
    await db.exec(
      "insert into projects(title,category,technologies) values ('Existing','Frontend',array['React'])",
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/003_institute_pilot.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/004_institute_admin_invites.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/005_platform_owner.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const institutes = (
      await db.query<{ id: string; active: boolean }>(
        "select id,active from institutes order by active desc",
      )
    ).rows;
    const a = institutes[0].id,
      b = institutes[1].id;
    assert.equal(
      (
        await db.query<{ institute_id: string }>(
          "select institute_id from projects where title='Existing'",
        )
      ).rows[0].institute_id,
      a,
    );
    await db.query(
      "update institutes set active=true,student_limit=1,storage_limit_bytes=10,upload_limit_bytes=8 where id=$1",
      [b],
    );
    await db.query("insert into categories values ('Frontend',$1)", [b]);
    await db.query("insert into technologies values ('React',$1)", [b]);
    await db.query(
      "insert into projects(title,category,technologies,institute_id) values ('Second','Frontend',array['React'],$1)",
      [b],
    );
    await db.query(
      "update technologies set name='React A' where institute_id=$1 and name='React'",
      [a],
    );
    assert.deepEqual(
      (
        await db.query<{ technologies: string[] }>(
          "select technologies from projects where title='Second'",
        )
      ).rows[0].technologies,
      ["React"],
    );
    await db.query(
      "insert into platform_ids(id,email,institute_id) values ('B-1','b1@example.invalid',$1)",
      [b],
    );
    await db.exec(
      "insert into auth.users values ('11111111-1111-4111-8111-111111111111')",
    );
    await assert.rejects(
      db.query(
        "insert into profiles(id,name,email,platform_id,institute_id) values ('11111111-1111-4111-8111-111111111111','Mismatch','b1@example.invalid','B-1',$1)",
        [a],
      ),
    );
    await assert.rejects(
      db.query(
        "insert into platform_ids(id,email,institute_id) values ('B-2','b2@example.invalid',$1)",
        [b],
      ),
    );
    await db.query(
      "insert into institute_files(institute_id,bucket,path,size_bytes) values ($1,'avatars','one',6)",
      [b],
    );
    await assert.rejects(
      db.query(
        "insert into institute_files(institute_id,bucket,path,size_bytes) values ($1,'avatars','two',5)",
        [b],
      ),
    );
    await assert.rejects(
      db.query(
        "insert into institute_files(institute_id,bucket,path,size_bytes) values ($1,'avatars','oversized',9)",
        [b],
      ),
    );
    await db.exec("set role anon");
    await assert.rejects(db.query("select * from institutes"));
    for (const table of [
      "platform_owners",
      "institute_payments",
      "owner_events",
    ])
      await assert.rejects(db.query(`select * from ${table}`));
  } finally {
    await db.close();
  }
});
