import { test, expect } from "@playwright/test";
const id = "11111111-1111-4111-8111-111111111111";
const dashboard = {
  institutes: [
    {
      id,
      name: "CodeChamps",
      active: true,
      storage_limit_bytes: 300000000,
      student_limit: 100,
      upload_limit_bytes: 20000000,
      subscription_expires_at: null,
    },
  ],
  admins: [],
  invitations: [],
  payments: [],
  events: [],
};
test("owner can prepare an institute admin invitation without handling passwords", async ({
  page,
}) => {
  await page.route("**/api/owner/dashboard", (r) =>
    r.fulfill({ json: dashboard }),
  );
  let payload: Record<string, unknown> | undefined;
  await page.route("**/api/owner/admins", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({
      json: {
        platform_id: "ADMIN-TEST",
        email: "admin@example.com",
        signup_url: "https://example.com/signup",
      },
    });
  });
  await page.goto("/owner");
  const section = page.locator("section").filter({
    has: page.getByRole("heading", {
      name: "Create institute admin",
      exact: true,
    }),
  });
  await section
    .getByRole("combobox", { name: "Institute", exact: true })
    .selectOption(id);
  await section.getByLabel("Admin name").fill("Institute Admin");
  await section.getByLabel("Admin email").fill("admin@example.com");
  await section
    .getByRole("button", { name: "Create admin invitation" })
    .click();
  await expect(page.getByRole("status")).toContainText("ADMIN-TEST");
  expect(payload).toEqual({
    institute_id: id,
    name: "Institute Admin",
    email: "admin@example.com",
  });
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
});
test("manual payment converts amount to integer minor units", async ({
  page,
}) => {
  await page.route("**/api/owner/dashboard", (r) =>
    r.fulfill({ json: dashboard }),
  );
  let amount: number | undefined;
  await page.route("**/api/owner/payments", (r) => {
    amount = r.request().postDataJSON().amount_minor;
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/owner");
  const section = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Record payment", exact: true }),
  });
  await section
    .getByRole("combobox", { name: "Institute", exact: true })
    .selectOption(id);
  await section.getByLabel("Amount", { exact: true }).fill("125.50");
  await section.getByLabel("Payment reference").fill("BANK-001");
  await section
    .getByRole("button", { name: "Record received payment" })
    .click();
  await expect(page.getByRole("status")).toContainText("Payment recorded");
  expect(amount).toBe(12550);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/workspace/student-platform-owner-mobile.png",
    fullPage: true,
  });
});
test("denied users see no owner controls", async ({ page }) => {
  await page.route("**/api/owner/dashboard", (r) =>
    r.fulfill({ status: 403, json: { error: "SaaS owner access required." } }),
  );
  await page.goto("/owner");
  await expect(page.locator("p[role=alert]")).toContainText(
    "SaaS owner access required",
  );
  await expect(page.getByRole("button", { name: "Add institute" })).toHaveCount(
    0,
  );
});

test("owner onboards a trial institute with an email-bound admin setup link", async ({
  page,
}) => {
  await page.route("**/api/owner/dashboard", (r) =>
    r.fulfill({ json: { ...dashboard, email_test_mode: true } }),
  );
  let payload: any;
  await page.route("**/api/owner/onboarding", (r) => {
    payload = r.request().postDataJSON();
    return r.fulfill({
      json: {
        email: "admin@example.com",
        platform_id: "ADMIN-NEW",
        signup_url: "https://example.com/signup?platform_id=ADMIN-NEW",
      },
    });
  });
  await page.goto("/owner");
  await page
    .getByLabel("Institute name", { exact: true })
    .fill("New Institute");
  await page.getByLabel("First admin name").fill("New Admin");
  await page.getByLabel("First admin email").fill("admin@example.com");
  await page.getByLabel("Access expiry (UTC date)").fill("2099-01-01");
  await page.getByRole("button", { name: "Create client workspace" }).click();
  await expect(
    page.getByRole("heading", { name: "Workspace and invitation created" }),
  ).toBeVisible();
  expect(payload.plan_type).toBe("trial");
  expect(payload.student_limit).toBe(100);
  await expect(
    page.getByText("Email delivery is in test mode.", { exact: false }),
  ).toBeVisible();
});
