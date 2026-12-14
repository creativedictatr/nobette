import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ config: undefined as unknown }));
vi.mock("serwist", () => {
  class Strategy {
    constructor(public options: unknown = {}) {}
  }
  class NetworkOnly extends Strategy {}
  class NetworkFirst extends Strategy {}
  class CacheFirst extends Strategy {}
  class StaleWhileRevalidate extends Strategy {}
  return {
    NetworkOnly, NetworkFirst, CacheFirst, StaleWhileRevalidate,
    Serwist: class {
      constructor(config: unknown) { state.config = config; }
      addEventListeners() {}
    },
  };
});
import { NetworkOnly } from "serwist";

type Config = {
  precacheEntries: (string | { url: string })[];
  runtimeCaching: { matcher: (context: { url: URL; request: { destination: string } }) => boolean;
    handler: { options: unknown } }[];
};

async function loadWorker() {
  vi.resetModules();
  const listeners = new Map<string, (event: { waitUntil: (task: Promise<unknown>) => void }) => void>();
  const deleteCache = vi.fn().mockResolvedValue(true);
  vi.stubGlobal("self", {
    location: new URL("https://nobette.invalid/sw.js"),
    __SW_MANIFEST: ["/offline.html", "/api/pharmacies?city=izmir", { url: "/api/admin/reports" }],
    addEventListener: (name: string, callback: (event: { waitUntil: (task: Promise<unknown>) => void }) => void) => {
      listeners.set(name, callback);
    },
  });
  vi.stubGlobal("caches", {
    keys: async () => ["nobetci-api-v1.1.0", "nobetci-assets-v1.1.0", "unrelated-cache"],
    delete: deleteCache,
  });
  await import("@/app/sw");
  return { config: state.config as Config, listeners, deleteCache };
}

afterEach(() => vi.unstubAllGlobals());

describe("pharmacy service-worker cache boundaries", () => {
  it("routes every same-origin API navigation through NetworkOnly before document caching", async () => {
    const { config } = await loadWorker();
    for (const path of ["/api", "/api/pharmacies?city=izmir", "/api/auth/session", "/api/admin/reports"]) {
      const route = config.runtimeCaching.find(rule => rule.matcher({
        url: new URL(path, "https://nobette.invalid"), request: { destination: "document" },
      }));
      expect(route?.handler).toBeInstanceOf(NetworkOnly);
      expect(route?.handler.options).toMatchObject({ fetchOptions: { cache: "no-store" } });
    }
  });

  it("excludes API responses from precaching as well as runtime caching", async () => {
    const { config } = await loadWorker();
    expect(config.precacheEntries).toEqual(["/offline.html"]);
  });

  it("removes only this application's obsolete API caches on activation", async () => {
    const { listeners, deleteCache } = await loadWorker();
    let completion: Promise<unknown> | undefined;
    listeners.get("activate")?.({ waitUntil: task => { completion = task; } });
    expect(completion).toBeDefined();
    await completion;
    expect(deleteCache).toHaveBeenCalledExactlyOnceWith("nobetci-api-v1.1.0");
  });
});
