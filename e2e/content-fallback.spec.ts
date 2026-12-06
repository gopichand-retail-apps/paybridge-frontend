import { expect, test } from "@playwright/test";

test.describe("PB-R1 content model fallback", () => {
  test("a failed model load renders from the bundled copy with a banner, and Retry removes it", async ({ page }) => {
    await page.route("**/paybridge-model.json", (route) => route.fulfill({ status: 500, body: "boom" }));

    await page.goto("/");

    await expect(page.locator("#workspace-profile")).toBeVisible();
    const banner = page.getByRole("status").filter({ hasText: "saved copy is shown" });
    await expect(banner).toBeVisible();

    await page.unroute("**/paybridge-model.json");
    await banner.getByRole("button", { name: "Retry" }).click();

    await expect(banner).toHaveCount(0);
    await expect(page.locator("#workspace-profile")).toBeVisible();
  });
});
