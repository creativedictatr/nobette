import type { Pharmacy } from "@/types/pharmacy";

const sourceNames: Record<string, string> = {
  izmir_open_data: "İzmir Büyükşehir Belediyesi",
  collectapi: "CollectAPI",
  supabase: "Eczane+ Veritabanı",
  mock: "Demo veri",
};

// A live provider flag describes the retrieval path, not current opening hours.
export function pharmacyDisplay(pharmacy: Pharmacy, isCached = false) {
  const isDemo = pharmacy.source === "mock";
  const isHistorical = pharmacy.source === "supabase" || pharmacy.is_live === false;
  const statusLabel = isDemo
    ? "Demo veri"
    : isCached
      ? "Önbellekteki kayıt"
      : isHistorical
        ? "Geçmiş veya yedek kayıt"
        : "Nöbet durumu doğrulanmadı";
  const warning = isDemo
    ? "Örnek kayıt; gerçek eczane bilgisi olarak kullanılamaz. Arama ve yol tarifi kapalıdır."
    : isCached
      ? "Bu kayıt önbellekten getirildi. Güncelliği ve nöbet durumu doğrulanmadı; resmi kaynaktan teyit edin."
      : isHistorical
        ? "Bu kayıt geçmiş veya yedek veridir. Güncel nöbet bilgisi olarak kullanmadan önce teyit edin."
        : pharmacy.warning_message || "Yola çıkmadan önce eczanenin nöbet durumunu resmi kaynaktan veya telefonla teyit edin.";

  return {
    isDemo,
    statusLabel,
    warning,
    sourceLabel: pharmacy.source_label || sourceNames[pharmacy.source || ""] || "Kaynak belirtilmedi",
    hasDistance: !isDemo && !isCached && typeof pharmacy.distance === "number"
      && Number.isFinite(pharmacy.distance) && pharmacy.distance >= 0,
  };
}
