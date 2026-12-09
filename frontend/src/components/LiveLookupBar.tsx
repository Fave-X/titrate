import { ArrowRight, FlaskConical, Loader2, Search } from "lucide-react";
import { VerdictBadge } from "@/components/VerdictBadge";
import { fmtCompactUsd, fmtPct } from "@/lib/format";
import type { LiveTitrateResponse, PoolResult } from "@/types/titrate";

const LIVE_SAMPLES = [
  {
    label: "Poppy / SOL (11 wallets)",
    address: "3P5HyiyUMdu6dXuwEPyZwJPsK57uSuHShdbgCdQtDvDf",
  },
  {
    label: "AU79 / SOL (95.7% artifact)",
    address: "7cHQ9M2WHuWRkWL6T1XQgyikN7Y55fzgCE515j3U8Hq",
  },
  {
    label: "GRINDOOR / SOL (295 wallets)",
    address: "ENvGx8fwtoimw6LpfJdc9YwQ2sN8TxfytqFPx7BX87o6",
  },
];

interface LiveLookupBarProps {
  query: string;
  onChangeQuery: (val: string) => void;
  onRunAudit: (addr?: string) => void;
  loading: boolean;
  error: string | null;
  liveResult: LiveTitrateResponse | null;
  onInspectPool: (pool: PoolResult) => void;
}

export function LiveLookupBar({
  query,
  onChangeQuery,
  onRunAudit,
  loading,
  error,
  liveResult,
  onInspectPool,
}: LiveLookupBarProps) {
  return (
    <section
      aria-label="Live pool or token audit"
      className="rounded-2xl border border-[#E3E1DA] bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-[#1D4ED8]" />
            <h2 className="text-sm font-bold tracking-tight text-[#14171F]">
              Titrate Any Solana Pool or Token Mint Live
            </h2>
          </div>
          <p className="mt-0.5 text-sm text-[#525866]">
            Server-side CoinGecko Analyst + Solana RPC proxy (<code className="font-mono text-xs text-[#14171F]">COINGECKO_API_KEY</code> stays off the client).
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunAudit();
          }}
          className="flex flex-1 flex-col gap-2 sm:flex-row lg:max-w-xl"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#525866]" />
            <input
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              placeholder="Paste Solana pool address or SPL token mint…"
              aria-label="Solana pool or token mint address"
              className="w-full rounded-xl border border-[#DCD8CE] bg-[#F8F7F4] py-2.5 pr-3 pl-9 font-mono text-xs text-[#14171F] placeholder:text-[#525866] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#14171F] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#272D3B] disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Auditing…
              </>
            ) : (
              <>
                Run Live Audit
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </form>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#525866]">Try live:</span>
        {LIVE_SAMPLES.map((s) => (
          <button
            key={s.address}
            type="button"
            onClick={() => {
              onChangeQuery(s.address);
              onRunAudit(s.address);
            }}
            className="rounded-full border border-[#E3E1DA] bg-[#F8F7F4] px-3 py-1 text-xs font-medium text-[#14171F] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]"
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      {liveResult && (
        <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-serif text-lg font-bold text-[#14171F]">
                {liveResult.pool.pool_name}
              </span>
              <span className="rounded bg-white px-2 py-0.5 font-mono text-xs text-[#525866]">
                {liveResult.pool.pool_dex}
              </span>
              <VerdictBadge verdict={liveResult.pool.verdict} />
              <span className="font-mono text-xs text-[#1D4ED8]">
                via {liveResult.resolved_via}
              </span>
            </div>
            <p className="text-xs text-[#525866]">
              Score{" "}
              <strong className="font-mono text-[#14171F]">
                {liveResult.pool.authenticity_score.toFixed(1)}/100
              </strong>{" "}
              ·{" "}
              <strong className="font-mono text-[#14171F]">
                {liveResult.pool.unique_wallets}
              </strong>{" "}
              wallets in {liveResult.pool.sampled_trades} swaps · Churn{" "}
              <strong className="font-mono text-[#B91C1C]">
                {fmtPct(liveResult.pool.recycled_volume_pct)}
              </strong>{" "}
              · 24h Vol {fmtCompactUsd(liveResult.pool.h24_volume_usd)} ·{" "}
              {liveResult.total_receipts} SHA-256 receipts ·{" "}
              <span className="font-semibold text-[#14171F]">
                {liveResult.attribution}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onInspectPool(liveResult.pool)}
            className="shrink-0 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            Inspect &amp; Export Card
          </button>
        </div>
      )}
    </section>
  );
}
