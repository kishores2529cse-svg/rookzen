interface LogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function Logo({ size = 30, showWordmark = true }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img
        src="/logo.webp"
        alt=""
        width={size}
        height={size}
        aria-hidden="true"
        className="shrink-0 rounded-[7px] object-cover"
      />
      {showWordmark && (
        <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink leading-none">
          RookZen
        </span>
      )}
    </span>
  );
}
