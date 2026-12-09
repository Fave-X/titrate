import { fmtCompactUsd, fmtPct } from "@/lib/format";
import type { VenueRow } from "@/types/titrate";

interface VenueLeaderboardProps {
  venues: VenueRow[];
  selectedDex: string;
  onSelectDex: (dex: string) => void;
}

export function VenueLeaderboard({
  venues,
  selectedDex,
  onSelectDex,
}: VenueLeaderboardProps) {
  return (
    <section className="rounded-2xl border border-[#E3E1DA] bg-white p-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#14171F]">
            DEX &amp; Venue Leaderboard (Ranked by Non-Organic VWAP Share)
          </h2>
          <p className="text-sm text-[#525866]">
            Qualified venues require &gt;= 3 scored pools. Bars compare raw reported 24h volume vs. net-directional adjusted volume.
          </p>
        </div>
        <span className="font-mono text-xs text-[#525866]">Data by CoinGecko API</span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="venue-leaderboard-caption"
        className="table-wrapper mt-3 border-t border-[#E3E1DA]"
      >
        <table className="titrate-table text-left text-xs">
          <caption id="venue-leaderboard-caption" className="sr-only">
            Solana DEX venue leaderboard ranked by volume-weighted non-organic share with raw versus adjusted bars
          </caption>
          <thead>
            <tr className="border-b border-[#E3E1DA] text-xs font-semibold tracking-wide text-[#525866] uppercase">
              <th className="px-3.5 py-2.5">Venue</th>
              <th className="px-3 py-2.5 text-right">Pools</th>
              <th className="px-3 py-2.5">Raw vs. Adjusted 24h Vol</th>
              <th className="px-3 py-2.5 text-right">Med. Wallets</th>
              <th className="px-3 py-2.5 text-right">Two-Way Churn</th>
              <th className="px-3 py-2.5 text-right">CG Artifact</th>
              <th className="px-3.5 py-2.5 text-right">Non-Organic (VWAP)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0EEE8]">
            {venues.map((v) => {
              const isSelected = selectedDex === v.pool_dex;
              const organicRatio =
                v.total_h24_volume_usd > 0
                  ? Math.max(2, Math.round((v.adjusted_h24_volume_usd / v.total_h24_volume_usd) * 100))
                  : 0;
              return (
                <tr
                  key={v.pool_dex}
                  onClick={() => onSelectDex(isSelected ? "ALL" : v.pool_dex)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? "bg-[#EFF6FF]" : "hover:bg-[#F8F7F4]"
                  }`}
                >
                  <th className="px-3.5 py-2.5 font-mono font-bold text-[#14171F]">
                    <span className="inline-flex items-center gap-2">
                      {v.pool_dex}
                      {v.small_sample && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-sans text-xs font-semibold text-[#525866]">
                          &lt;3 pools
                        </span>
                      )}
                    </span>
                  </th>
                  <td data-label="Pools" className="px-3 py-2.5 text-right font-mono">
                    {v.pool_count}
                  </td>
                  <td data-label="Raw vs Adjusted" className="px-3 py-2.5">
                    <div className="min-w-[170px] space-y-1">
                      <div className="flex justify-between font-mono text-xs">
                        <span className="text-[#525866]">{fmtCompactUsd(v.total_h24_volume_usd)}</span>
                        <span className="font-semibold text-[#0F766E]">
                          {fmtCompactUsd(v.adjusted_h24_volume_usd)} adj
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-rose-100">
                        <div
                          className="h-full rounded-full bg-[#0F766E]"
                          style={{ width: `${organicRatio}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td data-label="Med. Wallets" className="px-3 py-2.5 text-right font-mono">
                    {v.median_unique_wallets}
                  </td>
                  <td data-label="Two-Way Churn" className="px-3 py-2.5 text-right font-mono">
                    {fmtPct(v.avg_recycled_pct)}
                  </td>
                  <td data-label="CG Artifact" className="px-3 py-2.5 text-right font-mono">
                    {fmtPct(v.avg_anomalous_trade_pct, 2)}
                  </td>
                  <td data-label="Non-Organic VWAP" className="px-3.5 py-2.5 text-right font-mono font-bold">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 ${
                        v.non_organic_vwap_pct >= 80
                          ? "bg-rose-50 text-[#B91C1C]"
                          : v.non_organic_vwap_pct <= 25
                            ? "bg-teal-50 text-[#0F766E]"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {fmtPct(v.non_organic_vwap_pct)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
