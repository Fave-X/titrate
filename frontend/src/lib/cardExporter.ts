import { fmtCompactUsd, fmtPct, shortAddr } from "@/lib/format";
import type { CensusBundle, PoolResult, Verdict } from "@/types/titrate";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const VERDICT_HEX: Record<Verdict, { bg: string; fg: string; stroke: string }> = {
  "ORGANIC-BROAD": { bg: "#ECFEFF", fg: "#0E7490", stroke: "#67E8F9" },
  "CONCENTRATED-FLOW": { bg: "#FFFBEB", fg: "#B45309", stroke: "#FCD34D" },
  "HIGH-CHURN-RECYCLED": { bg: "#FFF1F2", fg: "#C81E3A", stroke: "#FDA4AF" },
  "ANOMALY-POLLUTED": { bg: "#FFF7ED", fg: "#9A3412", stroke: "#FDBA74" },
  INCOMPLETE: { bg: "#F4FEFF", fg: "#0E2F76", stroke: "#A9C0E0" },
};

const LOGO_SVG = `
  <g transform="translate(0,0)">
    <rect width="38" height="38" rx="9" fill="#0E2F76" />
    <path d="M15.4 7H22.6V13.6L28.8 25.6C29.5 27.1 28.4 29 26.7 29H11.3C9.6 29 8.5 27.1 9.2 25.6L15.4 13.6V7Z" stroke="#F4FEFF" stroke-width="2" stroke-linejoin="round" fill="none"/>
    <path d="M11.5 22.8C13.8 21.6 16.7 23.8 19 22.8C21.3 21.8 24.2 21.6 26.5 22.8L27.9 25.6C28.3 26.4 27.7 27.5 26.7 27.5H11.3C10.3 27.5 9.7 26.4 10.1 25.6L11.5 22.8Z" fill="#A9C0E0"/>
    <circle cx="19" cy="17.2" r="1.7" fill="#0E7490"/>
    <line x1="13.7" y1="7" x2="24.3" y2="7" stroke="#F4FEFF" stroke-width="2.2" stroke-linecap="round"/>
  </g>
`;

