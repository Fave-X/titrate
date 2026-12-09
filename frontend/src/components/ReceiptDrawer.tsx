import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import { DialogShell } from "@/components/DialogShell";
import type { Ed25519Attestation, Receipt } from "@/types/titrate";

interface ReceiptDrawerProps {
  open: boolean;
  onClose: () => void;
  receipts: Receipt[];
  attestation?: Ed25519Attestation;
}

export function ReceiptDrawer({ open, onClose, receipts, attestation }: ReceiptDrawerProps) {
  const [sourceFilter, setSourceFilter] = useState<"all" | "coingecko" | "solana_rpc">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visible = receipts.filter((r) => sourceFilter === "all" || r.source === sourceFilter);

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      title="Audit Receipt Ledger & Offline Verifier"
      subtitle={`${receipts.length} SHA-256 CoinGecko & Solana RPC receipts · Data by CoinGecko API`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#DCD8CE] bg-[#14171F] p-4 text-white sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#93C5FD]">
              <Terminal className="h-3.5 w-3.5" />
              Zero-Key Offline Verification CLI
            </div>
            <code className="mt-1 block truncate font-mono text-xs text-slate-200">
              python verify_census.py snapshots/full/census.full.json
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyText("cli", "python verify_census.py snapshots/full/census.full.json")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
          >
            {copiedId === "cli" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            Copy CLI
          </button>
        </div>

        {attestation && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
            <div className="font-bold">Ed25519 Census Attestation ({attestation.algorithm})</div>
            <div className="mt-1 truncate font-mono">Public Key: {attestation.public_key_hex}</div>
            <div className="truncate font-mono">Signature: {attestation.signature_hex}</div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {(["all", "coingecko", "solana_rpc"] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                sourceFilter === src
                  ? "border-[#14171F] bg-[#14171F] text-white"
                  : "border-[#E3E1DA] bg-[#F8F7F4] text-[#525866]"
              }`}
            >
              {src} ({src === "all" ? receipts.length : receipts.filter((r) => r.source === src).length})
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {visible.slice(0, 60).map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-[#E3E1DA] bg-[#F8F7F4] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#14171F]">
                  {rec.source} · {rec.id}
                </span>
                <span className="font-mono text-[#0F766E]">HTTP {rec.http_status}</span>
              </div>
              <div className="mt-1 truncate font-mono text-xs text-[#525866]">
                SHA-256: {rec.sha256}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#E3E1DA] bg-white px-2.5 py-1.5">
                <code className="truncate font-mono text-xs text-[#14171F]">
                  {rec.sanitized_curl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(rec.id, rec.sanitized_curl)}
                  aria-label={`Copy curl for ${rec.id}`}
                  className="shrink-0 text-[#525866] hover:text-[#14171F]"
                >
                  {copiedId === rec.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DialogShell>
  );
}
