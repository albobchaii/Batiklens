// Tanda kawung: empat kelopak mengelilingi titik pusat
export default function Logo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <g fill="currentColor">
        <ellipse cx="12" cy="6" rx="3" ry="4.6" />
        <ellipse cx="12" cy="18" rx="3" ry="4.6" />
        <ellipse cx="6" cy="12" rx="4.6" ry="3" />
        <ellipse cx="18" cy="12" rx="4.6" ry="3" />
      </g>
      <circle cx="12" cy="12" r="1.3" fill="#F7F5F0" />
    </svg>
  );
}
