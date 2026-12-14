import { test, expect } from "@playwright/test";

test("the local city directory opens the canonical Izmir page", async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    // Prevent district page prefetch from invoking live server-side providers.
    if (/^\/[^/]+\/[^/]+\/nobetci-eczane$/.test(url.pathname) ||
        (url.protocol.startsWith("http") && url.origin !== origin)) await route.abort();
    else await route.continue();
  });
  await page.goto("/nobetci-eczane");
  await page.getByRole("link", { name: /^İzmir Nöbetçi Eczaneleri/ }).click();
  await expect(page).toHaveURL(/\/izmir\/nobetci-eczane$/);
  await expect(page.getByRole("heading", { name: "İzmir Nöbetçi Eczane", exact: true })).toBeVisible();
  // Inspect the district target without invoking its server-side live provider.
  await expect(page.getByRole("link", { name: "Konak", exact: true })).toHaveAttribute(
    "href", "/izmir/konak/nobetci-eczane"
  );
});
