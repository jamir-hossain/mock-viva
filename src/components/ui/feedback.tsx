import type { ReactNode } from "react";

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "info";
  children: ReactNode;
}) {
  const color =
    tone === "error"
      ? "border-red-600/40 bg-red-600/10 text-red-800 dark:text-red-300"
      : "border-foreground/20 bg-foreground/5";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-md border px-3 py-2 text-sm ${color}`}
    >
      {children}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-foreground/15 p-5 ${className}`}>
      {children}
    </div>
  );
}

// Empty state: tells the user what to do next (CLAUDE.md: every async view has loading, empty, error states).
export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-foreground/25 p-8 text-center">
      <p className="font-medium">{title}</p>
      {children ? (
        <div className="mt-3 text-sm text-foreground/70">{children}</div>
      ) : null}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-md bg-foreground/10 ${className}`}
    />
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
