import { Share2 } from "lucide-react";
import { VerdictBadge } from "@/components/VerdictBadge";
import { fmtCompactUsd, fmtPct, shortAddr } from "@/lib/format";
import type { PoolResult, Verdict } from "@/types/titrate";

const VERDICT_FILTERS: Array<"ALL" | Verdict> = [
  "ALL",
  "HIGH-CHURN-RECYCLED",
  "CONCENTRATED-FLOW",
  "ORGANIC-BROAD",
  "ANOMALY-POLLUTED",
];

interface PoolLedgerTableProps {
  pools: PoolResult[];
  verdictFilter: "ALL" | Verdict;
  onChangeVerdict: (v: "ALL" | Verdict) => void;
  dexFilter: string;
  onChangeDex: (dex: string) => void;
  search: string;
  onChangeSearch: (q: string) => void;
  availableDexes: string[];
  onInspectPool: (pool: PoolResult) => void;
}

export function PoolLedgerTable({
  pools,
  verdictFilter,
  onChangeVerdict,
  dexFilter,
  onChangeDex,
  search,
  onChangeSearch,
  availableDexes,
  onInspectPool,
}: PoolLedgerTableProps) {
  const q = search.trim().toLowerCase();
  const filtered = pools.filter((p) => {
    if (verdictFilter !== "ALL" && p.verdict !== verdictFilter) return false;
    if (dexFilter !== "ALL" && p.pool_dex !== dexFilter) return false;
    if (
      q &&
      !p.pool_name.toLowerCase().includes(q) &&
      !p.pool_address.toLowerCase().includes(q) &&
      !p.pool_dex.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  return (
    <section className="rounded-2xl border border-[#C4D5EC] bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#0E2F76]">
            Audited Solana Pool Census ({filtered.length} of {pools.length})
          </h2>
          <p className="text-sm text-[#475569]">
            Each row scores CoinGecko&apos;s 300-swap window (<code className="font-mono text-xs text-[#0E2F76]">include_anomalous=true</code>). Click any pool for wallet concentrations &amp; card export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Filter pair or pool…"
            aria-label="Filter audited pools"
            className="rounded-lg border border-[#A9C0E0] bg-[#F4FEFF] px-3 py-1.5 text-xs text-[#0E2F76] placeholder:text-[#475569] focus:border-[#0E2F76] focus:bg-white focus:outline-none"
          />
          <select
            value={dexFilter}
            onChange={(e) => onChangeDex(e.target.value)}
            aria-label="Filter by DEX venue"
            className="rounded-lg border border-[#A9C0E0] bg-[#F4FEFF] px-2.5 py-1.5 font-mono text-xs text-[#0E2F76]"
          >
            <option value="ALL">All DEXs</option>
            {availableDexes.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {VERDICT_FILTERS.map((v) => {
          const active = verdictFilter === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => onChangeVerdict(v)}
              className={`rounded-full border px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                active
                  ? "border-[#0E2F76] bg-[#0E2F76] text-[#F4FEFF]"
                  : "border-[#A9C0E0] bg-[#F4FEFF] text-[#0E2F76] hover:bg-[#E6F1FB]"
              }`}
            >
              {v}
            </button>
          );
        })}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="pool-ledger-caption"
        className="table-wrapper mt-2 border-t border-[#C4D5EC]"
      >
        <table className="titrate-table text-left text-xs">
          <caption id="pool-ledger-caption" className="sr-only">
            Audited Solana liquidity pools with concentration, two-way churn, and anomaly metrics
          </caption>
          <thead>
            <tr className="border-b border-[#C4D5EC] text-xs font-semibold tracking-wide text-[#0E2F76] uppercase">
              <th className="px-3.5 py-2.5">Pool</th>
              <th className="px-3 py-2.5">DEX</th>
              <th className="px-3 py-2.5 text-right">24h Vol</th>
              <th className="px-3 py-2.5 text-right">Wallets / Swaps</th>
              <th className="px-3 py-2.5 text-right">Top-5 Share</th>
              <th className="px-3 py-2.5 text-right">Two-Way Churn</th>
              <th className="px-3 py-2.5 text-right">CG Artifact</th>
              <th className="px-3 py-2.5">Data Signal</th>
              <th className="px-3.5 py-2.5 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6F1FB]">
            {filtered.map((p) => (
              <tr
                key={p.pool_address}
                onClick={() => onInspectPool(p)}
                className="cursor-pointer hover:bg-[#F4FEFF]"
              >
                <th className="px-3.5 py-2.5 font-semibold text-[#0E2F76]">
                  <div>{p.pool_name}</div>
                  <div className="font-mono text-xs font-normal text-[#475569]">
                    {shortAddr(p.pool_address)}
                  </div>
                </th>
                <td data-label="DEX" className="px-3 py-2.5 font-mono text-[#475569]">
                  {p.pool_dex}
                </td>
                <td data-label="24h Vol" className="px-3 py-2.5 text-right font-mono">
                  {fmtCompactUsd(p.h24_volume_usd)}
                </td>
                <td data-label="Wallets" className="px-3 py-2.5 text-right font-mono">
                  <strong>{p.unique_wallets}</strong>/{p.sampled_trades}
                </td>
                <td data-label="Top-5 Share" className="px-3 py-2.5 text-right font-mono">
                  {fmtPct(p.top5_wallet_share_pct)}
                </td>
                <td
                  data-label="Two-Way Churn"
                  className={`px-3 py-2.5 text-right font-mono font-semibold ${
                    p.recycled_volume_pct >= 75 ? "text-[#C81E3A]" : "text-[#0E2F76]"
                  }`}
                >
                  {fmtPct(p.recycled_volume_pct)}
                </td>
                <td data-label="CG Artifact" className="px-3 py-2.5 text-right font-mono text-[#9A3412]">
                  {fmtPct(p.anomalous_trade_pct)}
                </td>
                <td data-label="Data Signal" className="px-3 py-2.5">
                  <VerdictBadge verdict={p.verdict} />
                </td>
                <td data-label="Score" className="px-3.5 py-2.5 text-right">
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#0E2F76]">
                    {p.authenticity_score.toFixed(1)}
                    <Share2 className="h-3.5 w-3.5 text-[#0E2F76]" aria-hidden="true" />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
