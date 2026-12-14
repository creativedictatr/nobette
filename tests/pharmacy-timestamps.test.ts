import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizePharmacy } from "@/lib/pharmacy-normalizer";
import { IzmirProvider } from "@/lib/providers/izmir-provider";
import { CollectApiProvider } from "@/lib/providers/collectapi-provider";
import { SupabaseProvider } from "@/lib/providers/supabase-provider";

const stored = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
vi.mock("@/lib/supabase", () => {
  type MockQuery = Promise<{ data: Record<string, unknown>[]; error: null }> & { eq: () => MockQuery };
  const query = (): MockQuery => Object.assign(Promise.resolve({ data: stored.rows, error: null }), {
    eq: () => query(),
  });
  return { isSupabaseConfigured: true, supabase: { from: () => ({ select: () => query() }) } };
});
const retrieved = "2026-12-14T12:00:00.000Z";
const sourceDate = "2026-12-01T08:30:00Z";
const sample = { id: "synthetic", name: "Örnek", city: "İzmir", district: "Konak",
  address: "Örnek", phone: "02320000000", latitude: 38.42, longitude: 27.13 };
const fetchMock = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(retrieved));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("COLLECTAPI_KEY", "synthetic-test-key");
  fetchMock.mockReset();
  stored.rows = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("provider receipt time is not source update time", () => {
  it("leaves a missing source timestamp unknown during normalization", () => {
    const result = normalizePharmacy(sample, "supabase");
    expect(result.source_updated_at).toBeUndefined();
    expect(result.updated_at).toBeUndefined();
    expect(result.retrieved_at).toBeUndefined();
  });

  it("preserves an explicit source date independently of retrieval and legacy display time", () => {
    const result = normalizePharmacy({ ...sample, source_updated_at: sourceDate,
      retrieved_at: retrieved, updated_at: "08:30" }, "supabase");
    expect(result.source_updated_at).toBe(sourceDate);
    expect(result.retrieved_at).toBe(retrieved);
    expect(result.updated_at).toBe("08:30");
  });

  it("does not manufacture source dates for live responses without source dates", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => [{
      Adi: "Örnek", Ilce: "Konak", Adres: "Örnek", Telefon: "02320000000", Enlem: 38.42, Boylam: 27.13,
    }] }).mockResolvedValueOnce({ ok: true, json: async () => ({ success: true, result: [{
      name: "Örnek", address: "Örnek", phone: "02320000000", loc: "38.42,27.13",
    }] }) });
    for (const provider of [new IzmirProvider(), new CollectApiProvider()]) {
      const [result] = await provider.fetch({ city: "İzmir", district: "Konak" });
      expect(result.source_updated_at).toBeUndefined();
      expect(result.updated_at).toBeUndefined();
      expect(result.retrieved_at).toBe(retrieved);
    }
  });

  it("keeps a stored source date but never substitutes a current date for a missing one", async () => {
    stored.rows = [sample, { ...sample, id: "dated", source_updated_at: sourceDate }];
    const results = await new SupabaseProvider().fetch({ city: "İzmir", district: "Konak" });
    expect(results[0].source_updated_at).toBeUndefined();
    expect(results[0].updated_at).toBeUndefined();
    expect(results[1].source_updated_at).toBe(sourceDate);
    for (const result of results) expect(result.retrieved_at).toBe(retrieved);
  });

  it("keeps invalid source dates unknown without replacing them with the clock", () => {
    expect(normalizePharmacy({ ...sample, source_updated_at: "not a date" }, "supabase").source_updated_at)
      .toBeUndefined();
  });
});
