interface LogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function Logo({ size = 26, showWordmark = true }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" className="fill-raised" />
        <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" className="stroke-line-strong" strokeWidth="1.5" />
        <path
          d="M18 14h6v6h5v-6h6v6h5v-6h6v12l-5 4v14l5 4v4H18v-4l5-4V30l-5-4V14z"
          className="fill-ink"
        />
        <rect x="28" y="34" width="8" height="10" rx="2" className="fill-accent" />
      </svg>
      {showWordmark && (
        <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink leading-none">
          RookZen
        </span>
      )}
    </span>
  );
}
