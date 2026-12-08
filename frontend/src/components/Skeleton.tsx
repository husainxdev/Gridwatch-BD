import type { ReactNode } from "react";

export function SkeletonLine({
  width = "wide",
}: {
  width?: "short" | "medium" | "wide";
}) {
  return (
    <span
      className={`skeleton-line skeleton-line-${width}`}
      aria-hidden="true"
    />
  );
}

export function SkeletonMessage({ children }: { children: ReactNode }) {
  return (
    <span className="sr-only" role="status">
      {children}
    </span>
  );
}

export function ResultRegion({
  label,
  className,
  busy,
  children,
}: {
  label: string;
  className: string;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      aria-busy={busy || undefined}
      tabIndex={0}
      className={`result-region ${className}`}
    >
      {children}
    </section>
  );
}
