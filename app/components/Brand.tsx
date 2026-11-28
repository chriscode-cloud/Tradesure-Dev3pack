import Link from "next/link";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden className="shrink-0">
        <rect x="0.75" y="0.75" width="28.5" height="28.5" rx="9" fill="#0f3d2e" />
        <rect x="0.75" y="0.75" width="28.5" height="28.5" rx="9" fill="url(#brand-sheen)" />
        <path d="m8.5 15.5 4.2 4.2 8.8-9.7" stroke="#e2a036" strokeWidth="2.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <defs>
          <linearGradient id="brand-sheen" x1="0" y1="0" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && <span className="font-display text-[1.35rem] font-semibold tracking-[-0.03em]">TradeSure</span>}
    </span>
  );
}

export function BrandLink({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label="TradeSure home" className={`inline-flex rounded-xl focus-visible:outline-offset-4 ${className}`}>
      <Logo />
    </Link>
  );
}
