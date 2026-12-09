import { useState } from "react";
import { VerdictBadge } from "@/components/VerdictBadge";
import { fmtCompactUsd, fmtPct, VERDICT_META } from "@/lib/format";
import type { PoolResult } from "@/types/titrate";

interface ConcentrationScatterProps {
  pools: PoolResult[];
  onSelectPool: (pool: PoolResult) => void;
}

const W = 720;
const H = 320;
const PAD_L = 58;
const PAD_R = 20;
const PAD_T = 20;
const PAD_B = 42;
const LOG_MIN = 4; // $10K
const LOG_MAX = 8; // $100M

export function ConcentrationScatter({
  pools,
  onSelectPool,
}: ConcentrationScatterProps) {
  const [hovered, setHovered] = useState<PoolResult | null>(null);

  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xPos = (wallets: number) =>
    PAD_L + (Math.min(300, Math.max(0, wallets)) / 300) * plotW;

  const yPos = (h24: number) => {
    const lv = Math.log10(Math.max(10_000, h24 || 10_000));
    const norm = Math.min(1, Math.max(0, (lv - LOG_MIN) / (LOG_MAX - LOG_MIN)));
    return PAD_T + (1 - norm) * plotH;
  };

  const concLineX = xPos(35);

  return (
    <section className="flex flex-col rounded-2xl border border-[#E3E1DA] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#14171F]">
            Concentration Map: Reported Volume vs. Unique Wallets
          </h2>
          <p className="text-sm text-[#525866]">
            Each dot is one audited pool (300-swap window). Click any point to inspect &amp; export its card.
          </p>
        </div>
        <span className="rounded-full bg-rose-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#B91C1C]">
          Shaded: &lt;= 35 wallets
        </span>
      </div>

      <div className="relative mt-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Scatter plot of 24h reported volume versus unique wallets across 65 Solana pools"
        >
          {/* Shaded <=35 wallet concentration zone */}
          <rect
            x={PAD_L}
            y={PAD_T}
            width={concLineX - PAD_L}
            height={plotH}
            fill="rgba(185, 28, 28, 0.06)"
          />
          <line
            x1={concLineX}
            y1={PAD_T}
            x2={concLineX}
            y2={PAD_T + plotH}
            stroke="#FCA5A5"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />

          {/* Y grid lines ($10K, $100K, $1M, $10M, $100M) */}
          {[4, 5, 6, 7, 8].map((exp) => {
            const y = yPos(10 ** exp);
            const lbl =
              exp === 4
                ? "$10K"
                : exp === 5
                  ? "$100K"
                  : exp === 6
                    ? "$1M"
                    : exp === 7
                      ? "$10M"
                      : "$100M";
            return (
              <g key={exp}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke="#EFECE4"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#525866"
                >
                  {lbl}
                </text>
              </g>
            );
          })}

          {/* X axis ticks */}
          {[0, 35, 100, 200, 300].map((val) => {
            const x = xPos(val);
            return (
              <g key={val}>
                <line
                  x1={x}
                  y1={PAD_T + plotH}
                  x2={x}
                  y2={PAD_T + plotH + 5}
                  stroke="#94A3B8"
                />
                <text
                  x={x}
                  y={PAD_T + plotH + 20}
                  textAnchor="middle"
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                  fill={val === 35 ? "#B91C1C" : "#525866"}
                  fontWeight={val === 35 ? "700" : "500"}
                >
                  {val}
                </text>
              </g>
            );
          })}

          <text
            x={PAD_L + plotW / 2}
            y={H - 4}
            textAnchor="middle"
            fontSize="13"
            fill="#525866"
          >
            Unique Wallets in 300-Swap Sample Window
          </text>

          {/* Points */}
          {pools.map((p) => {
            const cx = xPos(p.unique_wallets);
            const cy = yPos(p.h24_volume_usd);
            const meta = VERDICT_META[p.verdict] ?? VERDICT_META.INCOMPLETE;
            const isActive = hovered?.pool_address === p.pool_address;
            return (
              <circle
                key={p.pool_address}
                cx={cx}
                cy={cy}
                r={isActive ? 7.5 : 5.2}
                fill={meta.dotColor}
                fillOpacity={isActive ? 1 : 0.82}
                stroke="#FFFFFF"
                strokeWidth={isActive ? 2 : 1.2}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(p)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectPool(p)}
              />
            );
          })}
        </svg>

        {hovered && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E3E1DA] bg-[#F8F7F4] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <strong className="font-mono text-[#14171F]">{hovered.pool_name}</strong>
              <span className="text-[#525866]">({hovered.pool_dex})</span>
              <VerdictBadge verdict={hovered.verdict} />
            </div>
            <div className="font-mono text-[#525866]">
              24h <strong className="text-[#14171F]">{fmtCompactUsd(hovered.h24_volume_usd)}</strong> ·{" "}
              <strong className="text-[#14171F]">{hovered.unique_wallets}</strong> wallets · Churn{" "}
              <strong className="text-[#B91C1C]">{fmtPct(hovered.recycled_volume_pct)}</strong>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
