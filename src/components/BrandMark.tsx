interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 26 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#0EA5E9" />
      <rect x="6" y="8" width="6" height="16" rx="2.5" fill="#0F1419" opacity="0.22" />
      <path
        d="M8.5 22.5V9.8C8.5 9.1 9.35 8.75 9.85 9.25L16 15.6L22.15 9.25C22.65 8.75 23.5 9.1 23.5 9.8V22.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
