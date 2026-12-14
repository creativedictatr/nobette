import { useState, useCallback, useRef } from "react";
import type { Pharmacy } from "@/types/pharmacy";

// Five minutes bounds local offline reuse to the API's existing 300-second
// edge-cache interval. It does NOT establish source freshness or current duty.
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_STORAGE_KEY = "nobette:pharmacy-queries:v2";
const MAX_CACHED_QUERIES = 5;
const MAX_CACHE_CHARS = 500_000;
type CacheStatus = "none" | "cached" | "expired";
type CachedQuery = { key: string; retrievedAt: number; data: Pharmacy[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isPharmacyList(value: unknown): value is Pharmacy[] {
  return Array.isArray(value) && value.every((item: unknown) =>
    isRecord(item)
    && ["id", "name", "city", "district", "address", "phone"].every(key => typeof item[key] === "string")
    && typeof item.latitude === "number" && Number.isFinite(item.latitude)
    && item.latitude >= -90 && item.latitude <= 90
    && typeof item.longitude === "number" && Number.isFinite(item.longitude)
    && item.longitude >= -180 && item.longitude <= 180
  );
}

function readCache(): CachedQuery[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw || raw.length > MAX_CACHE_CHARS) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 2 || !Array.isArray(parsed.entries)) return [];
    return parsed.entries.slice(0, MAX_CACHED_QUERIES).filter((entry: unknown): entry is CachedQuery =>
      isRecord(entry) && typeof entry.key === "string"
      && typeof entry.retrievedAt === "number" && Number.isFinite(entry.retrievedAt)
      && entry.retrievedAt > 0 && isPharmacyList(entry.data)
    );
  } catch {
    // Corrupt or unavailable browser storage must not replace a valid response.
    return [];
  }
}

function saveCache(entry: CachedQuery): void {
  try {
    if (typeof window === "undefined") return;
    const entries = [entry, ...readCache().filter(old =>
      old.key !== entry.key && entry.retrievedAt >= old.retrievedAt
      && entry.retrievedAt - old.retrievedAt < CACHE_TTL_MS
    )].slice(0, MAX_CACHED_QUERIES);
    const raw = JSON.stringify({ version: 2, entries });
    if (raw.length <= MAX_CACHE_CHARS) localStorage.setItem(CACHE_STORAGE_KEY, raw);
    else localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // A quota/permission failure affects offline availability only.
  }
}

function searchQuery(lat?: number, lng?: number, city?: string, district?: string) {
  if (lat !== undefined || lng !== undefined) {
    if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)
      || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new Error("Geçerli bir konum veya il ve ilçe seçin.");
    }
    // Keep exact coordinates: nearby points must not silently share results.
    return { key: JSON.stringify(["coordinates", lat, lng]),
      params: new URLSearchParams({ lat: String(lat), lng: String(lng) }) };
  }
  const clean = (value?: string) => value?.normalize("NFC").trim().replace(/\s+/g, " ");
  const cleanCity = clean(city);
  const cleanDistrict = clean(district);
  if (!cleanCity || !cleanDistrict) throw new Error("Geçerli bir konum veya il ve ilçe seçin.");
  return { key: JSON.stringify(["district", cleanCity.toLocaleLowerCase("tr-TR"), cleanDistrict.toLocaleLowerCase("tr-TR")]),
    // Keep provider-facing spelling; normalization is only a cache identity rule.
    params: new URLSearchParams({ city: cleanCity, district: cleanDistrict }) };
}

export function usePharmacies() {
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineData, setIsOfflineData] = useState(false);
  const [cacheStatus, setCacheStatus] = useState<CacheStatus>("none");
  const [cacheRetrievedAt, setCacheRetrievedAt] = useState<number | null>(null);
  const requestNumber = useRef(0);

  const fetchPharmacies = useCallback(async (lat?: number, lng?: number, city?: string, district?: string) => {
    const request = ++requestNumber.current;
    setLoading(true);
    setPharmacies([]);
    setError(null);
    setIsOfflineData(false);
    setCacheStatus("none");
    setCacheRetrievedAt(null);

    let query: ReturnType<typeof searchQuery>;
    try {
      query = searchQuery(lat, lng, city, district);
    } catch {
      setError("Geçerli bir konum veya il ve ilçe seçin.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/pharmacies?" + query.params.toString(), { cache: "no-store" });
      if (!res.ok) throw new Error("Request failed");
      const body: unknown = await res.json();
      if (!isRecord(body) || body.success !== true || !isPharmacyList(body.data)) {
        throw new Error("Invalid pharmacy response");
      }
      if (request !== requestNumber.current) return;
      setPharmacies(body.data);
      // This timestamp records receipt by this device, never source publication.
      saveCache({ key: query.key, retrievedAt: Date.now(), data: body.data });
    } catch {
      if (request !== requestNumber.current) return;
      // Legacy global lists / Dexie rows have no trustworthy query receipt.
      const cached = readCache().find(entry => entry.key === query.key);
      const age = cached ? Date.now() - cached.retrievedAt : Infinity;
      if (cached && age >= 0 && age < CACHE_TTL_MS) {
        setPharmacies(cached.data);
        setIsOfflineData(true);
        setCacheStatus("cached");
        setCacheRetrievedAt(cached.retrievedAt);
        setError("Veri kaynağına erişilemedi. Bu sorgunun en fazla 5 dakikalık yerel önbelleği gösteriliyor. "
          + "Cihazın kayıt zamanı kaynağın güncelleme zamanı değildir; nöbet durumunu resmi kaynaktan teyit edin.");
      } else if (cached) {
        setCacheStatus("expired");
        setCacheRetrievedAt(cached.retrievedAt);
        setError("Bu sorgunun yerel önbelleğinin süresi doldu veya kayıt zamanı geçersiz. "
          + "Eski kayıtlar gösterilmiyor; resmi nöbet listesini kontrol edin.");
      } else {
        setError("Veri kaynağına erişilemedi ve bu sorgu için geçerli yerel önbellek bulunamadı. "
          + "Resmi nöbet listesini kontrol edin.");
      }
    } finally {
      if (request === requestNumber.current) setLoading(false);
    }
  }, []);

  return { pharmacies, loading, error, isOfflineData, cacheStatus, cacheRetrievedAt, fetchPharmacies };
}
