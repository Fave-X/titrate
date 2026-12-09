export function TitrateLogo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#14171F" />
      <path
        d="M13 6H19V11.5L24.2 21.6C24.8 22.8 23.9 24.5 22.5 24.5H9.5C8.1 24.5 7.2 22.8 7.8 21.6L13 11.5V6Z"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M9.7 19.2C11.6 18.2 14.1 20.1 16 19.2C17.9 18.3 20.4 18.2 22.3 19.2L23.5 21.6C23.8 22.2 23.3 23.2 22.5 23.2H9.5C8.7 23.2 8.2 22.2 8.5 21.6L9.7 19.2Z"
        fill="#1D4ED8"
      />
      <circle cx="16" cy="14.5" r="1.4" fill="#0F766E" />
      <line x1="11.5" y1="6" x2="20.5" y2="6" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
