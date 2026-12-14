import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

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
import { GET } from "@/app/api/pharmacies/route";

const sample = {
  id: "real-source", name: "Örnek Eczanesi", city: "İzmir", district: "Konak",
  address: "Örnek adres", phone: "02321111111", latitude: 38.42, longitude: 27.13,
};
beforeEach(() => providerFetch.mockReset());

describe("pharmacy API result honesty", () => {
  it("leaves distance unknown when no user coordinates were supplied", async () => {
    providerFetch.mockResolvedValue([{ ...sample, distance: 99 }]);
    const response = await GET(new NextRequest("http://localhost/api/pharmacies?city=Izmir&district=Konak"));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.data[0]).not.toHaveProperty("distance");
  });

  it("calculates a real distance when user coordinates exist", async () => {
    providerFetch.mockResolvedValue([sample]);
    const response = await GET(new NextRequest("http://localhost/api/pharmacies?lat=38.42&lng=27.13"));
    const result = await response.json();
    expect(result.data[0].distance).toBe(0);
  });

  it("returns no invented pharmacies when every data provider is unavailable", async () => {
    providerFetch.mockResolvedValue([]);
    const response = await GET(new NextRequest("http://localhost/api/pharmacies?city=Izmir&district=Konak"));
    const result = await response.json();
    expect(result.data).toEqual([]);
  });
});
