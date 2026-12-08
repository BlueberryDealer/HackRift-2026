import { expect, type Page } from "@playwright/test";

export const MODE = process.env.E2E_MODE === "backend" ? "backend" : "fallback";

export const DEMO_PROFILE = {
  university: "SIT",
  programme: null,
  study_year: 2,
  citizenship: "Singapore Citizen",
  enrolment_status: "full-time",
  monthly_household_income_sgd: 3600,
  household_size: 4,
  first_degree: true,
  housing_type: null,
  race: null,
};

/** Put answers (or anything else) into the tab's sessionStorage before the app's scripts run. */
export async function seedStorage(page: Page, items: Record<string, string>) {
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) window.sessionStorage.setItem(k, v);
  }, items);
}

/** Fails the test on any uncaught error in the page (a crash the student would see). */
export function failOnPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return () => expect(errors, "uncaught errors in the page").toEqual([]);
}

/** The results page has loaded its ranking (both tabs are there). */
export async function expectResults(page: Page) {
  await expect(page.getByRole("tab", { name: /Bursaries & grants/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Scholarships/ })).toBeVisible();
}

/** Pick an option in one of the site's dropdowns (components/Select.tsx; there are no native selects). */
export async function choose(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(page.getByLabel(label, { exact: true })).toHaveText(option);
}
