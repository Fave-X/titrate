import { useEffect, useMemo, useState } from "react";
import { Check, Download, FileCheck2, Image as ImageIcon, ShieldCheck } from "lucide-react";
import { ConcentrationScatter } from "@/components/ConcentrationScatter";
import { DialogShell } from "@/components/DialogShell";
import { DriftRecheckCard } from "@/components/DriftRecheckCard";
import { LiveLookupBar } from "@/components/LiveLookupBar";
import { LoadingOrb } from "@/components/LoadingOrb";
import { PoolDrawer } from "@/components/PoolDrawer";
import { PoolLedgerTable } from "@/components/PoolLedgerTable";
import { ReceiptDrawer } from "@/components/ReceiptDrawer";
import { TitrateLogo } from "@/components/TitrateLogo";
import { VenueLeaderboard } from "@/components/VenueLeaderboard";
import { VerdictBadge } from "@/components/VerdictBadge";
import { fetchCensus, fetchDriftRecheck, runLiveTitrate } from "@/lib/api";
import { buildCensusCardSvg, downloadPngFromSvg, downloadSvg } from "@/lib/cardExporter";
import { fmtCompactUsd, VERDICT_META } from "@/lib/format";
import type {
  CensusBundle,
  DriftBundle,
  LiveTitrateResponse,
  PoolResult,
  Verdict,
} from "@/types/titrate";

const ALL_VERDICTS: Verdict[] = [
  "ORGANIC-BROAD",
  "CONCENTRATED-FLOW",
  "HIGH-CHURN-RECYCLED",
  "ANOMALY-POLLUTED",
  "INCOMPLETE",
];

