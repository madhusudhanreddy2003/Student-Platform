import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "../lib/client";
test("API client handles HTML preview failures without exposing markup and preserves API errors", async () => {
  const original = globalThis.fetch;
  try {
    for (const status of [200, 502]) {
      globalThis.fetch = async () =>
        new Response("<!DOCTYPE html><html>Gateway</html>", {
          status,
          headers: { "Content-Type": "text/html" },
        });
      await assert.rejects(
        api("auth/register", "POST", {}),
        /Refresh this page/,
      );
    }
    globalThis.fetch = async () =>
      new Response("{broken", {
        headers: { "Content-Type": "application/json" },
      });
    await assert.rejects(api("catalog"), /temporarily unavailable/);
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "Email verification required." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    await assert.rejects(api("catalog"), /Email verification required/);
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    assert.deepEqual(await api("catalog"), { ok: true });
  } finally {
    globalThis.fetch = original;
  }
});
