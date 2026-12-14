import { test, expect, type Page } from "@playwright/test";

// Synthetic test data only. No requests are sent to a pharmacy provider.
const record = {
  id: "fixture-1",
  name: "Test Kaydı Eczanesi",
  city: "İzmir",
  district: "Konak",
  address: "Deterministik test adresi",
  phone: "02320000000",
  latitude: 38.42,
  longitude: 27.13,
  source: "izmir_open_data",
  source_label: "Test sağlayıcısı",
  is_live: true,
  updated_at: "10:00",
};

test.beforeEach(async ({ context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    // Block remote images, analytics, maps and other external dependencies.
    if (url.protocol.startsWith("http") && url.origin !== origin) {
      await route.abort();
    } else {
      await route.continue();
    }
  });
});

async function searchManually(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Konum İzni Olmadan Ara (İl/İlçe Seç)" }).click();
  await page.getByPlaceholder("İl ara... (Örn: İzmir)").fill("İzmir");
  await page.getByRole("button", { name: "İzmir", exact: true }).click();
  await page.getByPlaceholder("İlçe ara... (Örn: Foça)").fill("Konak");
  await page.getByRole("button", { name: "Konak", exact: true }).click();
  await page.getByRole("button", { name: "Eczaneleri Listele" }).click();
}

test("manual search renders source and uncertainty without an invented distance", async ({ page }) => {
  let query: URL | undefined;
  await page.route("**/api/pharmacies**", async (route) => {
    query = new URL(route.request().url());
    await route.fulfill({ json: { success: true, data: [record] } });
  });
  await searchManually(page);
  await expect(page.getByRole("heading", { name: record.name, level: 3, exact: true })).toBeVisible();
  await expect(page.getByText("Kaynak: Test sağlayıcısı").first()).toBeVisible();
  await expect(page.getByText("Nöbet durumu doğrulanmadı").first()).toBeVisible();
  await expect(page.getByText("En Yakın Eczane", { exact: true })).toHaveCount(0);
  expect(query?.searchParams.get("city")?.toLocaleLowerCase("tr-TR")).toBe("izmir");
  expect(query?.searchParams.get("district")?.toLocaleLowerCase("tr-TR")).toBe("konak");
  expect(query?.searchParams.has("lat")).toBe(false);
});

test("a legacy demo record is labelled and cannot initiate contact or directions", async ({ page }) => {
  await page.route("**/api/pharmacies**", async (route) => {
    await route.fulfill({ json: { success: true, data: [{
      ...record, source: "mock", source_label: "Demo veri", is_live: false,
    }] } });
  });
  await searchManually(page);
  await expect(page.getByRole("heading", { name: record.name, level: 3, exact: true })).toBeVisible();
  await expect(page.getByText("Demo veri", { exact: true }).first()).toBeVisible();
  await expect(page.locator('a[href^="tel:"], a[href^="https://wa.me/"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Yol Tarifi", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bilgileri Paylaş" })).toHaveCount(0);
});

test("unavailable data produces an honest empty result", async ({ page }) => {
  await page.route("**/api/pharmacies**", async (route) => {
    await route.fulfill({ json: { success: true, data: [] } });
  });
  await searchManually(page);
  await expect(page.getByText("Güncel eczane kaydı doğrulanamadı.")).toBeVisible();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
});
