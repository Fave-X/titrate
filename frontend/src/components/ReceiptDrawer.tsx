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
  const [showAll, setShowAll] = useState(false);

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
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#A9C0E0] bg-[#0E2F76] p-4 text-[#F4FEFF] sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#A9C0E0]">
              <Terminal className="h-3.5 w-3.5" />
              Zero-Key Offline Verification CLI
            </div>
            <code className="mt-1 block truncate font-mono text-xs text-[#F4FEFF]">
              python verify_census.py snapshots/full/census.full.json
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyText("cli", "python verify_census.py snapshots/full/census.full.json")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#A9C0E0]/40 bg-white/15 px-3 py-1.5 text-xs font-semibold text-[#F4FEFF] hover:bg-white/25"
          >
            {copiedId === "cli" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedId === "cli" ? "Copied!" : "Copy CLI"}
          </button>
        </div>

        {attestation && (
          <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-xs text-[#0E7490]">
            <div className="font-bold">Ed25519 Census Attestation ({attestation.algorithm})</div>
            <div className="mt-1 flex items-center justify-between gap-2 font-mono">
              <span className="truncate">Public Key: {attestation.public_key_hex}</span>
              <button
                type="button"
                onClick={() => copyText("ed-pub", attestation.public_key_hex)}
                aria-label="Copy Ed25519 public key"
                className="shrink-0 text-[#0E7490] hover:text-[#0E2F76]"
              >
                {copiedId === "ed-pub" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 font-mono">
              <span className="truncate">Signature: {attestation.signature_hex}</span>
              <button
                type="button"
                onClick={() => copyText("ed-sig", attestation.signature_hex)}
                aria-label="Copy Ed25519 signature"
                className="shrink-0 text-[#0E7490] hover:text-[#0E2F76]"
              >
                {copiedId === "ed-sig" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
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
                  ? "border-[#0E2F76] bg-[#0E2F76] text-[#F4FEFF]"
                  : "border-[#A9C0E0] bg-[#F4FEFF] text-[#0E2F76]"
              }`}
            >
              {src} ({src === "all" ? receipts.length : receipts.filter((r) => r.source === src).length})
            </button>
          ))}
          {!showAll && visible.length > 40 && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-lg border border-[#A9C0E0] bg-[#F4FEFF] px-4 py-1.5 text-xs font-semibold text-[#0E2F76] hover:bg-[#E6F1FB]"
              >
                Show all {visible.length} receipts
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          {(showAll ? visible : visible.slice(0, 40)).map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-[#C4D5EC] bg-[#F4FEFF] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#0E2F76]">
                  {rec.source} · {rec.id}
                </span>
                <span className="font-mono text-[#0E7490]">HTTP {rec.http_status}</span>
              </div>
              <div className="mt-1 truncate font-mono text-xs text-[#475569]">
                SHA-256: {rec.sha256}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#C4D5EC] bg-white px-2.5 py-1.5">
                <code className="truncate font-mono text-xs text-[#0E2F76]">
                  {rec.sanitized_curl}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(rec.id, rec.sanitized_curl)}
                  aria-label={`Copy curl for ${rec.id}`}
                  className="shrink-0 text-[#475569] hover:text-[#0E2F76]"
                >
                  {copiedId === rec.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ))}
          {!showAll && visible.length > 40 && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-lg border border-[#A9C0E0] bg-[#F4FEFF] px-4 py-1.5 text-xs font-semibold text-[#0E2F76] hover:bg-[#E6F1FB]"
              >
                Show all {visible.length} receipts
              </button>
            </div>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