export default function App() {
  const [census, setCensus] = useState<CensusBundle | null>(null);
  const [drift, setDrift] = useState<DriftBundle | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [isJudgeRoute, setIsJudgeRoute] = useState(
    typeof window !== "undefined" && window.location.pathname.startsWith("/judge")
  );

  // Live lookup state
  const [query, setQuery] = useState("");
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveErr, setLiveErr] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<LiveTitrateResponse | null>(null);

  // Filters & drawers
  const [verdictFilter, setVerdictFilter] = useState<"ALL" | Verdict>("ALL");
  const [dexFilter, setDexFilter] = useState<string>("ALL");
  const [tableSearch, setTableSearch] = useState("");
  const [selectedPool, setSelectedPool] = useState<PoolResult | null>(null);
  const [receiptsOpen, setReceiptsOpen] = useState(false);
  const [censusCardOpen, setCensusCardOpen] = useState(false);
  const [cardDownloaded, setCardDownloaded] = useState<string | null>(null);

  useEffect(() => {
    fetchCensus()
      .then((data) => setCensus(data))
      .catch((err: unknown) =>
        setLoadErr(err instanceof Error ? err.message : "Failed to load census data.")
      );
    fetchDriftRecheck().then((d) => setDrift(d));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setIsJudgeRoute(window.location.pathname.startsWith("/judge"));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (toJudge: boolean) => {
    setIsJudgeRoute(toJudge);
    window.history.pushState({}, "", toJudge ? "/judge" : "/");
  };

  const handleRunLiveAudit = async (overrideAddr?: string) => {
    const target = (overrideAddr ?? query).trim();
    if (!target) return;
    setLiveLoading(true);
    setLiveErr(null);
    try {
      const res = await runLiveTitrate(target);
      setLiveResult(res);
    } catch (err: unknown) {
      setLiveErr(err instanceof Error ? err.message : "Live audit failed.");
      setLiveResult(null);
    } finally {
      setLiveLoading(false);
    }
  };

  const availableDexes = useMemo(() => {
    if (!census) return [];
    return census.venue_leaderboard.map((v) => v.pool_dex);
  }, [census]);

  const combinedReceipts = useMemo(() => {
    const base = census?.receipts ?? [];
    if (!liveResult) return base;
    const seen = new Set(base.map((r) => r.id));
    const merged = [...base];
    for (const r of liveResult.receipts) {
      if (!seen.has(r.id)) merged.unshift(r);
    }
    return merged;
  }, [census, liveResult]);

  const censusCardSvg = useMemo(
    () => (census ? buildCensusCardSvg(census) : ""),
    [census]
  );

  const openSpotlight = (addr: string) => {
    const found = census?.pools.find((p) => p.pool_address === addr);
    if (found) setSelectedPool(found);
  };

  if (loadErr) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="font-serif text-2xl font-bold text-[#0E2F76]">
          Could not load Titrate Census
        </h1>
        <p className="mt-2 text-sm text-[#C81E3A]">{loadErr}</p>
      </main>
    );
  }

  if (!census) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-24 text-center">
        <div className="inline-flex items-center gap-3 rounded-2xl border border-[#A9C0E0] bg-white px-6 py-4 shadow-xs">
          <LoadingOrb
            size="lg"
            label="Loading 65-pool Solana Volume Authenticity Census…"
          />
        </div>
      </main>
    );
  }

  const hl = census.headline_metrics;

  return (
    <div className="min-h-screen bg-[#F4FEFF] text-[#0E2F76]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-20 border-b border-[#C4D5EC] bg-white/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate(false);
              }}
              className="flex items-center gap-2.5"
            >
              <TitrateLogo size={32} />
              <div>
                <span className="text-base font-extrabold tracking-tight text-[#0E2F76]">
                  titrate
                </span>
                <span className="ml-2 hidden rounded border border-[#C4D5EC] bg-[#F4FEFF] px-2 py-0.5 font-mono text-xs font-semibold text-[#475569] sm:inline">
                  v1.0 CENSUS
                </span>
              </div>
            </a>

            <nav aria-label="View mode" className="ml-2 flex items-center gap-1 rounded-lg border border-[#C4D5EC] bg-[#F4FEFF] p-0.5">
              <button
                type="button"
                onClick={() => navigate(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  !isJudgeRoute
                    ? "bg-[#0E2F76] text-[#F4FEFF]"
                    : "text-[#475569] hover:text-[#0E2F76]"
                }`}
              >
                Census
              </button>
              <button
                type="button"
                onClick={() => navigate(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  isJudgeRoute
                    ? "bg-[#0E2F76] text-[#F4FEFF]"
                    : "text-[#475569] hover:text-[#0E2F76]"
                }`}
              >
                Judge Tour
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCensusCardOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E2F76] px-3 py-1.5 text-xs font-semibold text-[#F4FEFF] hover:bg-[#173D91]"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Export Census Card</span>
            </button>
            <button
              type="button"
              onClick={() => setReceiptsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A9C0E0] bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#0E2F76] hover:bg-[#E6F1FB]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#0E7490]" />
              <span>Receipts ({combinedReceipts.length})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Zero-Auth Judge Tour Banner */}
        {isJudgeRoute && (
          <section className="rounded-2xl border border-[#A9C0E0] bg-white p-5 shadow-xs">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#0E2F76] uppercase">
                  <ShieldCheck className="h-4 w-4 text-[#0E7490]" />
                  Zero-Auth Judge Tour · Offline Verifiable
                </div>
                <p className="max-w-[58ch] text-sm text-[#475569]">
                  Inspect all <strong className="text-[#0E2F76]">{hl.scored_pools} audited Solana pools</strong> with zero API keys, open any <strong className="text-[#0E2F76]">Shareable Media Card</strong>, or verify every SHA-256 receipt locally with <code className="rounded border border-[#C4D5EC] bg-[#F4FEFF] px-1.5 py-0.5 font-mono text-xs text-[#0E2F76]">python verify_census.py snapshots/full/census.full.json</code>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openSpotlight("3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf")}
                  className="rounded-lg border border-rose-300 bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-[#C81E3A] hover:bg-rose-100/70"
                >
                  Spotlight: Poppy (11 wallets)
                </button>
                <button
                  type="button"
                  onClick={() => openSpotlight("7cHQ9M2WHuWRkWL6T1XQgyikN7Y55fzgCE515j3U8Hq")}
                  className="rounded-lg border border-orange-300 bg-orange-50/70 px-3 py-1.5 text-xs font-semibold text-[#9A3412] hover:bg-orange-100/70"
                >
                  Spotlight: AU79 (95.7% artifact)
                </button>
                <button
                  type="button"
                  onClick={() => openSpotlight("ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6")}
                  className="rounded-lg border border-cyan-300 bg-cyan-50/70 px-3 py-1.5 text-xs font-semibold text-[#0E7490] hover:bg-cyan-100/70"
                >
                  Spotlight: GRINDOOR (295 wallets)
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Above-the-Fold Editorial Headline & 4 KPI Cards */}
        <section className="rounded-2xl border border-[#C4D5EC] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#A9C0E0] bg-[#F4FEFF] px-3 py-1 font-mono text-xs font-semibold text-[#0E2F76]">
                SOLANA LONG-TAIL VOLUME AUTHENTICITY CENSUS · {census.generated_at.slice(0, 10)}
              </div>
              <h1 className="max-w-[26ch] font-serif text-3xl leading-tight font-bold tracking-tight text-balance text-[#0E2F76] sm:text-5xl">
                <span className="font-sans font-extrabold tabular-nums tracking-tight text-[#C81E3A]">
                  {hl.non_organic_volume_share_pct.toFixed(1)}%
                </span>{" "}
                of sampled Solana long-tail volume is non-organic flow.
              </h1>
              <p className="max-w-[58ch] text-sm leading-relaxed text-[#475569] text-pretty">
                Across <strong className="text-[#0E2F76]">{hl.scored_pools}</strong> stratified pools reporting{" "}
                <strong className="text-[#0E2F76]">
                  {fmtCompactUsd(hl.total_reported_h24_volume_usd)}
                </strong>{" "}
                24h volume (est. net-directional{" "}
                <strong className="text-[#0E7490]">
                  {fmtCompactUsd(hl.estimated_adjusted_h24_volume_usd)}
                </strong>
                ), CoinGecko&apos;s <code className="font-mono text-xs text-[#0E2F76]">is_anomalous</code> flags{" "}
                <strong className="text-[#9A3412]">
                  {hl.anomalous_trade_share_pct.toFixed(2)}%
                </strong>{" "}
                artifacts — Titrate adds concentration and churn signals underneath.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#C4D5EC] pt-4 sm:grid-cols-4 lg:w-[460px] lg:shrink-0 lg:grid-cols-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div>
                <div className="text-xs font-medium text-[#475569]">Pools Audited</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#0E2F76]">
                  {hl.scored_pools}
                </div>
                <div className="font-mono text-xs text-[#475569]">
                  {hl.total_sampled_trades.toLocaleString()} swaps
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#C81E3A]">&lt;= 35 Wallets</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#C81E3A]">
                  {hl.pct_pools_under_35_wallets.toFixed(1)}%
                </div>
                <div className="font-mono text-xs text-[#C81E3A]">
                  {hl.pools_under_35_wallets}/{hl.scored_pools} pools
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#475569]">Lowest VWAP Venue</div>
                <div className="mt-1 font-mono text-xl font-bold text-[#0E7490]">
                  {hl.lowest_non_organic_venue_vwap ?? "--"}
                </div>
                <div className="font-mono text-xs text-[#475569]">
                  highest: {hl.highest_non_organic_venue_vwap ?? "--"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#475569]">CG Artifact Rate</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#9A3412]">
                  {hl.anomalous_trade_share_pct.toFixed(2)}%
                </div>
                <div className="font-mono text-xs text-[#475569]">
                  {hl.total_anomalous_trades} flagged prints
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Pool / Token Mint Audit */}
        <LiveLookupBar
          query={query}
          onChangeQuery={setQuery}
          onRunAudit={handleRunLiveAudit}
          loading={liveLoading}
          error={liveErr}
          liveResult={liveResult}
          onInspectPool={(p) => setSelectedPool(p)}
        />

        {/* Two-Column Visual Research Grid: Scatter Map + Verdict Key */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ConcentrationScatter
              pools={census.pools}
              onSelectPool={(p) => setSelectedPool(p)}
            />
          </div>

          <section className="flex flex-col justify-between rounded-2xl border border-[#C4D5EC] bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0E2F76]">
                Data Signal Calibration (Data Signal, Not Verdict)
              </h2>
              <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-[#475569] text-pretty">
                CoinGecko&apos;s <code className="font-mono text-[#0E2F76]">is_anomalous</code> targets rounding and zero-value artifacts. Titrate adds deterministic concentration and two-way churn layers on top, without alleging intent.
              </p>

              <div className="mt-4 divide-y divide-[#E6F1FB]">
                {ALL_VERDICTS.map((v) => {
                  const count = hl.verdict_counts[v] ?? 0;
                  const meta = VERDICT_META[v];
                  return (
                    <div
                      key={v}
                      className="flex items-start justify-between gap-3 py-2.5"
                    >
                      <div className="space-y-1">
                        <VerdictBadge verdict={v} />
                        <p className="text-sm text-[#475569] text-pretty">{meta.shortRule}</p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#0E2F76]">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="mt-4 border-t border-[#C4D5EC] pt-3 text-sm text-[#475569] text-pretty">
              Data by CoinGecko API · {census.sample_window_disclosure}
            </p>
          </section>
        </div>

        {/* Method: four signals -> five structural readings */}
        <section className="rounded-2xl border border-[#C4D5EC] bg-white p-5 shadow-xs">
          <h2 className="font-serif text-lg font-bold text-[#0E2F76]">
            Method: four signals, five structural readings
          </h2>
          <p className="mt-2 max-w-[92ch] text-sm leading-relaxed text-[#475569] text-pretty">
            Per pool, Titrate reads CoinGecko&apos;s latest 300-swap window and computes four
            deterministic signals: <strong className="text-[#0E2F76]">wallet concentration</strong> (unique
            signers + top-5 volume share), <strong className="text-[#0E2F76]">two-way churn</strong> (recycled
            buy/sell symmetry), <strong className="text-[#0E2F76]">turnover</strong> (24h volume ÷ reserves,
            guarded for dust pools), and <strong className="text-[#0E2F76]">CoinGecko is_anomalous artifact share</strong>.
            Thresholds calibrated on real scans map these to five structural readings — ORGANIC-BROAD,
            CONCENTRATED-FLOW, HIGH-CHURN-RECYCLED, ANOMALY-POLLUTED, INCOMPLETE. They measure structure, not intent.
          </p>
        </section>

        {/* Venue Leaderboard */}
        <VenueLeaderboard
          venues={census.venue_leaderboard}
          selectedDex={dexFilter}
          onSelectDex={(dex) => setDexFilter(dex)}
        />

        {/* Capture-vs-Live Drift Recheck */}
        <DriftRecheckCard drift={drift} />

        {/* Full 65-Pool Ledger */}
        <PoolLedgerTable
          pools={census.pools}
          verdictFilter={verdictFilter}
          onChangeVerdict={setVerdictFilter}
          dexFilter={dexFilter}
          onChangeDex={setDexFilter}
          search={tableSearch}
          onChangeSearch={setTableSearch}
          availableDexes={availableDexes}
          onInspectPool={(p) => setSelectedPool(p)}
        />

        {/* Transparent Disclosures & CoinGecko Attribution Footer */}
        <footer className="rounded-2xl border border-[#C4D5EC] bg-white px-5 py-4 text-xs text-[#475569]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p className="text-sm font-semibold text-[#0E2F76]">
              Data by CoinGecko API · Confirmed on Solana Mainnet RPC
            </p>
            <p className="font-mono text-sm">
              {census.total_receipts} SHA-256{census.ed25519_attestation ? " + Ed25519" : ""} · python verify_census.py snapshots/full/census.full.json
            </p>
          </div>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-[#475569] text-pretty">
            Structural data signals, not trader intent — full scope boundaries in LIMITATIONS.md.
          </p>
        </footer>
      </main>

      {/* Pool Forensic & Editorial Card Modal */}
      <PoolDrawer
        pool={selectedPool}
        receipts={combinedReceipts}
        onClose={() => setSelectedPool(null)}
      />

      {/* Full Census Shareable Media Card Modal */}
      <DialogShell
        open={censusCardOpen}
        onClose={() => {
          setCardDownloaded(null);
          setCensusCardOpen(false);
        }}
        title="Shareable Census Media Card (1200×675)"
        subtitle="Publication-ready PNG & Vector SVG backed by 82 SHA-256 receipts · Data by CoinGecko API"
        maxWidthClass="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                await downloadPngFromSvg(censusCardSvg, "titrate-solana-volume-census.png");
                setCardDownloaded("png");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E2F76] px-3.5 py-2 text-xs font-semibold text-[#F4FEFF] hover:bg-[#173D91]"
            >
              {cardDownloaded === "png" ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              Download Retina PNG
            </button>
            <button
              type="button"
              onClick={() => {
                downloadSvg(censusCardSvg, "titrate-solana-volume-census.svg");
                setCardDownloaded("svg");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A9C0E0] bg-[#F4FEFF] px-3.5 py-2 text-xs font-semibold text-[#0E2F76] hover:bg-[#E6F1FB]"
            >
              {cardDownloaded === "svg" ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              Download SVG
            </button>
          </div>
          {censusCardSvg && (
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(censusCardSvg)}`}
              alt="Titrate Solana Long-Tail Volume Authenticity Census Summary Card"
              className="w-full rounded-xl border border-[#C4D5EC] bg-white"
            />
          )}
        </div>
      </DialogShell>

      {/* Receipt Ledger & Offline Verifier Modal */}
      <ReceiptDrawer
        open={receiptsOpen}
        onClose={() => setReceiptsOpen(false)}
        receipts={combinedReceipts}
        attestation={census.ed25519_attestation}
      />
    </div>
  );
}
