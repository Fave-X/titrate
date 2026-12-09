import type { Verdict } from "@/types/titrate";

export const VERDICT_META: Record<
  Verdict,
  {
    label: string;
    shortRule: string;
    bg: string;
    text: string;
    border: string;
    dotColor: string;
  }
> = {
  "ORGANIC-BROAD": {
    label: "ORGANIC-BROAD",
    shortRule: "> 45 wallets, Top 5 < 50%, < 75% two-way churn",
    bg: "bg-teal-50",
    text: "text-teal-800",
    border: "border-teal-300",
    dotColor: "#0F766E",
  },
  "CONCENTRATED-FLOW": {
    label: "CONCENTRATED-FLOW",
    shortRule: "Top 5 >= 50% share OR <= 45 unique signers (directional)",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-300",
    dotColor: "#B45309",
  },
  "HIGH-CHURN-RECYCLED": {
    label: "HIGH-CHURN-RECYCLED",
    shortRule: ">= 75% two-way churn OR (<= 35 wallets / >= 60% Top 5 with >= 55% churn)",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-300",
    dotColor: "#B91C1C",
  },
  "ANOMALY-POLLUTED": {
    label: "ANOMALY-POLLUTED",
    shortRule: "CoinGecko is_anomalous >= 10% of swaps or volume",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-300",
    dotColor: "#6D28D9",
  },
  INCOMPLETE: {
    label: "INCOMPLETE",
    shortRule: "< 20 sampled swaps or zero sample USD volume",
    bg: "bg-slate-100",
    text: "text-slate-700",
    border: "border-slate-300",
    dotColor: "#475569",
  },
};

export function fmtCompactUsd(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "--";
  if (Math.abs(n) >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function fmtUsd(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0,
  }).format(n);
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n == null || Number.isNaN(n)) return "--";
  return `${n.toFixed(digits)}%`;
}

export function shortAddr(addr: string | null | undefined, head = 6, tail = 4): string {
  if (!addr) return "--";
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}
