import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adminInvitation,
  instituteInput,
  paymentInput,
} from "../lib/owner-validation";
test("owner payment validation uses positive integer minor units and explicit currency", () => {
  const value = {
    institute_id: "11111111-1111-4111-8111-111111111111",
    amount_minor: 12500,
    currency: "INR",
    paid_at: "2026-12-22T00:00:00Z",
    reference: "Receipt 1",
  };
  assert.equal(paymentInput.parse(value).amount_minor, 12500);
  for (const amount_minor of [0, -1, 1.5])
    assert.equal(
      paymentInput.safeParse({ ...value, amount_minor }).success,
      false,
    );
  assert.equal(
    paymentInput.safeParse({ ...value, currency: "rupees" }).success,
    false,
  );
});
test("admin invitations cannot set passwords or owner permissions", () => {
  const result = adminInvitation.parse({
    institute_id: "11111111-1111-4111-8111-111111111111",
    name: "Admin",
    email: "ADMIN@example.com",
    password: "not-accepted",
    is_owner: true,
  });
  assert.equal(result.email, "admin@example.com");
  assert(!("password" in result));
  assert(!("is_owner" in result));
  assert.equal(
    instituteInput.safeParse({
      name: "School",
      active: true,
      storage_limit_bytes: 300000000,
      student_limit: 100,
      upload_limit_bytes: 20000001,
      subscription_expires_at: null,
    }).success,
    false,
  );
});
