import { VerdictBadge } from "@/components/VerdictBadge";
import { fmtPct } from "@/lib/format";
import type { DriftBundle } from "@/types/titrate";

export function DriftRecheckCard({ drift }: { drift: DriftBundle | null }) {
  if (!drift || drift.rows.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[#C4D5EC] bg-white p-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#0E2F76]">
            Capture-Time vs. Live Drift Recheck (12h Later)
          </h2>
          <p className="text-sm text-[#475569] text-pretty">
            Re-auditing 6 pools live from <span className="font-mono text-xs text-[#0E2F76]">{drift.baseline_capture_at.slice(0, 16)}Z</span> to{" "}
            <span className="font-mono text-xs text-[#0E2F76]">{drift.generated_at.slice(0, 16)}Z</span> (plus fixed 60m <code className="font-mono text-xs text-[#0E2F76]">/trades/range</code> checks) tests whether high-churn bursts persist or vanish.
          </p>
        </div>
        <span className="font-mono text-xs text-[#0E2F76]">
          {drift.total_receipts} drift receipts · Data by CoinGecko API
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="drift-table-caption"
        className="table-wrapper mt-3 border-t border-[#C4D5EC]"
      >
        <table className="titrate-table text-left text-xs">
          <caption id="drift-table-caption" className="sr-only">
            Capture-time versus live signal drift across 6 representative Solana pools
          </caption>
          <thead>
            <tr className="border-b border-[#C4D5EC] text-xs font-semibold tracking-wide text-[#0E2F76] uppercase">
              <th className="px-3.5 py-2.5">Pool</th>
              <th className="px-3 py-2.5">Capture Signal</th>
              <th className="px-3 py-2.5">Live Signal (12h)</th>
              <th className="px-3 py-2.5 text-right">Wallets (Cap → Live)</th>
              <th className="px-3 py-2.5 text-right">Non-Organic (Cap → Live)</th>
              <th className="px-3.5 py-2.5 text-right">Fixed 60m Range</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6F1FB]">
            {drift.rows.map((r) => (
              <tr key={r.pool_address} className="hover:bg-[#F4FEFF]">
                <th className="px-3.5 py-2.5 font-semibold text-[#0E2F76]">
                  <div>{r.pool_name}</div>
                  <div className="font-mono text-xs font-normal text-[#475569]">
                    {r.pool_dex}
                  </div>
                </th>
                <td data-label="Capture Signal" className="px-3 py-2.5">
                  <VerdictBadge verdict={r.capture_signal} />
                </td>
                <td data-label="Live Signal" className="px-3 py-2.5">
                  <VerdictBadge verdict={r.live_signal} />
                </td>
                <td data-label="Wallets" className="px-3 py-2.5 text-right font-mono">
                  <span>
                    {r.capture_wallets} → <strong>{r.live_wallets}</strong>{" "}
                    <span className="text-[#475569]">
                      ({r.delta_wallets >= 0 ? `+${r.delta_wallets}` : r.delta_wallets})
                    </span>
                  </span>
                </td>
                <td data-label="Non-Organic" className="px-3 py-2.5 text-right font-mono">
                  <span>
                    {fmtPct(r.capture_non_organic_pct)} → <strong>{fmtPct(r.live_non_organic_pct)}</strong>
                  </span>
                </td>
                <td data-label="Fixed 60m Range" className="px-3.5 py-2.5 text-right font-mono text-[#475569]">
                  {r.fixed_60m
                    ? `${r.fixed_60m.trades} swaps · ${r.fixed_60m.unique_wallets}w`
                    : "n/a"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[92ch] text-sm leading-relaxed text-[#475569] text-pretty">
        Drift reflects rotation in CoinGecko&apos;s 300-swap window: sparse pools can return INCOMPLETE on
        live re-audit and readings can flip as the sample turns over. Disclosed, not hidden.
      </p>
    </section>
  );
}