export function buildCensusCardSvg(census: CensusBundle): string {
  const hl = census.headline_metrics;
  const topVenues = census.venue_leaderboard.filter((v) => !v.small_sample).slice(0, 5);
  const sigShort = census.ed25519_attestation
    ? `Ed25519 ${census.ed25519_attestation.signature_hex.slice(0, 10)}…`
    : "SHA-256 verified";
  const stamp = escXml(`${census.generated_at.slice(0, 10)} · ${census.total_receipts} SHA-256 · ${sigShort}`);

  const venueRows = topVenues
    .map((v, idx) => {
      const y = 305 + idx * 54;
      const barW = Math.min(220, Math.max(8, Math.round((v.non_organic_vwap_pct / 100) * 220)));
      const barColor =
        v.non_organic_vwap_pct >= 80
          ? "#C81E3A"
          : v.non_organic_vwap_pct >= 50
            ? "#B45309"
            : "#0E7490";
      return `
        <text x="640" y="${y}" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="700" fill="#0E2F76">${escXml(v.pool_dex)}</text>
        <text x="640" y="${y + 20}" font-family="Consolas, monospace" font-size="13" fill="#475569">${v.pool_count} pools · med ${v.median_unique_wallets}w · ${escXml(fmtCompactUsd(v.adjusted_h24_volume_usd))} adj</text>
        <rect x="815" y="${y - 14}" width="220" height="14" rx="7" fill="#DCE8F6" />
        <rect x="815" y="${y - 14}" width="${barW}" height="14" rx="7" fill="${barColor}" />
        <text x="1120" y="${y - 2}" text-anchor="end" font-family="Consolas, monospace" font-size="16" font-weight="700" fill="${barColor}">${v.non_organic_vwap_pct.toFixed(1)}%</text>
      `;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F4FEFF"/>
      <stop offset="100%" stop-color="#E6F1FB"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#bg)" />
  <rect x="28" y="28" width="1144" height="619" rx="22" fill="#FFFFFF" stroke="#A9C0E0" stroke-width="1.5" />

  <g transform="translate(56, 54)">
    ${LOGO_SVG}
    <text x="52" y="25" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="800" letter-spacing="-0.6" fill="#0E2F76">titrate</text>
    <text x="148" y="25" font-family="Consolas, monospace" font-size="14" font-weight="600" fill="#475569">SOLANA VOLUME AUTHENTICITY CENSUS</text>
  </g>
  <rect x="930" y="57" width="214" height="32" rx="16" fill="#0E2F76" />
  <text x="1037" y="78" text-anchor="middle" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="#F4FEFF">${hl.scored_pools} POOLS · ${(hl.total_sampled_trades / 1000).toFixed(1)}K SWAPS</text>

  <line x1="56" y1="108" x2="1144" y2="108" stroke="#C4D5EC" stroke-width="1.5" />

  <!-- Left Headline Finding -->
  <text x="56" y="206" font-family="Consolas, monospace" font-size="80" font-weight="800" fill="#C81E3A">${hl.non_organic_volume_share_pct.toFixed(1)}%</text>
  <text x="56" y="252" font-family="Georgia, serif" font-size="30" font-weight="700" fill="#0E2F76">of Solana long-tail volume is</text>
  <text x="56" y="288" font-family="Georgia, serif" font-size="30" font-weight="700" fill="#0E2F76">non-organic data-signal flow.</text>
  <text x="56" y="330" font-family="Inter, system-ui, sans-serif" font-size="16" fill="#475569">Raw 24h: ${escXml(fmtCompactUsd(hl.total_reported_h24_volume_usd))} → Est. Net-Directional Adjusted: ${escXml(fmtCompactUsd(hl.estimated_adjusted_h24_volume_usd))}</text>

  <!-- KPI strip left -->
  <rect x="56" y="366" width="252" height="108" rx="14" fill="#F4FEFF" stroke="#A9C0E0" />
  <text x="74" y="396" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="600" fill="#475569">CG Artifact Flag Rate</text>
  <text x="74" y="442" font-family="Consolas, monospace" font-size="34" font-weight="800" fill="#9A3412">${hl.anomalous_trade_share_pct.toFixed(2)}%</text>
  <text x="74" y="462" font-family="Inter, system-ui, sans-serif" font-size="12" fill="#475569">is_anomalous catches artifacts</text>

  <rect x="324" y="366" width="268" height="108" rx="14" fill="#FFF1F2" stroke="#FDA4AF" />
  <text x="342" y="396" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="600" fill="#881337">Pools &lt;= 35 Wallets</text>
  <text x="342" y="442" font-family="Consolas, monospace" font-size="34" font-weight="800" fill="#C81E3A">${hl.pct_pools_under_35_wallets.toFixed(1)}%</text>
  <text x="342" y="462" font-family="Inter, system-ui, sans-serif" font-size="12" fill="#881337">${hl.pools_under_35_wallets}/${hl.scored_pools} in 300-swap window</text>

  <rect x="56" y="490" width="536" height="84" rx="14" fill="#E6F1FB" stroke="#A9C0E0" />
  <text x="74" y="520" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="#0E2F76">DATA SIGNAL, NOT VERDICT · ORGANIC-BROAD: ${hl.verdict_counts["ORGANIC-BROAD"]} · HIGH-CHURN: ${hl.verdict_counts["HIGH-CHURN-RECYCLED"]}</text>
  <text x="74" y="548" font-family="Inter, system-ui, sans-serif" font-size="13" fill="#475569">Anomalous != wash intent; market makers, arb bots &amp; split fills also cycle.</text>

  <!-- Right DEX VWAP Ranking -->
  <rect x="616" y="142" width="528" height="432" rx="18" fill="#F4FEFF" stroke="#A9C0E0" />
  <text x="640" y="182" font-family="Inter, system-ui, sans-serif" font-size="20" font-weight="800" fill="#0E2F76">Non-Organic Share by Solana DEX</text>
  <text x="640" y="206" font-family="Consolas, monospace" font-size="13" fill="#475569">Ranked by VWAP non-organic % (&gt;= 3 pools floor)</text>
  <line x1="640" y1="226" x2="1120" y2="226" stroke="#C4D5EC" />
  <text x="640" y="256" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#475569">VENUE</text>
  <text x="1120" y="256" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#475569">VWAP %</text>
  ${venueRows}

  <line x1="56" y1="596" x2="1144" y2="596" stroke="#C4D5EC" stroke-width="1.5" />
  <text x="56" y="626" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="700" fill="#0E2F76">Data by CoinGecko API</text>
  <text x="236" y="626" font-family="Inter, system-ui, sans-serif" font-size="14" fill="#475569">· Verified on Solana Mainnet RPC · Offline Ed25519 + SHA-256</text>
  <text x="1144" y="626" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="600" fill="#0E2F76">${stamp}</text>
</svg>`;
}

export function buildPoolCardSvg(pool: PoolResult, receiptSha?: string): string {
  const palette = VERDICT_HEX[pool.verdict] || VERDICT_HEX.INCOMPLETE;
  const barW = Math.max(10, Math.round((pool.top5_wallet_share_pct / 100) * 1040));
  const rpcLine =
    pool.rpc_checks.length > 0 && pool.rpc_checks[0].slot
      ? `Solana Slot #${pool.rpc_checks[0].slot} (${pool.rpc_checks[0].cg_equals_fee_payer ? "signer == tx_from" : "RPC checked"})`
      : "300-swap /trades?include_anomalous=true window";
  const shaNote = receiptSha ? `SHA-256 ${receiptSha.slice(0, 14)}…` : `${pool.receipt_ids.length} receipts`;
  const reserveLabel = pool.reserve_usd > 0 ? fmtCompactUsd(pool.reserve_usd) : "unindexed ($0)";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F4FEFF"/>
      <stop offset="100%" stop-color="#E6F1FB"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" fill="url(#pbg)" />
  <rect x="28" y="28" width="1144" height="619" rx="22" fill="#FFFFFF" stroke="#A9C0E0" stroke-width="1.5" />

  <g transform="translate(56, 52)">
    ${LOGO_SVG}
    <text x="52" y="25" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="800" fill="#0E2F76">titrate</text>
    <text x="148" y="25" font-family="Consolas, monospace" font-size="14" fill="#475569">${escXml(shortAddr(pool.pool_address, 8, 6))} · ${escXml(pool.pool_dex)} · DATA SIGNAL, NOT VERDICT</text>
  </g>

  <rect x="850" y="54" width="294" height="38" rx="19" fill="${palette.bg}" stroke="${palette.stroke}" stroke-width="1.5" />
  <text x="997" y="79" text-anchor="middle" font-family="Consolas, monospace" font-size="16" font-weight="800" fill="${palette.fg}">${escXml(pool.verdict)}</text>

  <line x1="56" y1="108" x2="1144" y2="108" stroke="#C4D5EC" stroke-width="1.5" />

  <text x="56" y="176" font-family="Georgia, serif" font-size="48" font-weight="700" fill="#0E2F76">${escXml(pool.pool_name)}</text>
  <text x="56" y="214" font-family="Inter, system-ui, sans-serif" font-size="19" fill="#475569">${escXml(pool.verdict_reason)}</text>

  <!-- Score & 4 Signal Boxes -->
  <rect x="56" y="246" width="248" height="164" rx="16" fill="#0E2F76" />
  <text x="80" y="282" font-family="Consolas, monospace" font-size="14" font-weight="700" fill="#A9C0E0">AUTHENTICITY SCORE</text>
  <text x="80" y="358" font-family="Consolas, monospace" font-size="68" font-weight="800" fill="#F4FEFF">${pool.authenticity_score.toFixed(1)}</text>
  <text x="80" y="388" font-family="Consolas, monospace" font-size="14" fill="#A9C0E0">out of 100 · ${pool.sampled_trades} swaps</text>

  <rect x="322" y="246" width="256" height="164" rx="16" fill="#F4FEFF" stroke="#A9C0E0" />
  <text x="344" y="280" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="600" fill="#475569">Unique Wallets</text>
  <text x="344" y="344" font-family="Consolas, monospace" font-size="52" font-weight="800" fill="#0E2F76">${pool.unique_wallets}</text>
  <text x="344" y="386" font-family="Consolas, monospace" font-size="14" fill="#475569">${pool.swaps_per_wallet.toFixed(1)} swaps/wallet · eff ${pool.effective_traders.toFixed(1)}</text>

  <rect x="596" y="246" width="264" height="164" rx="16" fill="#FFF1F2" stroke="#FDA4AF" />
  <text x="618" y="280" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="600" fill="#881337">Non-Organic Flow</text>
  <text x="618" y="344" font-family="Consolas, monospace" font-size="52" font-weight="800" fill="#C81E3A">${fmtPct(pool.non_organic_volume_pct)}</text>
  <text x="618" y="386" font-family="Consolas, monospace" font-size="14" fill="#881337">Churn ${fmtPct(pool.recycled_volume_pct)} · Mean ${fmtPct(pool.mean_wallet_churn_pct)}</text>

  <rect x="878" y="246" width="266" height="164" rx="16" fill="#F4FEFF" stroke="#A9C0E0" />
  <text x="900" y="280" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="600" fill="#475569">Raw vs. Adjusted 24h</text>
  <text x="900" y="344" font-family="Consolas, monospace" font-size="38" font-weight="800" fill="#0E2F76">${escXml(fmtCompactUsd(pool.h24_volume_usd))}</text>
  <text x="900" y="386" font-family="Consolas, monospace" font-size="14" fill="#0E7490">Adj: ${escXml(fmtCompactUsd(pool.adjusted_h24_volume_usd))} · Ano: ${fmtPct(pool.anomalous_trade_pct)}</text>

  <!-- Top-5 Wallet Share Bar -->
  <rect x="56" y="434" width="1088" height="132" rx="16" fill="#F4FEFF" stroke="#A9C0E0" />
  <text x="80" y="468" font-family="Inter, system-ui, sans-serif" font-size="17" font-weight="700" fill="#0E2F76">Top 5 Wallets Share of Sampled Volume (${escXml(fmtCompactUsd(pool.sampled_volume_usd))})</text>
  <text x="1120" y="468" text-anchor="end" font-family="Consolas, monospace" font-size="22" font-weight="800" fill="${palette.fg}">${fmtPct(pool.top5_wallet_share_pct)}</text>
  <rect x="80" y="488" width="1040" height="22" rx="11" fill="#DCE8F6" />
  <rect x="80" y="488" width="${barW}" height="22" rx="11" fill="${palette.fg}" />
  <text x="80" y="544" font-family="Consolas, monospace" font-size="14" fill="#475569">Top 1 wallet: ${fmtPct(pool.top1_wallet_share_pct)} · Reserves: ${escXml(reserveLabel)} · ${escXml(rpcLine)}</text>

  <line x1="56" y1="596" x2="1144" y2="596" stroke="#C4D5EC" stroke-width="1.5" />
  <text x="56" y="626" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="700" fill="#0E2F76">Data by CoinGecko API</text>
  <text x="236" y="626" font-family="Inter, system-ui, sans-serif" font-size="14" fill="#475569">· Data signal, not verdict · tx_from_address = fee payer/signer</text>
  <text x="1144" y="626" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="600" fill="#0E2F76">${escXml(shaNote)}</text>
</svg>`;
}

export function downloadSvg(svgMarkup: string, filename: string): void {
  const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadPngFromSvg(svgMarkup: string, filename: string): Promise<void> {
  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.width = 2400;
    img.height = 1350;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not rasterize SVG card."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.drawImage(img, 0, 0, 2400, 1350);
    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}
