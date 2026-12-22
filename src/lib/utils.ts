import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmt(n: number | null | undefined, digits = 1) {
  if (n == null || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: digits });
}

/** Internal plant money is kept in INR lakh. 100 lakh = 1 crore. */
export function crFromLakh(lakh: number) {
  return lakh / 100;
}

export function lakhFromCr(cr: number) {
  return Math.round(cr * 100 * 1e6) / 1e6;
}

/** Crore figure for an inventory input. Six decimals keep per-m³ rates readable. */
export function crInput(lakh: number) {
  return Number(crFromLakh(lakh).toFixed(6));
}

/** Format an internal lakh amount as crores. */
export function fmtCr(lakh: number | null | undefined, digits = 2) {
  if (lakh == null || Number.isNaN(lakh)) return "—";
  return crFromLakh(lakh).toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
