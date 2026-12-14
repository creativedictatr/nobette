import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const { providerFetch } = vi.hoisted(() => ({ providerFetch: vi.fn() }));
vi.mock("@/lib/providers/izmir-provider", () => ({
  IzmirProvider: class { name = "izmir_open_data"; priority = 10; canHandle() { return true; } fetch = providerFetch; },
}));
vi.mock("@/lib/providers/collectapi-provider", () => ({
  CollectApiProvider: class { name = "collectapi"; priority = 20; canHandle() { return false; } fetch = providerFetch; },
}));
vi.mock("@/lib/providers/supabase-provider", () => ({
  SupabaseProvider: class { name = "supabase"; priority = 30; canHandle() { return false; } fetch = providerFetch; },
}));
import DistrictPage from "@/app/[city]/[district]/nobetci-eczane/page";
import CityPage from "@/app/[city]/nobetci-eczane/page";

beforeEach(() => providerFetch.mockReset());

describe("district page result presentation", () => {
  it("does not invent contactable records when providers have none", async () => {
    providerFetch.mockResolvedValue([]);
    // Await the data function before rendering; this is not an RSC end-to-end test.
    const markup = renderToStaticMarkup(await DistrictPage({
      params: Promise.resolve({ city: "ankara", district: "cankaya" }),
    }));
    expect(markup).not.toContain('href="tel:');
    expect(markup).not.toContain("https://www.google.com/maps/dir/");
    expect(markup).not.toContain("şu an nöbetçi olan eczanelerin tam listesi");
  });

  it("preserves historical warnings without claiming current duty", async () => {
    providerFetch.mockResolvedValue([{
      id: "historical", name: "Örnek Eczanesi", city: "İzmir", district: "Konak",
      address: "Örnek adres", phone: "02321111111", latitude: 38.42, longitude: 27.13,
      source: "supabase", source_label: "Eczane+ Veritabanı", is_live: false,
    }]);
    const markup = renderToStaticMarkup(await DistrictPage({
      params: Promise.resolve({ city: "ankara", district: "cankaya" }),
    }));
    expect(markup).toContain("Geçmiş veya yedek kayıt");
    expect(markup).toContain("Eczane+ Veritabanı");
  });
});


describe("canonical Turkish location routes", () => {
  it("resolves izmir/konak and passes canonical source names to the provider", async () => {
    providerFetch.mockResolvedValue([]);
    const markup = renderToStaticMarkup(await DistrictPage({
      params: Promise.resolve({ city: "izmir", district: "konak" }),
    }));
    expect(markup).toContain("İzmir");
    expect(providerFetch).toHaveBeenCalledWith({ city: "İzmir", district: "Konak" });
  });

  it("renders the Izmir city route with its Konak district link", async () => {
    const markup = renderToStaticMarkup(await CityPage({
      params: Promise.resolve({ city: "izmir" }),
    }));
    expect(markup).toContain("İzmir Nöbetçi Eczane");
    expect(markup).toContain('href="/izmir/konak/nobetci-eczane"');
  });
});
