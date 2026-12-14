// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { usePharmacies } from "@/lib/hooks/usePharmacies";

vi.mock("@/lib/db", () => ({
  db: { pharmacies: {
    bulkPut: vi.fn().mockResolvedValue(undefined),
    where: () => ({ equalsIgnoreCase: () => ({ filter: () => ({ toArray: async () => [] }) }) }),
    toArray: async () => [],
    limit: () => ({ toArray: async () => [] }),
  } },
}));

const row = {
  id: "synthetic", name: "Örnek", city: "İzmir", district: "Konak",
  address: "Örnek adres", phone: "02320000000", latitude: 38.42, longitude: 27.13,
  source: "supabase", source_updated_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z", is_live: false,
  warning_message: "Geçmiş kaynak kaydı.",
};
const reply = (data = [row]) => ({ ok: true, json: async () => ({ success: true, data }) } as Response);
let now: number;
const fetchMock = vi.fn();
class MemoryStorage implements Storage {
  private entries = new Map<string, string>();
  get length() { return this.entries.size; }
  clear() { this.entries.clear(); }
  getItem(key: string) { return this.entries.get(key) ?? null; }
  setItem(key: string, value: string) { this.entries.set(key, value); }
  removeItem(key: string) { this.entries.delete(key); }
  key(index: number) { return [...this.entries.keys()][index] ?? null; }
}

beforeEach(() => {
  now = Date.parse("2026-12-14T12:00:00Z");
  vi.stubGlobal("localStorage", new MemoryStorage());
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(Date, "now").mockImplementation(() => now);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("pharmacy fallback belongs to the requested query", () => {
  it("never reuses the previous district on a failed different query", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Bornova"); });
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.isOfflineData).toBe(false);
  });

  it("uses a matching normalized query and preserves source timestamps and warnings", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, " İzmir ", "Konak"); });
    expect(new URL(fetchMock.mock.calls[0][0], "https://nobette.invalid").searchParams.get("city")).toBe("İzmir");
    const retrievalTime = now;
    now += 60_000;
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "izmir", "KONAK"); });
    expect(result.current.pharmacies).toEqual([row]);
    expect(result.current.isOfflineData).toBe(true);
    expect(result.current.cacheStatus).toBe("cached");
    expect(result.current.cacheRetrievedAt).toBe(retrievalTime);
    expect(result.current.error).toContain("kaynağın güncelleme zamanı değildir");
  });

  it("rejects a matching cache at the five-minute limit", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    now += 5 * 60_000;
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.cacheStatus).toBe("expired");
    expect(result.current.isOfflineData).toBe(false);
    expect(result.current.error).toContain("süresi doldu");
  });

  it("keeps distinct coordinate pairs separate without proximity guessing", async () => {
    fetchMock.mockResolvedValueOnce(reply())
      .mockRejectedValueOnce(new Error("synthetic network failure"))
      .mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(38.42, 27.13); });
    await act(async () => { await result.current.fetchPharmacies(38.42, 27.13); });
    expect(result.current.isOfflineData).toBe(true);
    await act(async () => { await result.current.fetchPharmacies(38.420001, 27.13); });
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.isOfflineData).toBe(false);
  });

  it("never turns a successful response into a failure when storage is unavailable", async () => {
    fetchMock.mockResolvedValueOnce(reply());
    vi.spyOn(localStorage, "setItem").mockImplementation(() => { throw new Error("synthetic quota"); });
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    expect(result.current.pharmacies).toEqual([row]);
    expect(result.current.error).toBeNull();
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });

  it("does not resurrect an old list after a successful empty response", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockResolvedValueOnce(reply([]))
      .mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    for (let index = 0; index < 3; index++) {
      await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    }
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.cacheStatus).toBe("cached");
  });

  it("ignores an older request that completes after the new district", async () => {
    let resolveFirst!: (value: Response) => void;
    const firstResponse = new Promise<Response>((resolve) => { resolveFirst = resolve; });
    const secondRow = { ...row, id: "new-district", district: "Bornova" };
    fetchMock.mockReturnValueOnce(firstResponse).mockResolvedValueOnce(reply([secondRow]));
    const { result } = renderHook(() => usePharmacies());
    let first!: Promise<void>;
    await act(async () => {
      first = result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak");
      await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Bornova");
    });
    await act(async () => { resolveFirst(reply()); await first; });
    expect(result.current.pharmacies).toEqual([secondRow]);
    expect(result.current.loading).toBe(false);
  });

  it("does not use the old unscoped localStorage list", async () => {
    localStorage.setItem("last_viewed_pharmacies", JSON.stringify([row]));
    fetchMock.mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.isOfflineData).toBe(false);
  });
});

describe("bounded cache storage", () => {
  it("rejects a receipt from the future instead of presenting it as fresh", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    now -= 1_000;
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    expect(result.current.cacheStatus).toBe("expired");
    expect(result.current.pharmacies).toEqual([]);
  });

  it("ignores corrupt stored data", async () => {
    fetchMock.mockResolvedValueOnce(reply()).mockRejectedValueOnce(new Error("synthetic network failure"));
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    const key = localStorage.key(0);
    expect(key).not.toBeNull();
    localStorage.setItem(key!, "broken JSON");
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "Konak"); });
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.isOfflineData).toBe(false);
  });

  it("retains at most five query receipts", async () => {
    const { result } = renderHook(() => usePharmacies());
    for (let index = 0; index < 6; index++) {
      fetchMock.mockResolvedValueOnce(reply([{ ...row, district: "District " + index }]));
      await act(async () => {
        await result.current.fetchPharmacies(undefined, undefined, "İzmir", "District " + index);
      });
    }
    fetchMock.mockRejectedValueOnce(new Error("synthetic network failure"));
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "District 0"); });
    expect(result.current.pharmacies).toEqual([]);
    fetchMock.mockRejectedValueOnce(new Error("synthetic network failure"));
    await act(async () => { await result.current.fetchPharmacies(undefined, undefined, "İzmir", "District 5"); });
    expect(result.current.pharmacies[0]?.district).toBe("District 5");
    expect(result.current.isOfflineData).toBe(true);
  });

  it("does not fetch or reuse any cache for an incomplete query", async () => {
    const { result } = renderHook(() => usePharmacies());
    await act(async () => { await result.current.fetchPharmacies(38.42); });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.pharmacies).toEqual([]);
    expect(result.current.loading).toBe(false);
  });
});
