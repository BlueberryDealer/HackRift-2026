// Core flows: landing -> /check -> /results (both tabs) -> award page. Runs on desktop and mobile.
import { expect, test } from "@playwright/test";
import { MODE, choose, expectResults, failOnPageErrors } from "./helpers";

test("landing page links to the checker", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await page.goto("/");
  await expect(page).toHaveTitle(/Scholaria/);
  await page.locator('a[href="/check"]').first().click();
  await expect(page).toHaveURL(/\/check/);
  await expect(page.getByRole("heading", { name: "Check your eligibility" })).toBeVisible();
  noErrors();
});

test("demo student: form -> results (both tabs) -> award page -> back", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await page.goto("/check?demo=1");
  await page.getByRole("button", { name: "Fill demo student" }).click();
  await page.getByRole("button", { name: "Show my matches" }).click();

  await expect(page).toHaveURL(/\/results/);
  await expectResults(page);
  await expect(page.getByRole("heading", { name: /Your top \d+ bursaries & grants/ })).toBeVisible();
  await expect(page.getByText("Likely eligible").filter({ visible: true }).first()).toBeVisible();

  await page.getByRole("tab", { name: /Scholarships/ }).click();
  await expect(page.getByRole("tab", { name: /Scholarships/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: /Your top \d+ scholarships|No scholarships match/ })).toBeVisible();

  await page.getByRole("tab", { name: /Bursaries & grants/ }).click();
  if (MODE === "backend") {
    // The offline AI stand-in's notes replace the rules-only line on the top cards.
    await expect(page.getByText(/Demo note:/).first()).toBeVisible();
  }
  await page.getByRole("link", { name: "How to apply" }).first().click();

  await expect(page).toHaveURL(/\/awards\/.+/);
  await expect(page.getByRole("heading", { name: "Who can apply" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How to apply" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "With other awards" })).toBeVisible();
  if (MODE === "backend") await expect(page.getByText("Written for you from your answers")).toBeVisible();

  await page.getByRole("link", { name: /Back to your matches/ }).click();
  await expectResults(page);
  noErrors();
});

test("filling the form by hand (no programme) gives results", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await page.goto("/check");
  await choose(page, "University", "NUS");
  await choose(page, "Year of study", "Year 1 (incoming or current)");
  await choose(page, "Citizenship", "Singapore Permanent Resident");
  await page.getByLabel("Monthly household income").fill("5200");
  await page.getByLabel("Household size").fill("4");
  await expect(page.getByText(/S\$1,300 \/ month/)).toBeVisible();
  await page.getByRole("button", { name: "Show my matches" }).click();
  await expectResults(page);
  await expect(page.getByText(/NUS · Year 1/).filter({ visible: true }).first()).toBeVisible();

  // Edit profile goes back with the answers kept.
  await page.getByRole("link", { name: "Edit profile" }).click();
  await expect(page.getByLabel("Household size")).toHaveValue("4");
  noErrors();
});

test("browse all awards: search and open one", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await page.goto("/awards");
  await expect(page.getByRole("heading", { name: /Browse scholarships, bursaries and grants/ })).toBeVisible();
  await page.getByRole("searchbox").first().fill("bursary");
  const first = page.locator('a[href^="/awards/"]').first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(page.getByRole("heading", { name: "Who can apply" })).toBeVisible();
  noErrors();
});
