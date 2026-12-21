import { test, expect } from "@playwright/test";
test("search, category filters, favorite persistence, and details", async ({
  page,
}) => {
  await page.goto("/projects");
  await expect(
    page.getByRole("heading", { name: "Find your next great project." }),
  ).toBeVisible();
  await expect(page.locator(".project-card")).toHaveCount(6);
  await page.getByRole("button", { name: "Frontend", exact: true }).click();
  await expect(page.locator(".project-card")).toHaveCount(1);
  await page.getByRole("button", { name: "All projects", exact: true }).click();
  await page.getByRole("searchbox").count();
  await page.getByLabel("Search projects or materials").fill("campus");
  await expect(page.locator(".project-card")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Save Campus Connect", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Save Campus Connect", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Favorites", exact: false })
    .first()
    .click();
  await expect(page.locator(".project-card")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Open Campus Connect", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "The problem", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Architecture", exact: true }),
  ).toBeVisible();
});
test("separate download verification rejects wrong code and releases demo receipt", async ({
  page,
}) => {
  await page.goto("/projects/campus-connect");
  await page
    .getByRole("button", { name: "Download project", exact: true })
    .click();
  await page
    .getByLabel("Download verification code", { exact: true })
    .fill("000000");
  await page
    .getByRole("button", { name: "Verify & download", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("123456");
  await page
    .getByLabel("Download verification code", { exact: true })
    .fill("123456");
  const waiting = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Verify & download", exact: true })
    .click();
  expect((await waiting).suggestedFilename()).toBe("demo-download.txt");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("mobile navigation, theme, and profile changes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/projects");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "My profile", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Jamie Student");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.reload();
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue(
    "Jamie Student",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("admin can create, edit, and delete demo content", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: "Add project", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("New capstone");
  await page
    .getByLabel("Short summary", { exact: true })
    .fill("A practical capstone project.");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "New capstone", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Edit New capstone", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill("Updated capstone");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete Updated capstone", exact: true })
    .click();
  await page.getByRole("button", { name: "Delete item", exact: true }).click();
  await expect(
    page.getByRole("cell", { name: "Updated capstone", exact: true }),
  ).toHaveCount(0);
});
test("demo auth uses a distinct verification step", async ({ page }) => {
  await page.goto("/login");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("student@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("example-password-123");
  await page
    .getByRole("button", { name: "Continue securely", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check your inbox." }),
  ).toBeVisible();
  await page.getByLabel("Verification code", { exact: true }).fill("123456");
  await page
    .getByRole("button", { name: "Verify & continue", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Find your next great project." }),
  ).toBeVisible();
});
test("live endpoints fail closed without configuration", async ({
  request,
}) => {
  for (const path of ["catalog", "admin/students", "admin/events"]) {
    const response = await request.get("/api/" + path);
    expect(response.status()).toBe(503);
    expect(await response.json()).not.toHaveProperty("students");
  }
});
