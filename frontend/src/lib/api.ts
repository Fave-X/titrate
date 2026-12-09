import type { CensusBundle, DriftBundle, LiveTitrateResponse } from "@/types/titrate";

export async function fetchCensus(): Promise<CensusBundle> {
  try {
    const res = await fetch("/api/census");
    if (res.ok) {
      return (await res.json()) as CensusBundle;
    }
  } catch {
    // Fall back to bundled static snapshot when API server is absent
  }
  const fallback = await fetch("/snapshots/census.json");
  if (!fallback.ok) {
    throw new Error(`Could not load census snapshot (HTTP ${fallback.status}).`);
  }
  return (await fallback.json()) as CensusBundle;
}

export async function fetchDriftRecheck(): Promise<DriftBundle | null> {
  try {
    const res = await fetch("/snapshots/recheck_drift.json");
    if (!res.ok) return null;
    return (await res.json()) as DriftBundle;
  } catch {
    return null;
  }
}

export async function runLiveTitrate(address: string): Promise<LiveTitrateResponse> {
  const qs = new URLSearchParams({ address: address.trim() });
  const res = await fetch(`/api/titrate?${qs.toString()}`);
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || `Titration failed (HTTP ${res.status}).`);
  }
  return payload as LiveTitrateResponse;
}
