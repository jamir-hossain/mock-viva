import type { VariantProps } from "class-variance-authority";
import Link from "next/link";
import type { ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// A link that looks like a button (a real <a>, so it navigates and can be opened in a new tab).
type Props = ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>;

export function LinkButton({ variant, size, className, ...props }: Props) {
  return (
    <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}
