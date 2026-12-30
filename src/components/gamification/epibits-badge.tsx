import { cn } from "@/lib/utils";

/** Compact EpiBits (EB) coin icon & counter chip. */
export function EpiBitsBadge({
  balance,
  className,
}: {
  balance: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-amber-300 tabular-nums",
        className
      )}
      title="EpiBits balance — earn +1 EB per newly solved problem, spend on progressive hints"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="12" cy="12" r="10" fill="#f59e0b" fillOpacity="0.25" stroke="#fbbf24" strokeWidth="2" />
        <polygon points="12,6 16,12 12,18 8,12" fill="#fbbf24" />
      </svg>
      <span>{balance.toLocaleString()} EB</span>
    </span>
  );
}
