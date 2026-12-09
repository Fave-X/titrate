import type { CSSProperties } from "react";

interface LoadingOrbProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  tone?: "light" | "dark";
}

const SIZE_PX: Record<"sm" | "md" | "lg", number> = {
  sm: 16,
  md: 32,
  lg: 52,
};

export function LoadingOrb({
  size = "md",
  label,
  tone = "dark",
}: LoadingOrbProps) {
  const px = SIZE_PX[size];
  const ringBorder =
    tone === "light"
      ? "rgba(244, 254, 255, 0.72)"
      : "rgba(169, 192, 224, 0.85)";
  const glowColor =
    tone === "light"
      ? "0 0 12px rgba(244, 254, 255, 0.45)"
      : "0 8px 20px -4px rgba(14, 47, 118, 0.42)";

  const orbStyle: CSSProperties = {
    width: `${px}px`,
    height: `${px}px`,
    boxShadow: glowColor,
  };

  return (
    <span
      role="status"
      aria-label={label ?? "Loading"}
      className="inline-flex items-center gap-2.5"
    >
      <span
        className="titrate-orb relative inline-flex shrink-0 items-center justify-center rounded-full"
        style={orbStyle}
        aria-hidden="true"
      >
        {/* Outer rotating orbital ring */}
        <span
          className="titrate-orb-ring pointer-events-none absolute -inset-1 rounded-full border border-dashed"
          style={{ borderColor: ringBorder }}
        />
        {/* 3D specular sphere body */}
        <span
          className="titrate-orb-core relative block h-full w-full rounded-full"
          style={{
            background:
              "radial-gradient(circle at 30% 26%, #F4FEFF 0%, #A9C0E0 34%, #1A47A6 68%, #0E2F76 100%)",
          }}
        >
          {/* Specular glass reflection dot */}
          <span
            className="pointer-events-none absolute top-[14%] left-[20%] block rounded-full"
            style={{
              width: `${Math.max(3, Math.round(px * 0.28))}px`,
              height: `${Math.max(2, Math.round(px * 0.16))}px`,
              background: "rgba(244, 254, 255, 0.9)",
              transform: "rotate(-28deg)",
            }}
          />
        </span>
      </span>
      {label ? (
        <span className="text-xs font-medium text-[#0E2F76]">{label}</span>
      ) : null}
    </span>
  );
}
