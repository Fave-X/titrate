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
            DEX &amp; Venue Authenticity Leaderboard
          </h2>
          <p className="text-sm text-[#525866]">
            Ranked lowest authenticity first. Qualified venues require &gt;= 3 audited pools. Click a row to filter pools.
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
            Solana DEX venue authenticity leaderboard ranked by score with minimum 3 pool threshold
          </caption>
          <thead>
            <tr className="border-b border-[#E3E1DA] text-xs font-semibold tracking-wide text-[#525866] uppercase">
              <th className="px-3.5 py-2.5">Venue</th>
              <th className="px-3 py-2.5 text-right">Pools</th>
              <th className="px-3 py-2.5 text-right">24h Vol</th>
              <th className="px-3 py-2.5 text-right">Med. Wallets</th>
              <th className="px-3 py-2.5 text-right">Two-Way Churn</th>
              <th className="px-3 py-2.5 text-right">Top-5 Share</th>
              <th className="px-3 py-2.5 text-right">CG Artifact</th>
              <th className="px-3.5 py-2.5 text-right">Auth Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0EEE8]">
            {venues.map((v) => {
              const isSelected = selectedDex === v.pool_dex;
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
                  <td data-label="24h Vol" className="px-3 py-2.5 text-right font-mono">
                    {fmtCompactUsd(v.total_h24_volume_usd)}
                  </td>
                  <td data-label="Med. Wallets" className="px-3 py-2.5 text-right font-mono">
                    {v.median_unique_wallets}
                  </td>
                  <td
                    data-label="Two-Way Churn"
                    className={`px-3 py-2.5 text-right font-mono font-semibold ${
                      v.avg_recycled_pct >= 70 ? "text-[#B91C1C]" : "text-[#14171F]"
                    }`}
                  >
                    {fmtPct(v.avg_recycled_pct)}
                  </td>
                  <td data-label="Top-5 Share" className="px-3 py-2.5 text-right font-mono">
                    {fmtPct(v.avg_top5_share_pct)}
                  </td>
                  <td data-label="CG Artifact" className="px-3 py-2.5 text-right font-mono">
                    {fmtPct(v.avg_anomalous_trade_pct, 2)}
                  </td>
                  <td data-label="Auth Score" className="px-3.5 py-2.5 text-right font-mono font-bold">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 ${
                        v.avg_authenticity_score < 32
                          ? "bg-rose-50 text-[#B91C1C]"
                          : v.avg_authenticity_score >= 48
                            ? "bg-teal-50 text-[#0F766E]"
                            : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {v.avg_authenticity_score.toFixed(1)}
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
