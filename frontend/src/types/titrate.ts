export type Verdict =
  | "ORGANIC-BROAD"
  | "CONCENTRATED-FLOW"
  | "HIGH-CHURN-RECYCLED"
  | "ANOMALY-POLLUTED"
  | "INCOMPLETE";

export interface TopWalletRow {
  wallet: string;
  trade_count: number;
  volume_usd: number;
  buy_usd: number;
  sell_usd: number;
  recycled_usd: number;
  share_pct: number;
}

export interface RpcCheckRow {
  tx_hash: string;
  status: string;
  expected_tx_from: string;
  slot: number | null;
  rpc_fee_payer: string | null;
  cg_equals_fee_payer: boolean | null;
  cg_in_signers: boolean | null;
  fee_lamports: number | null;
  compute_units_consumed: number | null;
  jupiter_routed: boolean;
  jito_tip_detected: boolean;
  solscan_url: string;
}

export interface PoolResult {
  pool_address: string;
  pool_name: string;
  pool_dex: string;
  base_mint: string;
  base_symbol: string;
  h24_volume_usd: number;
  reserve_usd: number;
  fdv_usd: number | null;
  turnover_24h: number | null;
  pool_created_at: string | null;
  sampled_trades: number;
  window_start_utc: string | null;
  window_end_utc: string | null;
  sampled_volume_usd: number;
  anomalous_trade_count: number;
  anomalous_trade_pct: number;
  anomalous_volume_usd: number;
  anomalous_volume_pct: number;
  unique_wallets: number;
  clean_unique_wallets: number;
  swaps_per_wallet: number;
  top1_wallet_share_pct: number;
  top3_wallet_share_pct: number;
  top5_wallet_share_pct: number;
  hhi: number;
  effective_traders: number;
  recycled_volume_usd: number;
  recycled_volume_pct: number;
  mean_wallet_churn_pct: number;
  net_flow_pct: number;
  non_organic_volume_usd: number;
  non_organic_volume_pct: number;
  adjusted_h24_volume_usd: number;
  two_way_wallet_count: number;
  authenticity_score: number;
  verdict: Verdict;
  verdict_reason: string;
  top_wallets: TopWalletRow[];
  token_risk: {
    mint_authority: string | null;
    freeze_authority: string | null;
    gt_score: number | null;
    top10_holder_pct: number | null;
  };
  rpc_checks: RpcCheckRow[];
  receipt_ids: string[];
}

export interface VenueRow {
  pool_dex: string;
  pool_count: number;
  scored_pools: number;
  small_sample: boolean;
  total_h24_volume_usd: number;
  adjusted_h24_volume_usd: number;
  total_sampled_volume_usd: number;
  non_organic_vwap_pct: number;
  median_unique_wallets: number;
  avg_recycled_pct: number;
  avg_top5_share_pct: number;
  avg_anomalous_trade_pct: number;
  avg_authenticity_score: number;
  concentrated_pool_pct: number;
  verdict_counts: Record<Verdict, number>;
}

export interface HeadlineMetrics {
  total_pools: number;
  scored_pools: number;
  incomplete_pools: number;
  total_sampled_trades: number;
  total_reported_h24_volume_usd: number;
  estimated_adjusted_h24_volume_usd: number;
  total_sampled_volume_usd: number;
  total_recycled_volume_usd: number;
  recycled_volume_share_pct: number;
  non_organic_volume_usd: number;
  non_organic_volume_share_pct: number;
  total_anomalous_trades: number;
  anomalous_trade_share_pct: number;
  anomalous_volume_share_pct: number;
  pools_under_35_wallets: number;
  pct_pools_under_35_wallets: number;
  median_unique_wallets: number;
  avg_authenticity_score: number;
  verdict_counts: Record<Verdict, number>;
  highest_non_organic_venue_vwap: string | null;
  lowest_non_organic_venue_vwap: string | null;
  most_concentrated_venue_by_score: string | null;
  broadest_venue_by_score: string | null;
}

export interface Receipt {
  id: string;
  source: "coingecko" | "solana_rpc" | string;
  endpoint: string;
  http_status: number;
  latency_ms?: number;
  sha256: string;
  sanitized_curl: string;
  captured_at?: string;
}

export interface Ed25519Attestation {
  algorithm: string;
  public_key_hex: string;
  signature_hex: string;
  payload_sha256: string;
}

export interface CensusBundle {
  schema_version: string;
  generated_at: string;
  attribution: string;
  disclaimer: string;
  sample_window_disclosure: string;
  headline_metrics: HeadlineMetrics;
  venue_leaderboard: VenueRow[];
  total_receipts: number;
  receipts: Receipt[];
  ed25519_attestation?: Ed25519Attestation;
  pools: PoolResult[];
}

export interface LiveTitrateResponse {
  schema_version: string;
  generated_at: string;
  attribution: string;
  disclaimer: string;
  resolved_via: "pool" | "token_mint";
  pool: PoolResult;
  total_receipts: number;
  receipts: Receipt[];
}

export interface DriftRow {
  pool_address: string;
  pool_name: string;
  pool_dex: string;
  capture_time_utc: string;
  live_time_utc: string;
  capture_signal: Verdict;
  live_signal: Verdict;
  capture_wallets: number;
  live_wallets: number;
  delta_wallets: number;
  capture_non_organic_pct: number;
  live_non_organic_pct: number;
  delta_non_organic_pct: number;
  capture_anomalous_pct: number;
  live_anomalous_pct: number;
  fixed_60m: {
    window_sec: number;
    trades: number;
    unique_wallets: number;
    non_organic_pct: number;
  } | null;
}

export interface DriftBundle {
  schema_version: string;
  generated_at: string;
  baseline_capture_at: string;
  attribution: string;
  rows: DriftRow[];
  total_receipts: number;
}
