import { test, expect } from "@playwright/test";
import { demoCatalog } from "../../lib/demo";

test("empty live catalog guides administrators to add content", async ({
  page,
}) => {
  await page.route("**/api/catalog", (route) =>
    route.fulfill({
      json: {
        ...demoCatalog,
        profile: { ...demoCatalog.profile, role: "admin" },
        projects: [],
        materials: [],
      },
    }),
  );
  await page.goto("/projects");
  await expect(page.getByText("No projects published yet")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add your first project" }),
  ).toHaveAttribute("href", "/admin");
  await page.goto("/materials");
  await expect(page.getByText("No study materials yet")).toBeVisible();
});

test("no search matches can be cleared without reloading", async ({ page }) => {
  await page.route("**/api/catalog", (route) =>
    route.fulfill({ json: demoCatalog }),
  );
  await page.goto("/projects");
  await page
    .getByLabel("Search projects or materials")
    .fill("nonexistent-search-value");
  await expect(page.getByText("No matching projects")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".project-card")).toHaveCount(
    demoCatalog.projects.length,
  );
});
