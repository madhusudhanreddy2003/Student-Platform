import { test } from "node:test";
import assert from "node:assert/strict";
import { projectInput } from "../lib/validation";
import { demoCatalog } from "../lib/demo";
test("project sources accept GitHub HTTPS and reject executable or credential-bearing URLs", () => {
  const project = demoCatalog.projects[0];
  assert.equal(
    projectInput.parse({ ...project, source_url: "" }).source_url,
    null,
  );
  assert(
    projectInput.safeParse({
      ...project,
      source_url: "https://github.com/owner/repo",
    }).success,
  );
  for (const source_url of [
    "javascript:alert(1)",
    "https://github.com.evil.example/repo",
    "https://user:pass@github.com/owner/repo",
  ])
    assert.equal(
      projectInput.safeParse({ ...project, source_url }).success,
      false,
    );
});
