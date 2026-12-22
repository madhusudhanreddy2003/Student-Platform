import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL migration enforces OTP purpose, ownership, expiry, attempts, single use and default-deny access", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);`);
    // PGlite includes gen_random_uuid; the managed Supabase pgcrypto extension is not needed in this test harness.
    const sql = (
      await readFile(
        new URL("../supabase/migrations/001_platform.sql", import.meta.url),
        "utf8",
      )
    ).replace("create extension if not exists pgcrypto;", "");
    await db.exec(sql);
    await db.exec(await readFile(new URL("../supabase/migrations/002_technology_references.sql", import.meta.url), "utf8"));
    await db.exec("insert into projects(title,category,technologies) values ('Filter test','Frontend',array['React']); insert into materials(title,technology) values ('Filter test','React'); update technologies set name='React renamed' where name='React';");
    assert.equal((await db.query<{technology:string}>("select technology from materials where title='Filter test'")).rows[0].technology, "React renamed");
    assert.deepEqual((await db.query<{technologies:string[]}>("select technologies from projects where title='Filter test'")).rows[0].technologies, ["React renamed"]);
    await assert.rejects(db.exec("delete from technologies where name='React renamed'"));
    await db.exec("delete from projects where title='Filter test'; delete from materials where title='Filter test'; delete from technologies where name='React renamed';");
    const uid = "11111111-1111-4111-8111-111111111111",
      other = "22222222-2222-4222-8222-222222222222";
    await db.query("insert into auth.users values ($1),($2)", [uid, other]);
    await db.query(
      "insert into platform_ids(id,email,claimed_by) values ('STU-1','one@example.com',$1),('STU-2','two@example.com',$2)",
      [uid, other],
    );
    await db.query(
      "insert into profiles(id,name,email,platform_id,status) values ($1,'Student One','one@example.com','STU-1','active'),($2,'Student Two','two@example.com','STU-2','active')",
      [uid, other],
    );
    const challenge = async (
      purpose = "login",
      expiry = "interval '5 minutes'",
    ) => {
      const id = crypto.randomUUID();
      await db.query(
        `insert into otp_challenges(id,user_id,purpose,item_id,code_hash,expires_at) values($1,$2,$3,$4,'correct',now()+${expiry})`,
        [id, uid, purpose, purpose === "download" ? crypto.randomUUID() : null],
      );
      return id;
    };
    const consume = async (
      id: string,
      digest = "correct",
      purpose = "login",
      user: string | null = null,
    ) =>
      (
        await db.query<{ uid: string | null }>(
          "select consume_otp($1,$2,$3,$4) as uid",
          [id, digest, purpose, user],
        )
      ).rows[0].uid;
    const login = await challenge();
    assert.equal(await consume(login, "correct", "download", uid), null);
    assert.equal(await consume(login, "correct", "login", other), null);
    assert.equal(await consume(login, "wrong"), null);
    assert.equal(await consume(login), uid);
    assert.equal(await consume(login), null);
    const download = await challenge("download");
    assert.equal(await consume(download, "correct", "login"), null);
    assert.equal(await consume(download, "correct", "download", other), null);
    assert.equal(await consume(download, "correct", "download", uid), uid);
    const expired = await challenge("login", "interval '-1 minute'");
    assert.equal(await consume(expired), null);
    const limited = await challenge();
    for (let i = 0; i < 5; i++)
      assert.equal(await consume(limited, "wrong"), null);
    assert.equal(await consume(limited), null);
    const simultaneous = await challenge();
    const results = await Promise.all([
      consume(simultaneous),
      consume(simultaneous),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    for (let i = 0; i < 3; i++) {
      const result = await db.query<{ ok: boolean }>(
        "select take_rate_limit($1,2,600) as ok",
        ["test"],
      );
      assert.equal(result.rows[0].ok, i < 2);
    }
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query("select * from profiles"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from favorites"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select consume_otp($1,$2,$3,$4)", [
        login,
        "correct",
        "login",
        uid,
      ]),
      /permission denied/,
    );
    await db.exec("reset role");
    const buckets = await db.query<{ public: boolean }>(
      "select public from storage.buckets",
    );
    assert.equal(buckets.rows.length, 4);
    assert.ok(buckets.rows.every((x) => x.public === false));
  } finally {
    await db.close();
  }
});
