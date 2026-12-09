import { useEffect, useMemo, useState } from "react";
import { Check, Download, FileCheck2, Image as ImageIcon, ShieldCheck } from "lucide-react";
import { ConcentrationScatter } from "@/components/ConcentrationScatter";
import { DialogShell } from "@/components/DialogShell";
import { DriftRecheckCard } from "@/components/DriftRecheckCard";
import { LiveLookupBar } from "@/components/LiveLookupBar";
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
        <h1 className="font-serif text-2xl font-bold text-[#14171F]">
          Could not load Titrate Census
        </h1>
        <p className="mt-2 text-sm text-[#B91C1C]">{loadErr}</p>
      </main>
    );
  }

  if (!census) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-24 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E3E1DA] bg-white px-4 py-2 text-xs font-medium text-[#525866]">
          <TitrateLogo size={20} />
          Loading 65-pool Solana Volume Authenticity Census…
        </div>
      </main>
    );
  }

  const hl = census.headline_metrics;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#14171F]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-20 border-b border-[#E3E1DA] bg-[#F8F7F4]/95 backdrop-blur-sm">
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
                <span className="text-base font-extrabold tracking-tight text-[#14171F]">
                  titrate
                </span>
                <span className="ml-2 hidden rounded bg-[#EFECE4] px-2 py-0.5 font-mono text-xs font-semibold text-[#525866] sm:inline">
                  v1.0 CENSUS
                </span>
              </div>
            </a>

            <nav aria-label="View mode" className="ml-2 flex items-center gap-1 rounded-lg border border-[#E3E1DA] bg-white p-0.5">
              <button
                type="button"
                onClick={() => navigate(false)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  !isJudgeRoute
                    ? "bg-[#14171F] text-white"
                    : "text-[#525866] hover:text-[#14171F]"
                }`}
              >
                Census
              </button>
              <button
                type="button"
                onClick={() => navigate(true)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  isJudgeRoute
                    ? "bg-[#14171F] text-white"
                    : "text-[#525866] hover:text-[#14171F]"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>Export Census Card</span>
            </button>
            <button
              type="button"
              onClick={() => setReceiptsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD8CE] bg-white px-3 py-1.5 font-mono text-xs font-semibold text-[#14171F] hover:bg-[#EFECE4]"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Receipts ({combinedReceipts.length})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Zero-Auth Judge Tour Banner */}
        {isJudgeRoute && (
          <section className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#1D4ED8] uppercase">
                  <ShieldCheck className="h-4 w-4" />
                  Zero-Auth Judge Tour · Offline Verifiable
                </div>
                <p className="max-w-[58ch] text-sm text-[#14171F]">
                  Inspect all <strong>{hl.scored_pools} audited Solana pools</strong> with zero API keys, open any <strong>Shareable Media Card</strong>, or verify every SHA-256 receipt locally with <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs">python verify_census.py snapshots/full/census.full.json</code>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openSpotlight("3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf")}
                  className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-rose-50"
                >
                  Spotlight: Poppy (11 wallets)
                </button>
                <button
                  type="button"
                  onClick={() => openSpotlight("7cHQ9M2WHuWRkWL6T1XQgyikN7Y55fzgCE515j3U8Hq")}
                  className="rounded-lg border border-purple-300 bg-white px-3 py-1.5 text-xs font-semibold text-purple-800 hover:bg-purple-50"
                >
                  Spotlight: AU79 (95.7% artifact)
                </button>
                <button
                  type="button"
                  onClick={() => openSpotlight("ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6")}
                  className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50"
                >
                  Spotlight: GRINDOOR (295 wallets)
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Above-the-Fold Editorial Headline & 4 KPI Cards */}
        <section className="rounded-2xl border border-[#E3E1DA] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E3E1DA] bg-[#F8F7F4] px-3 py-1 font-mono text-xs font-semibold text-[#525866]">
                SOLANA LONG-TAIL VOLUME AUTHENTICITY CENSUS · {census.generated_at.slice(0, 10)}
              </div>
              <h1 className="max-w-[26ch] font-serif text-3xl leading-tight font-bold tracking-tight text-balance text-[#14171F] sm:text-5xl">
                <span className="font-mono text-[#B91C1C]">
                  {hl.non_organic_volume_share_pct.toFixed(1)}%
                </span>{" "}
                of sampled Solana long-tail volume is non-organic flow.
              </h1>
              <p className="max-w-[58ch] text-sm leading-relaxed text-[#525866] text-pretty">
                Across <strong>{hl.scored_pools}</strong> stratified pools reporting{" "}
                <strong className="text-[#14171F]">
                  {fmtCompactUsd(hl.total_reported_h24_volume_usd)}
                </strong>{" "}
                24h volume (est. net-directional{" "}
                <strong className="text-[#0F766E]">
                  {fmtCompactUsd(hl.estimated_adjusted_h24_volume_usd)}
                </strong>
                ), CoinGecko&apos;s <code className="font-mono text-xs text-[#14171F]">is_anomalous</code> flags{" "}
                <strong className="text-[#14171F]">
                  {hl.anomalous_trade_share_pct.toFixed(2)}%
                </strong>{" "}
                artifacts — Titrate adds concentration and churn signals underneath.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#E3E1DA] pt-4 sm:grid-cols-4 lg:w-[460px] lg:shrink-0 lg:grid-cols-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div>
                <div className="text-xs font-medium text-[#525866]">Pools Audited</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#14171F]">
                  {hl.scored_pools}
                </div>
                <div className="font-mono text-xs text-[#525866]">
                  {hl.total_sampled_trades.toLocaleString()} swaps
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-rose-800">&lt;= 35 Wallets</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#B91C1C]">
                  {hl.pct_pools_under_35_wallets.toFixed(1)}%
                </div>
                <div className="font-mono text-xs text-rose-800">
                  {hl.pools_under_35_wallets}/{hl.scored_pools} pools
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#525866]">Lowest VWAP Venue</div>
                <div className="mt-1 font-mono text-xl font-bold text-[#0F766E]">
                  {hl.lowest_non_organic_venue_vwap ?? "--"}
                </div>
                <div className="font-mono text-xs text-[#525866]">
                  highest: {hl.highest_non_organic_venue_vwap ?? "--"}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#525866]">CG Artifact Rate</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#14171F]">
                  {hl.anomalous_trade_share_pct.toFixed(2)}%
                </div>
                <div className="font-mono text-xs text-[#525866]">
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

          <section className="flex flex-col justify-between rounded-2xl border border-[#E3E1DA] bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <h2 className="font-serif text-lg font-bold text-[#14171F]">
                Data Signal Calibration (Data Signal, Not Verdict)
              </h2>
              <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-[#525866] text-pretty">
                CoinGecko&apos;s <code className="font-mono">is_anomalous</code> targets rounding and zero-value artifacts. Titrate adds deterministic concentration and two-way churn layers on top, without alleging intent.
              </p>

              <div className="mt-4 divide-y divide-[#F0EEE8]">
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
                        <p className="text-sm text-[#525866] text-pretty">{meta.shortRule}</p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#14171F]">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="mt-4 border-t border-[#E3E1DA] pt-3 text-sm text-[#525866] text-pretty">
              Data by CoinGecko API · {census.sample_window_disclosure}
            </p>
          </section>
        </div>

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
        <footer className="rounded-2xl border border-[#E3E1DA] bg-white px-5 py-4 text-xs text-[#525866]">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p className="text-sm font-semibold text-[#14171F]">
              Data by CoinGecko API · Confirmed on Solana Mainnet RPC
            </p>
            <p className="font-mono text-sm">
              {census.total_receipts} SHA-256{census.ed25519_attestation ? " + Ed25519" : ""} · python verify_census.py snapshots/full/census.full.json
            </p>
          </div>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-[#525866] text-pretty">
            {census.disclaimer} Two-way churn includes market makers, arbitrage routers, and split execution alongside cyclical flow.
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD8CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#14171F] hover:bg-[#EFECE4]"
            >
              {cardDownloaded === "svg" ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              Download SVG
            </button>
          </div>
          {censusCardSvg && (
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(censusCardSvg)}`}
              alt="Titrate Solana Long-Tail Volume Authenticity Census Summary Card"
              className="w-full rounded-xl border border-[#E3E1DA] bg-white"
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
