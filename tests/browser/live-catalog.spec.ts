import { test, expect } from "@playwright/test";
import { demoCatalog } from "../../lib/demo";

test("imported project links to GitHub without offering an absent ZIP", async ({
  page,
}) => {
  const project = {
    ...demoCatalog.projects[0],
    source_url: "https://github.com/example/project",
    file_path: null,
    has_file: false,
  };
  await page.route("**/api/catalog", (route) =>
    route.fulfill({ json: { ...demoCatalog, projects: [project] } }),
  );
  await page.goto(`/projects/${project.id}`);
  await expect(
    page.getByRole("link", { name: "View on GitHub" }),
  ).toHaveAttribute("href", project.source_url);
  await expect(
    page.getByRole("button", { name: "Download project", exact: true }),
  ).toHaveCount(0);
});

test("institute admin sees pilot limits and usage", async ({ page }) => {
  await page.route("**/api/catalog", (route) =>
    route.fulfill({
      json: {
        ...demoCatalog,
        profile: { ...demoCatalog.profile, role: "admin" },
      },
    }),
  );
  await page.route("**/api/admin/projects", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route("**/api/admin/institute", (route) =>
    route.fulfill({
      json: {
        name: "CodeChamps",
        storage_used_bytes: 1500000,
        storage_limit_bytes: 300000000,
        accounts_used: 1,
        student_limit: 100,
        upload_limit_bytes: 20000000,
      },
    }),
  );
  await page.goto("/admin");
  await expect(page.getByText("CodeChamps", { exact: true })).toBeVisible();
  await expect(page.getByText(/1.5 \/ 300 MB storage/)).toBeVisible();
  await expect(page.getByText(/1 \/ 100 assigned accounts/)).toBeVisible();
});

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
