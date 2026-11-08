"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  placeholder?: string;
  /** The value currently in the URL (e.g. searchParams.get("users_search")). */
  value: string;
  onChangeValue: (value: string) => void;
  debounceMs?: number;
};

/** Debounced search box. The URL is the source of truth; typing updates it after a pause. */
export function SearchInput({
  className,
  placeholder = "Search",
  value,
  onChangeValue,
  debounceMs = 300,
}: Props) {
  const [text, setText] = useState(value);
  const [seenValue, setSeenValue] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Back/forward or "clear filters" changes the URL: follow it (adjusting state while
  // rendering, as React recommends, instead of in an effect).
  if (value !== seenValue) {
    setSeenValue(value);
    setText(value);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className={cn("relative w-full md:max-w-[260px]", className)}>
      <input
        type="search"
        value={text}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          clearTimeout(timer.current);
          timer.current = setTimeout(
            () => onChangeValue(e.target.value),
            debounceMs,
          );
        }}
        className="flex h-10 w-full min-w-0 rounded-lg border border-input bg-background py-[15px] pr-4 pl-9.5 text-sm shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
