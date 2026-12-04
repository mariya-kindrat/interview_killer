import { expect, test } from "@playwright/test";

test("home redirects to practice and shows the heading", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/practice$/);
  await expect(
    page.getByRole("heading", { name: "Interview Killer" }),
  ).toBeVisible();
});
