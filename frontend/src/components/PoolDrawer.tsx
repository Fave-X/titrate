import { useMemo, useState } from "react";
import { Check, Download, ExternalLink, Image as ImageIcon } from "lucide-react";
import { DialogShell } from "@/components/DialogShell";
import { VerdictBadge } from "@/components/VerdictBadge";
import { buildPoolCardSvg, downloadPngFromSvg, downloadSvg } from "@/lib/cardExporter";
import { fmtCompactUsd, fmtPct, fmtUsd, shortAddr } from "@/lib/format";
import type { PoolResult, Receipt } from "@/types/titrate";

interface PoolDrawerProps {
  pool: PoolResult | null;
  receipts: Receipt[];
  onClose: () => void;
}

export function PoolDrawer({ pool, receipts, onClose }: PoolDrawerProps) {
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const primarySha = useMemo(() => {
    if (!pool) return undefined;
    const match = receipts.find((r) => pool.receipt_ids.includes(r.id));
    return match?.sha256;
  }, [pool, receipts]);

  const cardSvg = useMemo(
    () => (pool ? buildPoolCardSvg(pool, primarySha) : ""),
    [pool, primarySha]
  );

  const slug = pool
    ? `${pool.base_symbol.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${pool.pool_dex}`
    : "pool";

  return (
    <DialogShell
      open={Boolean(pool)}
      onClose={() => {
        setDownloaded(null);
        onClose();
      }}
      title={pool ? `${pool.pool_name} — Volume Titration` : "Pool Forensics"}
      subtitle={
        pool
          ? `${pool.pool_dex} · ${pool.pool_address} · Data by CoinGecko API`
          : undefined
      }
      maxWidthClass="max-w-5xl"
    >
      {pool && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <VerdictBadge verdict={pool.verdict} />
              <span className="font-mono text-xs text-[#525866]">
                Score <strong className="text-[#14171F]">{pool.authenticity_score.toFixed(1)}/100</strong>
              </span>
              <span className="font-mono text-xs text-[#525866]">
                · Sample window: {pool.sampled_trades} swaps
              </span>
            </div>
            <span className="text-xs text-[#525866]">{pool.verdict_reason}</span>
          </div>

          {/* 4 Signal Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E3E1DA] bg-[#F8F7F4] p-3.5">
              <div className="text-xs font-medium text-[#525866]">Unique Wallets</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#14171F]">
                {pool.unique_wallets}
              </div>
              <div className="mt-0.5 font-mono text-xs text-[#525866]">
                eff {pool.effective_traders.toFixed(1)} · HHI {pool.hhi}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
              <div className="text-xs font-medium text-rose-800">Non-Organic Churn</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#B91C1C]">
                {fmtPct(pool.recycled_volume_pct)}
              </div>
              <div className="mt-0.5 font-mono text-xs text-rose-800">
                Mean {fmtPct(pool.mean_wallet_churn_pct)} · Net {fmtPct(pool.net_flow_pct)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E3E1DA] bg-[#F8F7F4] p-3.5">
              <div className="text-xs font-medium text-[#525866]">Top-5 Wallet Share</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#14171F]">
                {fmtPct(pool.top5_wallet_share_pct)}
              </div>
              <div className="mt-0.5 font-mono text-xs text-[#525866]">
                Top 1: {fmtPct(pool.top1_wallet_share_pct)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E3E1DA] bg-[#F8F7F4] p-3.5">
              <div className="text-xs font-medium text-[#525866]">CG Artifact Rate</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#14171F]">
                {fmtPct(pool.anomalous_trade_pct)}
              </div>
              <div className="mt-0.5 font-mono text-xs text-[#525866]">
                {pool.anomalous_trade_count}/{pool.sampled_trades} swaps flagged
              </div>
            </div>
          </div>

          {/* 1-Click Shareable Editorial Card (Media Output) */}
          <div className="rounded-2xl border border-[#DCD8CE] bg-[#F8F7F4] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[#1D4ED8]" />
                <span className="text-sm font-bold text-[#14171F]">
                  Shareable Editorial Media Card (1200×675)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await downloadPngFromSvg(cardSvg, `titrate-${slug}.png`);
                    setDownloaded("png");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  {downloaded === "png" ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  Download Retina PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadSvg(cardSvg, `titrate-${slug}.svg`);
                    setDownloaded("svg");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCD8CE] bg-white px-3 py-1.5 text-xs font-semibold text-[#14171F] hover:bg-[#EFECE4]"
                >
                  {downloaded === "svg" ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                  Download SVG
                </button>
              </div>
            </div>
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(cardSvg)}`}
              alt={`Shareable volume concentration card for ${pool.pool_name}`}
              className="w-full rounded-xl border border-[#E3E1DA] bg-white"
            />
          </div>

          {/* Top 5 Wallets Breakdown */}
          <div>
            <h3 className="mb-2 text-sm font-bold text-[#14171F]">
              Top 5 Wallets in Sample Window ({fmtCompactUsd(pool.sampled_volume_usd)})
            </h3>
            <div className="overflow-x-auto rounded-xl border border-[#E3E1DA]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F2EC] text-xs font-semibold text-[#525866] uppercase">
                  <tr>
                    <th className="px-3 py-2">Signer Wallet</th>
                    <th className="px-3 py-2 text-right">Swaps</th>
                    <th className="px-3 py-2 text-right">Volume</th>
                    <th className="px-3 py-2 text-right">Buy / Sell</th>
                    <th className="px-3 py-2 text-right">Recycled $</th>
                    <th className="px-3 py-2 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEE8]">
                  {pool.top_wallets.map((w) => (
                    <tr key={w.wallet}>
                      <td className="px-3 py-2 font-mono text-[#14171F]">
                        {shortAddr(w.wallet, 8, 6)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{w.trade_count}</td>
                      <td className="px-3 py-2 text-right font-mono">{fmtUsd(w.volume_usd)}</td>
                      <td className="px-3 py-2 text-right font-mono text-[#525866]">
                        {fmtUsd(w.buy_usd)} / {fmtUsd(w.sell_usd)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-[#B91C1C]">
                        {fmtUsd(w.recycled_usd)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">
                        {fmtPct(w.share_pct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Solana Mainnet RPC Signer Confirmation */}
          {pool.rpc_checks.length > 0 && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs">
              <div className="font-bold text-teal-900">Solana Mainnet RPC Signer Check</div>
              {pool.rpc_checks.map((rpc) => (
                <div key={rpc.tx_hash} className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-teal-900">
                  <span>
                    Slot {rpc.slot ?? "--"} · fee payer == tx_from:{" "}
                    <strong>{String(rpc.cg_equals_fee_payer)}</strong> · Jupiter:{" "}
                    {String(rpc.jupiter_routed)}
                  </span>
                  <a
                    href={rpc.solscan_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline"
                  >
                    Solscan <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E1DA] pt-3 text-xs text-[#525866]">
            <span>Data by CoinGecko API · Data signal, not verdict · tx_from_address = fee payer/signer</span>
            <span className="font-mono">{pool.receipt_ids.length} receipts linked</span>
          </div>
        </div>
      )}
    </DialogShell>
  );
}
