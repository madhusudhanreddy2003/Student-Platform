import { test } from "node:test";
import assert from "node:assert/strict";
import {
  credentials,
  registration,
  verification,
  filterProjects,
  profileInput,
} from "../lib/validation";
import { demoCatalog } from "../lib/demo";
test("registration requires an explicitly supplied Platform ID", () => {
  const input = {
    email: "LEARNER@example.com",
    password: "a-long-example-password",
    name: "Test Student",
    phone: "",
  };
  assert.equal(registration.safeParse(input).success, false);
  assert.equal(
    registration.parse({ ...input, platform_id: "MANUAL-001" }).email,
    "learner@example.com",
  );
});
test("password and OTP validation reject malformed credentials", () => {
  assert.equal(
    credentials.safeParse({ email: "invalid", password: "short" }).success,
    false,
  );
  assert.equal(
    verification.safeParse({ challenge_id: "not-a-uuid", code: "123456" })
      .success,
    false,
  );
  assert.equal(
    verification.safeParse({
      challenge_id: crypto.randomUUID(),
      code: "abc123",
    }).success,
    false,
  );
  assert.equal(
    verification.safeParse({
      challenge_id: crypto.randomUUID(),
      code: "000001",
    }).success,
    true,
  );
});
test("profile payload cannot elevate account role or change identity", () => {
  const result = profileInput.parse({
    name: "Test Student",
    phone: "123",
    role: "admin",
    id: "another-user",
    platform_id: "OTHER",
  });
  assert.deepEqual(result, { name: "Test Student", phone: "123" });
});
test("search intersects category and technology and ignores case", () => {
  assert.equal(
    filterProjects(demoCatalog.projects, "  CAMPUS  ", "Full Stack", "React")
      .length,
    1,
  );
  assert.equal(
    filterProjects(demoCatalog.projects, "campus", "Backend", "React").length,
    0,
  );
  assert.equal(
    filterProjects(demoCatalog.projects, "", "All projects", "PostgreSQL")
      .length,
    3,
  );
  assert.equal(
    filterProjects(demoCatalog.projects, "nothing-matches", "All projects", "")
      .length,
    0,
  );
});
