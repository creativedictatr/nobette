// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import PharmacyCard from "../PharmacyCard";
import ShareCard from "../ShareCard";
import type { Pharmacy } from "@/types/pharmacy";

vi.mock("@/components/MapChoiceSheet", () => ({ default: () => null }));
vi.mock("@/components/ReportDialog", () => ({ default: () => null }));
vi.mock("html-to-image", () => ({ toBlob: vi.fn() }));
afterEach(cleanup);

const pharmacy: Pharmacy = {
  id: "sample", name: "Örnek Eczanesi", city: "İzmir", district: "Konak",
  address: "Örnek adres", phone: "02321111111", latitude: 38.42, longitude: 27.13,
  source: "izmir_open_data", source_label: "İzmir Büyükşehir Belediyesi",
  is_live: true, updated_at: "10:00",
};

describe("pharmacy facts shown to the user", () => {
  it("does not invent a nearest label or pending distance for manual search", () => {
    render(<PharmacyCard pharmacy={pharmacy} index={0} />);
    expect(screen.queryByText(/En Yakın Eczane/i)).toBeNull();
    expect(screen.queryByText("Hesaplanıyor")).toBeNull();
  });

  it("shows the source without inferring current duty from the clock", () => {
    render(<PharmacyCard pharmacy={pharmacy} index={0} />);
    expect(screen.getAllByText(/İzmir Büyükşehir Belediyesi/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nöbet durumu doğrulanmadı").length).toBeGreaterThan(0);
    expect(screen.queryByText(/HAFTA İÇİ HİZMETİ|CUMARTESİ HİZMETİ|PAZAR HİZMETİ|SAAT SONRA/)).toBeNull();
  });

  it("labels demo records and prevents contact, route and share actions", () => {
    const demo = { ...pharmacy, source: "mock", source_label: "Demo veri", is_live: false };
    const { container } = render(<PharmacyCard pharmacy={demo} index={0} />);
    expect(screen.getAllByText("Demo veri").length).toBeGreaterThan(0);
    expect(container.querySelector('a[href^="tel:"], a[href^="https://wa.me/"]')).toBeNull();
    expect(screen.queryByRole("button", { name: "Yol Tarifi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Bilgileri Paylaş" })).toBeNull();
    expect(container.querySelector('img[alt="Harita Rota QR Kodu"]')).toBeNull();
  });

  it("identifies cached records and does not call an old distance nearest", () => {
    render(<PharmacyCard pharmacy={{ ...pharmacy, distance: 0.2 }} index={0} isCached />);
    expect(screen.getAllByText("Önbellekteki kayıt").length).toBeGreaterThan(0);
    expect(screen.queryByText(/En Yakın Eczane/i)).toBeNull();
  });

  it("labels historical records separately from fresh provider responses", () => {
    render(<PharmacyCard pharmacy={{ ...pharmacy, source: "supabase", source_label: "Eczane+ Veritabanı", is_live: false }} index={0} />);
    expect(screen.getAllByText("Geçmiş veya yedek kayıt").length).toBeGreaterThan(0);
  });

  it("keeps calculated distance and contact available for a real source", () => {
    render(<PharmacyCard pharmacy={{ ...pharmacy, distance: 0.2 }} index={0} />);
    expect(screen.getByText("En Yakın Eczane")).toBeDefined();
    expect(screen.getByRole("link", { name: "Ara" }).getAttribute("href")).toBe("tel:+902321111111");
    expect(screen.getByRole("button", { name: "Yol Tarifi" })).toBeDefined();
  });

  it("carries source and uncertainty into a real shared card", () => {
    render(<ShareCard pharmacy={pharmacy} cardRef={React.createRef<HTMLDivElement>()} />);
    expect(screen.getByText(/İzmir Büyükşehir Belediyesi/)).toBeDefined();
    expect(screen.getByText("Nöbet durumu doğrulanmadı")).toBeDefined();
    expect(screen.queryByText("Acil Durum Bilgi Kartı")).toBeNull();
  });

  it("never generates a map QR for a demo shared card", () => {
    const { container } = render(<ShareCard pharmacy={{ ...pharmacy, source: "mock", source_label: "Demo veri", is_live: false }} cardRef={React.createRef<HTMLDivElement>()} />);
    expect(screen.getAllByText("Demo veri").length).toBeGreaterThan(0);
    expect(container.querySelector("img")).toBeNull();
  });
});
