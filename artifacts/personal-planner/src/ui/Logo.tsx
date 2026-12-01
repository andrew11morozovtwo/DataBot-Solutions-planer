export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="16" fill="#12324A" />
      <path d="M20 16h12c10 0 17 6.5 17 16s-7 16-17 16H20z" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinejoin="round" />
      <circle cx="48" cy="48" r="6" fill="#3DD6A0" stroke="#12324A" strokeWidth="2.5" />
    </svg>
  );
}
